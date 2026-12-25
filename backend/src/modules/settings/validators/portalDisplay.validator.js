import { z } from 'zod'

const text = limit => z.string().trim().max(limit, '展示文案超过长度限制')
const feature = z.object({
  icon: z.enum(['book', 'history', 'star', 'message', 'files', 'calendar', 'note', 'tools']),
  title: text(16).min(1, '请填写功能标题'),
  detail: text(40),
  titleEn: text(36),
  detailEn: text(90)
}).strict()

export const portalDisplaySchema = z.object({
  loginTitle: text(24),
  loginTitleEn: text(48),
  registerTitle: text(24),
  registerTitleEn: text(48),
  showFeatures: z.boolean(),
  showAuthStats: z.boolean(),
  showHomeStats: z.boolean(),
  statsScope: z.enum(['site', 'readable']),
  homeLabel: text(20),
  recentLimit: z.number().int().min(0).max(24),
  recommendedLimit: z.number().int().min(0).max(24),
  features: z.array(feature).max(4, '最多展示四项功能介绍')
}).strict('存在不支持的门户设置')
