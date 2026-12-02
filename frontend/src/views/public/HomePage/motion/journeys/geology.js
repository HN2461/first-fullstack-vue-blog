import { backdrop, curve, glow, line, linear, noise, oval, polygon, TAU } from './paint.js'

function polar(r, a) {
  return [r * Math.cos(a), r * Math.sin(a)]
}

function corona(ctx, t) {
  glow(ctx, 0, 0, 222, [
    [0, '#fff8c9'],
    [0.335, '#fff3bc'],
    [0.405, '#ebd9b77c'],
    [0.56, '#accaee28'],
    [1, '#82bce000']
  ])
  // 日冕的长羽跟随磁力线扭转。相邻细丝共用同一个大瓣，亮度再随距离衰减。
  for (let i = 0; i < 225; i++) {
    const angle = (i / 225) * TAU
    const phase = t * 0.22
    const lobe = Math.pow(Math.abs(Math.cos(angle * 2 - 0.3 + 0.16 * Math.sin(phase))), 3)
    const length = 20 + 91 * lobe + 32 * noise(i + 9)
    const curl = 0.14 * Math.sin(angle * 3 + phase) + 0.032 * Math.sin(i * 2.1)
    const root = polar(72, angle)
    const tip = polar(75 + length, angle + curl)
    const c1 = polar(90, angle + 0.035 * Math.sin(i * 0.12 + phase))
    const c2 = polar(115 + length * 0.2, angle + curl * 1.4)
    const filament = linear(ctx, ...root, ...tip, [
      [0, '#fff3d680'],
      [0.37, '#d1e1f052'],
      [1, '#bcdcf100']
    ])
    curve(ctx, root, [[...c1, ...c2, ...tip]], null, filament, 1 + noise(i + 20) * 2.3)
  }
  for (let i = 0; i < 14; i++) {
    const a = noise(i + 12) * TAU
    const span = 0.045 + noise(i + 31) * 0.085
    const reach = 82 + noise(i + 82) * 10 + 2 * Math.sin(t * 0.8 + i)
    curve(
      ctx,
      polar(73, a),
      [[...polar(reach, a + 0.01), ...polar(reach - 1, a + span), ...polar(73, a + span)]],
      null,
      '#fbae8bc4',
      1.5
    )
  }
  const orbit = t * 0.18
  oval(ctx, 0, 0, 76.5, 76.5, '#f4e9c4')
  oval(ctx, 1.8 * Math.sin(orbit), 1.65 * Math.cos(orbit), 75.1, 75.1, '#111c2a')
  const a = -0.64 + 0.39 * Math.sin(orbit)
  const [x, y] = polar(75.5, a)
  const beam = 21 + 12 * (0.5 + 0.5 * Math.cos(t * 0.61))
  glow(ctx, x, y, beam, [
    [0, '#fffff8'],
    [0.13, '#fff9d6'],
    [0.4, '#ffe8aa70'],
    [1, '#fff7eb00']
  ])
  for (let i = -2; i <= 2; i++) oval(ctx, ...polar(75.7, a + i * 0.071), i === 0 ? 3.1 : 1.5, i === 0 ? 2.5 : 1.25, '#fffdef')
  line(
    ctx,
    [
      [x - beam * 0.64, y + beam * 0.12],
      [x + beam * 0.64, y - beam * 0.12]
    ],
    '#ffefc567',
    0.8
  )
}

export function eclipse(ctx, t, narrow) {
  backdrop(ctx, [
    [0, '#06101d'],
    [0.52, '#182c40'],
    [0.72, '#435765'],
    [0.82, '#c49d83'],
    [0.9, '#384c60'],
    [1, '#1b2b3c']
  ])
  for (let i = 0; i < 105; i++) {
    const x = noise(i + 76) * 1000
    const y = noise(i + 64) * 440
    ctx.fillStyle = i % 6 === 0 ? '#f9edd7ad' : '#c4d8e366'
    ctx.fillRect(x, y, noise(i + 3) * 1.35 + 0.32, 1.05)
  }
  ctx.save()
  ctx.translate(657, 256)
  ctx.scale(narrow ? 0.78 : 1.02, narrow ? 0.78 : 1.02)
  corona(ctx, t)
  ctx.restore()
  for (let layer = 0; layer < 3; layer++) {
    const ridge = []
    for (let x = -16; x <= 1017; x += 12) {
      const y =
        509 + layer * 33 + Math.sin(x * 0.008 + layer * 8) * 15 + Math.sin(x * 0.019 - layer * 2) * 10 + noise(x + layer) * 4
      ridge.push([x, y])
    }
    polygon(ctx, [...ridge, [1016, 625], [-16, 625]], ['#48525f', '#303d50', '#17293a'][layer])
    if (layer === 0) line(ctx, ridge, '#edd3ba85', 1)
  }
}

function lavaRiver(ctx, t) {
  const banks = []
  const channel = []
  for (let i = 0; i <= 60; i++) {
    const f = i / 60
    const y = 310 + 321 * f
    const bend = f * (10 + f * 50) * Math.sin(f * 13) + f * f * 61 * Math.sin(f * 7)
    const x = 653 - f * 186 + bend
    const width = 2 + f * f * (23 + 9 * Math.sin(f * 17)) + 2 * Math.sin(f * 12) ** 2
    banks.push([x - width, y])
    channel.push([x + width, y])
  }
  polygon(
    ctx,
    [...banks, ...channel.slice().reverse()],
    linear(ctx, 0, 300, 0, 625, [
      [0, '#ffc853'],
      [0.35, '#ff7632'],
      [1, '#a33230']
    ])
  )
  const current = []
  for (let i = 0; i < banks.length; i++) {
    const f = i / 60
    const flow = 0.5 + 0.25 * Math.sin(f * 17 - t * 0.84)
    current.push([banks[i][0] + (channel[i][0] - banks[i][0]) * flow, banks[i][1]])
  }
  line(ctx, current, '#ffba618a', 2.4)
  for (let i = 6; i < 60; i += 3) {
    const [x, y] = banks[i]
    const width = channel[i][0] - x
    const crack = width * (0.13 + 0.21 * noise(i))
    polygon(
      ctx,
      [
        [x, y],
        [x + crack, y + 1],
        [x + crack * 0.7, y + 4],
        [x + width * 0.08, y + 5]
      ],
      '#5f3135'
    )
    const right = channel[i][0]
    polygon(
      ctx,
      [
        [right, y + 4],
        [right - crack, y + 7],
        [right - crack * 0.7, y + 9],
        [right + 1, y + 8]
      ],
      '#713638'
    )
  }
  // 发亮的熔岩沿同一组河岸往下走，岩壳在相同位置保持不动。
  for (let i = 0; i < 46; i++) {
    const f = (i / 46 + t * 0.037) % 1
    const k = Math.min(59, Math.floor(f * 60))
    const blend = f * 60 - k
    const offset = 0.15 + 0.7 * noise(i + 75)
    const a = banks[k]
    const b = channel[k]
    const next = banks[k + 1]
    const nextRight = channel[k + 1]
    const x = (a[0] + (b[0] - a[0]) * offset) * (1 - blend) + (next[0] + (nextRight[0] - next[0]) * offset) * blend
    const y = 310 + f * 321
    line(
      ctx,
      [
        [x, y],
        [x + (next[0] - a[0]) * 0.55, y + 1.6 + f * 3]
      ],
      '#ffd976',
      0.7 + f * 1.7
    )
  }
}

export function volcano(ctx, t) {
  backdrop(ctx, [
    [0, '#211d2e'],
    [0.45, '#794153'],
    [0.7, '#d77654'],
    [1, '#543945']
  ])
  const eruption = 0.5 + 0.5 * Math.sin(t * 0.86 + 0.4)
  glow(ctx, 652, 288, 154 + 58 * eruption, [
    [0, '#ff9f5ab8'],
    [1, '#ee674100']
  ])
  for (let i = 0; i < 31; i++) {
    const f = (noise(i + 70) + t * 0.066) % 1
    const r = (10 + f * 73) * (0.63 + 0.5 * noise(i + 6))
    const curl = f * (16 + 27 * f) * Math.sin(f * 14 + t * 0.74 + i * 0.2)
    const x = 652 + f * f * 125 + curl + f * (noise(i + 62) - 0.5) * 52
    const y = 302 - f * 285
    const alpha = 0.59 * Math.sin(Math.PI * f) ** 0.55
    glow(ctx, x, y, r, [
      [0, `rgba(73,47,61,${alpha})`],
      [0.58, `rgba(98,60,70,${alpha * 0.8})`],
      [1, '#82596000']
    ])
  }
  for (let i = 0; i < 2; i++) {
    const ridge = []
    for (let x = -12; x < 1018; x += 12)
      ridge.push([x, 419 + i * 37 + 16 * Math.sin(x * 0.012 + i * 2) + 14 * Math.sin(x * 0.023 + i) + 5 * noise(x + i)])
    polygon(ctx, [...ridge, [1015, 625], [-12, 625]], i ? '#754651' : '#985a5c')
  }
  const crest = [
    [0, 562],
    [122, 514],
    [242, 489],
    [348, 452],
    [444, 410],
    [515, 369],
    [571, 332],
    [606, 294],
    [621, 288],
    [633, 300],
    [657, 308],
    [676, 295],
    [694, 284],
    [719, 308],
    [738, 337],
    [805, 373],
    [879, 416],
    [1000, 443]
  ]
  polygon(
    ctx,
    [...crest, [1000, 625], [0, 625]],
    linear(ctx, 480, 303, 540, 625, [
      [0, '#512f40'],
      [0.56, '#47303e'],
      [1, '#352735']
    ])
  )
  polygon(
    ctx,
    [
      [626, 298],
      [581, 350],
      [478, 405],
      [387, 472],
      [260, 504],
      [435, 418],
      [554, 345],
      [606, 294]
    ],
    '#98524d'
  )
  polygon(
    ctx,
    [
      [694, 285],
      [701, 313],
      [750, 373],
      [786, 394],
      [736, 349],
      [812, 388],
      [879, 416],
      [738, 336]
    ],
    '#a85c50'
  )
  // 从山脊向坡脚逐条雕刻松散的山体纹理，方向与岩浆下坡一致。
  for (let i = 0; i < 114; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const f = 0.04 + 0.95 * noise(i + 9)
    const x = 658 + side * (34 + f * 307)
    const y = 313 + f * 157 + noise(i + 70) * (36 + f * 92)
    const span = 9 + noise(i + 89) * 44
    curve(
      ctx,
      [x, y],
      [[x + side * span * 0.2, y + 3, x + side * span * 0.5, y + 10, x + side * span, y + span * 0.38]],
      null,
      i % 4 === 0 ? '#cc765143' : '#241f303e',
      0.9 + noise(i + 57) * 2
    )
  }
  lavaRiver(ctx, t)
  glow(ctx, 651, 304, 49 + 28 * eruption, [
    [0, '#ffd371e3'],
    [0.32, '#ff814b8d'],
    [1, '#fa6b4c00']
  ])
  // 每颗火山弹用抛物线决定位置和切线，回落时短尾朝上。
  for (let i = 0; i < 85; i++) {
    const f = (t * (0.29 + 0.25 * noise(i + 33)) + noise(i + 17)) % 1
    const vx = (noise(i + 34) - 0.5) * 123
    const rise = (44 + 70 * noise(i + 78)) * (0.76 + 0.4 * eruption)
    const x = 651 + vx * f
    const y = 303 - 4 * rise * f * (1 - f) + f * 11
    const tail = -4 * rise * (1 - 2 * f)
    line(
      ctx,
      [
        [x - vx * 0.012, y - tail * 0.012],
        [x, y]
      ],
      i % 3 === 0 ? '#fff1a4' : '#ffab54',
      0.7 + 1.65 * noise(i + 19)
    )
  }
}
