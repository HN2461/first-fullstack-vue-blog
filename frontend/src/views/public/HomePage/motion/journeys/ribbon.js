import { backdrop, glow, line, linear, noise, oval, polygon } from './paint.js'

function section(u, t) {
  const a = u * 9.6 - 1.2
  const travel = t * 0.53
  const swing = a + travel * 0.35
  const radius = 41 + 48 * Math.sin(u * Math.PI)
  const x = (u - 0.5) * 311 + radius * Math.sin(swing)
  const y = -99 * Math.sin(a * 0.75 + Math.sin(travel * 0.8) * 0.48) - 44 * Math.cos(swing)
  const z = 79 * Math.cos(swing)
  const dx = 311 + radius * 9.6 * Math.cos(swing) + 48 * Math.PI * Math.cos(u * Math.PI) * Math.sin(swing)
  const dy = -99 * 0.75 * 9.6 * Math.cos(a * 0.75 + Math.sin(travel * 0.8) * 0.48) + 44 * 9.6 * Math.sin(swing)
  const length = Math.hypot(dx, dy)
  const twist = a * 0.71 + travel * 0.8
  const face = Math.cos(twist)
  const radiusY = (3 + 17 * Math.sin(Math.PI * u) ** 0.64) * face
  const wx = (-dy / length) * radiusY
  const wy = (dx / length) * radiusY
  return { left: [x - wx, y - wy], right: [x + wx, y + wy], z, face, twist }
}

function silk(shade, back) {
  // 反面偏李紫，正面取铜粉，抛光亮部向珍珠白过渡。
  const low = back ? [81, 35, 65] : [112, 46, 62]
  const mid = back ? [176, 102, 135] : [233, 143, 128]
  const high = [255, 233, 207]
  const from = shade < 0.63 ? low : mid
  const to = shade < 0.63 ? mid : high
  const mix = shade < 0.63 ? shade / 0.63 : (shade - 0.63) / 0.37
  return 'rgb(' + from.map((v, i) => Math.round(v + (to[i] - v) * mix)).join(',') + ')'
}

export function ribbon(ctx, t, narrow) {
  backdrop(ctx, [
    [0, '#493947'],
    [0.5, '#785e69'],
    [0.83, '#a27d80'],
    [1, '#775e69']
  ])
  glow(ctx, 677, 272, 347, [
    [0, '#f8cbb26e'],
    [0.63, '#c8a3a519'],
    [1, '#edd3c400']
  ])
  // 舞台薄雾只在两道斜射光中显形，保持背景低频以衬托绸带丝光。
  for (let i = 0; i < 2; i++) {
    const x = 690 + i * 175 + 19 * Math.sin(t * 0.14 + i)
    polygon(
      ctx,
      [
        [x - 15, -10],
        [x + 30, -10],
        [x - 135, 530],
        [x - 242, 530]
      ],
      linear(ctx, x, 0, x - 180, 530, [
        [0, '#f6d8bf15'],
        [1, '#ffe1b900']
      ])
    )
  }
  for (let i = 0; i < 42; i++) {
    const f = (noise(i + 19) + t * 0.015) % 1
    oval(ctx, 430 + noise(i + 71) * 490 + 9 * Math.sin(f * 8), 466 - f * 407, 0.7 + noise(i + 39) * 0.8, 0.9, '#eaccb851')
  }
  ctx.save()
  ctx.translate(649, 272)
  const scale = narrow ? 0.72 : 1.32
  ctx.scale(scale, scale)
  for (let i = 4; i > 0; i--) oval(ctx, 0, 168, 62 + i * 14, 3 + i * 2, '#44334310')
  const pieces = []
  let previous = section(0, t)
  for (let i = 1; i <= 119; i++) {
    const next = section(i / 119, t)
    pieces.push({ previous, next, depth: (previous.z + next.z) / 2 })
    previous = next
  }
  // 绸带交叉处按深度排序，每截以同一扭转角计算高光，翻折时自然变窄。
  pieces.sort((a, b) => a.depth - b.depth)
  for (const { previous: a, next: b } of pieces) {
    const face = (a.face + b.face) * 0.5
    const light = 0.31 + 0.59 * Math.max(0, Math.cos((a.twist + b.twist) * 0.5 - 0.6))
    const back = face < 0
    const stops = [
      [0, silk(light * 0.73, back)],
      [0.11, silk(Math.min(1, light * 0.81 + 0.13), back)],
      [0.58, silk(light, back)],
      [0.93, silk(light * 0.76, back)],
      [1, silk(Math.min(1, light + 0.09), back)]
    ]
    const middleLeft = [(a.left[0] + b.left[0]) / 2, (a.left[1] + b.left[1]) / 2]
    const middleRight = [(a.right[0] + b.right[0]) / 2, (a.right[1] + b.right[1]) / 2]
    const paint = linear(ctx, ...middleLeft, ...middleRight, stops)
    // 两截边缘轻微重叠，防止高分屏曲面因多边形抗锯齿而产生接缝。
    const extend = (p, q) => [p[0] + (p[0] - q[0]) * 0.07, p[1] + (p[1] - q[1]) * 0.07]
    polygon(ctx, [a.left, a.right, extend(b.right, a.right), extend(b.left, a.left)], paint)
    line(ctx, [a.left, b.left], silk(Math.min(1, light + 0.12), back), 0.66)
  }
  ctx.restore()
}
