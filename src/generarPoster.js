function drawRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function truncarTexto(ctx, texto, maxWidth) {
  const limpio = String(texto || '').trim()
  if (ctx.measureText(limpio).width <= maxWidth) return limpio
  let recorte = limpio
  while (recorte.length > 1 && ctx.measureText(recorte + '…').width > maxWidth) {
    recorte = recorte.slice(0, -1)
  }
  return recorte.trimEnd() + '…'
}

function cargarImagen(url, timeoutMs = 6000) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null)
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'

    const timer = setTimeout(() => {
      resolve(null)
    }, timeoutMs)

    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      resolve(null)
    }
    img.src = url
  })
}

function dibujarAvatar(ctx, img, nombre, cx, cy, radio, colorBorde = '#ffd700', grosorBorde = 5) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radio, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    // Recorte tipo object-fit: cover
    const escala = Math.max((radio * 2) / img.naturalWidth, (radio * 2) / img.naturalHeight)
    const drawW = img.naturalWidth * escala
    const drawH = img.naturalHeight * escala
    ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH)
  } else {
    ctx.fillStyle = '#24293d'
    ctx.fillRect(cx - radio, cy - radio, radio * 2, radio * 2)
    ctx.fillStyle = '#f5f5f7'
    ctx.font = `bold ${Math.round(radio * 0.9)}px system-ui, -apple-system, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((nombre || '?').charAt(0).toUpperCase(), cx, cy + 2)
  }
  ctx.restore()

  // Aro exterior
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radio, 0, Math.PI * 2)
  ctx.lineWidth = grosorBorde
  ctx.strokeStyle = colorBorde
  ctx.stroke()
  ctx.restore()
}

function obtenerResumenMedallas(candidato) {
  if (!candidato) return ''
  const desglose = candidato.desglose || []
  const especiales =
    candidato.especialesGanados ??
    desglose.filter((d) => d.puntos === 5).length
  const oros =
    candidato.oros ??
    desglose.filter((d) => d.puntos === 3).length
  const platas =
    candidato.platas ??
    desglose.filter((d) => d.puntos === 2).length

  const partes = []
  if (especiales > 0) partes.push(`${especiales} ${especiales === 1 ? 'Especial' : 'Especiales'}`)
  if (oros > 0) partes.push(`${oros} ${oros === 1 ? 'Oro' : 'Oros'}`)
  if (platas > 0) partes.push(`${platas} ${platas === 1 ? 'Plata' : 'Platas'}`)
  return partes.join('  ·  ')
}

export async function generarPosterResumen({
  top11 = [],
  resultadosEspeciales = [],
  resultadosNormales = [],
  totalVotantes = 0,
  tituloGala = 'GALA DE PREMIOS',
  incluirNormales = true
}) {
  const W = 1080
  const PAD = 64
  const INNER_W = W - PAD * 2

  const campeon = top11[0] || null
  const segundo = top11[1] || null
  const tercero = top11[2] || null
  const restoTop = top11.slice(3)

  const especialesConGanador = resultadosEspeciales.filter((e) => e.ganadores && e.ganadores.length > 0)
  const normalesConOro = incluirNormales
    ? resultadosNormales
        .map((n) => ({
          premio: n.premio,
          oros: (n.top3 || []).filter((t) => t.posicion === 1)
        }))
        .filter((n) => n.oros.length > 0)
    : []

  // Precargar solo las fotos del podio (top 3) en paralelo
  const [img1, img2, img3] = await Promise.all([
    cargarImagen(campeon?.foto_url),
    cargarImagen(segundo?.foto_url),
    cargarImagen(tercero?.foto_url)
  ])

  // --- CÁLCULO DINÁMICO DE ALTURA ---
  let altura = 250 // Cabecera
  altura += 410 // Tarjeta Campeón de Oro
  if (segundo || tercero) altura += 195 // Podio #2 y #3
  if (restoTop.length > 0) {
    const filasResto = Math.ceil(restoTop.length / 2)
    altura += 75 + filasResto * 64 + 30
  }
  if (especialesConGanador.length > 0) {
    altura += 85 + especialesConGanador.length * 86 + 30
  }
  if (normalesConOro.length > 0) {
    const filasNorm = Math.ceil(normalesConOro.length / 2)
    altura += 85 + filasNorm * 108 + 30
  }
  altura += 110 // Pie de página
  const H = Math.max(1920, altura)

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  // --- 1. FONDO ELEGANTE ---
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H)
  bgGrad.addColorStop(0, '#0b0e1a')
  bgGrad.addColorStop(0.5, '#121629')
  bgGrad.addColorStop(1, '#090b14')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  // Halo dorado superior
  const halo = ctx.createRadialGradient(W / 2, 340, 20, W / 2, 340, 560)
  halo.addColorStop(0, 'rgba(255, 215, 0, 0.16)')
  halo.addColorStop(1, 'rgba(255, 215, 0, 0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, W, 920)

  // Marco exterior fino
  ctx.strokeStyle = 'rgba(255, 215, 0, 0.25)'
  ctx.lineWidth = 3
  drawRoundRect(ctx, 26, 26, W - 52, H - 52, 32)
  ctx.stroke()

  let y = 90

  // --- 2. CABECERA ---
  const anio = new Date().getFullYear()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  // Pastilla superior
  ctx.fillStyle = 'rgba(255, 215, 0, 0.14)'
  drawRoundRect(ctx, W / 2 - 140, y - 22, 280, 44, 22)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 215, 0, 0.6)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.fillStyle = '#ffd700'
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif'
  ctx.fillText(`RESUMEN OFICIAL ${anio}`, W / 2, y + 1)

  y += 66
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 58px system-ui, -apple-system, sans-serif'
  ctx.fillText(truncarTexto(ctx, tituloGala.toUpperCase(), INNER_W), W / 2, y)

  y += 46
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)'
  ctx.font = '500 26px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    `${totalVotantes} ${totalVotantes === 1 ? 'votante' : 'votantes'}  ·  ${resultadosNormales.length + resultadosEspeciales.length} categorías`,
    W / 2,
    y
  )

  y += 56

  // --- 3. TARJETA CAMPEÓN DE ORO ---
  if (campeon) {
    const cardH = 370
    const cardGrad = ctx.createLinearGradient(PAD, y, PAD + INNER_W, y + cardH)
    cardGrad.addColorStop(0, 'rgba(255, 215, 0, 0.18)')
    cardGrad.addColorStop(1, 'rgba(245, 166, 35, 0.06)')

    ctx.fillStyle = cardGrad
    drawRoundRect(ctx, PAD, y, INNER_W, cardH, 28)
    ctx.fill()
    ctx.strokeStyle = '#ffd700'
    ctx.lineWidth = 3
    ctx.stroke()

    ctx.fillStyle = '#ffd700'
    ctx.font = '800 26px system-ui, -apple-system, sans-serif'
    ctx.fillText('👑  CAMPEÓN DE ORO  👑', W / 2, y + 44)

    dibujarAvatar(ctx, img1, campeon.nombre, W / 2, y + 150, 74, '#ffd700', 6)

    ctx.fillStyle = '#ffffff'
    ctx.font = '900 52px system-ui, -apple-system, sans-serif'
    ctx.fillText(truncarTexto(ctx, campeon.nombre, INNER_W - 60), W / 2, y + 266)

    const medallasTxt = obtenerResumenMedallas(campeon)
    ctx.fillStyle = '#ffd700'
    ctx.font = '800 32px system-ui, -apple-system, sans-serif'
    ctx.fillText(`${campeon.puntosTotales} pts`, W / 2, y + 314)

    if (medallasTxt) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
      ctx.font = '500 22px system-ui, -apple-system, sans-serif'
      ctx.fillText(truncarTexto(ctx, medallasTxt, INNER_W - 60), W / 2, y + 348)
    }

    y += cardH + 28
  }

  // --- 4. PODIO (#2 PLATA Y #3 BRONCE) ---
  if (segundo || tercero) {
    const gap = 22
    const boxW = (INNER_W - gap) / 2
    const boxH = 156

    const dibujarPodioSecundario = (candidato, img, x, etiqueta, color) => {
      if (!candidato) return
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)'
      drawRoundRect(ctx, x, y, boxW, boxH, 22)
      ctx.fill()
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.stroke()

      dibujarAvatar(ctx, img, candidato.nombre, x + 70, y + boxH / 2, 44, color, 4)

      ctx.textAlign = 'left'
      ctx.fillStyle = color
      ctx.font = '800 22px system-ui, -apple-system, sans-serif'
      ctx.fillText(etiqueta, x + 132, y + 46)

      ctx.fillStyle = '#ffffff'
      ctx.font = '800 34px system-ui, -apple-system, sans-serif'
      ctx.fillText(truncarTexto(ctx, candidato.nombre, boxW - 152), x + 132, y + 86)

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
      ctx.font = '700 26px system-ui, -apple-system, sans-serif'
      ctx.fillText(`${candidato.puntosTotales} pts`, x + 132, y + 124)
    }

    dibujarPodioSecundario(segundo, img2, PAD, '🥈 2º PUESTO', '#c0c0c0')
    dibujarPodioSecundario(tercero, img3, PAD + boxW + gap, '🥉 3º PUESTO', '#cd7f32')

    y += boxH + 38
  }

  // --- 5. RESTO DE LA CLASIFICACIÓN (#4 AL #11) ---
  if (restoTop.length > 0) {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffd700'
    ctx.font = '800 26px system-ui, -apple-system, sans-serif'
    ctx.fillText('CLASIFICACIÓN GENERAL', PAD, y)
    y += 30

    const colGap = 18
    const colW = (INNER_W - colGap) / 2
    const rowH = 54
    const rowGap = 10

    restoTop.forEach((c, idx) => {
      const pos = idx + 4
      const esUltimo = pos === top11.length && top11.length > 3
      const col = idx % 2
      const fila = Math.floor(idx / 2)
      const rx = PAD + col * (colW + colGap)
      const ry = y + fila * (rowH + rowGap)

      ctx.fillStyle = esUltimo ? 'rgba(255, 107, 107, 0.1)' : 'rgba(255, 255, 255, 0.04)'
      drawRoundRect(ctx, rx, ry, colW, rowH, 14)
      ctx.fill()
      ctx.strokeStyle = esUltimo ? 'rgba(255, 107, 107, 0.45)' : 'rgba(255, 255, 255, 0.1)'
      ctx.lineWidth = 1.5
      ctx.stroke()

      ctx.textAlign = 'left'
      ctx.fillStyle = esUltimo ? '#ff8a8a' : 'rgba(255, 255, 255, 0.55)'
      ctx.font = '800 24px system-ui, -apple-system, sans-serif'
      ctx.fillText(`#${pos}`, rx + 18, ry + rowH / 2 + 1)

      ctx.fillStyle = '#ffffff'
      ctx.font = '700 25px system-ui, -apple-system, sans-serif'
      const nombreTexto = esUltimo ? `${c.nombre} 🥄` : c.nombre
      ctx.fillText(truncarTexto(ctx, nombreTexto, colW - 180), rx + 72, ry + rowH / 2 + 1)

      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffd700'
      ctx.font = '800 24px system-ui, -apple-system, sans-serif'
      ctx.fillText(`${c.puntosTotales} pts`, rx + colW - 18, ry + rowH / 2 + 1)
    })

    const filasResto = Math.ceil(restoTop.length / 2)
    y += filasResto * (rowH + rowGap) + 42
  }

  // --- 6. PREMIOS ESPECIALES ---
  if (especialesConGanador.length > 0) {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffd700'
    ctx.font = '800 26px system-ui, -apple-system, sans-serif'
    ctx.fillText('⭐ PREMIOS ESPECIALES', PAD, y)
    y += 30

    const espH = 74
    const espGap = 12

    especialesConGanador.forEach(({ premio, ganadores }) => {
      ctx.fillStyle = 'rgba(245, 185, 66, 0.08)'
      drawRoundRect(ctx, PAD, y, INNER_W, espH, 16)
      ctx.fill()
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.35)'
      ctx.lineWidth = 1.5
      ctx.stroke()

      const nombresGanadores = ganadores.map((g) => g.candidato?.nombre).filter(Boolean).join(' & ')

      ctx.textAlign = 'left'
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.font = '600 24px system-ui, -apple-system, sans-serif'
      ctx.fillText(truncarTexto(ctx, premio.titulo, INNER_W * 0.54), PAD + 22, y + espH / 2 + 1)

      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffd700'
      ctx.font = '800 27px system-ui, -apple-system, sans-serif'
      ctx.fillText(truncarTexto(ctx, nombresGanadores, INNER_W * 0.4), PAD + INNER_W - 22, y + espH / 2 + 1)

      y += espH + espGap
    })

    y += 36
  }

  // --- 7. OROS EN PREMIOS NORMALES ---
  if (normalesConOro.length > 0) {
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffd700'
    ctx.font = '800 26px system-ui, -apple-system, sans-serif'
    ctx.fillText('🥇 OROS DE LA NOCHE', PAD, y)
    y += 30

    const colGap = 18
    const colW = (INNER_W - colGap) / 2
    const cardH = 96
    const rowGap = 12

    normalesConOro.forEach(({ premio, oros }, idx) => {
      const col = idx % 2
      const fila = Math.floor(idx / 2)
      const rx = PAD + col * (colW + colGap)
      const ry = y + fila * (cardH + rowGap)

      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)'
      drawRoundRect(ctx, rx, ry, colW, cardH, 16)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
      ctx.lineWidth = 1.5
      ctx.stroke()

      const tituloGanador = oros.map((o) => o.titulo).join(' / ')
      const nominadosUnicos = [
        ...new Set(oros.flatMap((o) => (o.nominados || []).map((n) => n.nombre)))
      ]

      ctx.textAlign = 'left'
      ctx.fillStyle = '#ffd700'
      ctx.font = '700 19px system-ui, -apple-system, sans-serif'
      ctx.fillText(truncarTexto(ctx, premio.titulo.toUpperCase(), colW - 32), rx + 16, ry + 26)

      ctx.fillStyle = '#ffffff'
      ctx.font = '800 23px system-ui, -apple-system, sans-serif'
      ctx.fillText(truncarTexto(ctx, tituloGanador, colW - 32), rx + 16, ry + 54)

      if (nominadosUnicos.length > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.62)'
        ctx.font = '500 18px system-ui, -apple-system, sans-serif'
        ctx.fillText(truncarTexto(ctx, nominadosUnicos.join(', '), colW - 32), rx + 16, ry + 79)
      }
    })
  }

  // --- 8. PIE DE PÁGINA ---
  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'
  ctx.font = '600 20px system-ui, -apple-system, sans-serif'
  ctx.fillText(`Gala de Premios ${anio}  ·  Recuerdo Oficial`, W / 2, H - 56)

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1))
  const dataUrl = canvas.toDataURL('image/png')
  return { blob, dataUrl }
}