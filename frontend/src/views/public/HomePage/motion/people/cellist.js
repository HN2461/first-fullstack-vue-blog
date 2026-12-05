import { ink, line, linear, oval } from './illustration.js'

export function chamber(c, { left, right, top, bottom }) {
  c.fillStyle = linear(c, left, top, right, 0, [[0, '#142c36'], [0.56, '#245052'], [1, '#66483e']])
  c.fillRect(left, top, right - left, bottom - top)
  // 管风琴的金属管、拱券和地板消失线使用同一个舞台坐标，旋转屏幕时人物仍落在台面上。
  for (let j = Math.floor(left / 168); j <= Math.ceil(right / 168); j++) {
    c.save()
    c.translate(j * 168, 0)
    ink(c, 'M-73 -19 V-236 Q-73 -302 0 -333 Q73 -302 73 -236 V-19Z', '#253c3d', '#a88c62', 2)
    ink(c, 'M-65 -19 V-237 Q-63 -295 0 -322 Q63 -295 65 -237 V-19', null, '#5c6558', 2)
    for (let k = -3; k <= 3; k++) {
      const px = k * 16
      const tip = -280 + Math.abs(k) ** 1.4 * 9
      c.fillStyle = linear(c, px - 6, 0, px + 6, 0, [[0, '#354a47'], [0.34, '#b29e72'], [0.53, '#869077'], [1, '#394e49']])
      c.fillRect(px - 6, tip, 12, -40 - tip)
      line(c, [[px - 5, tip + 8], [px + 5, tip + 4]], '#243c3c', 2)
      line(c, [[px - 4, -102], [px, -95], [px + 4, -102]], '#344b47', 2)
    }
    c.restore()
  }
  c.fillStyle = linear(c, 0, -30, 0, bottom, [[0, '#997554'], [0.35, '#765344'], [1, '#3e3d3d']])
  c.fillRect(left, -30, right - left, bottom + 31)
  for (let n = -13; n <= 13; n++) {
    line(c, [[n * 42 + 16, -29], [n * (55 + bottom / 3) + 16, bottom]], '#5e4b40', 0.9)
  }
  for (const py of [-22, -4, 30, 86, 168]) line(c, [[left, py], [right, py]], '#765847', 0.8)
  oval(c, 8, 0, 103, 10, '#473f37')
  // 谱架的投影、纸上的小节和乐符均属静态布景。
  line(c, [[111, -114], [111, -6], [92, 1]], '#292e2d', 3.3)
  line(c, [[111, -6], [129, 0]], '#292e2d', 3.3)
  ink(c, 'M89 -149 L138 -137 L130 -104 L80 -116Z', '#273032', '#bb996c', 1.2)
  ink(c, 'M90 -146 Q102 -148 113 -139 Q126 -140 135 -133 L128 -108 Q114 -116 106 -113 Q96 -119 83 -118Z', '#e9d7ab')
  for (let row = 0; row < 7; row++) {
    const y = -140 + row * 3
    line(c, [[91 - row * 0.7, y], [109 - row * 0.7, y + 5]], '#9d9074', 0.6)
    line(c, [[115 - row * 0.7, y + 6], [130 - row * 0.7, y + 9]], '#9d9074', 0.6)
  }
}

function cello(c) {
  c.save()
  c.translate(8, -16)
  c.rotate(0.15)
  line(c, [[0, -5], [0, 16]], '#b6c1b2', 2.4)
  const body = 'M-5 -142 C-15 -130 -32 -136 -36 -116 Q-39 -105 -30 -95 L-25 -98 Q-18 -84 -30 -68 L-37 -70 C-66 -36 -47 -4 -7 -3 Q0 1 8 -3 C48 -5 58 -36 37 -68 L30 -69 Q18 -88 26 -98 L32 -94 C45 -115 30 -132 15 -132 L5 -142Z'
  ink(c, body, linear(c, -48, -80, 46, -80, [[0, '#652d24'], [0.16, '#b35830'], [0.4, '#ed9653'], [0.57, '#d77b3f'], [0.83, '#b4542d'], [1, '#6b3026']]), '#402921', 2.8)
  c.save()
  c.translate(0, -72)
  c.scale(0.94, 0.955)
  c.translate(0, 72)
  ink(c, body, null, '#ffbf77', 0.85)
  c.restore()
  ink(c, 'M-3 -140 V-216 Q-11 -220 -7 -228 Q-3 -235 4 -229 Q11 -224 4 -216 L5 -139Z', '#814427', '#3b2e27', 1.6)
  oval(c, -1.4, -225.4, 3.4, 3, '#c98341')
  for (const y of [-214, -209]) line(c, [[-7, y], [7, y - 2]], '#272b29', 2.4)
  ink(c, 'M-3 -212 L3 -212 L7 -91 L-7 -91Z', '#303333')
  ink(c, 'M-5 -69 Q0 -73 6 -69 L5 -65 H-5Z', '#f0c185')
  ink(c, 'M-6 -53 Q0 -49 6 -53 Q4 -26 0 -12 Q-4 -26 -6 -53Z', '#45382e')
  for (const x of [-2.4, -0.8, 0.8, 2.4]) line(c, [[x * 0.6, -218], [x, -66], [x, -51]], '#f1d9ab', 0.52)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    ink(c, 'M17 -91 Q22 -94 18 -88 Q12 -80 17 -72 Q20 -62 13 -60 Q10 -61 13 -64', null, '#4d3025', 1.9)
    c.restore()
  }
  c.restore()
}

function profile(c, beat) {
  c.save()
  c.translate(-16, -207)
  c.rotate(0.12 + beat * 0.04)
  ink(c, 'M-13 -4 L-13 -19 L2 -19 L8 -1 L0 14Z', '#b77553')
  ink(c, 'M-21 -42 Q-17 -59 4 -55 Q18 -54 17 -39 L20 -32 L24 -27 L19 -25 Q20 -10 11 -9 Q-3 -9 -12 -23 Q-24 -24 -21 -42Z', '#dfab79', '#46342d', 1.1)
  ink(c, 'M-23 -26 Q-31 -34 -27 -45 Q-31 -56 -19 -60 Q-18 -67 -3 -64 Q7 -69 15 -61 Q28 -59 22 -49 Q18 -42 6 -43 Q9 -51 2 -50 Q1 -41 -8 -38 L-11 -29 L-14 -35 Q-23 -40 -19 -28Z', '#292b2b')
  ink(c, 'M-23 -46 Q-16 -59 -4 -57 M0 -57 Q12 -62 17 -54', null, '#695245', 1.8)
  ink(c, 'M8 -37 Q13 -38 17 -35 M12 -32 Q15 -30 17 -32 M15 -21 L19 -21', null, '#5c4032', 1.3)
  oval(c, -14, -30, 3.7, 4.8, '#c68d66', -0.3)
  c.restore()
}

export function cellist(c, bounds, t) {
  const beat = Math.sin(t * 1.9)
  const handX = -53 + 26 * beat
  const handY = -118 + 3 * beat
  // 固定椅面及双脚；上身和右肘随换弓呼吸，左手沿同一根指板滑动。
  ink(c, 'M-59 -98 L-62 -5 M-14 -96 L-7 -6 M-60 -98 L-73 -171', null, '#382e2b', 5.4)
  ink(c, 'M-67 -102 Q-48 -109 -7 -103 L0 -97 Q-35 -93 -65 -98Z', '#76462f', '#412e29', 2)
  ink(c, 'M-41 -125 Q12 -133 51 -105 Q64 -97 65 -83 L65 -13 L49 -11 L42 -74 Q18 -89 -22 -94Z', '#343a41')
  ink(c, 'M-48 -123 Q-16 -128 3 -110 Q3 -93 -35 -80 L-45 -14 L-63 -12 L-60 -86 Q-62 -99 -53 -104Z', '#232e36')
  ink(c, 'M-49 -15 Q-45 -8 -34 -7 Q-27 -7 -26 -2 Q-25 1 -62 0 L-65 -5 L-63 -13Z M50 -14 L64 -14 Q68 -9 79 -8 Q85 -6 84 -3 L49 -2Z', '#20292b', '#433a30', 1.5)
  ink(c, 'M-58 -6 Q-45 -3 -28 -5 M53 -6 Q68 -5 81 -6', null, '#9c8c72', 1)
  c.save()
  c.translate(beat * 1.8, 0)
  ink(c, 'M-28 -218 Q-48 -216 -54 -196 Q-61 -160 -55 -115 Q-36 -104 -14 -112 L4 -118 Q1 -144 12 -175 Q22 -200 2 -209 L-11 -214Z', '#304653', '#26343a', 1.4)
  ink(c, 'M-29 -216 L-17 -225 L2 -212 L-8 -172Z', '#eee0b9')
  ink(c, 'M-18 -215 L-8 -217 L-11 -207 L-15 -191 L-20 -203Z', '#653c3a')
  ink(c, 'M-32 -216 L-42 -199 L-32 -195 L-37 -190 L-11 -161 L-17 -196Z', '#49616a')
  ink(c, 'M3 -210 L12 -201 L7 -190 L-6 -174Z', '#49616a')
  line(c, [[-50, -122], [-32, -125]], '#728482', 1)
  profile(c, beat)
  c.restore()
  const fingerY = -190 + 5 * Math.sin(t * 2.6)
  const fingerX = 8 + (-fingerY - 16) * 0.15
  line(c, [[4, -196], [33, -167], [fingerX + 5, fingerY + 3]], '#374d59', 13)
  line(c, [[34, -173], [fingerX + 4, fingerY + 4]], '#758180', 2)
  cello(c)
  oval(c, fingerX + 1, fingerY + 1, 5.4, 6.5, '#dca47a', 0.3)
  for (let f = 0; f < 3; f++) line(c, [[fingerX + 2, fingerY - 4 + f * 3], [fingerX - 4, fingerY - 4 + f * 3]], '#efbc8b', 1.6)
  line(c, [[handX - 8, handY - 1], [handX + 127, handY + 15]], '#4d3530', 2)
  line(c, [[handX - 2, handY + 2], [handX + 127, handY + 16]], '#ead9af', 0.95)
  const elbow = [-74 + beat * 10, -151 - beat * 5]
  line(c, [[-44 + beat * 2, -199], elbow, [handX - 3, handY - 2]], '#344c58', 15)
  line(c, [[elbow[0] - 5, elbow[1] - 2], [handX - 7, handY - 3]], '#637778', 1.7)
  oval(c, handX - 2, handY - 2, 5.1, 7.4, '#e4ae7d', -0.92)
  ink(c, 'M-57 -18 L-48 -18 M52 -18 L60 -19', null, '#62717a', 1.3)
}
