import { MediaEvent } from '../models/MediaManagement.js'

const labels = [
  [/maintenance\/retention/, '回收保留策略'],
  [/batch-rename/, '批量重命名'],
  [/duplicates\/recycle/, '重复素材回收'],
  [/media-shares.*revoke/, '撤销分享'], [/media-shares/, '管理分享'],
  [/thumbnail-cache|rebuild/, '缩略图维护'], [/unregistered/, '清理未登记文件'],
  [/register-untracked/, '补登记'], [/expired-uploads/, '清理过期上传'],
  [/maintenance\/quota/, '调整配额'], [/maintenance\/settings/, '修改上传设置'],
  [/\/categories/, '管理分类'], [/\/category/, '调整分类'], [/\/name$/, '重命名'],
  [/\/versions/, '管理版本'], [/restore/, '恢复文件'], [/permanent|trash\/empty/, '彻底删除'],
  [/batch\/delete|\/media\/[a-f0-9]{24}$/, '移入回收站']
]

/**
 * 只记录已登录管理操作及响应状态。请求正文、查询、原始 URL、文件名均不落入日志。
 * @param {object} req 管理请求。
 * @param {object} res 管理响应。
 * @param {Function} next 后续路由。
 * @returns {void} 请求照常处理。
 * @throws {Error} 日志写入失败仅记录告警，不改变业务结果。
 */
export function auditMedia(req, res, next) {
  if (!['POST', 'DELETE', 'PATCH', 'PUT'].includes(req.method)) return next()
  const action = labels.find(([pattern]) => pattern.test(req.path))?.[1]
  // 单条媒体操作也可能针对密码箱。仅保留配额的账号编号，避免从路径收集受保护的文件编号。
  const target = req.path.match(/^\/media-maintenance\/quota\/([a-f0-9]{24})\/?$/i)?.[1]
  const single = /\b[a-f0-9]{24}\b/i.test(req.path)
  if (action) res.once('finish', () => {
    if (!req.user?._id) return
    const subject = Array.isArray(req.body?.ids) ? req.body.ids.length + ' 项' : target || (single ? '1 项' : '批次操作')
    MediaEvent.create({ actor: req.user._id, action, subject, method: req.method, status: res.statusCode })
      .catch(() => console.error('资源操作日志写入失败'))
  })
  next()
}
