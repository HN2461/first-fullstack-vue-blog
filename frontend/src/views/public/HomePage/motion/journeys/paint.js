export const TAU = 2 * Math.PI

// 固定种子的纹理让同一片云、浪花或星点在两帧之间保留自己的形状。
export function noise(seed) {
  const value = Math.sin(seed * 128.47 + 17.2) * 39827.179
  return value - Math.floor(value)
}

export function linear(ctx, x1, y1, x2, y2, stops) {
  const gradient = ctx.createLinearGradient(x1, y1, x2, y2)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  return gradient
}

export function glow(ctx, x, y, radius, stops) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}

export function oval(ctx, x, y, rx, ry, color, rotation = 0) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, rotation, 0, TAU)
  ctx.fill()
}

export function line(ctx, points, color, width = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
  ctx.stroke()
}

export function polygon(ctx, points, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
  ctx.closePath()
  ctx.fill()
}

// 曲线以端点和三阶控制点记谱，多处共用的轮廓可以原样用作剪裁与描边。
export function curve(ctx, start, segments, fill, stroke, width = 1) {
  ctx.beginPath()
  ctx.moveTo(...start)
  for (const segment of segments) ctx.bezierCurveTo(...segment)
  if (fill) {
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
}

export function backdrop(ctx, stops) {
  ctx.fillStyle = linear(ctx, 0, 0, 0, 625, stops)
  ctx.fillRect(0, 0, 1000, 625)
}
