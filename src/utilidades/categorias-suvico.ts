export const CATEGORIAS_SUVICO = [
  'Vigilador',
  'Vigilador Bombero',
  'Administrativo',
  'Encargado de turno',
  'Controlador de admisión y permanencia general',
  'Acude alarma',
  'Guía Técnico',
  'Instalador de elementos de seguridad electrónica',
  'Personal de Monitoreo',
  'Supervisión de Alarma',
  'Investigador',
  'Custodio de Primera',
  'Custodio Brigada',
  'Supervisor General',
] as const

export const normalizarCategoriaSalarial = (categoria: string | null | undefined): string => {
  const valor = (categoria || '').trim().toLocaleLowerCase('es-AR')
  if (['vigiladores en general', 'vigilador general', 'vigilante general', 'vigiladores', 'vigilador'].includes(valor)) return 'vigilador'
  if (['vigilador bombero y/o primeros auxilios', 'vigilador bombero'].includes(valor)) return 'vigilador bombero'
  if (['controlador de admision y permanencia gral', 'controlador de admisión y permanencia gral.'].includes(valor)) return 'controlador de admisión y permanencia general'
  if (['guia tecnico', 'guía técnico'].includes(valor)) return 'guía técnico'
  if (['inst. de elem. de seg. electron.', 'instalador de elementos de seguridad electrónica'].includes(valor)) return 'instalador de elementos de seguridad electrónica'
  if (['supervision de alarma', 'supervisor alarma'].includes(valor)) return 'supervisión de alarma'
  return valor
}

export const buscarValoresCategoria = <T,>(categorias: Record<string, T> | undefined, categoria: string): T | undefined => {
  if (!categorias) return undefined
  const clave = normalizarCategoriaSalarial(categoria)
  return Object.entries(categorias).find(([nombre]) => normalizarCategoriaSalarial(nombre) === clave)?.[1]
}
