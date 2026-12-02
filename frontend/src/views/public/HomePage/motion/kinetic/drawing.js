export const TAU = Math.PI * 2

export function rect(c, x, y, w, h, fill) {
  c.fillStyle = fill
  c.fillRect(x, y, w, h)
}

export function path(c, points, color, weight = 0) {
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  if (weight) {
    c.strokeStyle = color
    c.lineWidth = weight
    c.stroke()
  } else {
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
}

export function oval(c, x, y, rx, ry, color, rotation = 0) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, rotation, 0, TAU)
  c.fillStyle = color
  c.fill()
}

export function gradient(c, x1, y1, x2, y2, stops) {
  const g = c.createLinearGradient(x1, y1, x2, y2)
  stops.forEach(([offset, color]) => g.addColorStop(offset, color))
  return g
}

export function pool(c, x, y, rx, ry, core, rim) {
  c.save()
  c.translate(x, y)
  c.scale(rx, ry)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, core)
  g.addColorStop(1, rim)
  rect(c, -1, -1, 2, 2, g)
  c.restore()
}

export function subject(c, width, xRatio, y, span) {
  const scale = Math.min(1.16, width / span)
  c.translate(width * (width < 600 ? 0.5 : xRatio), y)
  c.scale(scale, scale)
}

// 织物和彩窗中多次出现的静态细节按画布缓存。打印封面等没有离屏画布的
// 环境沿用矢量绘制，浏览器切换或卸载画布后缓存可一起回收。
export function stamp(draw, x, y, width, height) {
  const buffers = new WeakMap()
  return c => {
    if (!buffers.has(c)) {
      const surface = typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(width * 2, height * 2)
        : c.canvas?.ownerDocument?.createElement('canvas')
      const buffer = surface?.getContext('2d')
      if (buffer) {
        surface.width = width * 2
        surface.height = height * 2
        buffer.scale(2, 2)
        buffer.translate(-x, -y)
        draw(buffer)
      }
      buffers.set(c, buffer ? surface : null)
    }
    const surface = buffers.get(c)
    if (surface) c.drawImage(surface, x, y, width, height)
    else draw(c)
  }
}

// 固定的纤维位置使静止画面和 WebP 封面一致，也避免播放时随机噪点闪烁。
export function grain(c, w, color) {
  c.fillStyle = color
  for (let i = 1; i <= 270; i++) {
    c.fillRect((i * 157.51) % w, (i * 87.183 + i * i * 0.071) % 640, 0.6 + i % 3, 0.8)
  }
}
