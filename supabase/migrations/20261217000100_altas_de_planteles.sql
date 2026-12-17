-- The UUID identifies one immutable creation, including retries after a lost response.
-- Both the primary key and the composite unique key can race. Handle either, then verify the entire row.
-- Keep the existing RLS reads and table grants. Only these RPCs can create rows for a coach.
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
      and nombre = v_nombre and modalidad = p_modalidad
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
      and equipo_id = p_equipo_id and nombre = v_nombre
  ) then
    raise exception using errcode = 'PT409', message = 'No se puede reutilizar este identificador.';
  end if;
  return p_id;
end;
$$;

revoke execute on function public.crear_plantel(uuid, text, integer),
  public.incorporar_jugador(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.crear_plantel(uuid, text, integer),
  public.incorporar_jugador(uuid, uuid, text) to authenticated;
