import { gradient, grain, oval, path, pool, rect, subject, TAU } from './drawing.js'

function hare(c, phase) {
  const stride = Math.sin(phase)
  c.save()
  c.translate(0, -4 * Math.max(0, Math.cos(phase)))
  c.rotate(stride * 0.11)
  const ink = '#37343a'
  oval(c, -3, 0, 14, 8, ink, -0.12)
  oval(c, 10, -5, 8, 6, ink, -0.26)
  oval(c, 8, -12, 2.2, 9, ink, -0.7 + 0.1 * stride)
  oval(c, 13, -12, 2, 8, ink, -0.35 + 0.13 * stride)
  oval(c, -16, -2, 4, 4, ink)
  path(c, [-9, 0, -14, 7, -14 - 8 * stride, 12 - 2 * stride, -11 - 9 * stride, 12], ink, 3.8)
  path(c, [4, 0, 8 + 2 * stride, 5, 14 + 9 * stride, 7 + 3 * stride], ink, 2.6)
  c.restore()
}

function drumWall(c, y, height, fill) {
  c.beginPath()
  c.moveTo(-149, y)
  c.bezierCurveTo(-149, y + 40, 149, y + 40, 149, y)
  c.lineTo(149, y + height)
  c.bezierCurveTo(149, y + height + 40, -149, y + height + 40, -149, y + height)
  c.closePath()
  c.fillStyle = fill
  c.fill()
}

export function zoetrope(c, w, t) {
  rect(c, 0, 0, w, 640, gradient(c, 0, 640, w, 0, [[0, '#241b26'], [0.55, '#55404b'], [1, '#86615d']]))
  pool(c, w * 0.66, 207, w * 0.49, 250, '#ecc5a447', '#ecc5a400')
  grain(c, w, '#fff0bf20')
  subject(c, w, 0.64, w < 600 ? 265 : 320, 410)
  pool(c, 8, 152, 160, 16, '#1e1729a6', '#1e172900')
  const brass = gradient(c, -90, 0, 90, 0, [[0, '#725240'], [0.27, '#b78857'], [0.46, '#efc688'], [0.75, '#aa794e'], [1, '#654638']])
  oval(c, 0, 142, 88, 17, '#30212b')
  oval(c, 0, 137, 90, 15, brass)
  oval(c, 0, 131, 71, 11, '#644c44')
  path(c, [-15, 55, -13, 100, -21, 117, -51, 130, -65, 132, 64, 132, 49, 128, 19, 116, 12, 99, 14, 55], brass)
  for (const [y, rx] of [[69, 21], [102, 17], [115, 22]]) oval(c, 0, y, rx, 4, brass)
  const drum = gradient(c, -149, 0, 149, 0, [[0, '#50333a'], [0.25, '#925b4b'], [0.68, '#bd7952'], [1, '#62403c']])
  oval(c, 0, -102, 149, 32, '#b38358')
  oval(c, 0, -103, 144, 27, '#392d35')
  oval(c, 0, -101, 129, 19, '#4c3940')
  drumWall(c, -102, 124, drum)
  drumWall(c, -56, 63, '#c8a16f')
  const turn = t * 0.53
  // 沿椭圆透视放置逐帧剪影；走到一侧的图案变窄并转到筒背。
  for (let i = 0; i < 16; i++) {
    const angle = i * TAU / 16 + turn
    const z = Math.cos(angle)
    if (z <= 0.025) continue
    c.save()
    c.translate(149 * Math.sin(angle), z * 30)
    c.scale(z, 1)
    path(c, [-22, -55, -22, 6], '#754d40', 2.2)
    rect(c, -1.8, -98, 3.6, 33, '#30272e')
    for (let j = 0; j < 4; j++) oval(c, -15 + 8 * j, -48, 1.4, 1.4, '#765943')
    c.translate(0, -23)
    c.scale(0.96, 0.96)
    hare(c, i * TAU / 8 + t * 2.9)
    path(c, [-20, 21, 22, 21], '#916743', 1.1)
    c.restore()
  }
  drumWall(c, -104, 3, brass)
  drumWall(c, -61, 5, brass)
  drumWall(c, 8, 4, brass)
  drumWall(c, 21, 8, brass)
}

function leaf(c, x, y, radius, length, angle, color) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(0, -4)
  c.bezierCurveTo(radius * 0.65, -2, radius, length * 0.46, radius * 0.28, length * 0.93)
  c.bezierCurveTo(-radius * 0.2, length * 1.25, -radius, length * 0.65, -radius * 0.85, length * 0.37)
  c.bezierCurveTo(-radius * 0.7, length * 0.04, -radius * 0.24, -1, 0, -4)
  c.fillStyle = color
  c.fill()
  c.restore()
}

function mobileTree(c, t, shadow) {
  const wire = shadow ? '#5b554b' : '#383c39'
  const colors = shadow ? Array(6).fill(wire) : ['#273c42', '#c84e37', '#d6a332', '#2c6a76', '#d7714d', '#3e4740']
  const sway = Math.sin(t * 0.38) * 0.08
  c.rotate(sway)
  path(c, [0, -540, 0, -116], wire, 1.7)
  function branch(x, y, left, right, tilt, depth) {
    const leftX = x - left * Math.cos(tilt)
    const leftY = y - left * Math.sin(tilt) + depth
    const rightX = x + right * Math.cos(tilt)
    const rightY = y + right * Math.sin(tilt) - depth
    c.beginPath()
    c.moveTo(leftX, leftY)
    c.quadraticCurveTo(x - left * 0.52, y - 10, x, y)
    c.quadraticCurveTo(x + right * 0.48, y + 8, rightX, rightY)
    c.lineWidth = 2.4
    c.strokeStyle = wire
    c.stroke()
    oval(c, x, y, 3.3, 3.3, wire)
    return [leftX, leftY, rightX, rightY]
  }
  function weight(x, y, length, radius, size, angle, color) {
    const end = x + Math.sin(angle) * length
    path(c, [x, y, end, y + length], wire, 1.2)
    leaf(c, end, y + length, radius, size, angle - 0.06, color)
  }
  const [lx, ly, rx, ry] = branch(0, -116, 121, 90, 0.13 + 0.1 * Math.sin(t * 0.54), 14)
  weight(lx, ly, 47, 37, 62, -0.29 + 0.16 * Math.cos(t * 0.53), colors[1])
  path(c, [rx, ry, rx, ry + 74], wire, 1.5)
  const [ax, ay, bx, by] = branch(rx, ry + 74, 119, 69, -0.18 + 0.15 * Math.sin(t * 0.43 + 1), 13)
  weight(bx, by, 37, 25, 55, 0.33 - 0.18 * Math.sin(t * 0.65), colors[0])
  path(c, [ax, ay, ax - 4, ay + 40], wire, 1.4)
  const [cx, cy, dx, dy] = branch(ax - 4, ay + 40, 77, 65, 0.26 + 0.1 * Math.sin(t * 0.51 + 2), -10)
  weight(cx, cy, 28, 26, 47, -0.28 + 0.13 * Math.cos(t * 0.7), colors[2])
  path(c, [dx, dy, dx, dy + 47], wire, 1.35)
  const [ex, ey, fx, fy] = branch(dx, dy + 47, 39, 55, -0.16 + 0.15 * Math.sin(t * 0.7), 7)
  weight(ex, ey, 13, 16, 32, -0.08 + 0.2 * Math.cos(t * 0.47), colors[4])
  weight(fx, fy, 17, 23, 47, 0.26 + 0.18 * Math.sin(t * 0.76), colors[3])
}

export function mobile(c, w, t) {
  rect(c, 0, 0, w, 640, gradient(c, 0, 0, w, 640, [[0, '#ede8d8'], [0.64, '#e8d7b7'], [1, '#c1b292']]))
  path(c, [0, 0, w * 0.21, 0, w * 0.78, 640, w * 0.63, 640], '#fffae32e')
  path(c, [w * 0.26, 0, w * 0.31, 0, w * 0.88, 640, w * 0.83, 640], '#fff9de29')
  grain(c, w, '#756a483a')
  subject(c, w, 0.60, w < 600 ? 259 : 291, 430)
  c.save()
  c.transform(1.04, 0.07, -0.16, 1.03, 46, 34)
  c.globalAlpha = 0.15
  mobileTree(c, t, true)
  c.restore()
  mobileTree(c, t, false)
}
