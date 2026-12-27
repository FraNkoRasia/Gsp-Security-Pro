import React, { useEffect, useMemo, useState } from 'react'
import { Calculator, CalendarDays, Moon, Sun } from 'lucide-react'
import { Tarjeta, TarjetaContenido } from '@/componentes/ui/tarjeta'
import { useOperativo } from '@/contextos/contexto-operativo'
import { useAutenticacion } from '@/contextos/contexto-autenticacion'
import { supabase } from '@/servicios/supabase'
import { CONFIG_INICIAL, type ConfiguracionSalarial } from '@/componentes/operativo/valores-salariales'
import { eliminarTurnosDuplicados, obtenerIntervaloTurno } from '@/utilidades/calculo-horas-mes'
import { buscarValoresCategoria, normalizarCategoriaSalarial } from '@/utilidades/categorias-suvico'

const formatoPesos = (valor: number) => valor.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const redondearImporte = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100
const formatoHoras = (valor: number) => {
  const minutos = Math.round(valor * 60)
  return `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, '0')} min`
}
const HORAS_BASE_MENSUAL = 200

// Escala de antigüedad publicada en la tabla de S.U.V.I.C.O. adjuntada.
const porcentajePorAntiguedad = (anios: number): number => {
  if (anios <= 0) return 0
  if (anios <= 5) return anios * 2
  if (anios <= 10) return 10 + (anios - 5) * 1.5
  if (anios <= 15) return 17.5 + (anios - 10)
  return 22.5 + (anios - 15)
}

// El aniversario se reconoce desde el primer día del mes de ingreso.
const calcularAniosAntiguedad = (fechaIngreso: string, mesLiquidacion: string): number => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaIngreso) || !/^\d{4}-\d{2}$/.test(mesLiquidacion)) return 0
  const [anioIngreso, mesIngreso] = fechaIngreso.slice(0, 7).split('-').map(Number)
  const [anioLiquidacion, numeroMesLiquidacion] = mesLiquidacion.split('-').map(Number)
  const diferencia = anioLiquidacion - anioIngreso
  return Math.max(0, diferencia - (numeroMesLiquidacion < mesIngreso ? 1 : 0))
}

const fechaLocal = (fecha: Date) => `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`

const fechaClave = (fecha: Date) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`

type CalculadoraSueldoProps = { vigiladorId?: string; mesInicial?: string; mostrarEncabezadoVigilador?: boolean }

export const CalculadoraSueldo: React.FC<CalculadoraSueldoProps> = ({ vigiladorId, mesInicial, mostrarEncabezadoVigilador = true }) => {
  const { turnos, vigiladores } = useOperativo()
  const { usuario } = useAutenticacion()
  const ahora = new Date()
  const idVigilador = vigiladorId || usuario?.id
  const esAdministrador = usuario?.rol === 'administrador' || usuario?.rol === 'super_administrador'
  const vigiladorLiquidacion = vigiladores.find(v => v.id === idVigilador || v.id_usuario === idVigilador)
  const nombreVigilador = vigiladorLiquidacion ? `${vigiladorLiquidacion.nombre} ${vigiladorLiquidacion.apellido}`.trim() : (idVigilador === usuario?.id ? `${usuario?.nombre || ''} ${usuario?.apellido || ''}`.trim() : 'Vigilador')
  const [mes, setMes] = useState(() => mesInicial || fechaLocal(new Date()))
  useEffect(() => { if (mesInicial) setMes(mesInicial) }, [mesInicial])
  const [config, setConfig] = useState<ConfiguracionSalarial | null>(null)
  const [fechaIngreso, setFechaIngreso] = useState('')
  const [categoriaVigilador, setCategoriaVigilador] = useState('')

  // La fecha de ingreso pertenece a la ficha técnica (fichas_vigiladores).
  // Se resuelve tanto para la calculadora propia como para la vista del administrador.
  useEffect(() => {
    let cancelado = false
    const cargarFechaIngreso = async () => {
      setFechaIngreso('')
      setCategoriaVigilador('')
      if (!idVigilador || !supabase) return
      try {
        let registro = await supabase.from('vigiladores').select('id').eq('id_usuario', idVigilador).maybeSingle()
        if (!registro.data && !registro.error) {
          registro = await supabase.from('vigiladores').select('id').eq('id', idVigilador).maybeSingle()
        }
        if (registro.error) throw registro.error
        if (!registro.data) return
        const { data, error } = await supabase.from('fichas_vigiladores')
          .select('fecha_ingreso,categoria').eq('id_vigilador', registro.data.id).maybeSingle()
        if (error) throw error
        if (!cancelado) { setFechaIngreso(data?.fecha_ingreso || ''); setCategoriaVigilador(data?.categoria || '') }
      } catch (error) {
        console.error('No se pudo cargar la fecha de ingreso para calcular antigüedad:', error)
        if (!cancelado) setFechaIngreso('')
      }
    }
    void cargarFechaIngreso()
    return () => { cancelado = true }
  }, [idVigilador])

  const aniosAntiguedad = useMemo(() => calcularAniosAntiguedad(fechaIngreso, mes), [fechaIngreso, mes])
  const porcentajeAntiguedad = useMemo(() => porcentajePorAntiguedad(aniosAntiguedad), [aniosAntiguedad])
  const [configuracionDisponible, setConfiguracionDisponible] = useState(false)
  const [cargandoConfiguracion, setCargandoConfiguracion] = useState(true)

  // La configuración salarial es compartida por empresa y período.
  // El vigilador solo consulta los valores que el administrador haya guardado.
  useEffect(() => {
    let cancelado = false
    const cargarConfiguracion = async () => {
      setCargandoConfiguracion(true)
      setConfiguracionDisponible(false)
      setConfig(null)
      if (!usuario?.id_empresa || !supabase) { setCargandoConfiguracion(false); return }
      try {
        const { data, error } = await supabase.from('configuraciones_salariales_mensuales')
          .select('valores').eq('id_empresa', usuario.id_empresa).eq('mes', `${mes}-01`).maybeSingle()
        if (error) throw error
        if (cancelado) return
        if (data?.valores) {
          const valoresGuardados = data.valores as Partial<ConfiguracionSalarial> & { _confirmado?: boolean; categorias?: Record<string, ConfiguracionSalarial> }
          const esCategoriaGeneral = normalizarCategoriaSalarial(categoriaVigilador) === 'vigilador general'
          // Los valores históricos sin desglose pertenecen exclusivamente a Vigilador General; también se reconocen los nombres anteriores equivalentes.
          // Nunca reutilizar el sueldo general para otra categoría: cada una debe tener su propia escala confirmada.
          const valoresCategoria = valoresGuardados.categorias
            ? (buscarValoresCategoria(valoresGuardados.categorias, categoriaVigilador) || (esCategoriaGeneral ? valoresGuardados : undefined))
            : (esCategoriaGeneral ? valoresGuardados : undefined)
          if (!valoresCategoria) return
          const camposRequeridos = Object.keys(CONFIG_INICIAL) as (keyof ConfiguracionSalarial)[]
          const configuracionCompleta = camposRequeridos.every(campo =>
            typeof valoresCategoria[campo] === 'number' && Number.isFinite(valoresCategoria[campo])
          )
          // Compatibilidad: los registros anteriores a la confirmación explícita
          // se consideran históricos confirmados; los borradores nuevos no se publican.
          const confirmado = valoresGuardados._confirmado !== false
          if (!configuracionCompleta || !confirmado) return

          const valores = { ...valoresCategoria } as ConfiguracionSalarial
          // Compatibilidad: la versión anterior guardaba 20% del valor hora;
          // con el divisor 200 equivale al 0,10% del sueldo básico por hora.
          if (valores.porcentajeNocturno === 20) valores.porcentajeNocturno = 0.1
          setConfig(valores)
          setConfiguracionDisponible(true)
        }
      } catch (error) {
        console.error('No se pudieron cargar los valores salariales:', error)
        if (!cancelado) window.alert('No se pudieron cargar los valores salariales. Verificá tu conexión e intentá nuevamente.')
      } finally { if (!cancelado) setCargandoConfiguracion(false) }
    }
    void cargarConfiguracion()
    return () => { cancelado = true }
  }, [mes, usuario?.id_empresa, esAdministrador, categoriaVigilador])

  const mesesDisponibles = useMemo(() => {
    const lista = new Set(turnos.filter(t => t.id_vigilador === idVigilador).map(t => t.fecha.slice(0, 7)))
    lista.add(fechaLocal(ahora))
    return Array.from(lista).sort((a, b) => b.localeCompare(a))
  }, [turnos, idVigilador, ahora])

  // Se toman todos los turnos configurados en la grilla del mes,
  // incluidos los futuros, para estimar el sueldo mensual completo.
  const turnosMes = useMemo(() => {
    const inicioMes = new Date(`${mes}-01T00:00:00`)
    return eliminarTurnosDuplicados(turnos.filter(t => {
      if (t.id_vigilador !== idVigilador || t.tipo === 'franco' || t.estado === 'reemplazado' || t.estado === 'ausente' || t.horas_totales <= 0) return false
      if (t.fecha.startsWith(mes)) return true
      // Incluye el turno anterior solo como candidato para las horas feriadas del día 1.
      const { inicio, fin } = obtenerIntervaloTurno(t)
      return inicio < inicioMes && fin > inicioMes
    }))
  }, [turnos, idVigilador, mes])

  // Lee las fechas activas compartidas por objetivo y mes desde Supabase.
  // No reconstruye feriados con el calendario del dispositivo: utiliza la
  // misma lista que administra la cabecera de la grilla.
  const [feriadosPorObjetivo, setFeriadosPorObjetivo] = useState<Record<string, Record<string, string>>>({})
  useEffect(() => {
    let cancelado = false
    const cargar = async () => {
      const idsObjetivos = [...new Set(turnosMes.map(turno => turno.id_objetivo).filter(Boolean))]
      if (!idsObjetivos.length) {
        setFeriadosPorObjetivo({})
        return
      }
      const [anioMes, numeroMes] = mes.split('-').map(Number)
      const fechaMesSiguiente = new Date(anioMes, numeroMes, 1)
      const mesSiguiente = `${fechaMesSiguiente.getFullYear()}-${String(fechaMesSiguiente.getMonth() + 1).padStart(2, '0')}`
      const mesesConsulta = [`${mes}-01`, `${mesSiguiente}-01`]
      if (!supabase) {
        setFeriadosPorObjetivo({})
        return
      }
      const { data, error } = await supabase
        .from('feriados_grilla_objetivo')
        .select('id_objetivo, mes, fechas')
        .in('id_objetivo', idsObjetivos)
        .in('mes', mesesConsulta)
      if (cancelado) return
      if (error) {
        console.error('No se pudieron cargar los feriados configurados en la grilla:', error)
        setFeriadosPorObjetivo({})
        return
      }
      const resultado: Record<string, Record<string, string>> = {}
      for (const fila of data || []) {
        // Cada fila solo aporta fechas del mes que identifica su columna "mes",
        // igual que en Cómputos mensuales del administrador.
        const mesDeLaFila = String(fila.mes).slice(0, 7)
        if (mesDeLaFila !== mes && mesDeLaFila !== mesSiguiente) continue
        resultado[fila.id_objetivo] ||= {}
        for (const fecha of fila.fechas || []) {
          const fechaClave = String(fecha).trim().slice(0, 10)
          if (/^\d{4}-\d{2}-\d{2}$/.test(fechaClave) &&
            fechaClave.startsWith(`${mesDeLaFila}-`)) {
            resultado[fila.id_objetivo][fechaClave] = 'Feriado marcado por administrador'
          }
        }
      }
      setFeriadosPorObjetivo(resultado)
    }
    const recargar = () => { void cargar() }
    void cargar()
    window.addEventListener('gsp-feriados-grilla-actualizados', recargar)
    window.addEventListener('focus', recargar)
    document.addEventListener('visibilitychange', recargar)
    return () => {
      cancelado = true
      window.removeEventListener('gsp-feriados-grilla-actualizados', recargar)
      window.removeEventListener('focus', recargar)
      document.removeEventListener('visibilitychange', recargar)
    }
  }, [turnosMes, mes])

  const horas = useMemo(() => {
    const total = { diurnas: 0, nocturnas: 0, feriadoDiurno: 0, feriadoNocturno: 0, totales: 0, extrasDiurnas: 0, extrasNocturnas: 0, extras: 0 }
    let minutosAcumulados = 0
    const turnosOrdenados = [...turnosMes].sort((a, b) =>
      obtenerIntervaloTurno(a).inicio.getTime() - obtenerIntervaloTurno(b).inicio.getTime()
    )
    for (const turno of turnosOrdenados) {
      const feriados = feriadosPorObjetivo[turno.id_objetivo] || {}
      const { inicio, fin } = obtenerIntervaloTurno(turno)
      for (let cursor = inicio.getTime(); cursor < fin.getTime(); cursor += 60000) {
        const fecha = new Date(cursor)
        const esNocturna = fecha.getHours() >= 21 || fecha.getHours() < 6
        const fechaDelMinuto = fechaClave(fecha)
        const esFeriado = Object.prototype.hasOwnProperty.call(feriados, fechaDelMinuto)
        const minutoEnMesSeleccionado = fechaLocal(fecha) === mes
        const turnoComienzaEnMes = turno.fecha.startsWith(mes)
        const minutoDeMesAnteriorEnDiaUno = minutoEnMesSeleccionado && !turnoComienzaEnMes && fecha.getDate() === 1
        // Las horas trabajadas, nocturnas y extras permanecen en el mes de inicio.
        // Del mes anterior solo se incorpora la clasificación de feriado del día 1.
        if (!turnoComienzaEnMes && !minutoDeMesAnteriorEnDiaUno) continue
        const esExtra = turnoComienzaEnMes && minutosAcumulados >= HORAS_BASE_MENSUAL * 60
        if (turnoComienzaEnMes) {
          minutosAcumulados++
          total.totales += 1 / 60
          if (esNocturna) {
            total.nocturnas += 1 / 60
            if (esExtra) total.extrasNocturnas += 1 / 60
          } else {
            total.diurnas += 1 / 60
            if (esExtra) total.extrasDiurnas += 1 / 60
          }
        }
        const feriadoImputableEnEsteMes = esFeriado && (
          minutoEnMesSeleccionado
        )
        if (feriadoImputableEnEsteMes && esNocturna) total.feriadoNocturno += 1 / 60
        if (feriadoImputableEnEsteMes && !esNocturna) total.feriadoDiurno += 1 / 60
      }
    }
    total.extras = total.extrasDiurnas + total.extrasNocturnas
    return total
  }, [turnosMes, feriadosPorObjetivo])

  // Las horas extras empiezan exactamente después de completar las primeras 200 hs.

  const horasFeriado = horas.feriadoDiurno + horas.feriadoNocturno

  const liquidacion = useMemo(() => {
    if (!config) return null
    const antiguedad = redondearImporte(config.basico * porcentajeAntiguedad / 100)
    const basicoConAntiguedad = config.basico + antiguedad
    const valorHora = config.divisorHora > 0 ? config.basico / config.divisorHora : 0
    // El porcentaje nocturno se expresa como porcentaje del sueldo básico por cada hora:
    // 0.1 equivale a 0.1% del básico (no al 10% del valor hora).
    const porcentajeNocturno = config.porcentajeNocturno / 100
    // El adicional nocturno corresponde a todas las horas nocturnas trabajadas,
    // incluidas las que coinciden con un feriado. El feriado se paga aparte.
    const adicionalNocturno = basicoConAntiguedad * porcentajeNocturno * horas.nocturnas
    // El recargo extra nocturno del 50% se conserva como concepto separado.
    const recargoNocturnoExtras = basicoConAntiguedad * porcentajeNocturno * horas.extrasNocturnas * (config.recargoHorasExtras / 100)
    const adicionalFeriadoDiurno = horas.feriadoDiurno * valorHora * (config.recargoFeriado / 100)
    // El adicional nocturno ya está contemplado sobre todas las horas nocturnas;
    // En las horas nocturnas feriadas se liquida también el adicional nocturno
    // dentro del concepto Feriados, además del adicional nocturno general.
    const adicionalFeriadoNocturno = horas.feriadoNocturno * (valorHora * (config.recargoFeriado / 100) + basicoConAntiguedad * porcentajeNocturno)
    const adicionalFeriado = adicionalFeriadoDiurno + adicionalFeriadoNocturno
    // Todas las horas extra se agrupan en un solo concepto, sin distinguir diurnas y nocturnas.
    const adicionalHorasExtras =
      (horas.extrasDiurnas + horas.extrasNocturnas) * valorHora * (1 + config.recargoHorasExtras / 100)
    const remunerativo = config.basico + antiguedad + config.presentismo + adicionalNocturno + recargoNocturnoExtras + adicionalFeriado + adicionalHorasExtras

    // Cada concepto se redondea individualmente, como en el recibo oficial.
    const descuentoJubilacion = redondearImporte(remunerativo * config.descuentoJubilacion / 100)
    const descuentoLey19032 = redondearImporte(remunerativo * config.descuentoLey19032 / 100)
    const descuentoObraSocial = redondearImporte(remunerativo * config.descuentoObraSocial / 100)
    const descuentoSindicato = redondearImporte(remunerativo * config.descuentoSindicato / 100)
    const descuentoRem = descuentoJubilacion + descuentoLey19032 + descuentoObraSocial + descuentoSindicato
    const descuentoSindicatoViaticos = redondearImporte(config.viaticos * config.descuentoSindicatoViaticos / 100)
    const descuentoNoRem = redondearImporte(config.noRemunerativo * config.descuentoObraSocialNoRemunerativo / 100)
    const totalHaberes = remunerativo + config.viaticos + config.noRemunerativo
    const totalDescuentos = descuentoRem + descuentoSindicatoViaticos + descuentoNoRem
    const netoRem = remunerativo - descuentoRem
    // El recibo aplica un único descuento del 3% sobre viáticos: sindicato s/AC.
    const netoViaticos = config.viaticos - descuentoSindicatoViaticos
    const netoNoRem = config.noRemunerativo - descuentoNoRem
    const neto = totalHaberes - totalDescuentos + config.redondeo
    return { antiguedad, adicionalNocturno, recargoNocturnoExtras, adicionalFeriado, adicionalFeriadoDiurno, adicionalFeriadoNocturno, adicionalHorasExtras, remunerativo, totalHaberes, totalDescuentos, descuentoJubilacion, descuentoLey19032, descuentoObraSocial, descuentoSindicato, descuentoRem, descuentoSindicatoViaticos, descuentoNoRem, netoRem, netoViaticos, netoNoRem, neto }
  }, [config, horas, porcentajeAntiguedad])



  const nombreMes = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 1))

  return (
    <div className="space-y-5">
      {mostrarEncabezadoVigilador && <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-blue-500" />
            <h2 className="text-xl font-black text-slate-900 dark:text-white">Calculadora de sueldo</h2>
          </div>
          {mostrarEncabezadoVigilador && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Estimación basada en tus turnos registrados en la grilla.</p>}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <CalendarDays className="h-4 w-4" />
          <select value={mes} onChange={e => setMes(e.target.value)} className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm capitalize text-slate-800 dark:border-slate-700 dark:bg-[#0A0F1A] dark:text-white">
            {mesesDisponibles.map(m => <option key={m} value={m}>{new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1))}</option>)}
          </select>
        </label>
      </div>}

      <Tarjeta className="border-emerald-500/30">
        <TarjetaContenido className="space-y-2 p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Neto estimado a cobrar · {nombreMes}</p>
          <p className="text-3xl font-black tabular-nums text-emerald-600 dark:text-emerald-400">{liquidacion ? formatoPesos(liquidacion.neto) : '—'}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Estimación orientativa, sujeta al convenio y a la liquidación de la empresa.</p>
        </TarjetaContenido>
      </Tarjeta>

      {cargandoConfiguracion ? <p className="text-sm text-slate-500">Cargando valores salariales del período...</p> : !configuracionDisponible || !config || !liquidacion ? <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">No hay valores salariales confirmados para la categoría «{categoriaVigilador || 'Sin categoría asignada'}» en este período. El administrador debe cargar y publicar los importes de esa categoría. No se utilizarán los valores de Vigiladores en general.</div> : <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Jornadas', value: String(turnosMes.length), icon: <CalendarDays className="h-4 w-4" /> },
          { label: 'Horas trabajadas', value: formatoHoras(horas.totales), icon: <CalendarDays className="h-4 w-4" /> },
          { label: 'Horas diurnas', value: formatoHoras(horas.diurnas), icon: <Sun className="h-4 w-4 text-amber-500" /> },
          { label: 'Horas nocturnas', value: formatoHoras(horas.nocturnas), icon: <Moon className="h-4 w-4 text-blue-500" /> },
          { label: 'Horas feriado', value: formatoHoras(horasFeriado), icon: <CalendarDays className="h-4 w-4 text-amber-600" /> },
          { label: 'Extras diurnas', value: formatoHoras(horas.extrasDiurnas), icon: <Sun className="h-4 w-4 text-amber-500" /> },
          { label: 'Extras nocturnas', value: formatoHoras(horas.extrasNocturnas), icon: <Moon className="h-4 w-4 text-blue-500" /> },
        ].map(item => <Tarjeta key={item.label}><TarjetaContenido className="p-3"><div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">{item.icon}{item.label}</div><p className="mt-2 text-lg font-black tabular-nums text-slate-900 dark:text-white">{item.value}</p></TarjetaContenido></Tarjeta>)}
      </div>

      <Tarjeta>
        <TarjetaContenido className="space-y-3 p-4 sm:p-5">
          <h3 className="font-bold text-slate-900 dark:text-white">Detalle de la liquidación</h3>
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/20 sm:grid-cols-2">
            <div><p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Nombre</p><p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{nombreVigilador}</p></div>
            <div><p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Categoría</p><p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{categoriaVigilador || 'Sin categoría asignada'}</p></div>
          </div>
          {[
            ['Sueldo básico', config.basico],
            [`Antigüedad (${aniosAntiguedad} ${aniosAntiguedad === 1 ? 'año' : 'años'})`, liquidacion.antiguedad],
            ['Presentismo', config.presentismo],
            [`Horas nocturnas normales · ${horas.nocturnas.toFixed(2)} hs`, liquidacion.adicionalNocturno],
            [`Horas extras al ${config.recargoHorasExtras}% · ${horas.extras.toFixed(2)} hs`, liquidacion.adicionalHorasExtras],
            [`Recargo nocturno del ${config.recargoHorasExtras}% sobre extras · ${horas.extrasNocturnas.toFixed(2)} hs`, liquidacion.recargoNocturnoExtras],
            [`Feriados · ${horasFeriado.toFixed(2)} hs`, liquidacion.adicionalFeriado],
            ['Viáticos', config.viaticos],
            ['Suma no remunerativa', config.noRemunerativo],
          ].filter(([, value]) => Number(value) > 0).map(([label, value]) => (
            <React.Fragment key={String(label)}>
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm dark:border-slate-800"><span className="text-slate-600 dark:text-slate-300">{label}</span><strong className="tabular-nums text-slate-900 dark:text-white">{formatoPesos(Number(value))}</strong></div>
              {String(label).startsWith('Feriados') && horasFeriado > 0 && (
                <div className="-mt-2 flex flex-col gap-1 border-b border-slate-100 pb-3 pl-3 text-xs dark:border-slate-800">
                  {horas.feriadoDiurno > 0 && <div className="flex items-center justify-between gap-3"><span className="text-slate-500 dark:text-slate-400">Horas feriadas diurnas</span><span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{horas.feriadoDiurno.toFixed(2)} hs</span></div>}
                  {horas.feriadoNocturno > 0 && <div className="flex items-center justify-between gap-3"><span className="text-slate-500 dark:text-slate-400">Horas feriadas nocturnas</span><span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{horas.feriadoNocturno.toFixed(2)} hs</span></div>}
                </div>
              )}
            </React.Fragment>
          ))}
          <div className="flex items-center justify-between border-t-2 border-slate-200 pt-3 text-sm font-black dark:border-slate-700">
            <span>Total haberes</span>
            <span className="tabular-nums text-slate-900 dark:text-white">{formatoPesos(liquidacion.totalHaberes)}</span>
          </div>
          <div className="space-y-2 pt-2">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Descuentos estimados</h4>
            {[
              [`Jubilación · ${config.descuentoJubilacion}%`, liquidacion.descuentoJubilacion],
              [`Ley 19.032 · ${config.descuentoLey19032}%`, liquidacion.descuentoLey19032],
              [`Obra social remunerativa · ${config.descuentoObraSocial}%`, liquidacion.descuentoObraSocial],
              [`Sindicato remunerativo · ${config.descuentoSindicato}%`, liquidacion.descuentoSindicato],
              [`Sindicato sobre viáticos · ${config.descuentoSindicatoViaticos}%`, liquidacion.descuentoSindicatoViaticos],
              [`Obra social no remunerativa · ${config.descuentoObraSocialNoRemunerativo}%`, liquidacion.descuentoNoRem],
            ].filter(([, value]) => Number(value) > 0).map(([label, value]) => <div key={String(label)} className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-500 dark:text-slate-400">{label}</span><span className="tabular-nums text-red-500">− {formatoPesos(Number(value))}</span></div>)}
          </div>
          <div className="flex items-center justify-between border-t-2 border-slate-200 pt-3 text-sm font-black dark:border-slate-700">
            <span>Total descuentos</span>
            <span className="tabular-nums text-red-500">− {formatoPesos(liquidacion.totalDescuentos)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-base font-black dark:border-slate-700"><span>Neto estimado</span><span className="tabular-nums text-emerald-600 dark:text-emerald-400">{formatoPesos(liquidacion.neto)}</span></div>
        </TarjetaContenido>
      </Tarjeta>

      </>}
    </div>
  )
}
