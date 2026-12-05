const outlines = new Map()

// 所有传入的轮廓都是固定的绘画底稿。动作通过关节变换完成，避免每帧重新解析曲线。
export function ink(ctx, outline, fill, stroke, width = 1) {
  if (!outlines.has(outline)) outlines.set(outline, new Path2D(outline))
  const shape = outlines.get(outline)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill(shape)
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke(shape)
  }
}

export { oval, line, linear, polygon } from '../journeys/paint.js'
