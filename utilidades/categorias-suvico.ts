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
  if (['vigilador general', 'vigilante general', 'vigilador'].includes(valor)) return 'vigilador'
  return valor
}

export const buscarValoresCategoria = <T,>(categorias: Record<string, T> | undefined, categoria: string): T | undefined => {
  if (!categorias) return undefined
  const clave = normalizarCategoriaSalarial(categoria)
  return Object.entries(categorias).find(([nombre]) => normalizarCategoriaSalarial(nombre) === clave)?.[1]
}
