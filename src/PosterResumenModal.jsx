import { useEffect, useState } from 'react'
import { generarPosterResumen } from './generarPoster'

export default function PosterResumenModal({
  abierto,
  onCerrar,
  top11,
  resultadosEspeciales,
  resultadosNormales,
  totalVotantes
}) {
  const [incluirNormales, setIncluirNormales] = useState(true)
  const [generando, setGenerando] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [posterBlob, setPosterBlob] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!abierto) return
    let cancelado = false

    const crear = async () => {
      setGenerando(true)
      setError(null)
      try {
        const { blob, dataUrl } = await generarPosterResumen({
          top11,
          resultadosEspeciales,
          resultadosNormales,
          totalVotantes,
          incluirNormales
        })
        if (!cancelado) {
          setPosterBlob(blob)
          setPreviewUrl(dataUrl)
        }
      } catch (err) {
        if (!cancelado) {
          setError('No se pudo generar el póster: ' + (err.message || 'error inesperado'))
        }
      } finally {
        if (!cancelado) setGenerando(false)
      }
    }

    crear()
    return () => {
      cancelado = true
    }
  }, [abierto, incluirNormales, top11, resultadosEspeciales, resultadosNormales, totalVotantes])

  if (!abierto) return null

  const nombreArchivo = `gala-premios-resumen-${new Date().getFullYear()}.png`

  const descargar = () => {
    if (!previewUrl) return
    const enlace = document.createElement('a')
    enlace.href = previewUrl
    enlace.download = nombreArchivo
    document.body.appendChild(enlace)
    enlace.click()
    document.body.removeChild(enlace)
  }

  const compartir = async () => {
    if (!posterBlob) return
    const archivo = new File([posterBlob], nombreArchivo, { type: 'image/png' })
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try {
        await navigator.share({
          title: 'Resumen Oficial - Gala de Premios',
          text: 'Aquí tenéis el póster resumen de la Gala de Premios 🏆',
          files: [archivo]
        })
      } catch {
        // El usuario canceló el diálogo de compartir
      }
    } else {
      descargar()
    }
  }

  const soportaCompartir =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <div
      onClick={onCerrar}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        background: 'rgba(0, 0, 0, 0.82)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '1rem',
        backdropFilter: 'blur(4px)'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 540,
          maxHeight: '92vh',
          overflowY: 'auto',
          background: '#161926',
          border: '1px solid #ffd700',
          borderRadius: 16,
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.8rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.3rem', color: '#ffd700' }}>🖼️ Póster resumen de la Gala</h2>
          <button
            type="button"
            onClick={onCerrar}
            style={{
              background: 'transparent',
              border: '1px solid #555',
              borderRadius: 8,
              padding: '0.3rem 0.7rem',
              cursor: 'pointer'
            }}
          >
            ✕
          </button>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={incluirNormales}
            onChange={(e) => setIncluirNormales(e.target.checked)}
            disabled={generando}
          />
          Incluir también los 🥇 Oros de cada Premio Normal
        </label>

        {error && <p style={{ color: '#ff6b6b', margin: 0 }}>{error}</p>}

        {generando ? (
          <p style={{ textAlign: 'center', padding: '3rem 0', opacity: 0.8 }}>
            Generando póster en alta calidad...
          </p>
        ) : (
          previewUrl && (
            <div style={{ textAlign: 'center' }}>
              <img
                src={previewUrl}
                alt="Previsualización del póster resumen"
                style={{
                  width: '100%',
                  maxHeight: '58vh',
                  objectFit: 'contain',
                  borderRadius: 12,
                  border: '1px solid #333'
                }}
              />
            </div>
          )
        )}

        <div style={{ display: 'flex', gap: '0.7rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {soportaCompartir && (
            <button
              type="button"
              onClick={compartir}
              disabled={generando || !posterBlob}
              style={{
                padding: '0.65rem 1.1rem',
                borderRadius: 10,
                border: '1px solid #25D366',
                background: 'rgba(37, 211, 102, 0.16)',
                color: '#25D366',
                fontWeight: 'bold',
                cursor: generando ? 'not-allowed' : 'pointer'
              }}
            >
              📲 Compartir en WhatsApp
            </button>
          )}

          <button
            type="button"
            onClick={descargar}
            disabled={generando || !previewUrl}
            style={{
              padding: '0.65rem 1.2rem',
              borderRadius: 10,
              border: '2px solid #ffd700',
              background: '#ffd700',
              color: '#1a1a1a',
              fontWeight: 'bold',
              cursor: generando ? 'not-allowed' : 'pointer'
            }}
          >
            ⬇ Descargar PNG
          </button>
        </div>
      </div>
    </div>
  )
}