import { backdrop, curve, glow, line, linear, noise, oval, polygon, TAU } from './paint.js'

function port(ctx, base, shade, seed, drift) {
  for (let i = -1; i < 27; i++) {
    const x = i * 47 - drift
    const roof = base - noise(i + seed + 6) * 48
    const width = 30 + noise(i + seed) * 25
    polygon(
      ctx,
      [
        [x, 625],
        [x, roof],
        [x + width * 0.45, roof - 10],
        [x + width, roof],
        [x + width, 625]
      ],
      shade
    )
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = '#edcc925e'
      ctx.fillRect(x + 6 + j * 8, roof + 7, 2.4, 4)
    }
    if (i % 4 !== 0) continue
    polygon(
      ctx,
      [
        [x + 9, roof],
        [x + 12, roof - 45],
        [x + 17, roof - 45],
        [x + 19, roof]
      ],
      shade
    )
    line(
      ctx,
      [
        [x + 13, roof - 36],
        [x - 15, roof - 55],
        [x + 18, roof - 50],
        [x + 18, roof - 42]
      ],
      shade,
      1.5
    )
    line(
      ctx,
      [
        [x - 14, roof - 54],
        [x - 14, roof - 38]
      ],
      shade,
      1
    )
  }
}

function zeppelin(ctx, t) {
  // 分开绘制蒙皮、肋骨和吊舱，旋转时保留飞艇的承重结构。
  polygon(
    ctx,
    [
      [-136, 0],
      [-196, -66],
      [-177, -69],
      [-86, -29]
    ],
    '#763f38'
  )
  polygon(
    ctx,
    [
      [-132, 10],
      [-182, 66],
      [-161, 66],
      [-85, 27]
    ],
    '#6a3730'
  )
  line(
    ctx,
    [
      [-186, -64],
      [-130, -16]
    ],
    '#d6a269',
    2
  )
  line(
    ctx,
    [
      [-172, 61],
      [-122, 19]
    ],
    '#cf9357',
    2
  )
  const hull = [
    [-131, -65, 5, -89, 103, -58],
    [158, -39, 198, -11, 207, 0],
    [165, 34, 81, 72, -11, 69],
    [-75, 65, -145, 37, -162, 1]
  ]
  ctx.save()
  curve(
    ctx,
    [-162, 1],
    hull,
    linear(ctx, 10, -75, -14, 75, [
      [0, '#fff2be'],
      [0.25, '#e8bd78'],
      [0.6, '#c18a50'],
      [0.86, '#92663f'],
      [1, '#573f35']
    ])
  )
  ctx.clip()
  for (let i = -4; i <= 4; i++) {
    const y = i * 15
    curve(ctx, [-162, 1], [[-83, y * 1.3, 91, y * 1.38, 207, 0]], null, i === 0 ? '#9a4d36' : '#69463173', i === 0 ? 6 : 1.4)
  }
  for (let i = -5; i < 6; i++) {
    const x = i * 31
    curve(ctx, [x - 13, -83], [[x + 15, -22, x + 15, 25, x - 10, 82]], null, '#67453188', 1.8)
    if (i === -3 || i === 3) curve(ctx, [x - 8, -83], [[x + 18, -22, x + 18, 25, x - 6, 82]], null, '#743a33', 8)
  }
  ctx.restore()
  curve(ctx, [-162, 1], hull, null, '#463e35', 1.8)
  for (const x of [-96, -50, 0, 52, 100]) {
    line(
      ctx,
      [
        [x, 56 - Math.abs(x) * 0.13],
        [x * 0.62, 101]
      ],
      '#463c35',
      1.55
    )
  }
  polygon(
    ctx,
    [
      [-66, 93],
      [68, 91],
      [53, 110],
      [-48, 111]
    ],
    '#383e38'
  )
  polygon(
    ctx,
    [
      [-59, 92],
      [-50, 80],
      [43, 79],
      [62, 90]
    ],
    '#6b4d38'
  )
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = '#eed591'
    ctx.fillRect(-44 + i * 12, 83, 8, 6)
  }
  line(
    ctx,
    [
      [-61, 96],
      [64, 94]
    ],
    '#e8bb77',
    2.8
  )
  ctx.fillStyle = '#4b3e36'
  ctx.fillRect(-83, 90, 19, 5)
  const blade = Math.cos(t * 15)
  oval(ctx, -83, 92, 3.2, 4 + Math.abs(blade) * 20, '#564f42', 0.16)
  oval(ctx, -83, 92, 3, 3, '#f6cc82')
}

export function airship(ctx, t, narrow) {
  backdrop(ctx, [
    [0, '#507579'],
    [0.54, '#b4b4a0'],
    [0.79, '#e9c18c'],
    [1, '#758981']
  ])
  glow(ctx, 731, 171, 236, [
    [0, '#ffdda487'],
    [1, '#ffdfa400']
  ])
  for (let i = 0; i < 16; i++) {
    const x = ((((noise(i + 36) * 1260 - t * (1 + (i % 3))) % 1260) + 1260) % 1260) - 140
    const y = 52 + noise(i + 79) * 217
    const length = 45 + noise(i + 19) * 105
    curve(
      ctx,
      [x, y],
      [
        [x + length * 0.32, y - 2, x + length * 0.45, y - 16, x + length * 0.6, y - 8],
        [x + length * 0.7, y - 8, x + length * 0.7, y - 3, x + length, y],
        [x + length * 0.65, y + 3, x + length * 0.25, y + 6, x, y]
      ],
      '#fff2cf42'
    )
  }
  const ridge = []
  for (let x = 0; x <= 1000; x += 20) ridge.push([x, 384 + 18 * Math.sin(x * 0.014 + t * 0.035) + 7 * Math.cos(x * 0.035)])
  polygon(ctx, [...ridge, [1000, 625], [0, 625]], '#849694')
  port(ctx, 451, '#6c8483', 46, 3 * Math.sin(t * 0.1))
  ctx.fillStyle = '#718987'
  ctx.fillRect(0, 454, 1000, 171)
  for (let i = 0; i < 49; i++) {
    const x = noise(i + 9) * 1000
    const y = 457 + noise(i + 36) * 94
    line(
      ctx,
      [
        [x + Math.sin(t * 0.4 + i) * 3, y],
        [x + 8 + noise(i + 88) * 36, y]
      ],
      '#e8c99560',
      1
    )
  }
  // 两侧拱桥及灯柱保留港口的纵深，给中层漂浮的船体留出完整轮廓。
  ctx.strokeStyle = '#405b5a'
  ctx.lineWidth = 7
  for (let i = 0; i < 12; i++) {
    ctx.beginPath()
    ctx.arc(i * 93 + 46, 526, 45, Math.PI, TAU)
    ctx.stroke()
  }
  line(
    ctx,
    [
      [0, 479],
      [1000, 479]
    ],
    '#425e5a',
    4
  )
  port(ctx, 598, '#344c4d', 32, 4 * Math.sin(t * 0.15))
  ctx.save()
  ctx.translate(655 + Math.sin(t * 0.19) * (narrow ? 9 : 23), 257 + Math.sin(t * 0.52) * 8)
  ctx.scale(narrow ? 0.61 : 1.12, narrow ? 0.61 : 1.12)
  ctx.rotate(-0.065 + 0.016 * Math.sin(t * 0.38))
  zeppelin(ctx, t)
  ctx.restore()
}

function seaLevel(x, row, t) {
  return (
    359 +
    row * 26 +
    (5 + row * 1.2) * Math.sin(x * 0.013 - t * 0.64 + row * 1.3) +
    (2 + row * 0.7) * Math.sin(x * 0.035 - t * 0.95 + row * 0.9)
  )
}

function seaBand(ctx, row, color, t) {
  const surface = []
  for (let x = -8; x <= 1010; x += 9) surface.push([x, seaLevel(x, row, t)])
  polygon(ctx, [...surface, [1010, 625], [-8, 625]], color)
  for (let i = -1; i < 19; i++) {
    const x = i * 61 + (row % 3) * 15 + 12 * Math.sin(t * 0.45 + row)
    const len = 12 + noise(row * 31 + i) * 27
    const y = seaLevel(x, row, t) + 4
    curve(
      ctx,
      [x, y],
      [[x + len * 0.45, y - 2, x + len * 0.6, seaLevel(x + len, row, t) + 2, x + len, seaLevel(x + len, row, t) + 3]],
      null,
      '#c0d5b48a',
      row * 0.14 + 0.65
    )
  }
}

function racingBoat(ctx, t) {
  const billow = 6 * Math.sin(t * 1.3)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  curve(
    ctx,
    [2, -170],
    [
      [18, -113, 35, -46, 80 + billow, -17],
      [53, -16, 22, -20, -5, -23],
      [1, -85, 4, -128, 2, -170]
    ],
    '#eaa43d',
    '#61443a',
    1.1
  )
  curve(
    ctx,
    [-1, -155],
    [
      [-12, -94, -33, -59, -76 + billow, -16],
      [-55, -13, -33, -15, -13, -16],
      [-5, -71, -1, -121, -1, -155]
    ],
    '#f9df9c',
    '#7f7551',
    1.2
  )
  for (let i = 1; i < 5; i++) {
    const f = i / 5
    curve(
      ctx,
      [1 - f * 4, -165 + f * 140],
      [[10 + f * 8, -162 + f * 139, 18 + f * 24, -158 + f * 140, 2 + f * f * (77 + billow), -167 + f * 148]],
      null,
      '#93603e99',
      1
    )
  }
  curve(
    ctx,
    [2, -133],
    [
      [11, -101, 30, -69, 40, -56],
      [34, -59, 25, -61, 22, -62],
      [14, -87, 7, -111, 2, -133]
    ],
    '#aa4a37'
  )
  line(
    ctx,
    [
      [1, -177],
      [-7, -7]
    ],
    '#453a32',
    3.2
  )
  line(
    ctx,
    [
      [1, -170],
      [-93, 2]
    ],
    '#5d5845',
    1.3
  )
  line(
    ctx,
    [
      [1, -168],
      [83, -1]
    ],
    '#665442',
    1.1
  )
  line(
    ctx,
    [
      [-8, -23],
      [78, -17]
    ],
    '#594334',
    2.6
  )
  curve(
    ctx,
    [1, -176],
    [
      [14, -181, 21, -173, 35 + billow, -179],
      [25, -164, 11, -176, 1, -169]
    ],
    '#ab4b38'
  )
  curve(
    ctx,
    [-96, -1],
    [
      [-32, 4, 43, -4, 93, -14],
      [80, 2, 48, 13, 25, 17],
      [-36, 28, -78, 21, -96, -1]
    ],
    '#263c43'
  )
  curve(ctx, [-90, 1], [[-28, 7, 34, 0, 87, -11]], null, '#e6d4a0', 3.6)
  curve(ctx, [-78, 12], [[-34, 20, 30, 13, 62, 4]], null, '#b34d3a', 3.2)
  ctx.fillStyle = '#bc8758'
  ctx.fillRect(-34, -10, 30, 7)
  line(
    ctx,
    [
      [31, -6],
      [38, -15],
      [47, -14]
    ],
    '#3f4240',
    2
  )
}

export function sail(ctx, t, narrow) {
  backdrop(ctx, [
    [0, '#608c98'],
    [0.56, '#b3c6b3'],
    [0.7, '#e3d5aa'],
    [1, '#659994']
  ])
  // 丝网印刷式高云与波浪使用不同方向的运动，强化逆风航行感。
  for (let i = 0; i < 24; i++) {
    const x = ((noise(i + 20) * 1280 + t * (1.1 + (i % 3))) % 1280) - 160
    const y = 30 + noise(i + 45) * 235
    const span = 38 + noise(i + 75) * 115
    curve(
      ctx,
      [x, y],
      [
        [x + span * 0.44, y - 3, x + span * 0.82, y - 17, x + span, y - 25],
        [x + span * 0.6, y - 17, x + span * 0.32, y + 2, x, y]
      ],
      '#ede6c340'
    )
  }
  polygon(
    ctx,
    [
      [0, 326],
      [75, 311],
      [103, 312],
      [162, 289],
      [207, 300],
      [250, 291],
      [320, 320],
      [399, 338],
      [473, 345],
      [0, 366]
    ],
    '#7d9b98'
  )
  polygon(
    ctx,
    [
      [0, 320],
      [74, 315],
      [118, 329],
      [171, 335],
      [215, 341],
      [328, 351],
      [0, 374]
    ],
    '#608487'
  )
  const colors = [
    '#739f98',
    '#58958f',
    '#438a87',
    '#3b8083',
    '#407f7c',
    '#367775',
    '#336e70',
    '#2d666a',
    '#285d63',
    '#234f58',
    '#1e4b54'
  ]
  for (let i = 0; i < 3; i++) seaBand(ctx, i, colors[i], t)
  const x = 656 + Math.sin(t * 0.16) * 23
  const y = seaLevel(x, 2, t) + 2
  for (let i = 0; i < 13; i++) {
    const shift = (t * 13 + i * 12) % 165
    curve(
      ctx,
      [x - 59 - shift, y + 5 + shift * 0.11],
      [[x - 70 - shift, y + shift * 0.12, x - 83 - shift, y + shift * 0.1, x - 89 - shift, y + shift * 0.17]],
      null,
      '#edeac9a6',
      1.6
    )
  }
  ctx.save()
  ctx.translate(x, y)
  const size = narrow ? 0.92 : 1.28
  ctx.scale(size, size)
  ctx.rotate(-0.14 + 0.08 * Math.sin(t * 1.1))
  racingBoat(ctx, t)
  ctx.restore()
  for (let i = 3; i < colors.length; i++) seaBand(ctx, i, colors[i], t)
  for (let i = 0; i < 13; i++) {
    const p = (t * 0.75 + i / 13) % 1
    const tip = x + size * 79
    oval(ctx, tip + p * (6 + i * 3), y - 14 - Math.sin(p * Math.PI) * (4 + i * 0.8) + p * 12, 1.4, 1.1, '#f7eec9b8')
  }
}
