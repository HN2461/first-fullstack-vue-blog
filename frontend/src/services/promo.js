import http from './http'
import { message } from 'ant-design-vue'

export const adminPromoUrl = '/api/admin/promo-video'

/**
 * 复制固定播放页，避免把临时文件或预览地址发送给访客。
 * @returns {Promise<void>} 已复制或展示手动复制提示
 * @throws {Error} 剪贴板被禁用时回退到可手动选择的地址。
 */
export async function copyPromoLink() {
  const link = new URL('/promo', window.location.origin).href
  try {
    await navigator.clipboard.writeText(link)
    message.success('宣传片链接已复制')
  } catch {
    window.prompt('请复制宣传片链接', link)
  }
}

/**
 * 读取当前可观看版本，管理预览不调用此接口。
 * @param {AbortSignal} signal 离开页面时取消请求
 * @returns {Promise<object>} 公开影片和字幕
 * @throws {Error} 撤下或未配置时返回 404，网络故障由页面提供重试。
 */
export function getPromo(signal) {
  return http.get('/api/public/promo', { signal })
}

/**
 * 选择优先方向，只有一份文件时保留原比例。
 * @param {object} item 影片版本
 * @param {boolean} vertical 当前显示区域是否适合竖屏
 * @returns {object} 文件与封面描述，缺失字段返回 undefined
 */
export function selectFilm(item, vertical) {
  const usePortrait = Boolean(item.portrait && (vertical || !item.landscape))
  return {
    video: usePortrait ? item.portrait : item.landscape,
    poster: usePortrait ? item.mobilePoster || item.poster : item.poster || item.mobilePoster,
    vertical: usePortrait
  }
}
