export const TAU = Math.PI * 2

// 固定种子让群体里的个体各不相同，又能在暂停、恢复和重绘封面时重现同一帧。
export function seed(i) {
  const n = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return n - Math.floor(n)
}

export function wash(ctx, top, bottom, ...colors) {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom)
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color))
  return gradient
}

export function ellipse(ctx, fill, x, y, rx, ry = rx, angle = 0) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, angle, 0, TAU)
  ctx.fillStyle = fill
  ctx.fill()
}

export function trace(ctx, points) {
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) {
    const p = points[i]
    if (p.length === 2) ctx.lineTo(...p)
    else if (p.length === 4) ctx.quadraticCurveTo(...p)
    else ctx.bezierCurveTo(...p)
  }
}

export function shape(ctx, fill, points) {
  trace(ctx, points)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

export function line(ctx, color, weight, points) {
  trace(ctx, points)
  ctx.strokeStyle = color
  ctx.lineWidth = weight
  ctx.stroke()
}
