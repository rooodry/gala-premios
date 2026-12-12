import confetti from 'canvas-confetti'


const RUTAS_SONIDOS = {
  redoble: '/sonidos/redoble.mp3',
  aplausos: '/sonidos/aplausos.mp3',
  fanfarria: '/sonidos/fanfarria.mp3',
  cancionGanador: '/sonidos/cancion-ganador.mp3'
}

const cacheAudios = {}
let silenciado = false

function obtenerAudio(nombre) {
  const ruta = RUTAS_SONIDOS[nombre]
  if (!ruta) return null
  if (!cacheAudios[nombre]) {
    cacheAudios[nombre] = new Audio(ruta)
    cacheAudios[nombre].preload = 'auto'
  }
  return cacheAudios[nombre]
}

export function detenerSonido(nombre) {
  const audio = cacheAudios[nombre]
  if (!audio) return
  if (audio._onLoaded) {
    audio.removeEventListener('loadedmetadata', audio._onLoaded)
    audio._onLoaded = null
  }
  audio.pause()
  audio.currentTime = 0
  audio.onended = null
}

export function detenerSonidos() {
  Object.keys(cacheAudios).forEach(detenerSonido)
}

export function setSilenciado(valor) {
  silenciado = valor
  if (valor) detenerSonidos()
}

export function reproducirSonido(
  nombre,
  { loop = false, volumen = 0.85, cortarOtros = true, inicio = 0, reiniciar = true, onFin } = {}
) {
  if (silenciado) return false
  const audio = obtenerAudio(nombre)
  if (!audio) return false

  if (!reiniciar && !audio.paused) return true

  if (cortarOtros) {
    Object.keys(cacheAudios).forEach((clave) => {
      if (clave !== nombre || reiniciar) detenerSonido(clave)
    })
  } else if (audio._onLoaded) {
    audio.removeEventListener('loadedmetadata', audio._onLoaded)
    audio._onLoaded = null
  }

  audio.loop = loop
  audio.volume = volumen
  audio.onended = () => {
    if (onFin) onFin()
  }

  const lanzar = () => {
    audio._onLoaded = null
    if (silenciado) return
    if (inicio > 0 || reiniciar) audio.currentTime = inicio
    const promesa = audio.play()
    if (promesa?.catch) {
      promesa.catch(() => {
        if (onFin) onFin()
      })
    }
  }

  if (inicio > 0 && audio.readyState < 1) {
    audio._onLoaded = lanzar
    audio.addEventListener('loadedmetadata', lanzar, { once: true })
    audio.load()
  } else {
    lanzar()
  }

  return true
}

export function alternarPausaSonido(nombre, inicio = 0, onFin) {
  if (silenciado) return false
  const audio = obtenerAudio(nombre)
  if (!audio) return false

  if (!audio.paused) {
    audio.pause()
    return false
  }

  if (audio.ended || audio.currentTime === 0) {
    return reproducirSonido(nombre, { inicio, reiniciar: true, onFin })
  }

  audio.onended = () => {
    if (onFin) onFin()
  }
  const promesa = audio.play()
  if (promesa?.catch) {
    promesa.catch(() => {
      if (onFin) onFin()
    })
  }
  return true
}

export function alternarRedoble(onFin) {
  if (silenciado) return false
  const audio = obtenerAudio('redoble')
  if (!audio) return false

  if (!audio.paused) {
    detenerSonido('redoble')
    return false
  }

  detenerSonidos()
  audio.loop = false
  audio.volume = 0.85
  audio.currentTime = 0
  audio.onended = () => {
    if (onFin) onFin()
  }

  const promesa = audio.play()
  if (promesa?.catch) {
    promesa.catch(() => {
      if (onFin) onFin()
    })
  }
  return true
}

export function lanzarConfetiPremio(colorPrincipal = '#ffd700') {
  confetti({
    particleCount: 95,
    spread: 75,
    origin: { y: 0.6 },
    colors: [colorPrincipal, '#ffffff', '#ff9800', '#646cff']
  })
}

export function lanzarConfetiCampeon() {
  const colores = ['#ffd700', '#fff4b8', '#f5a623', '#ffffff', '#ff6b6b']

  confetti({
    particleCount: 150,
    spread: 105,
    startVelocity: 48,
    origin: { y: 0.55 },
    colors: colores
  })

  const fin = Date.now() + 3500
  const intervalo = setInterval(() => {
    if (Date.now() > fin) {
      clearInterval(intervalo)
      return
    }
    confetti({
      particleCount: 28,
      angle: 60,
      spread: 60,
      origin: { x: 0, y: 0.65 },
      colors: colores
    })
    confetti({
      particleCount: 28,
      angle: 120,
      spread: 60,
      origin: { x: 1, y: 0.65 },
      colors: colores
    })
  }, 260)

  return () => clearInterval(intervalo)
}