const turn = Math.PI * 2

function reedLeaf(ctx, x, y, angle, length, ink) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(length * 0.45, -length * 0.15, length, -length * 0.05)
  ctx.quadraticCurveTo(length * 0.53, length * 0.08, 0, 0)
  ctx.fill()
  ctx.restore()
}

function bambooWind(ctx, seconds, narrow) {
  const breeze = Math.sin(seconds * 0.84) + 0.55 * Math.sin(seconds * 1.48)
  for (const [x, y, reach, direction] of [[1130, 163, 122, -1], [1184, 508, 149, -1], [253, 204, 93, 1], [932, 373, 94, -1]]) {
    const tipX = x + direction * reach
    const tipY = y - reach * 0.43 + breeze * 8
    ctx.strokeStyle = '#486556'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + direction * 36, y - 37, tipX, tipY)
    ctx.stroke()
    for (let i = 1; i <= 8; i++) {
      const t = i / 8
      const angle = (direction < 0 ? Math.PI : 0) + (i % 2 ? 0.73 : -0.56)
      reedLeaf(ctx, x + (tipX - x) * t, y + (tipY - y) * t - Math.sin(t * Math.PI) * 9,
        angle + t * breeze * 0.13, 25 + (i % 3) * 7, '#496855')
    }
  }
  // 飘叶穿过整幅山谷，窄屏的中央裁切也能看到风向。
  for (let i = 0; i < (narrow ? 8 : 11); i++) {
    const phase = i * 2.73
    const fall = (seconds * (23 + i % 4 * 4) + i * 119) % 990
    const x = ((i * 191 + fall * 0.82) % 1620) - 80 + 27 * Math.sin(seconds + phase)
    reedLeaf(ctx, x, fall - 52 + 11 * Math.sin(seconds * 1.4 + phase),
      0.6 + Math.sin(seconds * 1.16 + phase) * 1.04, 18 + i % 4 * 3, 'rgba(72,99,73,.68)')
  }
}

function instrument(ctx, seconds) {
  ctx.translate(881, 445)
  const rotations = [-0.24 + seconds * 0.05, 1.28 - seconds * 0.031]
  for (let i = 0; i < rotations.length; i++) {
    ctx.save()
    ctx.rotate(rotations[i])
    const radius = i ? 211 : 298
    ctx.strokeStyle = i ? '#ad8850' : '#ccb276'
    ctx.lineWidth = i ? 3.5 : 5
    ctx.beginPath()
    ctx.moveTo(-radius * 0.48, 0)
    ctx.lineTo(radius, 0)
    ctx.stroke()
    // 每根指臂末端携带独立星球，顺逆转速不同，显示机械星轨的相对运动。
    ctx.fillStyle = i ? '#75a8a9' : '#ceb275'
    ctx.beginPath()
    ctx.arc(radius - 7, 0, i ? 10 : 15, 0, turn)
    ctx.fill()
    ctx.fillStyle = '#f2e2b4'
    ctx.beginPath()
    ctx.arc(radius - 11, -4, i ? 2.5 : 4, 0, turn)
    ctx.fill()
    ctx.restore()
  }
  ctx.save()
  ctx.rotate(seconds * 0.13)
  ctx.strokeStyle = '#e1bb75'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let tooth = 0; tooth < 30; tooth++) {
    for (const [part, radius] of [[0, 41], [0.18, 49], [0.55, 49], [0.75, 41]]) {
      const angle = (tooth + part) * turn / 30
      const x = Math.cos(angle) * radius
      const y = Math.sin(angle) * radius
      if (!tooth && !part) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  }
  ctx.closePath()
  ctx.fillStyle = '#665638'
  ctx.fill()
  ctx.stroke()
  for (let i = 0; i < 6; i++) {
    ctx.rotate(turn / 6)
    ctx.fillStyle = '#2e3934'
    ctx.fillRect(14, -2.5, 17, 5)
  }
  ctx.fillStyle = '#ccac6c'
  ctx.beginPath()
  ctx.arc(0, 0, 10, 0, turn)
  ctx.fill()
  ctx.restore()
}

/**
 * 将水墨竹林或黄铜星轨的动画与居中裁切的作品封面对齐。
 * @param {CanvasRenderingContext2D} ctx 已清空的透明画布上下文。
 * @param {number} width 画布像素宽度。
 * @param {number} height 画布像素高度。
 * @param {number} seconds 有效播放时间；暂停时保持原帧。
 * @param {string} scene 作品场景标识。
 * @param {boolean} narrow 是否使用移动端较少的飞叶。
 * @returns {void} 仅绘制指定作品；未知标识和零尺寸画布跳过。
 */
export function drawAtelier(ctx, width, height, seconds, scene, narrow) {
  if (!width || !height || !['bamboo', 'gear'].includes(scene)) return
  const scale = Math.max(width / 1440, height / 900)
  ctx.save()
  ctx.translate((width - 1440 * scale) / 2, (height - 900 * scale) / 2)
  ctx.scale(scale, scale)
  if (scene === 'bamboo') bambooWind(ctx, seconds, narrow)
  else instrument(ctx, seconds)
  ctx.restore()
}
