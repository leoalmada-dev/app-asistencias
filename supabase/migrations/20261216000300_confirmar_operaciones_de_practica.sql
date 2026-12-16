create table public.operaciones_practica (
  cuenta_id uuid not null references auth.users (id) on delete cascade,
  id uuid not null,
  practica_id uuid not null,
  solicitud jsonb not null,
  revision integer,
  primary key (cuenta_id, id)
);

alter table public.operaciones_practica enable row level security;
revoke all on public.operaciones_practica from public, anon, authenticated;

-- The receipt and the practice change commit together. A retry checks the receipt before touching the practice.
create function public.sincronizar_practica(
  p_operacion_id uuid, p_id uuid, p_equipo_id uuid, p_revision integer, p_fecha date,
  p_hora time, p_lugar text, p_duracion integer, p_asistencias jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_cuenta uuid := auth.uid();
  v_solicitud jsonb := jsonb_build_object(
    'id', p_id, 'equipo', p_equipo_id, 'revision', p_revision, 'fecha', p_fecha,
    'hora', p_hora, 'lugar', p_lugar, 'duracion', p_duracion, 'asistencias', p_asistencias
  );
  v_ingresada uuid;
  v_recibo public.operaciones_practica%rowtype;
begin
  if v_cuenta is null then
    raise exception using errcode = '42501', message = 'Iniciá sesión para sincronizar.';
  end if;
  if p_operacion_id is null or p_id is null then
    raise exception using errcode = '22023', message = 'Operación inválida.';
  end if;

  insert into public.operaciones_practica (cuenta_id, id, practica_id, solicitud)
  values (v_cuenta, p_operacion_id, p_id, v_solicitud)
  on conflict (cuenta_id, id) do nothing
  returning id into v_ingresada;

  if v_ingresada is not null then
    perform public.guardar_practica(p_id, p_equipo_id, p_revision, p_fecha, p_hora, p_lugar, p_duracion, p_asistencias);
    update public.operaciones_practica recibo set revision = practica.revision
    from public.practicas practica
    where recibo.cuenta_id = v_cuenta and recibo.id = p_operacion_id
      and practica.cuenta_id = v_cuenta and practica.id = p_id;
  end if;

  select * into strict v_recibo from public.operaciones_practica
  where cuenta_id = v_cuenta and id = p_operacion_id;
  if v_recibo.solicitud is distinct from v_solicitud then
    raise exception using errcode = 'PT409', message = 'El identificador pertenece a otra operación.';
  end if;
  return jsonb_build_object('id', v_recibo.practica_id, 'operacion_id', v_recibo.id, 'revision', v_recibo.revision);
end;
$$;

revoke execute on function public.guardar_practica(uuid, uuid, integer, date, time, text, integer, jsonb) from authenticated;
revoke execute on function public.sincronizar_practica(uuid, uuid, uuid, integer, date, time, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.sincronizar_practica(uuid, uuid, uuid, integer, date, time, text, integer, jsonb) to authenticated;
