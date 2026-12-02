import { gradient, grain, oval, path, pool, rect, stamp, subject, TAU } from './drawing.js'

const glass = ['#327b9b', '#e29b67', '#b75655', '#75b6b3', '#cca44e', '#7a7593', '#436a9a', '#8da8bc']
const lead = '#343745'

function arch(c, radius, top, base) {
  c.beginPath()
  c.moveTo(-radius, base)
  c.lineTo(-radius, top + radius * 1.55)
  c.bezierCurveTo(-radius, top + radius * 0.86, -radius * 0.48, top + radius * 0.28, 0, top)
  c.bezierCurveTo(radius * 0.48, top + radius * 0.28, radius, top + radius * 0.86, radius, top + radius * 1.55)
  c.lineTo(radius, base)
  c.closePath()
}

function rose(c) {
  const radii = [13, 30, 54, 71]
  for (let ring = 2; ring >= 0; ring--) {
    const count = ring === 2 ? 16 : 8
    for (let i = 0; i < count; i++) {
      const a = i * TAU / count
      const b = (i + 1) * TAU / count
      const middle = (a + b) / 2
      const points = [
        radii[ring] * Math.cos(a), radii[ring] * Math.sin(a),
        radii[ring + 1] * Math.cos(a), radii[ring + 1] * Math.sin(a),
        (radii[ring + 1] + 2) * Math.cos(middle), (radii[ring + 1] + 2) * Math.sin(middle),
        radii[ring + 1] * Math.cos(b), radii[ring + 1] * Math.sin(b),
        radii[ring] * Math.cos(b), radii[ring] * Math.sin(b)
      ]
      path(c, points, glass[(ring * 3 + i % 4) % glass.length])
      path(c, [...points, points[0], points[1]], lead, 2)
    }
  }
  oval(c, 0, 0, 13, 13, '#f3ce83')
}

const windowGlass = stamp(c => {
  arch(c, 88, -153, 92)
  c.fillStyle = '#a9c4c0'
  c.fill()
  c.save()
  c.clip()
  for (let row = -5; row < 5; row++) {
    for (let col = -3; col < 4; col++) {
      const x = col * 37 + (Math.abs(row) % 2) * 18.5
      const y = row * 29
      const face = [x, y - 29, x + 18.5, y, x, y + 29, x - 18.5, y]
      path(c, face, glass[Math.abs(col * 5 + row * 3) % glass.length])
      path(c, [...face, face[0], face[1]], lead, 2.8)
      path(c, [x - 10, y - 2, x - 4, y - 8, x - 1, y - 9], '#fff5c44d', 1.3)
    }
  }
  c.translate(0, -28)
  oval(c, 0, 0, 76, 76, lead)
  rose(c)
  c.restore()
  arch(c, 89, -155, 93)
  c.strokeStyle = '#242b37'
  c.lineWidth = 7
  c.stroke()
  arch(c, 96, -168, 98)
  c.strokeStyle = '#827666'
  c.lineWidth = 4
  c.stroke()
}, -100, -172, 200, 274)

export function stainedglass(c, w, t) {
  rect(c, 0, 0, w, 640, gradient(c, 0, 0, w, 640, [[0, '#252c39'], [0.58, '#48505a'], [1, '#2d323d']]))
  const center = w < 600 ? w * 0.5 : w * 0.64
  const scale = Math.min(1.15, w / 440)
  const base = w < 600 ? 258 : 286
  const floor = base + 101 * scale
  for (let y = -22, row = 0; y < floor; y += 43, row++) {
    path(c, [0, y, w, y], '#18232e22', 1)
    for (let x = (row % 2) * 67; x < w; x += 136) path(c, [x, y, x, y + 43], '#18232e22', 1)
  }
  rect(c, 0, floor, w, 640 - floor, gradient(c, 0, floor, 0, 640, [[0, '#555158'], [0.4, '#4e4850'], [1, '#373943']]))
  for (let i = -5; i < 6; i++) path(c, [center + i * 102, floor, center + i * 390 - 90, 650], '#38353d', 1.7)
  for (const d of [11, 32, 68, 126, 202]) path(c, [0, floor + d, w, floor + d], '#39363d', 1.4)
  c.save()
  c.translate(center, base)
  c.scale(scale, scale)
  // 与窗面共用同一铅条和玻璃几何，太阳移动时，地面投影沿斜向被拉长。
  c.save()
  const drift = Math.sin(t * 0.22)
  c.transform(1.02, 0, -0.67 + drift * 0.34, -0.72 - drift * 0.08, 53 + drift * 36, 216)
  c.globalAlpha = 0.42
  windowGlass(c)
  c.restore()
  for (const x of [-288, 288, 0]) {
    c.save()
    c.translate(x, 0)
    if (x) {
      c.scale(0.7, 1)
      c.globalAlpha = 0.39
    }
    arch(c, 123, -204, 106)
    c.fillStyle = '#303440'
    c.fill()
    for (const r of [104, 113, 122]) {
      arch(c, r, -r * 1.67, 99)
      c.lineWidth = 2
      c.strokeStyle = '#74695f'
      c.stroke()
    }
    windowGlass(c)
    rect(c, -127, 97, 254, 7, '#817467')
    c.restore()
  }
  pool(c, 0, -30, 149, 182, 'rgba(255,204,129,' + (0.13 + 0.07 * Math.sin(t * 0.3)) + ')', '#ffd59600')
  const beam = gradient(c, 0, -60, 0, 170, [[0, '#f8d5a610'], [1, '#f8d5a600']])
  path(c, [-66, -65, 51, -65, 137 + drift * 44, 180, 18 + drift * 28, 180], beam)
  for (let i = 0; i < 20; i++) {
    const x = -47 + (i * 31) % 138 + 8 * Math.sin(t * 0.25 + i)
    const y = ((i * 29 + t * (1.6 + i % 3)) % 183) - 78
    oval(c, x, y, 0.8, 0.8, '#f9dfa777')
  }
  c.restore()
  grain(c, w, '#ece4cc21')
}

const spectrum = ['#ed735b', '#ef9854', '#e6bd69', '#90c287', '#56bcba', '#789edc', '#af80c4']

export function prism(c, w, t) {
  rect(c, 0, 0, w, 640, gradient(c, 0, 0, w, 640, [[0, '#141923'], [0.6, '#182832'], [1, '#23282e']]))
  const center = w * (w < 600 ? 0.49 : 0.60)
  pool(c, center, 325, w * 0.62, 245, '#7498a722', '#7498a700')
  grain(c, w, '#a7d4e222')
  c.save()
  subject(c, w, 0.60, w < 600 ? 267 : 312, 470)
  const length = w + 400
  const a = Math.sin(t * 0.47)
  const b = Math.sin(t * 0.29 + 0.9)
  const entryY = -23 + a * 24
  const entryX = -15 - (entryY + 126) * (99 / 205)
  const exitY = entryY + 16 + b * 5
  const exitX = -15 + (exitY + 126) * (137 / 205)
  const incomingY = entryY + length * (0.09 + b * 0.035)
  path(c, [-length, incomingY - 8, entryX, entryY - 3, entryX, entryY + 3, -length, incomingY + 8], '#bce7ff1f')
  path(c, [-length, incomingY, entryX, entryY], '#effbfc', 2.2)
  for (let i = 0; i < spectrum.length; i++) {
    const start = exitY + (i - 3) * 2
    const end = start + length * (-0.245 + i * 0.065 + b * 0.035)
    const color = spectrum[i]
    path(c, [exitX, start - 1, length, end - 0.033 * length, length, end + 0.033 * length, exitX, start + 1], color + 'ac')
    path(c, [exitX, start, length, end], color + 'cc', 1)
  }
  // 同一玻璃实体的后端面、折射路径和前端面依次叠绘，保留透明厚度。
  const front = [-114, 79, -15, -126, 122, 79]
  path(c, [-114, 79, -72, 52, 169, 52, 122, 79], '#8eb4c838')
  path(c, [-15, -126, 31, -152, 169, 52, 122, 79], '#9dbbc754')
  path(c, [-114, 79, -72, 52, 31, -152, -15, -126], '#93b4c72d')
  path(c, [-72, 52, 31, -152, 169, 52, -72, 52], '#c8e6ee65', 1.4)
  path(c, [entryX, entryY - 1, exitX, exitY - 9, exitX + 5, exitY + 9, entryX, entryY + 1], '#e0ffff77')
  path(c, front, gradient(c, -110, 86, 122, -40, [[0, '#4296aa2e'], [0.52, '#c7edff40'], [1, '#99b1cc10']]))
  path(c, [...front, front[0], front[1]], '#d2f1f4dc', 2)
  path(c, [-114, 79, -72, 52, 169, 52, 122, 79], '#eaffff9e', 1)
  path(c, [-15, -126, 31, -152], '#e3fffeb5', 1.5)
  pool(c, exitX, exitY, 23, 16, '#f2fbff77', '#f2fbff00')
  for (let i = 0; i <= 54; i++) {
    const angle = Math.PI * (0.105 + i / 70)
    const radius = 179
    const end = radius + (i % 6 === 0 ? 9 : 3)
    path(c, [Math.cos(angle) * radius, 38 + Math.sin(angle) * radius * 0.27, Math.cos(angle) * end, 38 + Math.sin(angle) * end * 0.27], '#a7cbd192', 0.9)
  }
  c.restore()
}
