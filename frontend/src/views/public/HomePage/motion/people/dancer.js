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

function portrait(c, turn) {
  c.save()
  // 眉眼、花钿与头面绕颈部作小幅倾斜，只有珠穗随甩袖轻摆。
  c.translate(0, -207)
  c.rotate(-0.055 - 0.032 * turn)
  c.translate(0, -28)
  ink(c, 'M-17 11 C-27 7 -27 -5 -24 -15 Q-25 -30 -13 -35 Q0 -42 13 -34 Q26 -28 24 -13 Q28 1 18 12 L12 15 L-13 15Z', '#262939', '#443342', 1)
  ink(c, 'M-7 12 L6 12 Q5 19 8 24 Q8 27 1 30 Q-7 28 -10 25 Q-6 21 -7 12Z', '#edb6a3', '#ba847a', 0.75)
  const face = linear(c, -17, -2, 17, 1, [[0, '#e3a89b'], [0.27, '#f6d6be'], [0.54, '#fff0d7'], [0.8, '#f7d9c5'], [1, '#dfa398']])
  ink(c, 'M-17 -13 C-16 -24 -5 -29 4 -27 Q16 -25 17 -12 L17 -2 C16 6 12 11 6 16 Q0 21 -6 16 C-13 11 -17 5 -18 -4 Q-19 -10 -17 -13Z', face, '#a6716f', 0.85)
  // 额头的片子沿真实发际线铺开，两侧的发脚在脸颊外侧收笔。
  ink(c, 'M-21 -9 Q-21 -30 -5 -33 Q7 -37 16 -27 Q23 -22 21 -7 L18 -3 Q18 -14 12 -16 Q7 -16 5 -23 Q3 -18 -1 -17 Q-5 -16 -8 -21 Q-11 -16 -14 -15 Q-18 -12 -17 -3 Q-21 -3 -21 -9Z', '#302938')
  ink(c, 'M-14 -22 Q-10 -29 -3 -28 M0 -24 Q7 -32 12 -25', null, '#63505b', 1.1)
  const rouge = linear(c, 0, -12, 0, 0.5, [[0, '#edb9ae'], [0.55, '#d8898b'], [1, '#eeb2a4']])
  ink(c, 'M-15 -9 Q-13 -4 -4 -3 L-2 -1 Q-8 0 -13 -2 Q-16 -5 -15 -9Z M15 -9 Q13 -4 4 -3 L2 -1 Q8 0 13 -2 Q16 -5 15 -9Z', rouge)
  ink(c, 'M-14 -9 Q-10 -12 -4 -9 L-2.4 -7.6 Q-8 -10 -12.5 -8Z M2.4 -7.6 L4 -9 Q10 -12 14 -9 L12.5 -8 Q8 -10 2.4 -7.6Z', '#60404f')
  ink(c, 'M-12 -2.9 Q-8 -5.6 -3 -2.1 Q-7.5 0.9 -12 -2.9Z M3 -2.1 Q8 -5.6 12 -2.9 Q7.5 0.9 3 -2.1Z', '#fff1dc')
  oval(c, -7.5, -2.45, 1.65, 1.35, '#423646')
  oval(c, 7.35, -2.45, 1.65, 1.35, '#423646')
  ink(c, 'M-14 -5.4 Q-12 -3.8 -10.4 -4.1 Q-6 -5.1 -2.7 -2 Q-8 -4.9 -11.5 -2.5 Q-13 -3.1 -14 -5.4Z M14 -5.4 Q12 -3.8 10.4 -4.1 Q6 -5.1 2.7 -2 Q8 -4.9 11.5 -2.5 Q13 -3.1 14 -5.4Z', '#46313e')
  ink(c, 'M0.3 -1.5 Q-0.5 1 0.2 3.2 M-2 4 Q-1 3.8 -0.6 4.5 M1.1 4.5 Q2 3.7 2.6 3.8', null, '#bc8b82', 0.7)
  ink(c, 'M-4.6 9 Q-2.5 8.9 -1.1 8.1 Q-0.4 7.8 0.3 8.5 Q1.1 7.9 1.8 8.2 Q3.2 8.9 4.7 8.8 Q3.1 11.1 0.5 11.6 Q-2 11.5 -4.6 9Z', '#ad485a')
  ink(c, 'M-2.5 9.6 Q0.4 10.1 2.5 9.4', null, '#dc9391', 0.55)
  // 翠鸟纹样、金簪和珠链分布在额发以上及两鬓旁边，主舞台缩小时仍能读出完整的脸。
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    ink(c, 'M4 -26 Q12 -35 21 -31 Q24 -38 31 -35 Q30 -31 26 -29 Q31 -28 32 -25 Q25 -24 20 -27 Q15 -22 10 -22Z', '#55999e', '#e8c28c', 1)
    ink(c, 'M11 -25 Q16 -30 21 -29 M23 -29 L28 -32', null, '#9dd0c0', 0.95)
    for (let i = 0; i < 3; i++) {
      oval(c, 10 + i * 5.8, -28 + i * 2.2, 2.4, 2.4, '#efcd92')
      oval(c, 10 + i * 5.8, -28.5 + i * 2.2, 1.4, 1.4, '#c56771')
    }
    oval(c, 21, -16, 4.3, 5.6, '#bc6578')
    oval(c, 21, -16, 2.5, 3.1, '#e7b17e')
    c.translate(22, -12)
    c.rotate(0.045 * side * turn)
    line(c, [[0, 0], [1.7, 12], [1.5, 23]], '#dbbb86', 0.9)
    for (let n = 0; n < 4; n++) oval(c, 1 + n * 0.13, 4 + n * 4.7, 1.25, 1.6, '#f2dfba')
    oval(c, 1.5, 23, 1.9, 3, '#85bbbb')
    c.restore()
  }
  ink(c, 'M-6 -29 Q-10 -33 -8 -36 Q-4 -36 -2 -32 Q-2 -38 1 -40 Q5 -37 4 -32 Q7 -36 10 -35 Q10 -31 5 -28 L1 -24Z', '#88bcb2', '#edcc91', 1)
  oval(c, 0.8, -28, 3.1, 3.7, '#ebc988')
  oval(c, 0.8, -28.3, 1.9, 2.4, '#b95767')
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
  c.fillStyle = near ? '#bc5575' : '#984b6d'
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
  c.translate(wristX, wristY)
  c.rotate(-0.24 * swing)
  ink(c, 'M-5 -7 Q1 -5 4 -6 L7 7 Q2 11 -2 10Z', '#f5ddc0', '#d1a38e', 0.85)
  ink(c, 'M-5 -6 L-2 9', null, '#b8957c', 0.75)
  c.restore()
}

export function dancer(c, bounds, t) {
  const phase = t * 1.35
  const turn = Math.sin(phase)
  ink(c, 'M-11 -19 L-10 -6 Q-15 -1 -22 0 Q-27 0 -29 -3 Q-26 -2 -23 -4 L-17 -9 L-17 -19Z M13 -16 L23 -14 L31 -6 Q36 -5 41 -7 Q44 -3 39 -1 Q33 1 27 -1 L11 -8Z', '#c77c78', '#654653', 1.3)
  ink(c, 'M-27 -2 Q-22 1 -12 -4 M25 -3 Q32 0 40 -3', null, '#f2d0a1', 1)
  // 双鞋留在台板上，以脚底为支点移重心，长裙的衣摆自然覆住脚踝。
  c.rotate(0.02 * turn)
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
  ink(c, 'M-11 -208 Q-23 -210 -26 -193 Q-21 -171 -14 -145 Q1 -136 18 -145 Q16 -163 24 -188 Q26 -203 10 -207Z', linear(c, -22, -180, 19, -178, [[0, '#ad496b'], [0.65, '#cc7084'], [1, '#b15376']]), '#723e5d', 1.3)
  ink(c, 'M-12 -208 L-4 -212 Q0 -206 7 -207 L11 -211 L18 -205 Q13 -198 5 -194 L-9 -181 L-15 -186 L-3 -198Z', '#f3ddbc', '#c8a478', 0.95)
  ink(c, 'M-11 -204 L-4 -198 M12 -206 Q10 -201 4 -198 L-11 -185 M-17 -174 Q-14 -163 -12 -158', null, '#d99b90', 1.1)
  ink(c, 'M-16 -149 Q0 -143 17 -150 L18 -143 Q1 -135 -16 -142Z', '#73b1af', '#e8d196', 1)
  ink(c, 'M0 -140 Q7 -115 -5 -73 Q13 -91 16 -113 Q17 -126 8 -142Z', '#77b9b4', '#e9d8ad', 1)
  plum(c, 6, -167, 0.82)
  sleeve(c, 1, phase, true)
  portrait(c, turn)
}
