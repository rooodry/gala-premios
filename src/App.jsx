import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import { supabase, ADMIN_EMAIL } from './supabaseClient'
import Auth from './Auth'
import Home from './Home'
import PremioDetalle from './PremioDetalle'
import Candidatos from './Candidatos'
import Resultados from './Resultados'
import Gala from './Gala'

export default function App() {
  const [session, setSession] = useState(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)
  const [fase, setFase] = useState('propuestas')
  const [configId, setConfigId] = useState(null)
  const [mostrarMedia, setMostrarMedia] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setCargandoSesion(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  // Cargar la fase actual desde configuracion
  useEffect(() => {
    if (!session) return
    supabase
      .from('configuracion')
      .select('*')
      .limit(1)
      .single()
      .then(({ data }) => {
        if (data) {
          setFase(data.fase)
          setConfigId(data.id)
        }
      })
  }, [session])

const [premioEnDirecto, setPremioEnDirecto] = useState(null) // { id, titulo } o null

useEffect(() => {
  if (!session) return

  const comprobarDirecto = async () => {
    const { data } = await supabase
      .from('configuracion')
      .select('fase, mostrar_media, premio_actual_id, premios:premio_actual_id(id, titulo)')
      .eq('id', 1)
      .single()

    if (data) {
      setFase(data.fase)
      setMostrarMedia(data.mostrar_media)
      setPremioEnDirecto(data.premios || null)
    }
  }

  comprobarDirecto()
  const intervalo = setInterval(comprobarDirecto, 4000)
  return () => clearInterval(intervalo)
}, [session])

  const cambiarFase = async (nuevaFase) => {
    if (!configId) return
    const { error } = await supabase
      .from('configuracion')
      .update({ fase: nuevaFase })
      .eq('id', configId)

    if (error) {
      alert('Error al cambiar de fase: ' + error.message)
    } else {
      setFase(nuevaFase)
    }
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

  const esAdmin = session.user.email === ADMIN_EMAIL

  return (
    <BrowserRouter>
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
                onClick={() => setMostrarMedia((prev) => !prev)}
                style={{ padding: '0.35rem 0.6rem', fontSize: '0.85rem', cursor: 'pointer' }}
              >
                Media: {mostrarMedia ? 'Visible' : 'Oculto'}
              </button>
            </>
          )}

          <span>Hola, <strong>{nombreUsuario}</strong></span>
          <button onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
        </div>
      </header>

      <main style={{ maxWidth: 800, margin: '0 auto', padding: '1rem' }}>
        {premioEnDirecto && window.location.pathname !== '/gala' && (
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
)}
        <Routes>
          <Route path="/" element={<Home session={session} fase={fase} />} />
          <Route path="/gala" element={<Gala session={session} onCambioFase={setFase} />} />
          <Route
            path="/premio/:id"
            element={<PremioDetalle session={session} mostrarMedia={mostrarMedia} fase={fase} />}
          />
          <Route path="/candidatos" element={<Candidatos />} />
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
    </BrowserRouter>
  )
  
  
}