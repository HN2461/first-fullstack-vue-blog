import { airship, sail } from './voyages.js'
import { eclipse, volcano } from './geology.js'
import { book, record } from './studio.js'
import { ribbon } from './ribbon.js'

const scenes = { airship, eclipse, record, sail, volcano, book, ribbon }

/**
 * 绘制叙事组的一帧，背景和运动主体共用取景坐标，可直接用于静态封面。
 * @param {CanvasRenderingContext2D} ctx 当前作品的画布环境。
 * @param {number} width 画布像素宽度。
 * @param {number} height 画布像素高度。
 * @param {number} seconds 有效播放时间，单位为秒。
 * @param {string} scene 作品键。
 * @param {boolean} narrow 窄屏时围绕主体调整取景与比例。
 * @returns {void} 未知作品、非正尺寸时跳过绘制。
 */
export function drawJourneys(ctx, width, height, seconds, scene, narrow = false) {
  if (!Object.hasOwn(scenes, scene) || width <= 0 || height <= 0) return
  const scale = Math.max(width / 1000, height / 625)
  const offsetX = narrow ? Math.min(0, Math.max(width - 1000 * scale, width / 2 - 655 * scale)) : (width - 1000 * scale) * 0.66
  ctx.save()
  try {
    ctx.translate(offsetX, (height - 625 * scale) * 0.46)
    ctx.scale(scale, scale)
    scenes[scene](ctx, seconds, narrow)
  } finally {
    ctx.restore()
  }
}
