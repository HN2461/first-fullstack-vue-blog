import { gradient, grain, oval, path, pool, rect, stamp, subject } from './drawing.js'

function crane(c, x, y, scale, angle, fold, warm) {
  const colors = warm
    ? ['#fff1d6', '#dfceab', '#b59d81', '#edaf90', '#ae6353']
    : ['#fff8e6', '#e4d8c3', '#9faaa5', '#d1d5c7', '#879892']
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(scale, scale)
  const tipY = -85 - fold * 61
  const frontY = 45 + fold * 73
  // 两片翅分别绕上、下折痕投影，颈和细长的尾部随整只鹤一起滑翔。
  path(c, [-31, 5, -115, tipY, 14, -19], colors[2])
  path(c, [-115, tipY, 43, -17, 14, -19], colors[1])
  path(c, [-43, 9, -183, -48, -28, -10], colors[1])
  path(c, [-183, -48, 11, 19, -43, 9], colors[2])
  path(c, [9, 12, 83, -87, 111, -101, 70, -49, 44, 5], colors[0])
  path(c, [9, 12, 70, -49, 97, -91, 43, 16], colors[2])
  path(c, [83, -87, 111, -101, 134, -79, 107, -85], colors[1])
  path(c, [111, -101, 134, -79, 111, -88], colors[4])
  path(c, [-68, -8, -8, -26, 44, 5, 4, 24], colors[0])
  path(c, [-68, -8, 4, 24, -29, 15], colors[4])
  path(c, [-52, -6, 31, 2, -40 - fold * 17, frontY], colors[3])
  path(c, [31, 2, 12, 16, -40 - fold * 17, frontY], colors[1])
  path(c, [-52, -6, 31, 2], '#fff6dcb0', 1.2)
  c.restore()
}

export function origami(c, w, t) {
  rect(c, 0, 0, w, 640, gradient(c, 0, 640, w, 0, [[0, '#695865'], [0.48, '#bb7f73'], [1, '#f4ad86']]))
  const sunX = w * 0.67
  oval(c, sunX, 203, 135, 135, '#eec19a')
  grain(c, w, '#392e391d')
  // 缓慢横移的剪纸山脊为纸鹤的飞行提供近远参照。
  for (let layer = 0; layer < 4; layer++) {
    const points = [-20, 640]
    for (let x = -20; x < w + 21; x += 8) {
      const dx = x + t * (1 + layer * 0.7)
      const y = 380 + layer * 54 + 38 * Math.sin(dx / (178 - layer * 17) + layer * 1.7) + 17 * Math.sin(dx / 70 + layer)
      points.push(x, y)
    }
    points.push(w + 20, 640)
    path(c, points, ['#b88a84', '#96757b', '#736475', '#4d5362'][layer])
  }
  const focus = w < 600 ? w * 0.51 : w * 0.655
  const s = Math.min(1.15, w / 410)
  crane(c, focus - 200 * s + 17 * Math.sin(t * 0.18), 159 + 9 * Math.cos(t * 0.41), s * 0.32, -0.08, Math.sin(t * 1.7 + 1), false)
  crane(c, focus + 124 * s + 23 * Math.cos(t * 0.21), 126 + 10 * Math.sin(t * 0.37), s * 0.48, -0.21, Math.sin(t * 1.4), false)
  crane(c, focus + 17 * Math.sin(t * 0.26), 276 + 13 * Math.sin(t * 0.6), s, -0.09 + 0.045 * Math.sin(t * 0.46), Math.sin(t * 1.45 + 0.5), true)
}

const textile = ['#1a4d52', '#cc744b', '#eec38c', '#456b65', '#983f34', '#d69960']

function clothColor(row, col) {
  const diamond = Math.abs((col % 16) - 8) + Math.abs((row % 16) - 8)
  if (diamond < 3) return textile[2]
  if (diamond === 4 || diamond === 8) return textile[4]
  if (diamond < 8) return textile[1]
  return row % 16 > 11 ? textile[3] : textile[0]
}

const textileTile = stamp(c => {
  const cellWidth = 7.25
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16;) {
      const color = clothColor(row, col)
      let end = col + 1
      while (end < 16 && clothColor(row, end) === color) end++
      rect(c, col * cellWidth, row * 8, (end - col) * cellWidth, 8, color)
      col = end
    }
    path(c, [0, 1 + row * 8, 116, 1 + row * 8], '#ffe8ad3a', 1)
  }
  for (let col = 1; col < 116; col += cellWidth / 2) path(c, [col, 0, col, 128], '#fce1ac30', 0.9)
}, 0, 0, 116, 128)

function wood(c, x, y, w, h) {
  rect(c, x, y, w, h, gradient(c, x, y, x + w, y, [[0, '#492e2b'], [0.18, '#be865c'], [0.4, '#946044'], [1, '#50372f']]))
  for (let i = 1; i <= 3; i++) path(c, [x + 4 * i, y, x + 2 * i, y + h * 0.52, x + 4 * i, y + h], '#d7a77c44', 0.7)
}

export function loom(c, w, t) {
  rect(c, 0, 0, w, 640, gradient(c, 0, 0, w, 640, [[0, '#482e35'], [0.58, '#794b3c'], [1, '#422a2c']]))
  pool(c, w * 0.61, 200, w * 0.71, 470, '#cf98694d', '#cf986900')
  grain(c, w, '#e5b48139')
  subject(c, w, 0.64, w < 600 ? 262 : 314, 470)
  c.rotate(-0.055)
  wood(c, -202, -354, 25, 770)
  wood(c, 177, -354, 25, 770)
  // 交错抬起的奇偶两组经线给梭子让道，换向后下一根纬纱随筘座归位。
  const phase = t * 1.25
  const beat = (1 + Math.cos(phase * 2)) * 0.5
  for (let i = 0; i <= 63; i++) {
    const x = (i - 31.5) * 5.4
    const spread = Math.sin(phase) * (i % 2 ? 1 : -1)
    path(c, [x * 0.84, -350, x - spread * 2.4, -65 + spread * 5, x, 16], i % 4 ? '#e0c397' : '#95785e', i % 4 ? 1.45 : 2.4)
  }
  c.save()
  c.beginPath()
  c.rect(-174, 5, 348, 370)
  c.clip()
  const pass = phase / Math.PI + 0.5
  const progress = Math.max(0, (pass % 1 - 0.72) / 0.28)
  const feed = ((Math.floor(pass) + progress * progress * (3 - 2 * progress)) * 8) % 128
  for (let row = -1; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      c.save()
      c.translate(-174 + col * 116, 5 + row * 128 + feed)
      textileTile(c)
      c.restore()
    }
  }
  c.restore()
  rect(c, -198, -96 + beat * 16, 396, 10, '#47372e')
  rect(c, -198, -96 + beat * 16, 396, 2, '#d4a775')
  for (let i = 0; i < 52; i++) rect(c, -170 + i * 6.6, -89 + beat * 16, 1.2, 32, '#997858')
  const shuttleX = Math.sin(phase) * 118
  path(c, [-167, 5, shuttleX - 28, -28], '#e7b674', 1.7)
  c.translate(shuttleX, -32 + 4 * beat)
  path(c, [-62, 4, -43, -8, 34, -11, 62, -4, 45, 8, -33, 12], '#3f2a27')
  path(c, [-62, 2, -38, -11, 34, -14, 62, -6, 34, 4, -40, 7], '#c9915d')
  oval(c, -1, -3, 32, 6, '#624235', -0.06)
  for (let i = 0; i < 13; i++) path(c, [-20 + i * 3, -8, -18 + i * 3, 0], '#f1c67b', 2)
}
