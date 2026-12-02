import { origami, loom } from './paper.js'
import { prism, stainedglass } from './optics.js'
import { typepress } from './press.js'
import { mobile, zoetrope } from './sculpture.js'

const works = { origami, loom, typepress, stainedglass, prism, zoetrope, mobile }

/**
 * 绘制指定装置在 seconds 秒的完整画面。ctx 是 Canvas 2D 上下文，width 和 height
 * 为画布像素。构图直接按画布宽高比适配，窄版管理预览也可独立居中。
 * 没有返回值；未知作品、空画布或非正尺寸直接跳过。
 */
export function drawKinetic(ctx, width, height, seconds, scene) {
  if (!ctx || width <= 0 || height <= 0 || !Object.hasOwn(works, scene)) return
  ctx.save()
  const scale = height / 640
  ctx.scale(scale, scale)
  works[scene](ctx, width / scale, seconds)
  ctx.restore()
}
