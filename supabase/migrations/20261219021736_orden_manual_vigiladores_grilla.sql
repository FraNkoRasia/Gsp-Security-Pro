create table if not exists public.orden_vigiladores_grilla (
  id_objetivo uuid not null references public.objetivos(id) on delete cascade,
  id_empresa uuid not null references public.empresas(id) on delete cascade,
  id_vigilador uuid not null references public.vigiladores(id) on delete cascade,
  posicion integer not null check (posicion >= 0),
  actualizado_en timestamptz not null default now(),
  primary key (id_objetivo, id_vigilador)
);
create index if not exists idx_orden_vigiladores_grilla_objetivo_posicion
  on public.orden_vigiladores_grilla(id_objetivo, posicion);
alter table public.orden_vigiladores_grilla enable row level security;
create policy "orden vigiladores lectura autenticada"
  on public.orden_vigiladores_grilla for select to authenticated
  using (
    private.current_role() = 'super_administrador'
    or (private.is_company_admin() and id_empresa = private.current_company_id())
    or exists (
      select 1 from public.objetivos o
      where o.id = id_objetivo and o.id_empresa = id_empresa
        and (
          o.id_supervisor = auth.uid()
          or o.id_encargado_empresa = auth.uid()
          or exists (
            select 1 from public.vigiladores v
            join public.asignaciones a on a.id_vigilador = v.id
            where v.id_usuario = auth.uid()
              and a.id_objetivo = o.id and a.activa = true
          )
        )
    )
  );
create policy "orden vigiladores admin inserta"
  on public.orden_vigiladores_grilla for insert to authenticated
  with check (
    (private.current_role() = 'super_administrador'
      or (private.is_company_admin() and id_empresa = private.current_company_id()))
    and exists (select 1 from public.objetivos o where o.id = id_objetivo and o.id_empresa = id_empresa)
    and exists (select 1 from public.vigiladores v where v.id = id_vigilador and v.id_empresa = id_empresa)
  );
create policy "orden vigiladores admin actualiza"
  on public.orden_vigiladores_grilla for update to authenticated
  using (
    private.current_role() = 'super_administrador'
    or (private.is_company_admin() and id_empresa = private.current_company_id())
  )
  with check (
    (private.current_role() = 'super_administrador'
      or (private.is_company_admin() and id_empresa = private.current_company_id()))
    and exists (select 1 from public.objetivos o where o.id = id_objetivo and o.id_empresa = id_empresa)
    and exists (select 1 from public.vigiladores v where v.id = id_vigilador and v.id_empresa = id_empresa)
  );