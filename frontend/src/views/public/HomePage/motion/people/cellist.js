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
  // 以颈窝作支点；侧脸只随乐句轻点，五官和下颌始终共享同一组刚体坐标。
  c.translate(-17, -218)
  c.rotate(0.06 + beat * 0.035)
  ink(c, 'M-11 -22 Q-7 -12 -12 -4 Q-8 1 -1 4 Q3 3 6 -1 L5 -17Z', '#c98f70')
  ink(c, 'M-11 -20 Q-4 -10 6 -10 L6 -6 Q-3 -5 -9 -11Z', '#aa6d57')
  c.translate(0, -29)
  const complexion = linear(c, -18, 8, 15, -7, [[0, '#cf8968'], [0.55, '#e9b18b'], [1, '#f4cb9e']])
  ink(c, 'M-18 -12 C-16 -23 4 -26 13 -18 C17 -16 18 -12 18 -7 Q18 -4 17.6 -1 Q18 2 19 3.8 Q20 5.7 18.3 6.7 L17.1 7 Q17.5 9 16.7 10 Q17.1 12 16 13 Q15.5 18 12 19 Q6 21 -1 17 Q-8 13 -12 7 C-18 7 -21 0 -18 -12Z', complexion, '#775345', 0.95)
  // 逆光暖颊和耳轮都收在外轮廓里，侧转时保留远眼与鼻梁间的空间。
  ink(c, 'M-15 -1 Q-9 1 -8 7 Q-5 14 3 17 Q-4 15 -9 10 L-14 5Z', '#d89170')
  ink(c, 'M-16 -3 Q-22 -8 -22 -17 C-22 -28 -14 -35 -6 -34 C-1 -38 4 -35 8 -35 Q17 -35 22 -27 Q24 -21 17 -17 Q12 -14 7 -16 Q11 -17 12 -20 Q4 -16 -6 -17 Q-9 -14 -11 -9 L-13 -3 L-12 3 L-15 4Z', '#292c31', '#392f31', 0.85)
  ink(c, 'M-22 -15 Q-20 -24 -12 -26 Q-7 -26 -4 -30 Q-4 -26 -8 -24 Q-15 -21 -18 -15Z M-11 -31 Q-6 -34 0 -32 Q7 -36 14 -31 Q7 -32 3 -29 Q-4 -26 -9 -27 Q-6 -28 -4 -30Z', '#505053')
  ink(c, 'M-18 -24 Q-13 -31 -8 -30 M4 -31 Q11 -35 17 -29', null, '#777060', 0.85)
  ink(c, 'M-13 -3 C-17 -9 -21 -6 -20 -1 Q-19 6 -14 6 Q-11 6 -12 3Z', '#dea17d', '#ad745f', 0.85)
  ink(c, 'M-17 -2 Q-16 -4 -14 0 Q-16 0 -15 2', null, '#a7705b', 0.9)
  ink(c, 'M-6 -7 Q-2 -9.4 3 -8 L5.5 -6.4 Q0 -7.4 -5 -5.5Z M11 -7.5 Q14 -9.6 16.8 -8 L17 -7.2 Q14 -8 11 -6.1Z', '#503d36')
  ink(c, 'M-5 -2 Q0 -4.6 5 -2 Q1 0.6 -4 -0.6Z M12 -2 Q14 -4 17 -3 Q15 -0.8 12 -1Z', '#f5d6b1')
  ink(c, 'M-4.7 -2.2 Q0 -4.3 4.8 -2.1 M12 -2 Q14 -4 16.7 -3', null, '#594539', 0.95)
  oval(c, 1.4, -2.05, 1.15, 0.85, '#3d3934')
  oval(c, 15, -2.45, 0.83, 0.68, '#3d3934')
  ink(c, 'M10.8 -2 Q11.5 0.5 13.8 3.4 M12.3 5.6 Q13.7 4.9 15 5.4', null, '#bc886c', 0.8)
  ink(c, 'M5.4 10.1 Q8 9.2 10 9.8 Q12 9 15.2 9.4 Q13.4 10.7 11.5 10.8 Q8.7 10.5 5.4 10.1Z', '#986a5b')
  ink(c, 'M8.2 12 Q10.8 13 13 11.8', null, '#d29478', 0.85)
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
  ink(c, 'M-29 -216 L-17 -225 L2 -212 L-8 -172Z', '#f3e2bc')
  ink(c, 'M-32 -216 L-42 -199 L-32 -195 L-37 -190 L-11 -161 L-17 -196Z', '#49616a')
  ink(c, 'M3 -210 L12 -201 L7 -190 L-6 -174Z', '#49616a')
  line(c, [[-50, -122], [-32, -125]], '#728482', 1)
  profile(c, beat)
  ink(c, 'M-30 -218 L-18 -211 L-22 -205 L-31 -214Z M-18 -211 L-9 -217 L-7 -212 L-14 -206Z', '#f4e3c9')
  ink(c, 'M-18 -211 Q-23 -213 -26 -213 L-26 -206 Q-22 -206 -18 -208 L-15 -208 L-10 -205 L-10 -212 L-15 -210Z', '#6c3e3c')
  oval(c, -16.8, -209.2, 1.55, 1.8, '#8a5550')
  c.restore()
  const fingerY = -190 + 5 * Math.sin(t * 2.6)
  const fingerX = 8 + (-fingerY - 16) * 0.15
  c.beginPath()
  c.moveTo(-1, -200)
  c.quadraticCurveTo(5, -203, 12, -194)
  c.lineTo(30, -177)
  c.lineTo(fingerX - 1, fingerY + 4)
  c.lineTo(fingerX + 9, fingerY + 6)
  c.quadraticCurveTo(40, -158, 30, -160)
  c.quadraticCurveTo(12, -168, -1, -190)
  c.closePath()
  c.fillStyle = '#374f59'
  c.fill()
  line(c, [[30, -168], [34, -171], [fingerX + 5, fingerY + 7]], '#788785', 1.25)
  cello(c)
  c.save()
  c.translate(fingerX, fingerY)
  ink(c, 'M1 9 L1 4 Q4 3 3 0 L-3 -1 Q-5 -1 -5 -3 L1 -3 L-3 -4 Q-6 -4 -5 -6 L2 -5 L-2 -7 Q-4 -9 -2 -9 L4 -7 Q8 -6 8 0 L7 7Z', '#e6ad85', '#956c57', 0.7)
  ink(c, 'M1 9 L7 7 L9 11 L2 13Z', '#e8d7ac')
  c.restore()
  line(c, [[handX - 8, handY - 1], [handX + 127, handY + 15]], '#4d3530', 2)
  line(c, [[handX - 2, handY + 2], [handX + 127, handY + 16]], '#ead9af', 0.95)
  const elbowX = -74 + beat * 10
  const elbowY = -151 - beat * 5
  c.beginPath()
  c.moveTo(-50 + beat * 2, -204)
  c.quadraticCurveTo(-60, -205, elbowX - 7, elbowY - 4)
  c.quadraticCurveTo(elbowX - 10, elbowY + 3, elbowX - 4, elbowY + 9)
  c.lineTo(handX - 6, handY - 1)
  c.lineTo(handX + 1, handY - 8)
  c.lineTo(elbowX + 8, elbowY)
  c.quadraticCurveTo(-40, -188, -39 + beat * 2, -197)
  c.closePath()
  c.fillStyle = '#364f5a'
  c.fill()
  line(c, [[elbowX - 5, elbowY + 1], [elbowX - 3, elbowY + 5], [handX - 10, handY - 8]], '#637979', 1.25)
  c.save()
  c.translate(handX, handY)
  ink(c, 'M-8 -5 L-2 -10 L1 -7 L-6 -2Z', '#ece0c5')
  ink(c, 'M-6 -3 L0 -8 Q3 -7 4 -5 L8 -2 Q9 0 7 1 L3 -1 L4 2 Q4 4 2.5 4 L0 1 L0 3 Q-1 4 -2 3 L-4 0 Q-6 0 -6 -3Z', '#e3ac84', '#986e55', 0.7)
  c.restore()
  ink(c, 'M-57 -18 L-48 -18 M52 -18 L60 -19', null, '#62717a', 1.3)
}
