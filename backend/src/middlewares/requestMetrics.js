const METRIC_RETENTION_MS = 5 * 60 * 1000
const MAX_ERROR_RECORDS = 20
const MAX_SLOW_RECORDS = 20

const requestEvents = []
const recentErrors = []

function createRequestId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function getClientIp(req) {
  const forwardedFor = req.headers['x-forwarded-for']
  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    return forwardedFor.split(',')[0].trim()
  }

  return req.ip || req.socket?.remoteAddress || ''
}

function pruneExpired(now) {
  const cutoff = now - METRIC_RETENTION_MS

  while (requestEvents.length > 0 && requestEvents[0].timestamp < cutoff) {
    requestEvents.shift()
  }

  while (recentErrors.length > 0 && recentErrors[0].timestamp < cutoff) {
    recentErrors.shift()
  }
}

/**
 * 只保留已匹配路由的模板，避免把查询、分享链接和用户输入作为指标维度。
 * @param {object} req Express 请求
 * @returns {string} 未匹配请求归入同一组。
 */
export function metricPath(req) {
  if (typeof req.route?.path !== 'string') return '/unmatched'
  return (req.baseUrl || '') + req.route.path
}

export function requestMetricsMiddleware(req, res, next) {
  const startedAt = process.hrtime.bigint()
  const requestId = req.get('x-request-id') || createRequestId()
  req.requestId = requestId
  res.setHeader('x-request-id', requestId)

  res.on('finish', () => {
    const now = Date.now()
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6
    const event = {
      requestId,
      timestamp: now,
      method: req.method,
      path: metricPath(req),
      statusCode: res.statusCode,
      durationMs,
      ip: getClientIp(req),
      userId: req.user?._id?.toString?.() || req.user?.id || ''
    }

    if (req.searchSummary) event.search = req.searchSummary
    requestEvents.push(event)
    if (requestEvents.length > 20000) requestEvents.shift()
    pruneExpired(now)

    if (res.statusCode >= 500) {
      recentErrors.push(event)
      if (recentErrors.length > MAX_ERROR_RECORDS) {
        recentErrors.shift()
      }
    }
  })

  next()
}

/**
 * 按当前告警阈值重算最近五分钟的请求。
 * @param {number} slowRequestThresholdMs 慢请求起算耗时（毫秒）
 * @returns {object} 窗口汇总和最近明细，无请求时返回空记录。
 */
export function getRecentRequestMetrics(slowRequestThresholdMs = 1000) {
  const now = Date.now()
  pruneExpired(now)

  const total = requestEvents.length
  const status4xx = requestEvents.filter((item) => item.statusCode >= 400 && item.statusCode < 500).length
  const status5xx = requestEvents.filter((item) => item.statusCode >= 500).length
  // 汇总和最近明细必须来自同一批请求，调整阈值后才能即时一致。
  const slow = requestEvents.filter(item => item.durationMs >= slowRequestThresholdMs)
  const avgResponseMs = total > 0
    ? requestEvents.reduce((sum, item) => sum + item.durationMs, 0) / total
    : 0

  const grouped = new Map()
  for (const event of requestEvents) {
    const path = event.method + ' ' + event.path
    if (!grouped.has(path)) grouped.set(path, [])
    grouped.get(path).push(event)
  }
  const endpoints = [...grouped].map(([path, rows]) => {
    const sorted = rows.map(item => item.durationMs).sort((a, b) => a - b)
    const percentile = fraction => Math.round(sorted[Math.ceil(fraction * sorted.length) - 1])
    return { path, count: rows.length, errors: rows.filter(row => row.statusCode >= 400).length,
      p50: percentile(0.5), p95: percentile(0.95) }
  }).sort((a, b) => b.p95 - a.p95).slice(0, 40)

  return {
    endpoints,
    searches: requestEvents.filter(row => row.search).slice(-20).map(row => row.search),
    windowMinutes: METRIC_RETENTION_MS / 60000,
    slowRequestThresholdMs,
    totalRequests: total,
    status4xx,
    status5xx,
    slowRequests: slow.length,
    avgResponseMs,
    lastRequestAt: requestEvents.at(-1)?.timestamp || null,
    lastErrorAt: recentErrors.at(-1)?.timestamp || null,
    recentErrors: recentErrors.slice().reverse(),
    recentSlowRequests: slow.slice(-MAX_SLOW_RECORDS).reverse()
  }
}
