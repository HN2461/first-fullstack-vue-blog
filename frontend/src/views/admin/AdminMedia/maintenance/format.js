/** 按二进制单位展示字节数。参数为非负字节数，返回可读文本，缺失值显示破折号，不抛出异常。 */
export function size(bytes) {
  if (bytes == null) return '—'
  const power = Math.min(4, Math.floor(Math.log(Math.max(1, bytes)) / Math.log(1024)))
  return (bytes / 1024 ** power).toFixed(power ? 2 : 0) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][power]
}

/** 将可见记录中指定字段的不同值转换为选项。空集合返回空数组，不执行外部请求。 */
export function choices(rows, field) {
  return [...new Set(rows.map((row) => row[field]).filter(Boolean))].map((value) => ({ value, label: value }))
}
