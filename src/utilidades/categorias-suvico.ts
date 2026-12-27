export const CATEGORIAS_SUVICO = [
  'Vigilador General',
  'Vigilador Bombero y/o primeros auxilios',
  'Custodio de Primera',
  'Custodio Brigada',
  'Encargado de Turno',
  'Personal de Monitoreo',
  'Acude alarma',
  'Supervisor de alarma',
  'Administrativo',
  'Investigador',
  'Supervisor General',
] as const

export const normalizarCategoriaSalarial = (categoria: string | null | undefined): string => {
  const valor = (categoria || '').trim().toLocaleLowerCase('es-AR')
  if (['vigiladores en general', 'vigilador general', 'vigilante general', 'vigiladores', 'vigilador'].includes(valor)) return 'vigilador general'
  if (['vigilador bombero', 'vigilador bombero y/o primeros auxilios'].includes(valor)) return 'vigilador bombero y/o primeros auxilios'
  if (valor === 'supervisor alarma' || valor === 'supervisión de alarma') return 'supervisor de alarma'
  if (valor === 'encargado de turno') return 'encargado de turno'
  return valor
}

export const buscarValoresCategoria = <T,>(categorias: Record<string, T> | undefined, categoria: string): T | undefined => {
  if (!categorias) return undefined
  const clave = normalizarCategoriaSalarial(categoria)
  return Object.entries(categorias).find(([nombre]) => normalizarCategoriaSalarial(nombre) === clave)?.[1]
}
