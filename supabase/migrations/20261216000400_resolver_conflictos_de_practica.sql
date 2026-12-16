alter table public.practicas add column notas text not null default '' check (char_length(notas) <= 2000);
alter table public.asistencias_practica add column motivo text not null default '' check (char_length(motivo) <= 240);
alter table public.operaciones_practica add column resultado jsonb, add column resuelta_por uuid;

-- Preserve the invariant even when a browser still has the previous pilot loaded.
create function public.limpiar_motivo_de_presencia() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.presente then new.motivo := ''; end if;
  return new;
end;
$$;
revoke execute on function public.limpiar_motivo_de_presencia() from public, anon, authenticated;
create trigger limpiar_motivo_de_presencia before update on public.asistencias_practica
for each row execute function public.limpiar_motivo_de_presencia();

-- A player's presence and reason are one comparison unit.
create function public.datos_editables_practica(p_notas text, p_asistencias jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare
  v_datos jsonb;
  v_cantidad integer;
  v_distintos integer;
begin
  if p_notas is null or char_length(p_notas) > 2000 or jsonb_typeof(p_asistencias) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Notas o asistencias inválidas.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_asistencias) a where
      jsonb_typeof(a -> 'jugador_id') is distinct from 'string'
      or jsonb_typeof(a -> 'presente') is distinct from 'boolean'
      or (a ? 'motivo' and jsonb_typeof(a -> 'motivo') is distinct from 'string')
      or char_length(coalesce(a ->> 'motivo', '')) > 240
      or ((a ->> 'presente') = 'true' and coalesce(a ->> 'motivo', '') <> '')
  ) then
    raise exception using errcode = '22023', message = 'Cada asistencia requiere un jugador y una presencia coherente con su motivo.';
  end if;
  select count(*), count(distinct a.jugador_id), coalesce(jsonb_object_agg(a.jugador_id::text,
    jsonb_build_object('presente', a.presente, 'motivo', coalesce(a.motivo, ''))), '{}'::jsonb)
  into v_cantidad, v_distintos, v_datos
  from jsonb_to_recordset(p_asistencias) a(jugador_id uuid, presente boolean, motivo text);
  if v_cantidad <> v_distintos then
    raise exception using errcode = '22023', message = 'Las asistencias deben corresponder a jugadores distintos.';
  end if;
  return v_datos || jsonb_build_object('notas', p_notas);
end;
$$;
revoke execute on function public.datos_editables_practica(text, jsonb) from public, anon, authenticated;

-- Lock the practice before comparing or applying a choice. Store that result with the operation receipt.
create function public.sincronizar_version_practica(
  p_operacion_id uuid, p_id uuid, p_equipo_id uuid, p_revision integer, p_fecha date,
  p_hora time, p_lugar text, p_duracion integer, p_asistencias jsonb, p_contexto jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_cuenta uuid := auth.uid();
  v_legada jsonb := jsonb_build_object(
    'id', p_id, 'equipo', p_equipo_id, 'revision', p_revision, 'fecha', p_fecha,
    'hora', p_hora, 'lugar', p_lugar, 'duracion', p_duracion, 'asistencias', p_asistencias
  );
  v_solicitud jsonb := v_legada || jsonb_build_object('contexto_v4', p_contexto);
  v_ingresada uuid;
  v_recibo public.operaciones_practica%rowtype;
  v_anterior public.operaciones_practica%rowtype;
  v_raiz uuid := p_operacion_id;
  v_resuelta uuid;
  v_practica public.practicas%rowtype;
  v_notas text;
  v_vista jsonb;
  v_actual jsonb;
  v_local jsonb;
  v_base jsonb;
  v_fusion jsonb;
  v_campos text[] := '{}';
  v_campo text;
  v_valor jsonb;
  v_eleccion text;
  v_respuesta jsonb;
  v_alta boolean := p_revision is null and not coalesce(p_contexto ? 'resolver', false);
begin
  if v_cuenta is null or not exists (
    select 1 from public.equipos where cuenta_id = v_cuenta and id = p_equipo_id
  ) then
    raise exception using errcode = '42501', message = 'Plantel inaccesible.';
  end if;
  if p_operacion_id is null or p_id is null or (p_contexto is not null and jsonb_typeof(p_contexto) <> 'object') then
    raise exception using errcode = '22023', message = 'Operación inválida.';
  end if;

  insert into public.operaciones_practica (cuenta_id, id, practica_id, solicitud)
  values (v_cuenta, p_operacion_id, p_id, v_solicitud)
  on conflict (cuenta_id, id) do nothing returning id into v_ingresada;

  if v_ingresada is null then
    select * into strict v_recibo from public.operaciones_practica where cuenta_id = v_cuenta and id = p_operacion_id;
    if v_recibo.solicitud = v_solicitud then return v_recibo.resultado; end if;
    -- Pending clients from M3 can retry a change already written by the original RPC.
    if p_contexto is null and v_recibo.solicitud = v_legada then
      return jsonb_build_object('estado', 'aplicada', 'id', v_recibo.practica_id, 'operacion_id', v_recibo.id, 'revision', v_recibo.revision);
    end if;
    raise exception using errcode = 'PT409', message = 'El identificador pertenece a otra operación.';
  end if;

  if v_alta then
    perform public.guardar_practica(p_id, p_equipo_id, null, p_fecha, p_hora, p_lugar, p_duracion, p_asistencias);
  end if;

  select * into v_practica from public.practicas
  where cuenta_id = v_cuenta and id = p_id and equipo_id = p_equipo_id for update;
  if not found then raise exception using errcode = '42501', message = 'Práctica inaccesible en este plantel.'; end if;

  select p.notas, coalesce(jsonb_agg(jsonb_build_object('jugador_id', a.jugador_id, 'presente', a.presente, 'motivo', a.motivo)
    order by a.jugador_id) filter (where a.jugador_id is not null), '[]')
  into v_notas, v_vista
  from public.practicas p left join public.asistencias_practica a on a.cuenta_id = p.cuenta_id and a.practica_id = p.id
  where p.cuenta_id = v_cuenta and p.id = p_id group by p.notas;
  v_actual := public.datos_editables_practica(v_notas, v_vista);

  if p_contexto ? 'resolver' then
    select * into v_anterior from public.operaciones_practica
    where cuenta_id = v_cuenta and id = (p_contexto ->> 'resolver')::uuid and practica_id = p_id;
    if not found or v_anterior.resultado ->> 'estado' is distinct from 'conflicto'
      or coalesce(p_contexto ->> 'elegir', '') not in ('local', 'servidor') then
      raise exception using errcode = '22023', message = 'La resolución no corresponde a un conflicto de esta práctica.';
    end if;
    v_raiz := (v_anterior.resultado ->> 'conflicto_id')::uuid;
    select resuelta_por into strict v_resuelta from public.operaciones_practica
      where cuenta_id = v_cuenta and id = v_raiz for update;
    v_local := v_anterior.resultado -> 'local';
    v_base := nullif(v_anterior.resultado -> 'base', 'null'::jsonb);
    if v_resuelta is not null then
      v_local := v_actual;
    elsif v_practica.revision = v_anterior.revision then
      v_eleccion := p_contexto ->> 'elegir';
    end if;
  else
    v_local := public.datos_editables_practica(coalesce(p_contexto ->> 'notas', v_practica.notas), p_asistencias);
    if p_contexto is null then
      -- Old queued edits did not carry notes, reasons or a base snapshot.
      for v_campo, v_valor in select key, value from jsonb_each(v_local - 'notas') loop
        if v_valor -> 'presente' = v_actual -> v_campo -> 'presente' then
          v_local := jsonb_set(v_local, array[v_campo], v_actual -> v_campo);
        end if;
      end loop;
    end if;
    if p_contexto -> 'base' is not null and p_contexto -> 'base' <> 'null'::jsonb then
      v_base := public.datos_editables_practica(p_contexto -> 'base' ->> 'notas', p_contexto -> 'base' -> 'asistencias');
    elsif v_alta or p_revision = v_practica.revision then
      v_base := v_actual;
    end if;
  end if;

  if exists ((select jsonb_object_keys(v_local)) except (select jsonb_object_keys(v_actual))) or
     exists ((select jsonb_object_keys(v_actual)) except (select jsonb_object_keys(v_local))) or
     (v_base is not null and (exists ((select jsonb_object_keys(v_base)) except (select jsonb_object_keys(v_actual))) or
      exists ((select jsonb_object_keys(v_actual)) except (select jsonb_object_keys(v_base))))) then
    raise exception using errcode = '22023', message = 'Las asistencias no corresponden a esta práctica y plantel.';
  end if;

  v_fusion := v_actual;
  for v_campo, v_valor in select key, value from jsonb_each(v_local) order by key loop
    if v_valor = v_actual -> v_campo or v_valor = v_base -> v_campo then continue; end if;
    if v_actual -> v_campo = v_base -> v_campo then
      v_fusion := jsonb_set(v_fusion, array[v_campo], v_valor);
    else
      v_campos := array_append(v_campos, v_campo);
      if v_eleccion = 'local' then v_fusion := jsonb_set(v_fusion, array[v_campo], v_valor); end if;
    end if;
  end loop;

  if cardinality(v_campos) > 0 and v_eleccion is null then
    v_respuesta := jsonb_build_object('estado', 'conflicto', 'conflicto_id', v_raiz,
      'campos', v_campos, 'local', v_local, 'servidor', v_actual, 'base', v_base);
  else
    if v_fusion <> v_actual then
      update public.practicas set notas = v_fusion ->> 'notas', revision = revision + case when v_alta then 0 else 1 end
      where cuenta_id = v_cuenta and id = p_id returning * into v_practica;
      update public.asistencias_practica a
        set presente = (v_fusion -> a.jugador_id::text ->> 'presente')::boolean,
            motivo = v_fusion -> a.jugador_id::text ->> 'motivo'
      where a.cuenta_id = v_cuenta and a.practica_id = p_id;
    end if;
    if v_raiz <> p_operacion_id and v_resuelta is null then
      update public.operaciones_practica set resuelta_por = p_operacion_id where cuenta_id = v_cuenta and id = v_raiz;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('jugador_id', a.jugador_id, 'presente', a.presente, 'motivo', a.motivo)
      order by a.jugador_id), '[]') into v_vista
    from public.asistencias_practica a where a.cuenta_id = v_cuenta and a.practica_id = p_id;
    v_respuesta := jsonb_build_object('estado', 'aplicada', 'practica', jsonb_build_object('id', p_id,
      'fecha', v_practica.fecha, 'hora', v_practica.hora, 'lugar', v_practica.lugar, 'duracion', v_practica.duracion,
      'revision', v_practica.revision, 'notas', v_practica.notas, 'asistencias', v_vista));
  end if;

  v_respuesta := v_respuesta || jsonb_build_object('id', p_id, 'operacion_id', p_operacion_id, 'revision', v_practica.revision);
  update public.operaciones_practica set revision = v_practica.revision, resultado = v_respuesta
  where cuenta_id = v_cuenta and id = p_operacion_id;
  return v_respuesta;
end;
$$;
revoke execute on function public.sincronizar_version_practica(uuid, uuid, uuid, integer, date, time, text, integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.sincronizar_version_practica(uuid, uuid, uuid, integer, date, time, text, integer, jsonb, jsonb) to authenticated;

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
