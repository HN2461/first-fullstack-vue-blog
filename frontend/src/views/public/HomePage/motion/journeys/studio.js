import { backdrop, curve, glow, line, linear, noise, oval, polygon, TAU } from './paint.js'

function disc(ctx, t) {
  oval(ctx, 0, 4, 145, 145, '#102225')
  oval(ctx, 0, 0, 145, 145, '#64685e')
  oval(
    ctx,
    0,
    0,
    140,
    140,
    linear(ctx, -100, -100, 108, 98, [
      [0, '#0d191e'],
      [0.28, '#263740'],
      [0.41, '#506064'],
      [0.55, '#202d36'],
      [0.67, '#0d1b21'],
      [0.86, '#485657'],
      [1, '#172328']
    ])
  )
  for (let i = 0; i < 92; i++) {
    const a = (i / 92) * TAU + t * 0.81
    line(
      ctx,
      [
        [141 * Math.cos(a), 141 * Math.sin(a)],
        [144 * Math.cos(a), 144 * Math.sin(a)]
      ],
      '#c3b8a1',
      0.9
    )
  }
  for (let r = 51; r < 138; r += 2.5) {
    ctx.strokeStyle = Math.floor(r) % 7 < 3 ? '#9bafb32b' : '#081620a8'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.stroke()
  }
  for (let i = 0; i < 44; i++) {
    const r = 53 + noise(i + 2) * 80
    const a = noise(i + 11) * TAU + t * 0.81
    ctx.strokeStyle = '#d6d9c42a'
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.arc(0, 0, r, a, a + 0.13 + noise(i + 8) * 0.44)
    ctx.stroke()
  }
  ctx.save()
  ctx.rotate(t * 0.81)
  oval(ctx, 0, 0, 48, 48, '#d98c61')
  ctx.beginPath()
  ctx.arc(0, 0, 47.5, 0, TAU)
  ctx.clip()
  polygon(
    ctx,
    [
      [-51, -3],
      [-12, -45],
      [16, -49],
      [-22, 47],
      [-49, 44]
    ],
    '#fbe1a1'
  )
  oval(ctx, 27, 23, 36, 21, '#a54943', -0.65)
  for (let j = 0; j < 5; j++)
    line(
      ctx,
      [
        [-26, 16 + j * 3],
        [-9, 16 + j * 3]
      ],
      '#6d5744',
      0.9
    )
  for (let j = 0; j < 3; j++) {
    ctx.strokeStyle = '#eec489'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(25, 24, 11 + j * 4, 0.2, 3.2)
    ctx.stroke()
  }
  ctx.restore()
  oval(ctx, 0, 0, 3, 3, '#d0d3bf')
  oval(ctx, -0.8, -0.8, 1.3, 1.3, '#fff6d8')
}

export function record(ctx, t, narrow) {
  backdrop(ctx, [
    [0, '#b0a189'],
    [0.58, '#8a6f5d'],
    [1, '#66594e']
  ])
  for (let i = 0; i < 116; i++) {
    const y = noise(i + 22) * 625
    const x = noise(i + 46) * 1100 - 120
    const length = 45 + noise(i + 31) * 260
    curve(ctx, [x, y], [[x + length * 0.4, y - 3, x + length * 0.67, y + 3, x + length, y]], null, '#594c442e', 0.8)
  }
  ctx.save()
  ctx.translate(655, 304)
  const scale = narrow ? 0.64 : 1.18
  ctx.scale(scale, scale)
  ctx.rotate(-0.095)
  ctx.fillStyle = '#433d3544'
  ctx.fillRect(-184, -164, 417, 356)
  ctx.fillStyle = '#5c463b'
  ctx.fillRect(-190, -178, 418, 356)
  ctx.fillStyle = linear(ctx, -180, -180, 230, 177, [
    [0, '#9e7261'],
    [0.5, '#b5866a'],
    [1, '#785746']
  ])
  ctx.fillRect(-190, -180, 418, 349)
  ctx.fillStyle = linear(ctx, -165, -169, 206, 158, [
    [0, '#93a79d'],
    [0.4, '#6c8d86'],
    [1, '#425f5c']
  ])
  ctx.fillRect(-177, -168, 392, 325)
  disc(ctx, t)
  for (const [x, y] of [
    [-168, -159],
    [204, -159],
    [-168, 146],
    [204, 146]
  ]) {
    oval(ctx, x, y, 2.8, 2.8, '#4e615b')
    line(
      ctx,
      [
        [x - 1.4, y + 1],
        [x + 1.4, y - 1]
      ],
      '#a5ac96',
      0.8
    )
  }
  // 音臂围绕固定轴缓慢进针，唱头在音槽侧的小幅摆动叠加在机械运动上。
  ctx.save()
  ctx.translate(149, -105)
  oval(ctx, 2, 4, 24, 24, '#42534f')
  oval(ctx, 0, 0, 22, 22, '#b3b4a1')
  oval(ctx, 0, 0, 17, 17, '#5b6661')
  ctx.rotate(-0.09 + 0.09 * Math.sin(t * 0.17) + 0.004 * Math.sin(t * 11))
  ctx.fillStyle = '#384044'
  ctx.fillRect(-7, -30, 14, 42)
  for (let i = 0; i < 5; i++)
    line(
      ctx,
      [
        [-7, -26 + i * 4],
        [7, -26 + i * 4]
      ],
      '#a5a99a',
      1.3
    )
  curve(
    ctx,
    [1, 0],
    [
      [5, 42, 2, 69, -10, 87],
      [-21, 100, -36, 113, -50, 125]
    ],
    null,
    '#333f3f',
    7
  )
  curve(
    ctx,
    [-1, 0],
    [
      [3, 42, 0, 69, -12, 86],
      [-23, 99, -37, 111, -51, 123]
    ],
    null,
    '#dccfb2',
    3.6
  )
  polygon(
    ctx,
    [
      [-45, 110],
      [-37, 119],
      [-54, 136],
      [-66, 131]
    ],
    '#363d39'
  )
  line(
    ctx,
    [
      [-62, 131],
      [-57, 134]
    ],
    '#d78e69',
    2.6
  )
  ctx.restore()
  const beat = 0.5 + 0.5 * Math.sin(t * 4.8)
  ctx.fillStyle = '#44524f'
  ctx.fillRect(140, 67, 44, 19)
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i < 5 + beat * 4 ? (i < 7 ? '#f0ce93' : '#f4a16c') : '#62756a'
    ctx.fillRect(144 + 3.6 * i, 72, 2, 9)
  }
  oval(ctx, 164, 119, 16, 16, '#304945')
  oval(ctx, 163, 117, 13, 13, '#b9baa7')
  line(
    ctx,
    [
      [163, 116],
      [169, 110]
    ],
    '#626c60',
    1.8
  )
  ctx.restore()
}

function popUpTree(ctx, x, y, h, color, shadow) {
  polygon(
    ctx,
    [
      [x, y - h],
      [x - h * 0.29, y - h * 0.34],
      [x - h * 0.15, y - h * 0.37],
      [x - h * 0.34, y - h * 0.08],
      [x - 2, y - 3],
      [x - 2, y + 4],
      [x + 3, y + 4],
      [x + 3, y - 2],
      [x + h * 0.35, y - h * 0.07],
      [x + h * 0.14, y - h * 0.42],
      [x + h * 0.24, y - h * 0.37]
    ],
    color
  )
  polygon(
    ctx,
    [
      [x, y - h],
      [x, y - 2],
      [x + h * 0.35, y - h * 0.07],
      [x + h * 0.14, y - h * 0.42],
      [x + h * 0.24, y - h * 0.37]
    ],
    shadow
  )
}

function popUpCastle(ctx, t) {
  const towers = [
    [-46, -4, 25, -64],
    [-21, 0, 28, -89],
    [5, -2, 32, -72],
    [37, 0, 22, -54]
  ]
  for (const [x, y, w, top] of towers) {
    polygon(
      ctx,
      [
        [x, y],
        [x, top],
        [x + w, top],
        [x + w, y + 3]
      ],
      '#d5a865'
    )
    polygon(
      ctx,
      [
        [x + w * 0.64, top],
        [x + w, top],
        [x + w, y + 3],
        [x + w * 0.64, y + 2]
      ],
      '#9d754c'
    )
    polygon(
      ctx,
      [
        [x - 4, top + 1],
        [x + w * 0.48, top - w * 0.95],
        [x + w + 4, top + 1]
      ],
      '#a35453'
    )
    polygon(
      ctx,
      [
        [x + w * 0.48, top - w * 0.95],
        [x + w + 4, top + 1],
        [x + w * 0.63, top]
      ],
      '#723f45'
    )
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = '#515d58'
      ctx.fillRect(x + 4 + i * w * 0.42, top + 11, 3.2, 8)
    }
  }
  line(
    ctx,
    [
      [-8, -113],
      [-8, -138]
    ],
    '#bb9f72',
    1
  )
  curve(
    ctx,
    [-8, -137],
    [
      [-2, -140, 6, -131, 14 + Math.sin(t * 1.3) * 4, -137],
      [7, -125, -3, -133, -8, -129]
    ],
    '#de8d70'
  )
  curve(ctx, [-8, -1], [[-8, -25, 8, -25, 8, -1]], '#685745')
}

function paperSide(ctx, side, depth, color) {
  ctx.save()
  ctx.scale(side, 1)
  curve(
    ctx,
    [0, 1 + depth],
    [
      [48, -17 + depth, 102, -26 + depth, 165, -26 + depth],
      [178, -6 + depth, 205, 20 + depth, 226, 43 + depth],
      [146, 37 + depth, 61, 56 + depth, 0, 75 + depth]
    ],
    color
  )
  ctx.restore()
}

export function book(ctx, t, narrow) {
  backdrop(ctx, [
    [0, '#183333'],
    [0.63, '#38534a'],
    [1, '#66654f']
  ])
  glow(ctx, 665, 302, 302, [
    [0, '#efca7e67'],
    [1, '#e0d79200']
  ])
  for (let i = 0; i < 38; i++) {
    const f = (noise(i + 42) + t * 0.011) % 1
    oval(ctx, 374 + noise(i + 4) * 538 + 8 * Math.sin(f * 9), 416 - f * 315, 1 + noise(i) * 0.8, 1.1, '#dbce995b')
  }
  ctx.save()
  ctx.translate(655, 361)
  const scale = narrow ? 0.67 : 1.27
  ctx.scale(scale, scale)
  oval(ctx, 0, 77, 231, 25, '#172b2a61')
  for (const side of [-1, 1]) {
    paperSide(ctx, side, 12, '#743e3e')
    for (let i = 8; i >= 0; i -= 2) paperSide(ctx, side, i, i % 4 ? '#b99167' : '#e5c596')
    paperSide(ctx, side, 0, side < 0 ? '#e5c89c' : '#f5deb1')
    ctx.save()
    ctx.scale(side, 1)
    for (let i = 0; i < 8; i++)
      curve(ctx, [12, 60 - i * 5], [[54, 45 - i * 5, 109, 32 - i * 4, 158 + i * 3, 34 - i * 5]], null, '#ac906649', 0.9)
    ctx.restore()
  }
  // 内页沿书脊转动，正反面的宽度由余弦投影；半翻时纸张仍有弧度。
  const f = (t * 0.105 + 0.76) % 1
  const turn = Math.PI * f
  const edge = Math.cos(turn) * 160
  const lift = Math.sin(turn) * 89
  curve(
    ctx,
    [0, 1],
    [
      [edge * 0.22, -25 - lift, edge * 0.7, -35 - lift, edge, -27 - lift],
      [edge * 1.15, -4 - lift, edge * 1.24, 22 - lift, edge * 1.34, 41 - lift],
      [edge * 0.74, 31 - lift * 0.8, edge * 0.23, 58 - lift * 0.32, 0, 74]
    ],
    linear(ctx, -100, 0, 120, -70, [
      [0, '#bea17b'],
      [0.47, '#f9e4bc'],
      [1, '#d3b389']
    ]),
    '#bda17a',
    0.8
  )
  for (let i = 0; i < 5; i++)
    curve(
      ctx,
      [0, 10 + i * 8],
      [[edge * 0.36, -14 - lift * 0.7 + i * 8, edge * 0.66, -22 - lift + i * 7, edge * (0.92 + i * 0.04), -22 - lift + i * 8]],
      null,
      '#baa3826e',
      1
    )
  // 纸雕山峰、建筑和树冠有独立折痕，前后层脚部固定在书页上。
  ctx.save()
  ctx.translate(2 + Math.sin(t * 0.49) * 3, -4)
  const hinge = 0.7 + 0.3 * Math.abs(Math.cos(turn))
  ctx.scale(1, hinge)
  polygon(
    ctx,
    [
      [-134, 8],
      [-114, -43],
      [-95, -32],
      [-61, -107],
      [-32, -83],
      [-4, -135],
      [20, -102],
      [42, -119],
      [83, -49],
      [101, -65],
      [130, 0]
    ],
    '#a9b7a0'
  )
  polygon(
    ctx,
    [
      [-61, -107],
      [-57, -30],
      [-32, -83]
    ],
    '#768f80'
  )
  polygon(
    ctx,
    [
      [-4, -135],
      [-12, -59],
      [20, -102]
    ],
    '#688a7d'
  )
  polygon(
    ctx,
    [
      [42, -119],
      [35, -46],
      [83, -49]
    ],
    '#7c9a83'
  )
  oval(ctx, 61, -104, 18, 18, '#e8c58d')
  for (let i = 0; i < 14; i++) {
    const x = -134 + i * 19
    popUpTree(ctx, x, 6 + 5 * Math.sin(i), 25 + noise(i + 11) * 26, '#718d75', '#4f7167')
  }
  ctx.save()
  ctx.scale(1, hinge)
  popUpCastle(ctx, t)
  ctx.restore()
  for (const [x, h] of [
    [-149, 36],
    [-117, 54],
    [-88, 39],
    [-62, 23],
    [74, 30],
    [99, 54],
    [129, 40],
    [150, 25]
  ]) {
    popUpTree(ctx, x, 19 + 4 * Math.sin(x), h, '#55776c', '#3c625b')
  }
  ctx.restore()
  ctx.restore()
}
