alter table public.jugadores add constraint jugadores_equipo_y_cuenta unique (cuenta_id, equipo_id, id);

create table public.practicas (
  id uuid not null,
  cuenta_id uuid not null,
  equipo_id uuid not null,
  fecha date not null,
  hora time not null,
  lugar text not null check (char_length(btrim(lugar)) between 1 and 120),
  duracion integer not null check (duracion between 1 and 1440),
  revision integer not null default 1 check (revision > 0),
  primary key (cuenta_id, id),
  unique (cuenta_id, equipo_id, id),
  foreign key (cuenta_id, equipo_id) references public.equipos (cuenta_id, id)
);

create table public.asistencias_practica (
  cuenta_id uuid not null,
  equipo_id uuid not null,
  practica_id uuid not null,
  jugador_id uuid not null,
  presente boolean not null,
  primary key (cuenta_id, practica_id, jugador_id),
  foreign key (cuenta_id, equipo_id, practica_id) references public.practicas (cuenta_id, equipo_id, id),
  foreign key (cuenta_id, equipo_id, jugador_id) references public.jugadores (cuenta_id, equipo_id, id)
);

alter table public.practicas enable row level security;
alter table public.asistencias_practica enable row level security;

revoke all on public.practicas, public.asistencias_practica from public, anon, authenticated;
grant select on public.practicas, public.asistencias_practica to authenticated;

create policy leer_practicas_propias on public.practicas for select to authenticated
  using (cuenta_id = (select auth.uid()));

create policy leer_asistencias_propias on public.asistencias_practica for select to authenticated
  using (cuenta_id = (select auth.uid()));

-- Writes go through this transaction. Every lookup and mutation is scoped to the signed-in owner.
create function public.guardar_practica(
  p_id uuid, p_equipo_id uuid, p_revision integer, p_fecha date, p_hora time,
  p_lugar text, p_duracion integer, p_asistencias jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_cuenta uuid := auth.uid();
  v_cantidad integer;
  v_distintos integer;
  v_actualizadas integer;
begin
  if v_cuenta is null or not exists (
    select 1 from public.equipos where cuenta_id = v_cuenta and id = p_equipo_id
  ) then
    raise exception using errcode = '42501', message = 'Plantel inaccesible.';
  end if;

  if p_id is null or jsonb_typeof(p_asistencias) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Práctica o asistencias inválidas.';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_asistencias) a
    where jsonb_typeof(a -> 'jugador_id') is distinct from 'string'
      or jsonb_typeof(a -> 'presente') is distinct from 'boolean'
  ) then
    raise exception using errcode = '22023', message = 'Cada asistencia requiere un jugador y su presencia.';
  end if;

  select count(*), count(distinct a.jugador_id) into v_cantidad, v_distintos
  from jsonb_to_recordset(p_asistencias) a(jugador_id uuid, presente boolean);

  if v_cantidad <> v_distintos or exists (
    select 1 from jsonb_to_recordset(p_asistencias) a(jugador_id uuid, presente boolean)
    where not exists (
      select 1 from public.jugadores j
      where j.cuenta_id = v_cuenta and j.equipo_id = p_equipo_id and j.id = a.jugador_id
    )
  ) then
    raise exception using errcode = '22023', message = 'Las asistencias deben corresponder a jugadores distintos del plantel.';
  end if;

  if p_revision is null then
    if v_cantidad <> (select count(*) from public.jugadores where cuenta_id = v_cuenta and equipo_id = p_equipo_id) then
      raise exception using errcode = '22023', message = 'El plantel cambió. Actualizá antes de registrar la práctica.';
    end if;

    insert into public.practicas (id, cuenta_id, equipo_id, fecha, hora, lugar, duracion)
    values (p_id, v_cuenta, p_equipo_id, p_fecha, p_hora, btrim(p_lugar), p_duracion);

    insert into public.asistencias_practica (cuenta_id, equipo_id, practica_id, jugador_id, presente)
    select v_cuenta, p_equipo_id, p_id, a.jugador_id, a.presente
    from jsonb_to_recordset(p_asistencias) a(jugador_id uuid, presente boolean);
  else
    update public.practicas set revision = revision + 1
    where cuenta_id = v_cuenta and equipo_id = p_equipo_id and id = p_id and revision = p_revision;

    if not found then
      raise exception using errcode = 'PT409', message = 'La práctica no está disponible en esa revisión.';
    end if;

    update public.asistencias_practica actual set presente = a.presente
    from jsonb_to_recordset(p_asistencias) a(jugador_id uuid, presente boolean)
    where actual.cuenta_id = v_cuenta and actual.equipo_id = p_equipo_id
      and actual.practica_id = p_id and actual.jugador_id = a.jugador_id;
    get diagnostics v_actualizadas = row_count;

    if v_cantidad = 0 or v_actualizadas <> v_cantidad or v_cantidad <> (
      select count(*) from public.asistencias_practica where cuenta_id = v_cuenta and practica_id = p_id
    ) then
      raise exception using errcode = '22023', message = 'Las asistencias no corresponden a la práctica.';
    end if;
  end if;

  return p_id;
end;
$$;

revoke execute on function public.guardar_practica(uuid, uuid, integer, date, time, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_practica(uuid, uuid, integer, date, time, text, integer, jsonb) to authenticated;

create or replace function public.mis_planteles() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object('cuenta_id', auth.uid(), 'equipos', coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id, 'nombre', e.nombre, 'modalidad', e.modalidad,
      'jugadores', coalesce((
        select jsonb_agg(jsonb_build_object('id', j.id, 'nombre', j.nombre) order by j.nombre, j.id)
        from public.jugadores j where j.cuenta_id = e.cuenta_id and j.equipo_id = e.id
      ), '[]'::jsonb),
      'practicas', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'fecha', p.fecha, 'hora', p.hora, 'lugar', p.lugar,
          'duracion', p.duracion, 'revision', p.revision, 'asistencias', coalesce((
            select jsonb_agg(jsonb_build_object('jugador_id', a.jugador_id, 'presente', a.presente) order by a.jugador_id)
            from public.asistencias_practica a where a.cuenta_id = p.cuenta_id and a.practica_id = p.id
          ), '[]'::jsonb)
        ) order by p.fecha desc, p.hora desc, p.id)
        from public.practicas p where p.cuenta_id = e.cuenta_id and p.equipo_id = e.id
      ), '[]'::jsonb)
    ) order by e.nombre, e.id
  ), '[]'::jsonb))
  from public.equipos e;
$$;
