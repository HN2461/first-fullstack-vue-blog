import { fail } from '#utils/apiResponse.js'

export function notFoundHandler(req, res) {
  res.status(404).json(fail(`接口不存在：${req.method} ${req.originalUrl}`, 'NOT_FOUND'))
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  // Mongoose 在读写之间遇到并发更新时抛出版本异常，保留前端编辑内容供核对。
  if (error.name === 'VersionError') {
    return res.status(409).json(fail('内容已在其他窗口修改，请核对最新版本', 'EDIT_CONFLICT'))
  }

  const status = error.statusCode || error.status || 500
  const message = status >= 500 ? '服务器内部错误' : error.message

  if (status >= 500) {
    console.error(error)
  }

  if (error.retryAfter) {
    res.setHeader('Retry-After', String(error.retryAfter))
  }

  return res.status(status).json(fail(message, error.code || 'INTERNAL_ERROR'))
}
