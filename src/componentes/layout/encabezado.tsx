import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Menu, X, Globe, Sun, Moon, LogOut, UserRound } from 'lucide-react'
import { ModalInstalacion } from '@/componentes/pwa/modal-instalacion'
import { obtenerEstadoDispositivo, type EstadoInstalacion } from '@/utilidades/deteccion-plataforma'
import { Insignia } from '@/componentes/ui/insignia'
import { useAutenticacion } from '@/contextos/contexto-autenticacion'
import { useTema } from '@/contextos/contexto-tema'
import { useTraduccion } from '@/i18n'

interface EventoInstalacionPWA extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

interface PropiedadesEncabezado {
  alIrAInicio?: () => void
  ubicacionActual?: 'inicio' | 'perfil'
}

export const Encabezado: React.FC<PropiedadesEncabezado> = ({ alIrAInicio }) => {
  const { usuario, estaAutenticado, cerrarSesion } = useAutenticacion()
  const { t, idioma, cambiarIdioma } = useTraduccion()
  const { temaActual, cambiarTema } = useTema()

  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false)
  const [eventoInstalacion, setEventoInstalacion] = useState<EventoInstalacionPWA | null>(() =>
    (typeof window !== 'undefined'
      ? (window as Window & { __gspInstallPrompt?: EventoInstalacionPWA }).__gspInstallPrompt ?? null
      : null)
  )
  const [modalInstalacionAbierto, setModalInstalacionAbierto] = useState(false)
  const [mensajeInstalacion, setMensajeInstalacion] = useState<string | null>(null)
  const [estadoDispositivo, setEstadoDispositivo] = useState<EstadoInstalacion>(() => obtenerEstadoDispositivo(null))

  useEffect(() => {
    const verificarInstalacion = () => {
      // El estado de instalación se refleja mediante el evento y el modal PWA.
    }

    const manejarBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      const eventoPwa = event as EventoInstalacionPWA
      ;(window as Window & { __gspInstallPrompt?: EventoInstalacionPWA }).__gspInstallPrompt = eventoPwa
      setEventoInstalacion(eventoPwa)
      setEstadoDispositivo(obtenerEstadoDispositivo(eventoPwa))
    }

    const manejarAppInstalled = () => {
      setEventoInstalacion(null)
      ;(window as Window & { __gspInstallPrompt?: EventoInstalacionPWA }).__gspInstallPrompt = undefined
      setModalInstalacionAbierto(false)
    }

    verificarInstalacion()
    setEstadoDispositivo(obtenerEstadoDispositivo(null))
    window.addEventListener('beforeinstallprompt', manejarBeforeInstallPrompt)
    window.addEventListener('gsp:pwa-install-available', () => {
      const eventoCompartido = (window as Window & { __gspInstallPrompt?: EventoInstalacionPWA }).__gspInstallPrompt
      if (eventoCompartido) {
        setEventoInstalacion(eventoCompartido)
        setEstadoDispositivo(obtenerEstadoDispositivo(eventoCompartido))
      }
    })
    window.addEventListener('appinstalled', manejarAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', manejarBeforeInstallPrompt)
      window.removeEventListener('appinstalled', manejarAppInstalled)
    }
  }, [])

  const instalarAplicacion = async () => {
    if (!eventoInstalacion) {
      setMensajeInstalacion(
        'Chrome no habilitó la instalación automática. En el menú ⋮ del navegador, buscá “Instalar aplicación” o “Agregar a pantalla principal”. Si no aparece ninguna opción, Chrome todavía no reconoce esta página como instalable.'
      )
      setModalInstalacionAbierto(true)
      return
    }

    setMensajeInstalacion(null)

    try {
      // Invocar prompt directamente desde la acción del usuario.
      await eventoInstalacion.prompt()
      const resultado = await eventoInstalacion.userChoice

      // El evento solo puede utilizarse una vez, incluso si se cancela.
      setEventoInstalacion(null)
      ;(window as Window & { __gspInstallPrompt?: EventoInstalacionPWA }).__gspInstallPrompt = undefined
      setEstadoDispositivo(obtenerEstadoDispositivo(null))

      if (resultado.outcome === 'accepted') {
      }
      setModalInstalacionAbierto(false)
    } catch (error) {
      console.error('No se pudo iniciar la instalación de GSP:', error)
      setMensajeInstalacion(
        'Chrome no pudo abrir el instalador automático. Usá el menú ⋮ del navegador y elegí “Instalar aplicación” o “Agregar a pantalla principal”.'
      )
      setModalInstalacionAbierto(true)
    }
  }

  const obtenerEtiquetaRol = (rol: string) => {
    switch (rol) {
      case 'super_administrador':
        return { texto: t.roles.superAdmin, variante: 'dorado' as const }
      case 'administrador':
        return { texto: t.roles.admin, variante: 'azul' as const }
      case 'encargado_empresa':
        return { texto: 'Encargado de Empresa', variante: 'verde' as const }
      case 'supervisor':
        return { texto: t.roles.supervisor, variante: 'morado' as const }
      case 'vigilador':
      default:
        return { texto: t.roles.vigilador, variante: 'verde' as const }
    }
  }

  return (
    <>
      <header className="w-full border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#070B12]/90 backdrop-blur-md sticky top-0 z-40 px-3 sm:px-6 py-3 select-none transition-colors">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          {/* Identidad de la Marca con Escudo Oficial */}
          <button
            type="button"
            onClick={alIrAInicio}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700/60 p-0.5 flex items-center justify-center shadow-xs group-hover:border-blue-500 transition-all">
              <img src="/Escudo.png" alt="GSP Escudo" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white font-['Outfit'] group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors">
                  GSP Security Pro
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium tracking-wide hidden xs:block">
                {t.comun.lemaApp}
              </p>
            </div>
          </button>

          {/* Menú desplegable para todos los tamaños */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setMenuMovilAbierto(true)}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-blue-500 transition-all cursor-pointer shadow-xs"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </button>
          </div>
        </div>
      </header>

      {/* Drawer / Menú Desplegable Lateral */}
      {menuMovilAbierto && createPortal(
        <div className="fixed inset-0 z-50 flex justify-end animate-fadeIn">
          {/* Backdrop oscuro */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMenuMovilAbierto(false)}
            aria-hidden="true"
          />

          {/* Panel Lateral Drawer */}
          <div className="relative w-4/5 max-w-xs bg-white dark:bg-[#0C121E] border-l border-slate-200 dark:border-slate-800 h-full p-5 shadow-2xl flex flex-col justify-between z-10 overflow-y-auto">
            <div className="space-y-5">
              {/* Encabezado del menú móvil */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700/60 p-0.5">
                    <img src="/Escudo.png" alt="GSP Logo" className="w-full h-full object-contain" />
                  </div>
                  <span className="font-black text-slate-900 dark:text-white font-['Outfit'] text-base">
                    GSP Security
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuMovilAbierto(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white"
                  aria-label="Cerrar menú"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Información del usuario si está autenticado */}
              {estaAutenticado && usuario ? (
                <div className="w-full min-w-0 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span className="w-full min-w-0 break-words font-bold leading-snug text-slate-900 dark:text-white text-sm sm:flex-1">
                      {usuario.nombre} {usuario.apellido}
                    </span>
                    <Insignia
                      variante={obtenerEtiquetaRol(usuario.rol).variante}
                      className="max-w-full whitespace-normal break-words leading-snug"
                    >
                      {obtenerEtiquetaRol(usuario.rol).texto}
                    </Insignia>
                  </div>
                  <p
                    className="block w-full min-w-0 truncate text-xs text-slate-500 dark:text-slate-400"
                    title={usuario.email}
                  >
                    {usuario.email}
                  </p>
                  <p
                    className="block w-full min-w-0 truncate text-[11px] font-semibold text-blue-600 dark:text-blue-400"
                    title={usuario.empresa_nombre || 'GSP Plataforma Global'}
                  >
                    {usuario.empresa_nombre || 'GSP Plataforma Global'}
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-xs text-blue-700 dark:text-blue-300">
                  Gestión de Seguridad Profesional
                </div>
              )}

              {estaAutenticado && usuario && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuMovilAbierto(false)
                    window.dispatchEvent(new Event('gsp:abrir-perfil'))
                  }}
                  className="w-full flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-left text-sm font-bold text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-950/60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/50">
                    <UserRound className="h-5 w-5" />
                  </span>
                  <span>Mi perfil</span>
                </button>
              )}

              {/* Preferencias de Idioma y Tema en Menú Móvil */}
              <div className="space-y-3 pt-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                  Preferencias
                </span>

                {/* Selector de Tema Móvil */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2">
                    {temaActual === 'dark' ? <Moon className="w-4 h-4 text-blue-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
                    <span>Modo visual:</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => cambiarTema('light')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                        temaActual === 'light'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      Claro
                    </button>
                    <button
                      type="button"
                      onClick={() => cambiarTema('dark')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                        temaActual === 'dark'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-white'
                      }`}
                    >
                      Oscuro
                    </button>
                  </div>
                </div>

                {/* Selector de Idioma Móvil */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-blue-500" />
                    <span>Idioma:</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => cambiarIdioma('es')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                        idioma === 'es'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Español
                    </button>
                    <button
                      type="button"
                      onClick={() => cambiarIdioma('en')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                        idioma === 'en'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>
              </div>

            </div>

            {/* Cerrar sesión anclado al fondo del drawer, siempre por encima de la navegación inferior. */}
            {estaAutenticado && usuario && (
              <button
                type="button"
                onClick={() => {
                  setMenuMovilAbierto(false)
                  void cerrarSesion()
                }}
                className="mt-auto mb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:mb-4 w-full shrink-0 flex items-center justify-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-red-700 shadow-sm transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 dark:bg-red-900/40">
                  <LogOut className="h-5 w-5" />
                </span>
                <span className="text-sm font-bold">Cerrar sesión</span>
              </button>
            )}
          </div>
        </div>,
        document.body
      )}
      <ModalInstalacion
        abierto={modalInstalacionAbierto}
        alCerrar={() => setModalInstalacionAbierto(false)}
        alConfirmar={() => {
          if (!eventoInstalacion) {
            setMensajeInstalacion(
              'No hay un diálogo de instalación disponible en Chrome. Usá el menú ⋮ del navegador y elegí “Instalar aplicación” o “Agregar a pantalla principal”. Si no aparece, hay que revisar los requisitos de instalación de la PWA.'
            )
            return
          }
          void instalarAplicacion()
        }}
        estadoDispositivo={estadoDispositivo}
        mensajeEstado={mensajeInstalacion}
      />
    </>
  )
}
