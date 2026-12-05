import { ink, line, linear, oval, polygon } from './illustration.js'

export function street(c, { left, right, top, bottom }) {
  c.fillStyle = linear(c, 0, top, 0, 0, [[0, '#588e9a'], [0.56, '#bad1ba'], [1, '#f2bd8c']])
  c.fillRect(left, top, right - left, bottom - top)
  // 高架桥的桥洞把人物的轮廓框在明暗交界，滑板与地面的距离在起跳时更容易读出。
  for (let k = Math.floor(left / 180) - 1; k <= Math.ceil(right / 180); k++) {
    c.save()
    c.translate(k * 180, 0)
    ink(c, 'M-28 -59 V-191 H-21 V-204 H27 V-159 H38 V-179 H90 V-114 H109 V-157 H146 V-59Z', '#849e9c')
    ink(c, 'M-28 -184 H27 M41 -164 H83 M116 -145 H141', null, '#b8bfab', 2)
    c.restore()
  }
  // 同一条桥面由近处向右远去，桥墩依附它的实际高度，避免重复构件在跨间断开。
  const deckY = x => -190 - x * 0.115
  for (let k = Math.floor(left / 217); k <= Math.ceil(right / 217); k++) {
    c.save()
    const x = k * 217 - 119
    const y = deckY(x)
    c.translate(x, y)
    polygon(c, [[-44,18],[41,9],[32,21],[12,30],[11,-59-y],[-10,-59-y],[-13,34]], '#bd805e')
    polygon(c, [[-44,18],[-21,16],[-3,31],[-4,-59-y],[-10,-59-y],[-13,34]], '#845e54')
    line(c, [[6,36],[5,-60-y]], '#d6a17d', 1.5)
    c.restore()
  }
  const slab = (offset, depth, color) => polygon(c, [[left, deckY(left)+offset],[right, deckY(right)+offset],
    [right,deckY(right)+offset+depth],[left,deckY(left)+offset+depth]], color)
  slab(0, 10, '#e5a77b')
  slab(10, 7, '#ad765f')
  slab(17, 3, '#805e58')
  line(c, [[left, deckY(left)-7],[right, deckY(right)-7]], '#8e8c80', 1.4)
  for (let x = Math.floor(left / 28) * 28; x < right; x += 28) {
    line(c, [[x, deckY(x)-7],[x,deckY(x)]], '#8e8c80', 1)
  }
  c.fillStyle = '#9b8280'
  c.fillRect(left, -60, right - left, 67)
  line(c, [[left, -59], [right, -59]], '#e5b798', 3)
  for (let j = Math.floor(left / 102); j <= Math.ceil(right / 102); j++) {
    line(c, [[j * 102, -56], [j * 102, -14]], '#897574', 1.1)
    oval(c, j * 102 + 7, -50, 1.9, 1.9, '#746868')
  }
  // 手绘碗池的叠色轮廓，前景仍有足够安静的区域容纳首页操作。
  c.fillStyle = linear(c, 0, -10, 0, bottom, [[0, '#e1ae87'], [0.4, '#aa8881'], [1, '#586d79']])
  c.fillRect(left, -11, right - left, bottom + 12)
  ink(c, 'M-420 -10 Q-271 -15 -244 -53 Q-212 -95 -176 -95 L-132 -95 Q-113 -61 -77 -40 Q-43 -20 37 -13Z', '#bc8170')
  ink(c, 'M-420 -10 Q-271 -15 -244 -53 Q-212 -95 -176 -95 L-132 -95 Q-113 -61 -77 -40 Q-43 -20 37 -13', null, '#f7c998', 3.4)
  ink(c, 'M-200 -89 Q-172 -75 -148 -43 Q-131 -22 -91 -14 M-187 -94 Q-158 -78 -134 -47 Q-116 -24 -74 -14', null, '#826975', 2.1)
}

function shoe(c, x, y, angle, rear) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  ink(c, 'M-8 -13 Q-2 -10 3 -13 L7 -8 Q19 -8 20 -3 L19 -1 Q6 2 -10 -1 L-11 -6Z', rear ? '#d5c1a4' : '#f5e3bc', '#424b4c', 1.5)
  ink(c, 'M-8 -7 L-2 -5 L3 -7 M4 -9 L8 -6 M-9 -1 Q4 1 19 -1', null, '#617b7b', 1.2)
  c.restore()
}

function leg(c, hip, foot, reverse, rear) {
  const dx = foot[0] - hip[0]
  const dy = foot[1] - hip[1]
  const distance = Math.max(1, Math.hypot(dx, dy))
  // 两段等长腿的中垂线给出膝盖，脚踝落在板面的实时角度上，落地缓冲时不会滑脚。
  const bend = Math.sqrt(Math.max(0, 55 ** 2 - (distance / 2) ** 2)) * reverse
  const knee = [(hip[0] + foot[0]) / 2 + dy / distance * bend, (hip[1] + foot[1]) / 2 - dx / distance * bend]
  line(c, [hip, knee, foot], rear ? '#334952' : '#344e5c', 24)
  line(c, [hip, knee], rear ? '#425961' : '#4c6772', 25)
  line(c, [[knee[0] + 4, knee[1] - 5], [knee[0] - 4, knee[1] - 2]], '#798a8a', 1.4)
  line(c, [[foot[0] - 7, foot[1] - 1], [foot[0] + 6, foot[1] - 3]], '#95a29b', 2)
}

function rider(c, rise, crouch, angle, phase) {
  const hipY = -106 - rise * 59 + crouch * 36
  const hipX = -4 - crouch * 7
  const boardY = -9 - rise * 74
  function footAt(position) {
    return [position * Math.cos(angle) + 5 * Math.sin(angle), boardY + position * Math.sin(angle) - 5 * Math.cos(angle)]
  }
  const back = footAt(-29)
  const front = footAt(27)
  leg(c, [hipX - 7, hipY], [back[0], back[1] - 10], -1, true)
  leg(c, [hipX + 7, hipY - 4], [front[0], front[1] - 10], 1, false)
  c.save()
  c.translate(hipX, hipY)
  c.rotate(0.12 + crouch * 0.24 - rise * 0.18)
  const reach = 24 * rise - 18 * crouch
  const backElbow = [-48 - reach * 0.55, -58 - reach * 0.6]
  const backHand = [-68 - reach, -50 - reach * 1.3]
  line(c, [[-18, -65], backElbow, backHand], '#685347', 11.8)
  line(c, [[-18, -65], backElbow, backHand], '#bb805d', 9.3)
  oval(c, backHand[0] - 3, backHand[1] + 1, 7, 3.5, '#c48961', -0.34)
  ink(c, 'M-12 -74 Q-24 -78 -34 -66 L-47 -56 L-33 -42 L-22 -48 L-26 -20 L-32 -2 Q-9 9 22 2 L20 -26 L33 -46 L32 -66 L6 -73Z', '#e59745', '#795843', 1.4)
  ink(c, 'M-22 -69 L-32 -57 L-40 -52 M-24 -10 Q-9 -3 18 -7 M-21 -18 L-15 -33 M14 -29 Q9 -14 0 -11', null, '#b86f3e', 2)
  ink(c, 'M-13 -70 Q-5 -63 10 -68 L13 -73 L-9 -79Z', '#3e585a')
  c.save()
  c.translate(-1, -76)
  c.rotate(-0.07 - crouch * 0.1)
  ink(c, 'M-11 -12 L4 -15 L7 4 Q1 10 -9 5Z', '#b97955')
  ink(c, 'M-20 -35 Q-11 -46 6 -40 Q17 -37 16 -27 L22 -20 L17 -19 Q15 -8 7 -7 Q-2 -8 -9 -16 Q-22 -15 -20 -35Z', '#d99a71', '#654c41', 1.2)
  ink(c, 'M-22 -26 Q-24 -20 -19 -17 Q-22 -10 -14 -8 Q-14 -3 -8 -4 L-4 -14 L-6 -25 L0 -31 L-6 -37Z', '#393d3e')
  ink(c, 'M-25 -32 Q-27 -48 -8 -52 Q5 -55 15 -42 L30 -37 Q31 -33 18 -32 Q-6 -36 -22 -26Z', '#427b7c', '#344b51', 1.3)
  ink(c, 'M-24 -33 Q-6 -40 15 -37 Q26 -39 30 -36 M-12 -48 Q-16 -43 -15 -38', null, '#85a9a0', 1.6)
  ink(c, 'M6 -29 L13 -28 M9 -25 L11 -25 M12 -15 L16 -16', null, '#5d493f', 1.35)
  oval(c, -9, -23, 2.4, 3.5, '#c48768')
  c.restore()
  const elbow = [44 + reach * 0.8, -48 - reach * 0.55]
  const hand = [62 + reach * 0.95, -56 - reach * 1.2]
  line(c, [[24, -58], elbow, hand], '#805c46', 11.8)
  line(c, [[24, -58], elbow, hand], '#d69a70', 9.5)
  ink(c, 'M13 -70 Q27 -71 34 -63 L40 -53 L25 -44 L14 -56Z', '#efaa58', '#aa744a', 1.4)
  line(c, [[hand[0] - 4, hand[1] - 1], [hand[0] + 2, hand[1] + 2]], '#397579', 3)
  oval(c, hand[0] + 4, hand[1] - 1, 7.1, 3.8, '#dba378', -0.35)
  c.restore()
  c.save()
  c.translate(0, boardY)
  c.rotate(angle)
  for (const px of [-30, 29]) {
    line(c, [[px - 4, 0], [px, 5]], '#536467', 2.6)
    oval(c, px, 5.5, 4, 4, '#eccc8f')
    const rotation = phase * Math.PI * 30
    line(c, [[px, 5.5], [px + Math.cos(rotation) * 2.1, 5.5 + Math.sin(rotation) * 2.1]], '#7e6f57', 1.2)
  }
  ink(c, 'M-49 -7 Q-46 -2 -37 -1 L34 -1 Q41 -1 48 -7 L47 -3 Q42 2 34 3 L-37 3 Q-48 1 -50 -4Z', '#ee9b50', '#594e48', 1.5)
  ink(c, 'M-48 -7 Q-43 -2 -36 -2 L35 -2 Q42 -2 48 -7', null, '#344b51', 2.4)
  c.restore()
  shoe(c, back[0], back[1] + 2, angle, true)
  shoe(c, front[0], front[1] + 2, angle, false)
}

export function skater(c, { left, right }, t) {
  const phase = (t / 4.6 + 0.51) % 1
  const flight = Math.max(0, Math.min(1, (phase - 0.38) / 0.34))
  const rise = 4 * flight * (1 - flight)
  const crouch = (phase < 0.38 ? Math.sin(Math.PI * phase / 0.38) ** 3 : 0)
    + (phase > 0.70 ? Math.sin(Math.PI * (phase - 0.70) / 0.30) ** 4 * 0.72 : 0)
  const angle = -0.32 * Math.sin(2 * Math.PI * flight) * (1 - flight)
  for (let k = Math.floor(left / 130); k <= Math.ceil(right / 130) + 1; k++) {
    const px = k * 130 - phase * 130
    line(c, [[px, 26], [px - 28, 40]], '#be957f', 1)
  }
  const drift = 10 * Math.sin(phase * Math.PI * 2)
  c.translate(drift, 0)
  oval(c, 2, 1, 53 - rise * 18, 4.2 - rise, rise > 0.4 ? '#b58e79' : '#9f8174')
  rider(c, rise, crouch, angle, phase)
}
