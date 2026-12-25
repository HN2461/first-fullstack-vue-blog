import { z } from 'zod'
import { Setting } from '#modules/settings/models/Setting.js'

export const defaultThresholds = Object.freeze({
  cpu: 85, memory: 85, disk: 80, databaseMs: 1000, slowRequestMs: 1000,
  errors: 1, slowRequests: 1
})
const percent = z.number().int().min(1).max(100)
const milliseconds = z.number().int().min(50).max(60000)
const count = z.number().int().min(1).max(10000)
const thresholds = z.object({
  cpu: percent, memory: percent, disk: percent,
  databaseMs: milliseconds, slowRequestMs: milliseconds, errors: count, slowRequests: count
}).strict()
export const monitorPolicySchema = z.object({
  thresholds, revision: z.number().int().nonnegative()
}).strict()
const key = 'monitorThresholds'

/**
 * 读取当前告警策略。未配置时使用原有阈值，数据库异常时仍允许展示监控。
 * @returns {Promise<object>} 生效值、恢复默认值和版本，读取异常时禁止覆盖。
 */
export async function getMonitorPolicy() {
  const fallback = { thresholds: defaultThresholds, defaults: defaultThresholds, revision: 0 }
  if (Setting.db.readyState !== 1) return { ...fallback, unavailable: true }
  try {
    const row = await Setting.findOne({ key }).select('value revision').lean()
    if (!row) return fallback
    const parsed = thresholds.safeParse(row.value)
    if (!parsed.success) return { ...fallback, unavailable: true }
    return { ...fallback, thresholds: parsed.data, revision: row.revision || 0 }
  } catch {
    return { ...fallback, unavailable: true }
  }
}

/**
 * 保存本服务的告警阈值，不改变机器限额和采集行为。
 * @param {object} input 已校验的完整阈值和读取版本
 * @param {object} actor 当前超级管理员
 * @returns {Promise<object>} 最新策略。旧窗口提交返回 409，数据库错误向上传递。
 */
export async function saveMonitorPolicy(input, actor) {
  const conflict = () => Object.assign(new Error('告警阈值已更新，请关闭窗口后重新读取'), { statusCode: 409, code: 'MONITOR_POLICY_CONFLICT' })
  try {
    const saved = await Setting.findOneAndUpdate({ key, revision: input.revision }, {
      $set: { value: input.thresholds, updatedBy: actor._id, group: 'operations' },
      $inc: { revision: 1 }
    }, { upsert: input.revision === 0, returnDocument: 'after' })
    if (!saved) throw conflict()
    return { thresholds: saved.value, defaults: defaultThresholds, revision: saved.revision }
  } catch (error) {
    if (error.code === 11000) throw conflict()
    throw error
  }
}
