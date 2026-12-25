import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, ADMIN_EMAIL } from './supabaseClient'
import {
  esAudioPropuesta,
  optimizarImagenCloudinary,
  obtenerFrameVideoCloudinary
} from './mediaHelpers'

function barajar(array) {
  const copia = [...array]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

function intercalarPremios(normales, especiales) {
  const norm = barajar(normales)
  const esp = barajar(especiales)
  if (esp.length === 0) return norm
  if (norm.length === 0) return esp

  const resultado = []
  const paso = Math.max(1, Math.floor(norm.length / (esp.length + 1)))
  let idxEsp = 0

  for (let i = 0; i < norm.length; i++) {
    resultado.push(norm[i])
    if (idxEsp < esp.length && (i + 1) % paso === 0 && i < norm.length - 1) {
      resultado.push(esp[idxEsp])
      idxEsp++
    }
  }
  while (idxEsp < esp.length) {
    resultado.push(esp[idxEsp])
    idxEsp++
  }
  return resultado
}

export default function Gala({ session, onCambioFase }) {
  const navigate = useNavigate()
  const esAdmin = session?.user?.email === ADMIN_EMAIL

  const [cargando, setCargando] = useState(true)
  const [galaIniciada, setGalaIniciada] = useState(false)
  const [guion, setGuion] = useState([]) // [{ premio, items }]
  const [candidatos, setCandidatos] = useState([])

  // Navegación del slideshow:
  // slideIndex === -1 -> Portada de categoría
  // 0 .. items.length - 1 -> Visionado uno a uno
  // slideIndex === items.length -> Pantalla "¡A VOTAR!"
  const [catIndex, setCatIndex] = useState(0)
  const [slideIndex, setSlideIndex] = useState(-1)
  const [terminando, setTerminando] = useState(false)
  const [fotoAmpliada, setFotoAmpliada] = useState(null)

  // Radar de votos en directo para la categoría actual
  const [votosActuales, setVotosActuales] = useState({ completos: 0, parciales: 0 })
  const [refrescandoVotos, setRefrescandoVotos] = useState(false)

  // Datos brutos para poder empezar la gala al pulsar el botón
  const [datosBrutos, setDatosBrutos] = useState({ premios: [], propuestas: [], candidatos: [] })

  useEffect(() => {
    if (!esAdmin) return

    const cargar = async () => {
      setCargando(true)
      const [resPremios, resPropuestas, resCandidatos] = await Promise.all([
        supabase.from('premios').select('*'),
        supabase
          .from('propuestas')
          .select('*, propuesta_candidatos(candidato_id, candidatos(id, nombre))'),
        supabase.from('candidatos').select('*').order('nombre')
      ])

      setDatosBrutos({
        premios: resPremios.data || [],
        propuestas: resPropuestas.data || [],
        candidatos: resCandidatos.data || []
      })
      setCandidatos(resCandidatos.data || [])
      setCargando(false)
    }

    cargar()
  }, [esAdmin])

  const actualizarPremioEnDirecto = useCallback(async (premioId, activarVotaciones = false) => {
    const payload = { premio_actual_id: premioId }
    if (activarVotaciones) payload.fase = 'votaciones'

    await supabase.from('configuracion').update(payload).eq('id', 1)
    if (activarVotaciones && onCambioFase) onCambioFase('votaciones')
  }, [onCambioFase])

  const empezarGala = async () => {
    const { premios, propuestas, candidatos: cands } = datosBrutos
    const normales = premios.filter((p) => p.tipo !== 'especial')
    const especiales = premios.filter((p) => p.tipo === 'especial')
    const ordenPremios = intercalarPremios(normales, especiales)

    const bloques = ordenPremios.map((premio) => {
      const propsPremio = propuestas.filter((pr) => pr.premio_id === premio.id)

      if (premio.tipo === 'especial') {
        // En especiales mostramos candidato a candidato (priorizando los que tienen razones)
        const conRazones = cands
          .map((c) => ({
            tipo: 'candidato',
            candidato: c,
            razones: barajar(propsPremio.filter((pr) => pr.candidato_especial_id === c.id))
          }))
          .filter((item) => item.razones.length > 0)

        const items =
          conRazones.length > 0
            ? barajar(conRazones)
            : barajar(cands.map((c) => ({ tipo: 'candidato', candidato: c, razones: [] })))

        return { premio, items }
      }

      return {
        premio,
        items: barajar(propsPremio).map((p) => ({ tipo: 'propuesta', propuesta: p }))
      }
    })

    setGuion(bloques)
    setCatIndex(0)
    setSlideIndex(-1)
    setFotoAmpliada(null)
    setGalaIniciada(true)
    await actualizarPremioEnDirecto(null, false)
  }

  const bloqueActual = guion[catIndex]
  const enPantallaVotar = galaIniciada && bloqueActual && slideIndex === bloqueActual.items.length
  const esUltimaCategoria = catIndex === guion.length - 1

  // Sincronizar premio_actual_id cuando entramos/salimos de la pantalla "¡A VOTAR!"
  useEffect(() => {
    if (!galaIniciada || !bloqueActual) return

    if (enPantallaVotar) {
      actualizarPremioEnDirecto(bloqueActual.premio.id, true)
    } else {
      actualizarPremioEnDirecto(null, false)
    }
  }, [galaIniciada, enPantallaVotar, bloqueActual, actualizarPremioEnDirecto])

  // Radar de votos en tiempo real mientras estamos en la pantalla "¡A VOTAR!"
  const cargarVotosCategoria = useCallback(async () => {
    if (!bloqueActual) return
    setRefrescandoVotos(true)

    const { premio, items } = bloqueActual
    if (premio.tipo === 'especial') {
      const { data } = await supabase
        .from('votos_especiales')
        .select('usuario_id')
        .eq('premio_id', premio.id)

      const unicos = new Set((data || []).map((v) => v.usuario_id))
      setVotosActuales({ completos: unicos.size, parciales: 0 })
    } else {
      const { data } = await supabase
        .from('votos_normales')
        .select('usuario_id')
        .eq('premio_id', premio.id)

      const conteoPorUsuario = {}
      ;(data || []).forEach((v) => {
        conteoPorUsuario[v.usuario_id] = (conteoPorUsuario[v.usuario_id] || 0) + 1
      })

      const requeridos = Math.min(3, items.length)
      let completos = 0
      let parciales = 0
      Object.values(conteoPorUsuario).forEach((n) => {
        if (n >= requeridos) completos++
        else parciales++
      })
      setVotosActuales({ completos, parciales })
    }

    setRefrescandoVotos(false)
  }, [bloqueActual])

  useEffect(() => {
    if (!enPantallaVotar) return
    cargarVotosCategoria()
    const intervalo = setInterval(cargarVotosCategoria, 4000)
    return () => clearInterval(intervalo)
  }, [enPantallaVotar, cargarVotosCategoria])

  const siguiente = useCallback(() => {
    if (!bloqueActual) return
    setFotoAmpliada(null)
    if (slideIndex < bloqueActual.items.length) {
      setSlideIndex((s) => s + 1)
    } else if (catIndex < guion.length - 1) {
      setCatIndex((c) => c + 1)
      setSlideIndex(-1)
    }
  }, [bloqueActual, slideIndex, catIndex, guion.length])

  const anterior = useCallback(() => {
    if (!bloqueActual) return
    setFotoAmpliada(null)
    if (slideIndex > -1) {
      setSlideIndex((s) => s - 1)
    } else if (catIndex > 0) {
      const prevBloque = guion[catIndex - 1]
      setCatIndex((c) => c - 1)
      setSlideIndex(prevBloque.items.length)
    }
  }, [bloqueActual, slideIndex, catIndex, guion])

  // Atajos de teclado (flechas izquierda / derecha y Esc para cerrar foto ampliada)
  useEffect(() => {
    if (!galaIniciada) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && fotoAmpliada) {
        setFotoAmpliada(null)
        return
      }
      if (fotoAmpliada) return
      if (e.target?.tagName === 'VIDEO' || e.target?.tagName === 'AUDIO') return

      if (e.key === 'ArrowRight') siguiente()
      if (e.key === 'ArrowLeft') anterior()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [galaIniciada, siguiente, anterior, fotoAmpliada])

  const terminarYPasarAResultados = async () => {
    setTerminando(true)
    await supabase
      .from('configuracion')
      .update({ fase: 'cerrado', premio_actual_id: null })
      .eq('id', 1)

    if (onCambioFase) onCambioFase('cerrado')
    navigate('/resultados')
  }

  const renderMedia = (p) => {
    const esAudio = esAudioPropuesta(p)

    return (
      <>
        {p.media_url && (
          <div style={{ margin: '1rem 0', textAlign: 'center' }}>
            {p.media_tipo === 'imagen' && (
              <img
                src={p.media_url}
                alt={p.titulo}
                style={{ maxWidth: '100%', maxHeight: '55vh', objectFit: 'contain', borderRadius: 12 }}
              />
            )}
            {p.media_tipo === 'video' && !esAudio && (
              <video
                key={p.id}
                src={p.media_url}
                controls
                playsInline
                style={{ maxWidth: '100%', maxHeight: '55vh', borderRadius: 12 }}
              />
            )}
            {esAudio && (
              <audio key={p.id} src={p.media_url} controls style={{ width: '100%', maxWidth: 500 }} />
            )}
          </div>
        )}

        {p.drive_url && (
          <div style={{ margin: '0.8rem 0', textAlign: 'center' }}>
            <a
              href={p.drive_url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-block',
                padding: '0.6rem 1.2rem',
                borderRadius: 8,
                border: '1px solid #8c92ff',
                background: 'rgba(100, 108, 255, 0.15)',
                color: '#b4b8ff',
                fontWeight: 'bold',
                textDecoration: 'none'
              }}
            >
              Abrir archivo en Google Drive ↗
            </a>
          </div>
        )}
      </>
    )
  }

  if (!esAdmin) {
    return <p style={{ textAlign: 'center', marginTop: '3rem' }}>Solo el presentador puede acceder a esta vista.</p>
  }

  if (cargando) {
    return <p style={{ textAlign: 'center', marginTop: '3rem' }}>Preparando la gala...</p>
  }

  // --- PANTALLA DE BIENVENIDA ---
  if (!galaIniciada) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem 1rem' }}>
        <h1 style={{ fontSize: '2.6rem', marginBottom: '0.8rem' }}>🎬 Gala de Premios en Directo</h1>
        <p style={{ opacity: 0.8, maxWidth: 520, margin: '0 auto 2rem auto', fontSize: '1.1rem' }}>
          Se mezclarán aleatoriamente las propuestas y se intercalarán los Premios Especiales. En cada categoría
          veréis las propuestas y, al pasar a votar, les saltará el aviso en directo en el móvil.
        </p>
        <p style={{ opacity: 0.65, marginBottom: '2rem' }}>
          {datosBrutos.premios.length} categorías listas · {datosBrutos.propuestas.length} propuestas cargadas
        </p>
        <button
          type="button"
          onClick={empezarGala}
          style={{
            padding: '1rem 2.4rem',
            fontSize: '1.3rem',
            fontWeight: 'bold',
            borderRadius: 12,
            border: '2px solid #ffd700',
            background: '#ffd700',
            color: '#1a1a1a',
            cursor: 'pointer'
          }}
        >
          🚀 Empezar Gala
        </button>
      </div>
    )
  }

  const { premio, items } = bloqueActual
  const esEspecial = premio.tipo === 'especial'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', paddingBottom: '4rem' }}>
      {/* Barra superior de progreso */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.8rem',
          borderBottom: '1px solid #333',
          paddingBottom: '0.8rem',
          fontSize: '0.95rem'
        }}
      >
        <div>
          <span style={{ opacity: 0.65 }}>
            Categoría {catIndex + 1} de {guion.length}
          </span>{' '}
          · <strong>{premio.titulo}</strong>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 'bold',
              padding: '0.2rem 0.6rem',
              borderRadius: 12,
              background: esEspecial ? '#f5b942' : '#444',
              color: esEspecial ? '#1a1a1a' : '#fff',
              textTransform: 'uppercase'
            }}
          >
            {esEspecial ? '⭐ Premio Especial' : '🏆 Premio Normal'}
          </span>
        </div>
      </div>

      {/* 1. PORTADA DE CATEGORÍA */}
      {slideIndex === -1 && (
        <section
          style={{
            textAlign: 'center',
            padding: '4.5rem 2rem',
            borderRadius: 16,
            border: esEspecial ? '2px solid #f5b942' : '1px solid #444',
            background: esEspecial ? 'rgba(245, 185, 66, 0.08)' : 'rgba(255, 255, 255, 0.03)'
          }}
        >
          <p style={{ textTransform: 'uppercase', letterSpacing: 2, opacity: 0.7, marginBottom: '0.8rem' }}>
            {esEspecial ? '⭐ Premio Especial (+5 pts)' : '🏆 Premio Normal (3 / 2 / 1 pts)'}
          </p>
          <h1 style={{ fontSize: '3rem', margin: '0 0 1rem 0' }}>{premio.titulo}</h1>
          {premio.descripcion && (
            <p style={{ fontSize: '1.25rem', opacity: 0.85, maxWidth: 650, margin: '0 auto 1.5rem auto' }}>
              {premio.descripcion}
            </p>
          )}
          <p style={{ opacity: 0.6 }}>
            {esEspecial
              ? `${items.length} candidatos con razones para ver`
              : `${items.length} propuestas nominadas`}
          </p>
        </section>
      )}

      {/* 2. VISIONADO UNO A UNO */}
      {slideIndex >= 0 && slideIndex < items.length && (
        <section
          style={{
            padding: '2rem',
            borderRadius: 16,
            border: esEspecial ? '2px solid #f5b942' : '1px solid #444',
            background: 'rgba(255, 255, 255, 0.02)'
          }}
        >
          <div style={{ opacity: 0.65, marginBottom: '0.8rem', fontSize: '0.95rem' }}>
            {esEspecial ? 'Candidato' : 'Propuesta'} {slideIndex + 1} de {items.length}
          </div>

          {!esEspecial ? (
            (() => {
              const p = items[slideIndex].propuesta
              const nominados = (p.propuesta_candidatos || [])
                .map((pc) => pc.candidatos)
                .filter(Boolean)

              return (
                <div>
                  <h2 style={{ fontSize: '2.1rem', margin: '0 0 0.8rem 0' }}>{p.titulo}</h2>

                  {nominados.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                      {nominados.map((n) => (
                        <span
                          key={n.id}
                          style={{
                            fontSize: '0.95rem',
                            padding: '0.25rem 0.75rem',
                            borderRadius: 16,
                            background: 'rgba(100, 108, 255, 0.25)',
                            border: '1px solid rgba(100, 108, 255, 0.6)'
                          }}
                        >
                          {n.nombre}
                        </span>
                      ))}
                    </div>
                  )}

                  {p.texto && (
                    <p style={{ fontSize: '1.2rem', whiteSpace: 'pre-wrap', lineHeight: 1.5, marginBottom: '1rem' }}>
                      {p.texto}
                    </p>
                  )}

                  {renderMedia(p)}

                  <div style={{ marginTop: '1rem', opacity: 0.55, fontSize: '0.85rem' }}>
                    Propuesta subida por {p.autor_nombre}
                  </div>
                </div>
              )
            })()
          ) : (
            (() => {
              const { candidato, razones } = items[slideIndex]
              return (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.2rem', marginBottom: '1.5rem' }}>
                    {candidato.foto_url ? (
                      <img
                        src={candidato.foto_url}
                        alt={candidato.nombre}
                        style={{
                          width: 90,
                          height: 90,
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: '3px solid #f5b942'
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 90,
                          height: 90,
                          borderRadius: '50%',
                          background: '#333',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '2.2rem',
                          fontWeight: 'bold',
                          border: '3px solid #f5b942'
                        }}
                      >
                        {candidato.nombre.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h2 style={{ fontSize: '2.2rem', margin: 0 }}>{candidato.nombre}</h2>
                      <span style={{ opacity: 0.75 }}>
                        {razones.length} {razones.length === 1 ? 'razón' : 'razones'}
                      </span>
                    </div>
                  </div>

                  {razones.length === 0 ? (
                    <p style={{ opacity: 0.7 }}>No tiene razones subidas en este premio.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: '1.2rem' }}>
                      {razones.map((r) => (
                        <div
                          key={r.id}
                          style={{
                            padding: '1.2rem',
                            borderRadius: 12,
                            border: '1px solid #444',
                            background: 'rgba(255, 255, 255, 0.03)'
                          }}
                        >
                          <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.35rem' }}>{r.titulo}</h3>
                          {r.texto && <p style={{ margin: '0 0 0.8rem 0', whiteSpace: 'pre-wrap' }}>{r.texto}</p>}
                          {renderMedia(r)}
                          <small style={{ opacity: 0.55 }}>Subido por {r.autor_nombre}</small>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })()
          )}
        </section>
      )}

      {/* 3. PANTALLA "¡A VOTAR!" */}
      {enPantallaVotar && (
        <section
          style={{
            padding: '2rem',
            borderRadius: 16,
            border: '2px solid #4caf50',
            background: 'rgba(76, 175, 80, 0.07)'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
              marginBottom: '1.5rem'
            }}
          >
            <div>
              <h2 style={{ fontSize: '2.2rem', margin: 0, color: '#6ee774' }}>🗳️ ¡A VOTAR! — {premio.titulo}</h2>
              <p style={{ margin: '0.3rem 0 0 0', opacity: 0.85 }}>
                {esEspecial
                  ? 'Elegid a 1 candidato desde vuestro móvil (el botón rojo ya está activo).'
                  : 'Repartid 🥇 Oro (3), 🥈 Plata (2) y 🥉 Bronce (1) desde vuestro móvil.'}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
              <span
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: 20,
                  background: '#1e1e1e',
                  border: '1px solid #4caf50',
                  fontWeight: 'bold',
                  fontSize: '1.05rem'
                }}
              >
                Han votado: {votosActuales.completos} / {candidatos.length || 11}
                {votosActuales.parciales > 0 && ` (+${votosActuales.parciales} votando...)`}
              </span>
              <button
                type="button"
                onClick={cargarVotosCategoria}
                disabled={refrescandoVotos}
                style={{ padding: '0.45rem 0.8rem', borderRadius: 8, cursor: 'pointer' }}
              >
                ↻
              </button>
            </div>
          </div>

          {/* Chuleta visual para la tele */}
          <h3 style={{ margin: '0 0 0.8rem 0', opacity: 0.8 }}>Resumen para no olvidar los nombres:</h3>
          {!esEspecial ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1rem'
              }}
            >
              {items.map((item, idx) => {
                const p = item.propuesta
                const esAudio = esAudioPropuesta(p)
                const noms = (p.propuesta_candidatos || [])
                  .map((pc) => pc.candidatos?.nombre)
                  .filter(Boolean)
                const posterVideo =
                  p.media_tipo === 'video' && !esAudio
                    ? obtenerFrameVideoCloudinary(p.media_url, 800)
                    : null

                return (
                  <div
                    key={p.id}
                    style={{
                      padding: '0.9rem',
                      borderRadius: 12,
                      border: '1px solid #444',
                      background: 'rgba(0, 0, 0, 0.35)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.6rem'
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '1.05rem' }}>
                        {idx + 1}. {p.titulo}
                      </strong>
                      {noms.length > 0 && (
                        <div style={{ fontSize: '0.85rem', opacity: 0.75, marginTop: '0.2rem' }}>
                          {noms.join(', ')}
                        </div>
                      )}
                    </div>

                    {p.media_url && p.media_tipo === 'imagen' && (
                      <img
                        src={optimizarImagenCloudinary(p.media_url, 800)}
                        alt={p.titulo}
                        onClick={() => setFotoAmpliada({ url: p.media_url, titulo: p.titulo })}
                        title="Haz clic para ampliar"
                        style={{
                          width: '100%',
                          height: 190,
                          objectFit: 'contain',
                          borderRadius: 8,
                          background: '#111',
                          cursor: 'zoom-in'
                        }}
                      />
                    )}

                    {p.media_url && p.media_tipo === 'video' && !esAudio && (
                      <video
                        src={p.media_url}
                        poster={posterVideo || undefined}
                        controls
                        playsInline
                        preload="none"
                        style={{
                          width: '100%',
                          height: 190,
                          borderRadius: 8,
                          background: '#000'
                        }}
                      />
                    )}

                    {p.media_url && esAudio && (
                      <audio
                        src={p.media_url}
                        controls
                        preload="none"
                        style={{ width: '100%', marginTop: 'auto' }}
                      />
                    )}

                    {p.drive_url && (
                      <a
                        href={p.drive_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: '0.85rem',
                          color: '#b4b8ff',
                          textDecoration: 'none',
                          fontWeight: 'bold'
                        }}
                      >
                        Abrir en Google Drive ↗
                      </a>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem' }}>
              {candidatos.map((c) => (
                <div
                  key={c.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.45rem 0.85rem',
                    borderRadius: 999,
                    border: '1px solid #f5b942',
                    background: 'rgba(0, 0, 0, 0.25)'
                  }}
                >
                  {c.foto_url && (
                    <img
                      src={c.foto_url}
                      alt={c.nombre}
                      style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }}
                    />
                  )}
                  <strong>{c.nombre}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Controles inferiores de navegación */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <button
          type="button"
          onClick={anterior}
          disabled={catIndex === 0 && slideIndex === -1}
          style={{
            padding: '0.8rem 1.4rem',
            fontSize: '1rem',
            borderRadius: 10,
            cursor: catIndex === 0 && slideIndex === -1 ? 'not-allowed' : 'pointer',
            opacity: catIndex === 0 && slideIndex === -1 ? 0.4 : 1
          }}
        >
          ← Anterior
        </button>

        {enPantallaVotar && esUltimaCategoria ? (
          <button
            type="button"
            onClick={terminarYPasarAResultados}
            disabled={terminando}
            style={{
              padding: '0.9rem 1.8rem',
              fontSize: '1.1rem',
              fontWeight: 'bold',
              borderRadius: 10,
              border: '2px solid #ffd700',
              background: '#ffd700',
              color: '#1a1a1a',
              cursor: terminando ? 'not-allowed' : 'pointer'
            }}
          >
            {terminando ? 'Cerrando votaciones...' : '🏆 Terminar votaciones y pasar a Resultados'}
          </button>
        ) : (
          <button
            type="button"
            onClick={siguiente}
            style={{
              padding: '0.8rem 1.6rem',
              fontSize: '1rem',
              fontWeight: 'bold',
              borderRadius: 10,
              cursor: 'pointer',
              background: enPantallaVotar ? '#4caf50' : '#646cff',
              color: '#fff',
              border: 'none'
            }}
          >
            {slideIndex === -1
              ? 'Ver propuestas →'
              : slideIndex === items.length - 1
              ? 'Pasar a votar →'
              : enPantallaVotar
              ? 'Siguiente categoría →'
              : 'Siguiente →'}
          </button>
        )}
      </div>

      {/* Visor de foto ampliada al hacer clic en la pantalla de votación */}
      {fotoAmpliada && (
        <div
          onClick={() => setFotoAmpliada(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.9)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
            cursor: 'zoom-out'
          }}
        >
          <img
            src={fotoAmpliada.url}
            alt={fotoAmpliada.titulo}
            style={{ maxWidth: '92vw', maxHeight: '82vh', objectFit: 'contain', borderRadius: 12 }}
          />
          <p style={{ color: '#fff', marginTop: '1rem', fontSize: '1.1rem' }}>
            {fotoAmpliada.titulo} <span style={{ opacity: 0.6 }}>(clic o Esc para cerrar)</span>
          </p>
        </div>
      )}
    </div>
  )
}