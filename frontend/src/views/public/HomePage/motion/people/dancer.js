import { ink, line, linear, oval, polygon } from './illustration.js'

function plum(c, x, y, scale) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  for (let n = 0; n < 5; n++) {
    c.rotate(2 * Math.PI / 5)
    oval(c, 0, -2.5, 2.7, 3.3, '#d6929e')
  }
  oval(c, 0, 0, 1.3, 1.3, '#f5dca5')
  c.restore()
}

export function moonGarden(c, { left, right, top, bottom }) {
  c.fillStyle = linear(c, 0, top, 0, bottom, [[0, '#111e3b'], [0.32, '#273b56'], [0.68, '#66586a'], [1, '#182e40']])
  c.fillRect(left, top, right - left, bottom - top)
  oval(c, 18, -215, 121, 121, '#8492a1')
  oval(c, 18, -215, 116, 116, '#e8cfb0')
  oval(c, 24, -221, 106, 106, linear(c, 0, -325, 40, -100, [[0, '#f9ebcb'], [1, '#ebc9ab']]))
  // 云头的细线借用戏台软景的装饰纹样，只出现在月轮两侧的留白里。
  c.save()
  c.translate(-202, -218)
  ink(c, 'M-148 18 Q-110 19 -90 9 Q-73 0 -58 6 Q-41 12 -29 2 Q-16 -10 -26 -16 Q-33 -21 -39 -14 Q-40 -10 -36 -9 M-87 15 Q-65 3 -51 11 Q-32 21 -13 4 Q-2 -5 21 -4 M-117 26 Q-89 25 -79 20 M-4 0 Q12 -10 42 -8', null, '#82909a', 1)
  c.restore()
  for (let layer = 0; layer < 3; layer++) {
    const h = [-108, -63, -31][layer]
    const points = [[left - 15, bottom + 2]]
    for (let i = Math.floor(left / 14); i <= Math.ceil(right / 14); i++) {
      const ridge = 14 * Math.sin(i * 0.19 + layer * 1.9) + 12 * Math.sin(i * 0.58 + layer) + 6 * Math.cos(i * 1.28)
      points.push([i * 14, h + ridge])
    }
    points.push([right + 15, bottom + 2])
    polygon(c, points, ['#8e8491', '#626579', '#3e5265'][layer])
  }
  c.fillStyle = linear(c, 0, -6, 0, bottom, [[0, '#764e5a'], [0.08, '#4b3b51'], [1, '#202c42']])
  c.fillRect(left, -6, right - left, bottom + 7)
  line(c, [[left, -4], [right, -4]], '#c09a8b', 1.6)
  c.save()
  c.translate(145, -330)
  ink(c, 'M150 -22 Q105 -5 66 2 Q43 7 22 28 Q2 49 -33 45 L-17 41 Q2 33 15 18 Q-6 24 -22 13 Q-5 18 15 12 Q37 10 55 -5 Q33 -3 15 -20 Q32 -9 65 -12 Q96 -12 150 -39Z', '#293345')
  ink(c, 'M35 9 Q39 -3 30 -16 M6 29 Q0 30 -9 26 M70 -8 Q75 3 94 10 M-20 42 Q-26 40 -33 34', null, '#343746', 2)
  for (const [x, y, s] of [[31,-13,.96],[15,-19,.72],[2,21,.65],[-10,25,.84],[-23,14,.6],[87,7,.82],[-30,37,.72],[51,1,.68],[15,26,.7]]) plum(c, x, y, s)
  c.restore()
  oval(c, -4, 0, 72, 5.8, '#483b4d')
}

function headdress(c, turn) {
  c.save()
  c.translate(-1, -202)
  c.rotate(turn * 0.11 - 0.04)
  // 花旦的片子、点翠、绒球与珠串围绕眉眼，缩到竖屏仍保留鬓边剪影。
  ink(c, 'M-16 -32 Q-34 -61 -4 -66 Q22 -66 24 -43 Q31 -20 19 -11 L13 -17 L11 -2 L-11 -5 L-19 -16Z', '#202838')
  ink(c, 'M-12 -13 L3 -12 L8 2 L-6 7 L-13 1Z', '#e7b5a5')
  ink(c, 'M-17 -39 Q-17 -52 0 -51 Q17 -49 16 -32 L19 -24 L15 -23 Q11 -10 1 -9 Q-9 -11 -14 -22 Q-23 -26 -17 -39Z', '#fff0d7')
  ink(c, 'M-18 -42 Q-13 -56 5 -52 Q15 -52 17 -39 Q10 -41 8 -45 Q0 -40 -2 -47 Q-9 -45 -9 -35 Q-14 -37 -15 -29Z', '#2d2933')
  ink(c, 'M-12 -36 Q-7 -39 -2 -32 L-7 -31Z M3 -32 Q9 -39 15 -38 Q11 -33 8 -31Z', '#c96676')
  ink(c, 'M-11 -34 Q-7 -31 -3 -33 M4 -32 Q10 -31 14 -36 M-5 -23 Q-1 -24 2 -22 M0 -18 Q4 -20 7 -20 Q4 -15 0 -18Z', null, '#63414d', 1.25)
  for (let n = 0; n < 9; n++) {
    const a = Math.PI * (1.03 + n * 0.118)
    const x = 23 * Math.cos(a)
    const y = -36 + 25 * Math.sin(a)
    oval(c, x, y, 4.5, 6, n % 2 ? '#54a9ad' : '#ce6278', a + Math.PI / 2)
    oval(c, x, y - 1.4, 2.1, 2.1, '#f8d88d')
  }
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    ink(c, 'M12 -53 Q21 -70 35 -70 Q32 -60 18 -53 Q28 -58 36 -54 Q32 -48 19 -48', '#5eb3b6', '#e6bf80', 1.1)
    line(c, [[22, -48], [27 + turn * 2, -23], [27 + turn * 4, -7]], '#e9c88c', 1)
    for (let n = 0; n < 6; n++) oval(c, 23 + n * 0.9 + turn * n * 0.55, -43 + n * 6, 1.7, 2, '#efe3c8')
    c.restore()
  }
  c.restore()
}

function sleeve(c, side, phase, near) {
  const swing = Math.sin(phase)
  const follow = Math.sin(phase - 0.85)
  c.save()
  c.scale(side, 1)
  const wristX = 66 + 17 * Math.cos(phase)
  const wristY = -187 - 34 * swing
  const elbowX = 39 + 8 * Math.cos(phase)
  const elbowY = -166 - 15 * swing
  c.beginPath()
  c.moveTo(10, -205)
  c.quadraticCurveTo(elbowX, elbowY - 12, wristX, wristY - 5)
  c.lineTo(wristX + 4, wristY + 8)
  c.quadraticCurveTo(elbowX + 6, elbowY + 13, 13, -181)
  c.closePath()
  c.fillStyle = near ? '#c95879' : '#9c496c'
  c.fill()
  line(c, [[17, -195], [elbowX, elbowY + 3], [wristX - 3, wristY + 1]], '#efae96', 1.5)
  // 袖口由腕关节定位，袖梢使用滞后相位。扬袖、翻腕、落袖始终连在同一条绸带上。
  const crest = -204 - 58 * follow
  const tip = -146 - 74 * Math.sin(phase - 1.4)
  c.beginPath()
  c.moveTo(wristX, wristY - 5)
  c.bezierCurveTo(wristX + 27, wristY - 27, 125, crest - 23, 151, crest - 7)
  c.bezierCurveTo(186, crest + 8, 155, tip - 18, 113, tip)
  c.bezierCurveTo(137, tip - 24, 170, crest + 16, 140, crest + 10)
  c.bezierCurveTo(112, crest + 3, wristX + 30, wristY + 30, wristX + 3, wristY + 8)
  c.closePath()
  c.fillStyle = linear(c, 82, -232, 153, -131, [[0, '#fcf3db'], [0.42, '#efd9d5'], [0.72, '#c7b9cb'], [1, '#fbebd5']])
  c.fill()
  c.strokeStyle = '#dfbfc6'
  c.lineWidth = 0.9
  c.stroke()
  c.beginPath()
  c.moveTo(wristX + 2, wristY)
  c.bezierCurveTo(wristX + 23, wristY + 9, 130, crest - 18, 154, crest + 1)
  c.strokeStyle = '#fff5e2'
  c.stroke()
  oval(c, wristX, wristY - 2, 4.5, 2.8, '#f5d8bd', -0.5)
  c.restore()
}

export function dancer(c, bounds, t) {
  const phase = t * 1.35
  const turn = Math.sin(phase)
  c.translate(6 * turn, 0)
  ink(c, 'M-9 -24 L-12 -4 Q-17 0 -23 0 L-25 -2 Q-22 -4 -17 -6 L-17 -24Z M20 -15 L32 -6 Q42 -8 43 -4 Q39 -1 28 -1 L13 -9Z', '#e8ceac', '#6d4853', 1.3)
  c.rotate(0.032 * turn)
  sleeve(c, -1, phase + Math.PI, false)
  c.save()
  c.translate(0, -139)
  c.rotate(-0.09 * Math.cos(phase - 0.6))
  ink(c, 'M-15 -6 Q-31 29 -37 62 Q-44 98 -67 115 Q-58 128 -30 127 Q-4 141 31 129 Q55 134 67 122 Q42 80 35 44 Q28 13 13 -5Z', linear(c, -53, 80, 55, 82, [[0, '#833b65'], [0.32, '#c15679'], [0.62, '#de8290'], [1, '#91426d']]), '#713c61', 1.3)
  ink(c, 'M-11 6 Q-17 63 -46 115 M-1 11 Q2 68 -12 127 M12 8 Q18 54 36 122 M21 21 Q33 80 59 119', null, '#f2b49b', 1.9)
  ink(c, 'M-59 115 Q-39 131 -24 120 Q3 134 27 120 Q46 127 63 115 L67 122 Q52 135 30 129 Q-4 141 -30 127 Q-56 130 -67 116Z', '#68a9ae', '#e9cc9d', 1.2)
  // 裙边的花枝随整片下摆一起摆动，和衣褶保持同一个缝合位置。
  ink(c, 'M-54 113 Q-40 101 -40 88 Q-39 80 -31 69 M-40 96 Q-47 91 -45 85 M-39 88 Q-31 86 -30 78 M33 112 Q33 96 27 89 Q24 79 27 73', null, '#dab888', 1.1)
  for (const [px, py] of [[-44,86],[-31,76],[-32,70],[28,74],[26,88]]) {
    oval(c, px, py, 2.2, 3.7, '#ecb49c', -0.5)
    oval(c, px + 2.3, py, 1.7, 2.9, '#f7d4b0', 0.57)
  }
  c.restore()
  ink(c, 'M-11 -208 Q-23 -210 -26 -193 L-13 -143 Q1 -132 18 -144 Q15 -164 24 -190 Q24 -205 9 -207Z', '#bd5476', '#723e5d', 1.3)
  ink(c, 'M-11 -208 L1 -199 L11 -209 L19 -204 L5 -190 L-9 -179 L-16 -185 L-1 -196Z', '#f4dbb9', '#cfac83', 0.8)
  ink(c, 'M-16 -149 Q0 -143 17 -150 L18 -143 Q1 -135 -16 -142Z', '#73b1af', '#e8d196', 1)
  ink(c, 'M0 -140 Q7 -115 -5 -73 Q13 -91 16 -113 Q17 -126 8 -142Z', '#77b9b4', '#e9d8ad', 1)
  plum(c, 6, -167, 0.82)
  headdress(c, turn)
  sleeve(c, 1, phase, true)
}
