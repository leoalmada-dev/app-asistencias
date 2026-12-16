create table public.equipos (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references auth.users (id) on delete cascade,
  nombre text not null,
  modalidad integer not null check (modalidad in (7, 11)),
  unique (cuenta_id, id)
);

create table public.jugadores (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null,
  equipo_id uuid not null,
  nombre text not null,
  foreign key (cuenta_id, equipo_id) references public.equipos (cuenta_id, id) on delete cascade
);

create index jugadores_por_plantel on public.jugadores (cuenta_id, equipo_id);

alter table public.equipos enable row level security;
alter table public.jugadores enable row level security;

revoke all on public.equipos, public.jugadores from public, anon, authenticated;
grant select on public.equipos, public.jugadores to authenticated;
grant select, insert, update on public.equipos, public.jugadores to service_role;

create policy leer_equipos_propios on public.equipos for select to authenticated
  using (cuenta_id = (select auth.uid()));

create policy leer_jugadores_propios on public.jugadores for select to authenticated
  using (cuenta_id = (select auth.uid()));

create function public.mis_planteles() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object('cuenta_id', auth.uid(), 'equipos', coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id, 'nombre', e.nombre, 'modalidad', e.modalidad,
      'jugadores', coalesce((
        select jsonb_agg(jsonb_build_object('id', j.id, 'nombre', j.nombre) order by j.nombre, j.id)
        from public.jugadores j where j.cuenta_id = e.cuenta_id and j.equipo_id = e.id
      ), '[]'::jsonb)
    ) order by e.nombre, e.id
  ), '[]'::jsonb))
  from public.equipos e;
$$;

revoke execute on function public.mis_planteles() from public, anon, authenticated;
grant execute on function public.mis_planteles() to authenticated;
