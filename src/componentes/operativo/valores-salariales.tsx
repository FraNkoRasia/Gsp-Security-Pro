import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, Settings2, Save, ChevronLeft, ChevronRight } from 'lucide-react'
import { Tarjeta, TarjetaContenido } from '@/componentes/ui/tarjeta'
import { useAutenticacion } from '@/contextos/contexto-autenticacion'
import { supabase } from '@/servicios/supabase'
import { CATEGORIAS_SUVICO, buscarValoresCategoria, normalizarCategoriaSalarial } from '@/utilidades/categorias-suvico'

export type ConfiguracionSalarial = {
  basico: number
  presentismo: number
  viaticos: number
  noRemunerativo: number
  divisorHora: number
  porcentajeNocturno: number
  recargoFeriado: number
  recargoHorasExtras: number
  descuentoJubilacion: number
  descuentoLey19032: number
  descuentoObraSocial: number
  descuentoSindicato: number
  descuentoObraSocialNoRemunerativo: number
  descuentoSindicatoViaticos: number
  redondeo: number
}

export const CONFIG_INICIAL: ConfiguracionSalarial = {
  basico: 1053200,
  presentismo: 180000,
  viaticos: 534000,
  noRemunerativo: 60000,
  divisorHora: 200,
  porcentajeNocturno: 0.1,
  recargoFeriado: 100,
  recargoHorasExtras: 50,
  descuentoJubilacion: 11,
  descuentoLey19032: 3,
  descuentoObraSocial: 3,
  descuentoSindicato: 3,
  descuentoObraSocialNoRemunerativo: 3,
  descuentoSindicatoViaticos: 3,
  redondeo: 0.45,
}
const CONFIG_VACIA = Object.fromEntries(Object.keys(CONFIG_INICIAL).map(campo => [campo, 0])) as ConfiguracionSalarial
const fechaLocal = (fecha: Date) => `${fecha.getFullYear()}-${String(fecha.getMonth()+1).padStart(2,'0')}`

export const ValoresSalariales: React.FC = () => {
 const { usuario } = useAutenticacion()
 const [mes,setMes]=useState(()=>fechaLocal(new Date()))
 const [calendarioAbierto,setCalendarioAbierto]=useState(false)
 const calendarioRef=useRef<HTMLDivElement>(null)
 const vistaRef=useRef<HTMLDivElement>(null)
 const botonCalendarioRef=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
  if(!calendarioAbierto)return
  const cerrarFuera=(evento:PointerEvent)=>{if(!calendarioRef.current?.contains(evento.target as Node)&&!(evento.target as HTMLElement).closest?.('[data-calendar-popup]'))setCalendarioAbierto(false)}
  const cerrarEscape=(evento:KeyboardEvent)=>{if(evento.key==='Escape')setCalendarioAbierto(false)}
  document.addEventListener('pointerdown',cerrarFuera);document.addEventListener('keydown',cerrarEscape)
  return()=>{document.removeEventListener('pointerdown',cerrarFuera);document.removeEventListener('keydown',cerrarEscape)}
 },[calendarioAbierto])
 const [anioCalendario,setAnioCalendario]=useState(()=>Number(fechaLocal(new Date()).slice(0,4)))
 const [config,setConfig]=useState<ConfiguracionSalarial>(CONFIG_VACIA)
 const [categoria,setCategoria]=useState<string>(CATEGORIAS_SUVICO[0])
 const [configsPorCategoria,setConfigsPorCategoria]=useState<Record<string,ConfiguracionSalarial>>({})
 const [cargando,setCargando]=useState(true)
 const [existe,setExiste]=useState(false)
 const [copiando,setCopiando]=useState(false)
 const [pendiente,setPendiente]=useState(false)
 const [confirmar,setConfirmar]=useState(false)
 const [guardando,setGuardando]=useState(false)

 useEffect(()=>{let cancelado=false;const cargar=async()=>{
  setCargando(true)
  setExiste(false)
  setConfig(CONFIG_VACIA)
  setConfigsPorCategoria({})
  setPendiente(false)
  if(!usuario?.id_empresa||!supabase){setCargando(false);return}
  try{
   const {data,error}=await supabase.from('configuraciones_salariales_mensuales').select('valores').eq('id_empresa',usuario.id_empresa).eq('mes',`${mes}-01`).maybeSingle()
   if(error)throw error
   if(cancelado)return
   if(data?.valores){const guardados=data.valores as Partial<ConfiguracionSalarial> & {_confirmado?:boolean;categorias?:Record<string,ConfiguracionSalarial>};const porCategoria=guardados.categorias&&typeof guardados.categorias==='object'?guardados.categorias:{};setConfigsPorCategoria(porCategoria);const valoresGuardados=Object.keys(porCategoria).length?buscarValoresCategoria(porCategoria,categoria):(normalizarCategoriaSalarial(categoria)==='vigiladores en general'?guardados:undefined);const valores={...CONFIG_VACIA,...(valoresGuardados||{})};if(valores.porcentajeNocturno===20)valores.porcentajeNocturno=.1;const camposRequeridos=Object.keys(CONFIG_INICIAL) as (keyof ConfiguracionSalarial)[];const configuracionCompleta=!!valoresGuardados&&camposRequeridos.every(campo=>typeof valoresGuardados[campo]==='number'&&Number.isFinite(valoresGuardados[campo]));setConfig(valores);setExiste(configuracionCompleta&&guardados._confirmado!==false)}
   else{setConfig(CONFIG_VACIA);setConfigsPorCategoria({});setExiste(false)}
   setPendiente(false)
  }catch(error){console.error('Error cargando valores salariales',error);if(!cancelado){setConfig(CONFIG_VACIA);setExiste(false);setPendiente(false);window.alert('No se pudieron cargar los valores salariales.')}}
  finally{if(!cancelado)setCargando(false)}
 };void cargar();return()=>{cancelado=true}},[mes,usuario?.id_empresa,categoria])

 const copiarUltimosValores=async()=>{
  if(!usuario?.id_empresa||!supabase)return
  setCopiando(true)
  try{
   const {data,error}=await supabase.from('configuraciones_salariales_mensuales').select('mes,valores').eq('id_empresa',usuario.id_empresa).lt('mes',`${mes}-01`).order('mes',{ascending:false}).limit(24)
   if(error)throw error
   const campos=Object.keys(CONFIG_INICIAL) as (keyof ConfiguracionSalarial)[]
   const anterior=(data||[]).find(fila=>{const valores=fila.valores as Partial<ConfiguracionSalarial> & {_confirmado?:boolean;categorias?:Record<string,ConfiguracionSalarial>};const elegidos=valores.categorias?buscarValoresCategoria(valores.categorias,categoria):(normalizarCategoriaSalarial(categoria)==='vigiladores en general'?valores:undefined);return valores?._confirmado!==false&&!!elegidos&&campos.every(campo=>typeof elegidos[campo]==='number'&&Number.isFinite(elegidos[campo]))})
   if(!anterior){window.alert('No hay un período anterior confirmado del que se puedan copiar valores. Podés cargar los importes manualmente.');return}
   const guardados=anterior.valores as Partial<ConfiguracionSalarial> & {categorias?:Record<string,ConfiguracionSalarial>}
   const elegidos=guardados.categorias?buscarValoresCategoria(guardados.categorias,categoria):guardados
   if(!elegidos){window.alert('El período anterior no tiene valores configurados para esta categoría. Podés cargar los importes manualmente.');return}
   const valores={...CONFIG_VACIA,...elegidos}
   if(valores.porcentajeNocturno===20)valores.porcentajeNocturno=.1
   setConfig(valores);setExiste(false);setPendiente(true)
  }catch(error){console.error('Error copiando valores salariales anteriores',error);window.alert('No se pudieron copiar los valores del período anterior.')}
  finally{setCopiando(false)}
 }
 const actualizar=(campo:keyof ConfiguracionSalarial,valor:string)=>{const siguiente={...config,[campo]:Math.max(0,Number(valor)||0)};setConfig(siguiente);setConfigsPorCategoria(actual=>({...actual,[categoria]:siguiente}));setPendiente(true)}
 const guardar=async()=>{
  if(config.basico<=0){window.alert('Ingresá un sueldo básico mayor que cero para esta categoría antes de publicar.');return}
  if(!usuario?.id||!usuario.id_empresa||!supabase){window.alert('No se pudo identificar la empresa.');return}
  setGuardando(true)
  try{
   const confirmadoEn=new Date().toISOString()
   const categoriasConfirmadas={...configsPorCategoria,[categoria]:config}
    const valoresConfirmados={categorias:categoriasConfirmadas,_confirmado:true,_confirmado_por:usuario.id,_confirmado_en:confirmadoEn}
   const {error}=await supabase.from('configuraciones_salariales_mensuales').upsert({id_usuario:usuario.id,id_empresa:usuario.id_empresa,mes:`${mes}-01`,valores:valoresConfirmados,actualizado_por:usuario.id,actualizado_en:confirmadoEn},{onConflict:'id_empresa,mes'})
   if(error)throw error
   setConfigsPorCategoria(categoriasConfirmadas);setConfig(config);setExiste(true);setPendiente(false);setConfirmar(false)
  }catch(error){console.error('Error guardando valores salariales',error);window.alert('No se pudieron guardar los valores salariales.')}
  finally{setGuardando(false)}
 }
 const nombreMes=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric'}).format(new Date(Number(mes.slice(0,4)),Number(mes.slice(5,7))-1,1))
 const mesesCalendario=Array.from({length:12},(_,indice)=>{const valor=anioCalendario+'-'+String(indice+1).padStart(2,'0');return {valor,nombre:new Intl.DateTimeFormat('es-AR',{month:'long'}).format(new Date(anioCalendario,indice,1))}})
 return <div ref={vistaRef} className="space-y-5">
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
   <div><div className="flex items-center gap-2"><Settings2 className="h-5 w-5 text-blue-500"/><h2 className="text-xl font-black text-slate-900 dark:text-white">Valores salariales y parámetros</h2></div><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Configurá manualmente los importes de cada categoría SUVICO para este mes.</p></div>
   <div ref={calendarioRef} className="relative w-full sm:w-64">
    <button ref={botonCalendarioRef} type="button" aria-expanded={calendarioAbierto} aria-haspopup="dialog" onClick={()=>{setAnioCalendario(Number(mes.slice(0,4)));setCalendarioAbierto(abierto=>!abierto)}} className="flex h-11 w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-3 text-left text-sm font-semibold capitalize text-slate-900 shadow-sm outline-none transition hover:border-blue-400 hover:bg-slate-50 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800">
     <span className="flex min-w-0 items-center gap-2"><CalendarDays className="h-4 w-4 shrink-0 text-blue-500"/><span className="truncate">{nombreMes}</span></span><ChevronRight className={"h-4 w-4 shrink-0 text-slate-400 transition-transform "+(calendarioAbierto?"rotate-90":"rotate-0")}/>
    </button>
    {calendarioAbierto&&createPortal(<div data-calendar-popup role="dialog" aria-label="Seleccionar mes" style={{position:"fixed",left:(()=>{const vista=vistaRef.current?.getBoundingClientRect();const boton=botonCalendarioRef.current?.getBoundingClientRect();const ancho=Math.min(320,Math.max(280,(vista?.width||window.innerWidth)-32));const minimo=(vista?.left??0)+16;const maximo=Math.max(minimo,(vista?.right??window.innerWidth)-ancho-16);return Math.max(minimo,Math.min(boton?.left??minimo,maximo))})(),top:(()=>{const r=botonCalendarioRef.current?.getBoundingClientRect();const h=300;const minimo=120;const maximo=Math.max(minimo,window.innerHeight-h-12);const propuesto=r&&window.innerHeight-r.bottom>=h+12?r.bottom+8:(r?r.top-h-8:minimo);return Math.max(minimo,Math.min(maximo,propuesto))})(),zIndex:9999,maxHeight:"calc(100dvh - 144px)",overflowY:"auto",width:"min(320px, calc(100vw - 32px))"}} className={"rounded-2xl w-full min-w-[280px] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl shadow-slate-900/15 dark:border-slate-700 dark:bg-[#111827]"}>
     <div className="mb-4 flex items-center justify-between"><button type="button" aria-label="Año anterior" onClick={()=>setAnioCalendario(anio=>anio-1)} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"><ChevronLeft className="h-4 w-4"/></button><span className="text-base font-black tabular-nums text-slate-900 dark:text-white">{anioCalendario}</span><button type="button" aria-label="Año siguiente" onClick={()=>setAnioCalendario(anio=>anio+1)} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"><ChevronRight className="h-4 w-4"/></button></div>
     <div className="grid grid-cols-3 gap-2">{mesesCalendario.map(opcion=><button key={opcion.valor} type="button" onClick={()=>{setMes(opcion.valor);setCalendarioAbierto(false)}} className={"min-h-10 rounded-xl px-2 text-xs font-bold capitalize transition "+(mes===opcion.valor?"bg-blue-600 text-white shadow-md shadow-blue-600/20":"text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-300")}>{opcion.nombre}</button>)}</div>
     <button type="button" onClick={()=>{const actual=fechaLocal(new Date());setMes(actual);setAnioCalendario(Number(actual.slice(0,4)));setCalendarioAbierto(false)}} className="mt-3 w-full rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Ir al mes actual</button>
    </div>,document.body)}
   </div>
  </div>
  <Tarjeta><TarjetaContenido className="space-y-3 p-4 sm:p-5">
   <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-900 dark:text-white">Parámetros de {nombreMes}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${existe?'bg-emerald-100 text-emerald-700':'bg-amber-100 text-amber-700'}`}>{existe?'Confirmado y publicado':pendiente?'Borrador sin confirmar':'Pendiente de configuración'}</span></div>
   {cargando?<p className="py-6 text-center text-sm text-slate-500">Cargando valores salariales...</p>:<>
    {!existe&&<div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-bold text-amber-900 dark:text-amber-200">Este período todavía no está confirmado.</p><p className="mt-1 text-xs text-amber-800 dark:text-amber-300">Los importes que edites acá no estarán disponibles para los vigiladores hasta que confirmes y publiques el período.</p></div><button type="button" onClick={copiarUltimosValores} disabled={copiando||guardando} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-400 bg-white px-3 py-2 text-xs font-bold text-amber-900 disabled:opacity-50 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200"><Save className="h-4 w-4"/>{copiando?'Copiando...':'Copiar último mes confirmado'}</button></div>}
    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/20"><label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Categoría salarial<select value={categoria} onChange={e=>{const siguiente=e.target.value;const mapaActualizado={...configsPorCategoria,[categoria]:config};setConfigsPorCategoria(mapaActualizado);const esConfigAntigua=Object.keys(configsPorCategoria).length===0&&existe;const guardado=buscarValoresCategoria(mapaActualizado,siguiente);setCategoria(siguiente);setConfig(guardado?{...CONFIG_VACIA,...guardado}:CONFIG_VACIA);const campos=Object.keys(CONFIG_INICIAL) as (keyof ConfiguracionSalarial)[];setExiste(!!guardado&&campos.every(campo=>typeof guardado[campo]==='number'&&Number.isFinite(guardado[campo])));}} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0A0F1A] dark:text-white">{CATEGORIAS_SUVICO.map(opcion=><option key={opcion} value={opcion}>{opcion}</option>)}</select></label><p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Los valores se guardan por separado para cada categoría y período. Las categorías sin configurar no tendrán estimación salarial publicada.</p></div>
    <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
     {([
      ['basico','Sueldo básico'],['presentismo','Presentismo'],['viaticos','Viáticos'],['noRemunerativo','Suma no remunerativa'],
      ['divisorHora','Divisor para valor hora'],['porcentajeNocturno','Plus nocturno (% del sueldo básico por hora)'],
      ['recargoFeriado','Recargo feriado (%)'],['recargoHorasExtras','Recargo horas extras (%)'],
      ['descuentoJubilacion','Jubilación (%)'],['descuentoLey19032','Ley 19.032 (%)'],['descuentoObraSocial','Obra social remunerativa (%)'],
      ['descuentoSindicato','Sindicato remunerativo (%)'],['descuentoSindicatoViaticos','Sindicato sobre viáticos (%)'],
      ['descuentoObraSocialNoRemunerativo','Obra social no remunerativa (%)'],['redondeo','Redondeo del recibo ($)'],
     ] as [keyof ConfiguracionSalarial,string][]).map(([campo,label])=><label key={campo} className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300"><span>{label}</span><input type="number" min="0" step="any" value={config[campo]} onChange={e=>actualizar(campo,e.target.value)} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0A0F1A] dark:text-white"/></label>)}
    </div>
    <div className="flex flex-col gap-2 border-t border-slate-200 pt-3 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-slate-500 dark:text-slate-400">{pendiente?'Tenés cambios sin confirmar.':existe?'Los valores de este período están confirmados.':'Completá o copiá los importes y confirmalos para publicarlos.'}</p><button type="button" onClick={()=>setConfirmar(true)} disabled={(!pendiente && existe)||guardando} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><Save className="h-4 w-4"/>Confirmar y publicar</button></div>
    <p className="text-xs leading-5 text-amber-700 dark:text-amber-300">Los valores se comparten con todos los vigiladores. Cada período conserva su configuración. La antigüedad se calcula automáticamente desde la fecha de ingreso de la ficha técnica y no requiere configuración manual.</p>
   </>}
  </TarjetaContenido></Tarjeta>
  {confirmar&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!guardando)setConfirmar(false)}}><div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#111827]"><h3 className="text-lg font-bold text-slate-900 dark:text-white">Confirmar valores salariales</h3><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">¿Confirmar y publicar los valores de <strong className="capitalize">{nombreMes}</strong> para la categoría <strong>{categoria}</strong>?</p><div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={()=>setConfirmar(false)} disabled={guardando} className="min-h-11 rounded-xl border px-4 py-2 text-sm">Cancelar</button><button type="button" onClick={guardar} disabled={guardando} className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white">{guardando?'Guardando...':'Confirmar y guardar'}</button></div></div></div>}
 </div>
}
