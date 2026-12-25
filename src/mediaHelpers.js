export function esAudioPropuesta(p) {
  if (!p) return false
  if (p.media_tipo === 'audio') return true
  if (!p.media_url) return false
  return /\.(mp3|wav|ogg|m4a|aac|flac|opus)(\?.*)?\$/i.test(p.media_url)
}

export function optimizarImagenCloudinary(url, ancho = 600) {
  if (!url) return ''
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return url
  }
  return url.replace('/image/upload/', `/image/upload/w_${ancho},q_auto,f_auto/`)
}

export function obtenerFrameVideoCloudinary(url, ancho = 600) {
  if (!url) return null
  if (!url.includes('res.cloudinary.com') || !url.includes('/video/upload/')) {
    return null
  }
  const conTransformacion = url.replace(
    '/video/upload/',
    `/video/upload/w_${ancho},q_auto,f_jpg/`
  )
  return conTransformacion.replace(
    /\.(mp4|mov|webm|mkv|avi|m4v|ogv|3gp)(\?.*)?\$/i,
    (_, _ext, qs) => `.jpg${qs || ''}`
  )
}