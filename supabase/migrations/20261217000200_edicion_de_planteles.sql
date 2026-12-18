-- The pilot allows a name-only roster. Editing never replaces a player or changes membership.
create type public.posicion_futbol as enum (
  'PT', 'DC', 'DCD', 'DCI', 'LD', 'LI', 'MP', 'MC', 'ID', 'II', 'VD', 'VI', 'MCD', 'SP', 'CD', 'ED', 'EI'
);

alter table public.equipos
  add column revision integer not null default 1 check (revision > 0),
  add column nombre_alta text,
  add column modalidad_alta integer;

alter table public.jugadores
  add column revision integer not null default 1 check (revision > 0),
  add column nombre_alta text,
  add column numero integer check (numero > 0),
  add column posicion public.posicion_futbol,
  add column posicion_secundaria public.posicion_futbol,
  add constraint posiciones_distintas check (
    posicion_secundaria is null or (posicion is not null and posicion <> posicion_secundaria)
  ),
  add constraint dorsal_por_plantel unique (cuenta_id, equipo_id, numero);

-- Compare retries against the original creation, even if a later edit has already committed.
-- The first edit captures these values for both existing rows and new accounts.
create or replace function public.crear_plantel(p_id uuid, p_nombre text, p_modalidad integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_cuenta uuid := auth.uid();
  v_nombre text := regexp_replace(p_nombre, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if v_cuenta is null then
    raise exception using errcode = '42501', message = 'Se requiere una sesión.';
  end if;
  if p_id is null or v_nombre is null or char_length(v_nombre) not between 1 and 120
      or p_modalidad is null or p_modalidad not in (7, 11) then
    raise exception using errcode = '22023', message = 'Datos del plantel inválidos.';
  end if;

  insert into public.equipos (id, cuenta_id, nombre, modalidad)
  values (p_id, v_cuenta, v_nombre, p_modalidad)
  on conflict do nothing;

  -- A separate statement sees the winning concurrent insert under READ COMMITTED.
  if not found and not exists (
    select 1 from public.equipos where id = p_id and cuenta_id = v_cuenta
      and coalesce(nombre_alta, nombre) = v_nombre and coalesce(modalidad_alta, modalidad) = p_modalidad
  ) then
    raise exception using errcode = 'PT409', message = 'No se puede reutilizar este identificador.';
  end if;
  return p_id;
end;
$$;

create or replace function public.incorporar_jugador(p_id uuid, p_equipo_id uuid, p_nombre text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_cuenta uuid := auth.uid();
  v_nombre text := regexp_replace(p_nombre, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if v_cuenta is null or not exists (
    select 1 from public.equipos where cuenta_id = v_cuenta and id = p_equipo_id
  ) then
    raise exception using errcode = '42501', message = 'Plantel inaccesible.';
  end if;
  if p_id is null or v_nombre is null or char_length(v_nombre) not between 1 and 120 then
    raise exception using errcode = '22023', message = 'Datos del jugador inválidos.';
  end if;

  insert into public.jugadores (id, cuenta_id, equipo_id, nombre)
  values (p_id, v_cuenta, p_equipo_id, v_nombre)
  on conflict do nothing;

  if not found and not exists (
    select 1 from public.jugadores where id = p_id and cuenta_id = v_cuenta
      and equipo_id = p_equipo_id and coalesce(nombre_alta, nombre) = v_nombre
  ) then
    raise exception using errcode = 'PT409', message = 'No se puede reutilizar este identificador.';
  end if;
  return p_id;
end;
$$;

-- Serialize changes per entity. An equivalent retry is a no-op. A stale, different
-- replacement requires a fresh comparison, never a blind overwrite.
create function public.editar_plantel(p_id uuid, p_revision integer, p_nombre text, p_modalidad integer)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_cuenta uuid := auth.uid();
  v_nombre text := regexp_replace(p_nombre, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_equipo public.equipos%rowtype;
begin
  if p_revision is null or p_revision < 1 or v_nombre is null or char_length(v_nombre) not between 1 and 120
      or p_modalidad is null or p_modalidad not in (7, 11) then
    raise exception using errcode = '22023', message = 'Datos del plantel inválidos.';
  end if;

  select * into v_equipo from public.equipos where cuenta_id = v_cuenta and id = p_id for update;
  if not found then
    raise exception using errcode = '42501', message = 'Plantel inaccesible.';
  end if;
  if (v_equipo.nombre, v_equipo.modalidad) = (v_nombre, p_modalidad) then
    return v_equipo.revision;
  end if;
  if v_equipo.revision <> p_revision then
    raise exception using errcode = 'PT409', message = 'El plantel cambió.';
  end if;

  update public.equipos set
    nombre_alta = coalesce(nombre_alta, nombre), modalidad_alta = coalesce(modalidad_alta, modalidad),
    nombre = v_nombre, modalidad = p_modalidad, revision = revision + 1
  where cuenta_id = v_cuenta and id = p_id;
  return p_revision + 1;
end;
$$;

create function public.editar_jugador(
  p_id uuid, p_equipo_id uuid, p_revision integer, p_nombre text, p_numero integer,
  p_posicion public.posicion_futbol, p_posicion_secundaria public.posicion_futbol
)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_cuenta uuid := auth.uid();
  v_nombre text := regexp_replace(p_nombre, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_jugador public.jugadores%rowtype;
begin
  if p_revision is null or p_revision < 1 or v_nombre is null or char_length(v_nombre) not between 1 and 120
      or p_numero <= 0 or (p_posicion_secundaria is not null and (p_posicion is null or p_posicion = p_posicion_secundaria)) then
    raise exception using errcode = '22023', message = 'Datos del jugador inválidos.';
  end if;

  select * into v_jugador from public.jugadores
  where cuenta_id = v_cuenta and equipo_id = p_equipo_id and id = p_id for update;
  if not found then
    raise exception using errcode = '42501', message = 'Jugador inaccesible.';
  end if;
  if (v_jugador.nombre, v_jugador.numero, v_jugador.posicion, v_jugador.posicion_secundaria)
      is not distinct from (v_nombre, p_numero, p_posicion, p_posicion_secundaria) then
    return v_jugador.revision;
  end if;
  if v_jugador.revision <> p_revision then
    raise exception using errcode = 'PT409', message = 'La ficha cambió.';
  end if;

  update public.jugadores set nombre_alta = coalesce(nombre_alta, nombre),
    nombre = v_nombre, numero = p_numero, posicion = p_posicion, posicion_secundaria = p_posicion_secundaria,
    revision = revision + 1
  where cuenta_id = v_cuenta and equipo_id = p_equipo_id and id = p_id;
  return p_revision + 1;
end;
$$;

revoke execute on function public.editar_plantel(uuid, integer, text, integer),
  public.editar_jugador(uuid, uuid, integer, text, integer, public.posicion_futbol, public.posicion_futbol)
  from public, anon, authenticated;
grant execute on function public.editar_plantel(uuid, integer, text, integer),
  public.editar_jugador(uuid, uuid, integer, text, integer, public.posicion_futbol, public.posicion_futbol)
  to authenticated;

create or replace function public.mis_planteles() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object('cuenta_id', auth.uid(), 'equipos', coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id, 'nombre', e.nombre, 'modalidad', e.modalidad, 'revision', e.revision,
      'jugadores', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', j.id, 'nombre', j.nombre, 'revision', j.revision, 'numero', j.numero,
          'posicion', j.posicion, 'posicion_secundaria', j.posicion_secundaria
        ) order by j.nombre, j.id)
        from public.jugadores j where j.cuenta_id = e.cuenta_id and j.equipo_id = e.id
      ), '[]'::jsonb),
      'practicas', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'fecha', p.fecha, 'hora', p.hora, 'lugar', p.lugar, 'duracion', p.duracion,
          'revision', p.revision, 'notas', p.notas, 'asistencias', coalesce((
            select jsonb_agg(jsonb_build_object('jugador_id', a.jugador_id, 'presente', a.presente, 'motivo', a.motivo) order by a.jugador_id)
            from public.asistencias_practica a where a.cuenta_id = p.cuenta_id and a.practica_id = p.id
          ), '[]'::jsonb)
        ) order by p.fecha desc, p.hora desc, p.id)
        from public.practicas p where p.cuenta_id = e.cuenta_id and p.equipo_id = e.id
      ), '[]'::jsonb)
    ) order by e.nombre, e.id
  ), '[]'::jsonb))
  from public.equipos e;
$$;
