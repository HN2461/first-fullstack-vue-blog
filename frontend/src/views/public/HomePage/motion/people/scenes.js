import { chamber, cellist } from './cellist.js'
import { moonGarden, dancer } from './dancer.js'
import { street, skater } from './skater.js'

const works = { cellist: [chamber, cellist], dancer: [moonGarden, dancer], skater: [street, skater] }
const sets = new WeakMap()

function frame(ctx, scale, x, y, paint, bounds, seconds) {
  ctx.save()
  try {
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    paint(ctx, bounds, seconds)
  } finally {
    ctx.restore()
  }
}

/**
 * 将戏台布景与人物动作绘成同一帧，也用来生成站点封面。
 * @param {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D} ctx 当前画布。
 * @param {number} width 画布像素宽度。
 * @param {number} height 画布像素高度。
 * @param {number} seconds 仅在播放时推进的时间，单位为秒。
 * @param {string} scene 人物作品键。
 * @param {boolean} narrow 窄屏为标题及按钮预留底部空间。
 * @returns {void} 未登记作品及空画布跳过绘制，无法缓存时仍直接绘制布景。
 */
export function drawPeople(ctx, width, height, seconds, scene, narrow = false) {
  if (!Object.hasOwn(works, scene) || width <= 0 || height <= 0) return
  const [background, character] = works[scene]
  const portrait = narrow && width < height
  const scale = Math.min(width / (portrait ? 365 : 590), height / (portrait ? 630 : 440))
  const x = width * (portrait ? 0.5 : 0.69)
  const y = height * (portrait ? 0.555 : 0.79)
  const bounds = { left: -x / scale, right: (width - x) / scale, top: -y / scale, bottom: (height - y) / scale }
  let cached = sets.get(ctx)
  if (!cached || cached.scene !== scene || cached.width !== width || cached.height !== height || cached.portrait !== portrait) {
    let canvas = null
    if (typeof OffscreenCanvas === 'function') {
      try {
        const surface = new OffscreenCanvas(width, height)
        const backing = surface.getContext('2d')
        if (backing) {
          frame(backing, scale, x, y, background, bounds)
          canvas = surface
        }
      } catch {
        // 移动设备达到离屏画布配额时，人物与背景仍可绘在现有画布上。
      }
    }
    cached = { scene, width, height, portrait, canvas }
    sets.set(ctx, cached)
  }
  if (cached.canvas) ctx.drawImage(cached.canvas, 0, 0)
  else frame(ctx, scale, x, y, background, bounds)
  frame(ctx, scale, x, y, character, bounds, seconds)
}
