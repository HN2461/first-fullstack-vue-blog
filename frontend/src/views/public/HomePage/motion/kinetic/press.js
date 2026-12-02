import { gradient, grain, oval, path, pool, rect, subject, TAU } from './drawing.js'

function flywheel(c, angle) {
  c.save()
  c.translate(101, -114)
  c.scale(0.83, 1)
  c.rotate(angle)
  for (let i = 0; i < 6; i++) {
    c.rotate(TAU / 6)
    c.beginPath()
    c.moveTo(-6, -7)
    c.bezierCurveTo(-13, -27, -18, -46, -8, -68)
    c.lineTo(4, -68)
    c.bezierCurveTo(-2, -50, 3, -29, 7, -7)
    c.fillStyle = '#394845'
    c.fill()
  }
  c.beginPath()
  c.arc(0, 0, 69, 0, TAU)
  c.lineWidth = 12
  c.strokeStyle = '#3d4741'
  c.stroke()
  c.beginPath()
  c.arc(0, 0, 74, 0, TAU)
  c.lineWidth = 2.2
  c.strokeStyle = '#b8a47b'
  c.stroke()
  oval(c, 0, 0, 13, 13, '#a68d60')
  oval(c, 0, 0, 6, 6, '#49504a')
  c.restore()
}

function sunprint(c, x, y) {
  c.save()
  c.translate(x, y)
  const ink = '#aa4538'
  oval(c, 0, -3, 14, 12, ink)
  for (let n = 0; n < 12; n++) {
    const a = n * TAU / 12
    path(c, [Math.cos(a) * 19, -3 + Math.sin(a) * 17, Math.cos(a) * 24, -3 + Math.sin(a) * 20], ink, 2)
  }
  for (let i = 0; i < 4; i++) {
    const len = 27 - i * 3
    path(c, [-len, 24 + i * 4, len, 24 + i * 4], '#36635c', 1.8)
  }
  c.restore()
}

export function typepress(c, w, t) {
  rect(c, 0, 0, w, 640, gradient(c, 0, 0, w, 640, [[0, '#c6b99a'], [0.62, '#e8d5ab'], [1, '#a5957e']]))
  grain(c, w, '#6c61413b')
  const floor = w < 600 ? 364 : 432
  rect(c, 0, floor, w, 640 - floor, '#ad9c80')
  for (let i = 0; i < 6; i++) path(c, [0, floor + i * i * 8, w, floor + i * i * 8], '#7e746231', 1)
  subject(c, w, 0.64, w < 600 ? 249 : 300, 470)
  pool(c, 14, 163, 196, 16, '#5147376b', '#51473700')
  const phase = t * 1.58
  const press = Math.pow((1 + Math.cos(phase)) * 0.5, 2)
  const headY = -39 + 41 * press
  const iron = gradient(c, -99, -158, 100, 154, [[0, '#617368'], [0.36, '#384c47'], [0.8, '#223933'], [1, '#4b5e4e']])
  // 后方飞轮与偏心连杆共享相位；压盘抬起后纸带进给一个图案间距。
  flywheel(c, phase)
  path(c, [-112, 142, -91, 112, -88, -116, -75, -150, -46, -170, 40, -171, 62, -154, 62, -134, 18, -131, 11, -147, -45, -146, -58, -127, -58, -42, -43, 46, 35, 79, 65, 132, 82, 143], iron)
  path(c, [-79, -33, -79, -115, -65, -144, -44, -157, 36, -157], '#93a28b', 2)
  rect(c, -124, 142, 220, 12, '#293b34')
  rect(c, -130, 154, 233, 7, '#536150')
  rect(c, -9, -143, 30, 91, '#344b42')
  rect(c, 0, -141, 5, 74, '#879584')
  rect(c, -8, -85, 26, headY + 90, '#a58e66')
  for (let i = -79; i < headY - 2; i += 6) path(c, [-7, i, 18, i - 5], '#5f6450', 1.4)
  path(c, [-94, 28, 97, 28, 118, 42, -82, 42], '#c2ad80')
  rect(c, -85, 42, 201, 12, '#263b36')
  // 把出纸面裁到导轨以内。纸带回卷时，首尾的印花位置恰好重合。
  c.save()
  c.transform(1, 0, 0.48, 0.70, 0, 25)
  c.beginPath()
  c.rect(-33, 0, 80, 148)
  c.clip()
  rect(c, -33, 0, 80, 148, '#f5e5bf')
  const cycle = (phase % TAU) / TAU
  const advance = Math.max(0, Math.min(1, (cycle - 0.22) / 0.48))
  const offset = 81 * advance * advance * (3 - 2 * advance)
  for (let pos = -81; pos < 200; pos += 81) {
    sunprint(c, 6, pos + 12 + offset)
    path(c, [-30, pos + 55 + offset, 44, pos + 55 + offset], '#cfbd97', 1)
  }
  c.restore()
  path(c, [-63, headY, -51, headY - 12, 60, headY - 12, 80, headY, 81, headY + 10, -62, headY + 10], iron)
  rect(c, -57, headY + 9, 131, 8, '#a38b63')
  for (let i = 0; i < 19; i++) rect(c, -52 + 6.5 * i, headY + 17, 5.2, 6, '#544636')
  const pinX = 101 + 39 * Math.cos(phase)
  const pinY = -114 + 48 * Math.sin(phase)
  path(c, [pinX, pinY, 19, headY - 13], '#3f5149', 9)
  path(c, [pinX, pinY, 19, headY - 13], '#a39f83', 2)
  for (const [x, y] of [[pinX, pinY], [19, headY - 13], [-73, -71], [-71, 81]]) {
    oval(c, x, y, 6, 6, '#ad966d')
    path(c, [x - 3, y + 1, x + 3, y - 1], '#514b38', 1.2)
  }
}
