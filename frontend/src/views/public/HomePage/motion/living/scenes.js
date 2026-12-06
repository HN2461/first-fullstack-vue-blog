import { fox, murmuration, firefly } from './woodland.js'
import { lotus, butterfly } from './botanical.js'
import { reef, whale } from './ocean.js'

const scenes = { murmuration, fox, lotus, firefly, whale, butterfly, reef }

/**
 * 在 16:10 原画上绘制自然主题，全屏和管理预览沿用封面的居中裁切。
 * @param {CanvasRenderingContext2D} ctx 当前首页或预览的 2D 画布。
 * @param {number} width 实际像素宽度。
 * @param {number} height 实际像素高度。
 * @param {number} seconds 扣除暂停时间后的动画秒数。
 * @param {string} scene 作品标识。
 * @param {boolean} narrow 布局窄屏标识，实际画布比例决定裁切。
 * @returns {void} 未知作品或空画布跳过绘制。
 */
export function drawLiving(ctx, width, height, seconds, scene, narrow) {
  if (width <= 0 || height <= 0 || !Object.hasOwn(scenes, scene)) return
  const scale = Math.max(width / 1000, height / 625)
  ctx.save()
  ctx.translate((width - 1000 * scale) / 2, (height - 625 * scale) / 2)
  ctx.scale(scale, scale)
  scenes[scene](ctx, seconds, narrow, width / scale)
  ctx.restore()
}
