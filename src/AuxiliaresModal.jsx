import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

export default function AuxiliaresModal({ abierto, onCerrar }) {
  const [lista, setLista] = useState([])
  const [nuevoEmail, setNuevoEmail] = useState('')
  const [cargando, setCargando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  const cargarAuxiliares = async () => {
    setCargando(true)
    setError(null)
    const { data, error } = await supabase
      .from('auxiliares')
      .select('email, created_at')
      .order('created_at', { ascending: false })

    if (error) {
      setError('No se pudo cargar la lista: ' + error.message)
    } else {
      setLista(data || [])
    }
    setCargando(false)
  }

  useEffect(() => {
    if (abierto) cargarAuxiliares()
  }, [abierto])

  if (!abierto) return null

  const anadirAuxiliar = async (e) => {
    e.preventDefault()
    const emailLimpio = nuevoEmail.trim().toLowerCase()
    if (!emailLimpio) return

    if (lista.some((a) => a.email === emailLimpio)) {
      setError('Ese correo ya tiene el rol de auxiliar.')
      return
    }

    setGuardando(true)
    setError(null)

    const { error } = await supabase
      .from('auxiliares')
      .insert([{ email: emailLimpio }])

    if (error) {
      setError('Error al añadir auxiliar: ' + error.message)
    } else {
      setNuevoEmail('')
      await cargarAuxiliares()
    }
    setGuardando(false)
  }

  const quitarAuxiliar = async (email) => {
    setGuardando(true)
    setError(null)

    const { error } = await supabase
      .from('auxiliares')
      .delete()
      .eq('email', email)

    if (error) {
      setError('Error al quitar el rol: ' + error.message)
    } else {
      setLista((prev) => prev.filter((a) => a.email !== email))
    }
    setGuardando(false)
  }

  return (
    <div
      onClick={onCerrar}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.75)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '1rem',
        zIndex: 200
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 480,
          background: '#1a1d2b',
          border: '1px solid #444',
          borderRadius: 14,
          padding: '1.4rem',
          color: '#fff'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.3rem' }}>🛡️ Gestionar Auxiliares</h2>
          <button type="button" onClick={onCerrar} style={{ padding: '0.25rem 0.6rem', cursor: 'pointer' }}>
            ✕
          </button>
        </div>

        <p style={{ margin: '0 0 1rem 0', fontSize: '0.88rem', opacity: 0.78 }}>
          Solo pueden editar y borrar categorías, propuestas/nominaciones y mencionar candidatos en fase de propuestas.
          No pueden ver archivos ocultos, empezar la gala ni tocar la configuración.
        </p>

        <form onSubmit={anadirAuxiliar} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <input
            type="email"
            placeholder="correo@ejemplo.com"
            value={nuevoEmail}
            onChange={(e) => setNuevoEmail(e.target.value)}
            required
            disabled={guardando}
            style={{ flex: 1, padding: '0.55rem', borderRadius: 6 }}
          />
          <button
            type="submit"
            disabled={guardando}
            style={{ padding: '0.55rem 0.9rem', fontWeight: 'bold', cursor: 'pointer' }}
          >
            Añadir
          </button>
        </form>

        {error && <p style={{ color: '#ff6b6b', margin: '0 0 0.8rem 0', fontSize: '0.88rem' }}>{error}</p>}

        {cargando ? (
          <p style={{ opacity: 0.7 }}>Cargando auxiliares...</p>
        ) : lista.length === 0 ? (
          <p style={{ opacity: 0.65, fontSize: '0.9rem', margin: 0 }}>No hay ningún auxiliar activo ahora mismo.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {lista.map((a) => (
              <div
                key={a.email}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.6rem',
                  padding: '0.6rem 0.8rem',
                  borderRadius: 8,
                  border: '1px solid #383e56',
                  background: 'rgba(255, 255, 255, 0.04)'
                }}
              >
                <span style={{ fontSize: '0.92rem', wordBreak: 'break-all' }}>{a.email}</span>
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => quitarAuxiliar(a.email)}
                  style={{
                    padding: '0.3rem 0.65rem',
                    fontSize: '0.82rem',
                    borderRadius: 6,
                    border: '1px solid #ff6b6b',
                    color: '#ff8a8a',
                    background: 'transparent',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Quitar rol
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}