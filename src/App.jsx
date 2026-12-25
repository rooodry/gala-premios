import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import { supabase, ADMIN_EMAIL } from './supabaseClient'
import Auth from './Auth'
import Home from './Home'
import PremioDetalle from './PremioDetalle'
import Candidatos from './Candidatos'
import Resultados from './Resultados'
import Gala from './Gala'
import AuxiliaresModal from './AuxiliaresModal'

function BannerDirecto({ premioEnDirecto, modoGala }) {
  const { pathname } = useLocation()
  if (!premioEnDirecto || modoGala || pathname === '/gala') return null

  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        background: '#b71c1c',
        color: '#fff',
        padding: '0.75rem 1rem',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '0.8rem',
        boxShadow: '0 2px 10px rgba(0,0,0,0.4)'
      }}
    >
      <span>
        🔴 <strong>VOTANDO AHORA:</strong> {premioEnDirecto.titulo}
      </span>
      <Link
        to={`/premio/${premioEnDirecto.id}`}
        style={{
          padding: '0.35rem 0.9rem',
          borderRadius: 20,
          background: '#fff',
          color: '#b71c1c',
          fontWeight: 'bold',
          textDecoration: 'none',
          fontSize: '0.9rem'
        }}
      >
        Ir a votar →
      </Link>
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)
  const [fase, setFase] = useState('propuestas')
  const [configId, setConfigId] = useState(1)
  const [mostrarMedia, setMostrarMedia] = useState(false)
  const [actualizandoMedia, setActualizandoMedia] = useState(false)
  const [premioEnDirecto, setPremioEnDirecto] = useState(null)
  const [modoGala, setModoGala] = useState(false)
  const [esAuxiliar, setEsAuxiliar] = useState(false)
  const [mostrarAuxiliares, setMostrarAuxiliares] = useState(false)

  // 1. Comprobar sesión al iniciar y escuchar cambios
  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        setSession(session)
      })
      .catch((err) => {
        console.error('Error al comprobar sesión:', err)
        setSession(null)
      })
      .finally(() => {
        setCargandoSesion(false)
      })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setCargandoSesion(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  // 2. Sincronizar salida de pantalla completa con Esc
  useEffect(() => {
    const manejarFullscreen = () => {
      if (!document.fullscreenElement) {
        setModoGala(false)
      }
    }
    document.addEventListener('fullscreenchange', manejarFullscreen)
    return () => document.removeEventListener('fullscreenchange', manejarFullscreen)
  }, [])

  // 3. Cargar y sincronizar configuración global (fase, media, premio en directo y rol auxiliar)
  useEffect(() => {
    if (!session) {
      setEsAuxiliar(false)
      setMostrarAuxiliares(false)
      return
    }

    const comprobarDirecto = async () => {
      const emailActual = (session.user.email || '').toLowerCase()

      const [resConfig, resAux] = await Promise.all([
        supabase
          .from('configuracion')
          .select('id, fase, mostrar_media, premio_actual_id, premios:premio_actual_id(id, titulo)')
          .eq('id', 1)
          .single(),
        supabase
          .from('auxiliares')
          .select('email')
          .eq('email', emailActual)
          .maybeSingle()
      ])

      if (resConfig.data) {
        setConfigId(resConfig.data.id)
        setFase(resConfig.data.fase)
        if (typeof resConfig.data.mostrar_media === 'boolean') {
          setMostrarMedia(resConfig.data.mostrar_media)
        }
        setPremioEnDirecto(resConfig.data.premios || null)
      }

      if (!resAux.error) {
        setEsAuxiliar(Boolean(resAux.data))
      }
    }

    comprobarDirecto()
    const intervalo = setInterval(comprobarDirecto, 4000)
    return () => clearInterval(intervalo)
  }, [session])

  const alternarModoGala = async () => {
    if (!modoGala) {
      setModoGala(true)
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen()
        }
      } catch {
        // Si el navegador bloquea fullscreen, mantiene la vista ampliada sin header
      }
    } else {
      setModoGala(false)
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen()
        }
      } catch {
        // Ignorar si ya salió de pantalla completa
      }
    }
  }

  const cambiarFase = async (nuevaFase) => {
    const { error } = await supabase
      .from('configuracion')
      .update({ fase: nuevaFase })
      .eq('id', configId || 1)

    if (error) {
      alert('Error al cambiar de fase: ' + error.message)
    } else {
      setFase(nuevaFase)
    }
  }

  const alternarMostrarMedia = async () => {
    setActualizandoMedia(true)
    const nuevoValor = !mostrarMedia

    const { error } = await supabase
      .from('configuracion')
      .update({ mostrar_media: nuevoValor })
      .eq('id', configId || 1)

    if (error) {
      alert('No se pudo cambiar la visibilidad de media: ' + error.message)
    } else {
      setMostrarMedia(nuevoValor)
    }
    setActualizandoMedia(false)
  }

  if (cargandoSesion) {
    return <p style={{ textAlign: 'center', marginTop: '4rem' }}>Cargando...</p>
  }

  if (!session) {
    return <Auth />
  }

  const nombreUsuario =
    session.user.user_metadata?.nombre ||
    session.user.user_metadata?.full_name ||
    session.user.email.split('@')[0]

  const esAdmin = (session.user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase()

  return (
    <BrowserRouter>
      {!modoGala && (
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.8rem',
            padding: '1rem',
            borderBottom: '1px solid #333'
          }}
        >
          <nav style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <Link to="/" style={{ fontWeight: 'bold', textDecoration: 'none' }}>Premios</Link>
            <Link to="/candidatos" style={{ fontWeight: 'bold', textDecoration: 'none' }}>Candidatos</Link>
            {(esAdmin || fase === 'cerrado') && (
              <Link to="/resultados" style={{ fontWeight: 'bold', textDecoration: 'none', color: '#f5b942' }}>
                Resultados
              </Link>
            )}
            {esAdmin && (
              <Link
                to="/gala"
                style={{
                  fontWeight: 'bold',
                  textDecoration: 'none',
                  color: '#ffd700',
                  padding: '0.25rem 0.65rem',
                  borderRadius: 6,
                  border: '1px solid #ffd700'
                }}
              >
                🎬 Empezar Gala
              </Link>
            )}
          </nav>

          <div style={{ display: 'flex', gap: '0.8rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {esAdmin && (
              <>
                <select
                  value={fase}
                  onChange={(e) => cambiarFase(e.target.value)}
                  style={{ padding: '0.35rem 0.6rem', borderRadius: 6, fontWeight: 'bold' }}
                >
                  <option value="propuestas">Fase: Propuestas</option>
                  <option value="votaciones">Fase: Votaciones</option>
                  <option value="cerrado">Fase: Cerrado</option>
                </select>

                <button
                  type="button"
                  onClick={alternarMostrarMedia}
                  disabled={actualizandoMedia}
                  style={{
                    padding: '0.35rem 0.6rem',
                    fontSize: '0.85rem',
                    cursor: actualizandoMedia ? 'not-allowed' : 'pointer',
                    borderRadius: 6,
                    border: mostrarMedia ? '1px solid #4caf50' : '1px solid #ff9800',
                    color: mostrarMedia ? '#4caf50' : '#ff9800',
                    background: 'transparent'
                  }}
                >
                  Media: {mostrarMedia ? 'Visible' : 'Oculto'}
                </button>

                <button
                  type="button"
                  onClick={() => setMostrarAuxiliares(true)}
                  style={{
                    padding: '0.35rem 0.65rem',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    borderRadius: 6,
                    border: '1px solid #8c92ff',
                    color: '#b4b8ff',
                    background: 'transparent'
                  }}
                >
                  🛡️ Auxiliares
                </button>

                <button
                  type="button"
                  onClick={alternarModoGala}
                  style={{
                    padding: '0.35rem 0.7rem',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    borderRadius: 6,
                    fontWeight: 'bold',
                    border: '1px solid #ffd700',
                    background: 'rgba(255, 215, 0, 0.14)',
                    color: '#ffd700'
                  }}
                >
                  🖥️ Modo Gala
                </button>
              </>
            )}

            <span>Hola, <strong>{nombreUsuario}</strong></span>
            {esAuxiliar && !esAdmin && (
              <span
                style={{
                  fontSize: '0.75rem',
                  padding: '0.15rem 0.5rem',
                  borderRadius: 12,
                  border: '1px solid #8c92ff',
                  color: '#b4b8ff'
                }}
              >
                Auxiliar
              </span>
            )}
            <button onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
          </div>
        </header>
      )}

      {modoGala && (
        <button
          type="button"
          onClick={alternarModoGala}
          title="Salir del Modo Gala (o pulsa Esc)"
          style={{
            position: 'fixed',
            bottom: 16,
            right: 16,
            zIndex: 100,
            padding: '0.45rem 0.85rem',
            borderRadius: 999,
            border: '1px solid rgba(255, 255, 255, 0.25)',
            background: 'rgba(0, 0, 0, 0.55)',
            color: 'rgba(255, 255, 255, 0.75)',
            fontSize: '0.8rem',
            cursor: 'pointer',
            backdropFilter: 'blur(4px)'
          }}
        >
          ✕ Salir Modo Gala
        </button>
      )}

      <BannerDirecto premioEnDirecto={premioEnDirecto} modoGala={modoGala} />

      <main
        style={
          modoGala
            ? { maxWidth: 1120, margin: '0 auto', padding: '2rem 2.5rem', fontSize: '1.18rem' }
            : { maxWidth: 800, margin: '0 auto', padding: '1rem' }
        }
      >
        <Routes>
          <Route path="/" element={<Home session={session} fase={fase} esAuxiliar={esAuxiliar} />} />
          <Route path="/gala" element={<Gala session={session} onCambioFase={setFase} />} />
          <Route
            path="/premio/:id"
            element={
              <PremioDetalle
                session={session}
                mostrarMedia={mostrarMedia}
                fase={fase}
                premioActualId={premioEnDirecto?.id || null}
                esAuxiliar={esAuxiliar}
              />
            }
          />
          <Route path="/candidatos" element={<Candidatos session={session} />} />
          <Route
            path="/resultados"
            element={
              <Resultados
                session={session}
                mostrarMedia={mostrarMedia}
                fase={fase}
                modoGala={modoGala}
                alternarModoGala={alternarModoGala}
              />
            }
          />
        </Routes>
      </main>

      {esAdmin && (
        <AuxiliaresModal
          abierto={mostrarAuxiliares}
          onCerrar={() => setMostrarAuxiliares(false)}
        />
      )}
    </BrowserRouter>
  )
}
