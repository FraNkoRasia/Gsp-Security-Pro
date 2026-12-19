create or replace function public.guardar_orden_vigiladores_grilla(
  p_id_objetivo uuid,
  p_orden jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa uuid;
  v_rol text;
  v_item record;
  v_id_vigilador_real uuid;
begin
  v_rol := private.current_role();
  if v_rol not in ('administrador', 'super_administrador') then
    raise exception 'No tenés permisos para ordenar vigiladores.';
  end if;

  select o.id_empresa into v_empresa
  from public.objetivos o
  where o.id = p_id_objetivo;

  if v_empresa is null then
    raise exception 'No se encontró el objetivo seleccionado.';
  end if;

  if v_rol <> 'super_administrador'
     and private.current_company_id() is distinct from v_empresa then
    raise exception 'No tenés permisos sobre este objetivo.';
  end if;

  if jsonb_typeof(p_orden) is distinct from 'array' then
    raise exception 'El orden recibido no es válido.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_orden) as x(id_vigilador uuid, posicion integer)
    where x.id_vigilador is null or x.posicion is null or x.posicion < 0
  ) then
    raise exception 'Hay posiciones o vigiladores inválidos.';
  end if;

  if (select count(*) from jsonb_to_recordset(p_orden) as x(id_vigilador uuid, posicion integer))
     <> (select count(distinct x.id_vigilador) from jsonb_to_recordset(p_orden) as x(id_vigilador uuid, posicion integer)) then
    raise exception 'El listado contiene vigiladores repetidos.';
  end if;

  for v_item in
    select x.id_vigilador, x.posicion
    from jsonb_to_recordset(p_orden) as x(id_vigilador uuid, posicion integer)
    order by x.posicion
  loop
    -- La grilla usa perfiles.id cuando el vigilador tiene una cuenta vinculada.
    -- La tabla asignaciones y el orden persistido usan vigiladores.id.
    select v.id into v_id_vigilador_real
    from public.vigiladores v
    where (v.id = v_item.id_vigilador or v.id_usuario = v_item.id_vigilador)
      and v.id_empresa = v_empresa
      and exists (
        select 1
        from public.asignaciones a
        where a.id_vigilador = v.id
          and a.id_objetivo = p_id_objetivo
          and a.id_empresa = v_empresa
          and a.activa = true
      )
    limit 1;

    if v_id_vigilador_real is null then
      raise exception 'El vigilador no tiene una asignación activa en este objetivo.';
    end if;

    insert into public.orden_vigiladores_grilla
      (id_objetivo, id_empresa, id_vigilador, posicion, actualizado_en)
    values
      (p_id_objetivo, v_empresa, v_id_vigilador_real, v_item.posicion, now())
    on conflict (id_objetivo, id_vigilador)
    do update set
      posicion = excluded.posicion,
      actualizado_en = now();
    
    v_id_vigilador_real := null;
  end loop;
end;
$$;

revoke all on function public.guardar_orden_vigiladores_grilla(uuid, jsonb) from public, anon;
grant execute on function public.guardar_orden_vigiladores_grilla(uuid, jsonb) to authenticated;
