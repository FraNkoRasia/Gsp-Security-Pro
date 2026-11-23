-- Permitir que el vigilador lea únicamente los perfiles del supervisor
-- y encargado asociados a sus objetivos con asignación vigente.
-- No amplía el acceso a perfiles de otros objetivos ni de otras empresas.

DROP POLICY IF EXISTS "perfiles lectura segun alcance" ON public.perfiles;

CREATE POLICY "perfiles lectura segun alcance"
ON public.perfiles
FOR SELECT
TO authenticated
USING (
  id = (SELECT auth.uid())
  OR private.current_role() = 'super_administrador'
  OR (
    private.current_role() = 'administrador'
    AND id_empresa = (SELECT private.current_company_id())
  )
  OR (
    private.current_role() = 'vigilador'
    AND EXISTS (
      SELECT 1
      FROM public.objetivos o
      WHERE o.id IN (
        SELECT private.objetivos_asignados_vigilador_actual()
      )
      AND (
        o.id_supervisor = perfiles.id
        OR o.id_encargado_empresa = perfiles.id
      )
    )
  )
);
