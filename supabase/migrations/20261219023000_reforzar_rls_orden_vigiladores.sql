drop policy if exists "orden vigiladores admin inserta" on public.orden_vigiladores_grilla;
drop policy if exists "orden vigiladores admin actualiza" on public.orden_vigiladores_grilla;
create policy "orden vigiladores admin inserta"
  on public.orden_vigiladores_grilla for insert to authenticated
  with check (
    (private.current_role() = 'super_administrador'
      or (private.is_company_admin() and orden_vigiladores_grilla.id_empresa = private.current_company_id()))
    and exists (
      select 1 from public.objetivos o
      where o.id = orden_vigiladores_grilla.id_objetivo
        and o.id_empresa = orden_vigiladores_grilla.id_empresa
    )
    and exists (
      select 1 from public.vigiladores v
      where v.id = orden_vigiladores_grilla.id_vigilador
        and v.id_empresa = orden_vigiladores_grilla.id_empresa
    )
  );
create policy "orden vigiladores admin actualiza"
  on public.orden_vigiladores_grilla for update to authenticated
  using (
    private.current_role() = 'super_administrador'
    or (private.is_company_admin() and orden_vigiladores_grilla.id_empresa = private.current_company_id())
  )
  with check (
    (private.current_role() = 'super_administrador'
      or (private.is_company_admin() and orden_vigiladores_grilla.id_empresa = private.current_company_id()))
    and exists (
      select 1 from public.objetivos o
      where o.id = orden_vigiladores_grilla.id_objetivo
        and o.id_empresa = orden_vigiladores_grilla.id_empresa
    )
    and exists (
      select 1 from public.vigiladores v
      where v.id = orden_vigiladores_grilla.id_vigilador
        and v.id_empresa = orden_vigiladores_grilla.id_empresa
    )
  );