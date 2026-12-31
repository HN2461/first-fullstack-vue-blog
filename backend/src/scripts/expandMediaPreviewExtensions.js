import { stat } from 'node:fs/promises'
import path from 'node:path'
import mongoose from 'mongoose'
import { env } from '#config/env'
import { MEDIA_ALLOWED_EXTENSION_VALUES } from '#modules/media/constants/mediaUpload.constants.js'

// 固定本次新增范围，避免脚本将来重跑时顺带启用其他版本的扩展名。
const added = [
  '.dot', '.docm', '.dotx', '.dotm', '.xlsb', '.xlsm', '.xlt', '.xltx', '.xltm', '.ods',
  '.fods', '.et', '.ett', '.dif', '.slk', '.dbf', '.pps', '.pot', '.ppsx', '.potx',
  '.pptm', '.ppsm', '.potm', '.tsv', '.tab', '.eml', '.odt', '.ott', '.odp', '.otp',
  '.odg', '.epub', '.log', '.markdown', '.mdown', '.mkdn', '.mdx', '.mjs', '.cjs', '.mts',
  '.cts', '.ini', '.conf', '.properties', '.toml', '.diff', '.patch', '.svelte', '.astro', '.sass',
  '.styl', '.htm', '.xhtml', '.jsonl', '.json5', '.ndjson', '.geojson', '.graphql', '.gql', '.proto',
  '.dart', '.ex', '.exs', '.pl', '.r', '.asm', '.lua', '.scala', '.gradle', '.groovy',
  '.kts', '.csproj', '.sln', '.fs', '.cc', '.cxx', '.hxx', '.m', '.mm', '.vb',
  '.vbs', '.cmd', '.bash', '.zsh', '.fish', '.psm1', '.dockerfile', '.gitignore', '.editorconfig', '.prettierrc',
  '.eslintrc', '.lock', '.map', '.tex', '.bib', '.rst', '.adoc', '.org', '.text', '.srt',
  '.vtt', '.ass', '.lrc', '.ics', '.vcf', '.m3u', '.m3u8', '.opml', '.rss', '.xsd',
  '.xsl', '.tgz', '.bz2', '.xz', '.zst', '.jar', '.war', '.cbz', '.ttf', '.otf',
  '.woff', '.woff2', '.m4v', '.ogv', '.mkv', '.avi', '.mpeg', '.mpg', '.3gp', '.oga',
  '.flac', '.aac', '.opus', '.weba', '.wma'
]
const args = process.argv.slice(2)
const apply = args.includes('--apply')
const backup = args.find(arg => arg.startsWith('--backup-dir='))?.slice(13)

async function updateExtensions() {
  const settings = mongoose.connection.db.collection('settings')
  const query = { key: 'mediaAllowedExtensions' }
  const current = await settings.findOne(query)
  // 未单独保存配置的站点自动使用程序默认值，无需固化默认清单。
  if (!current) {
    console.log('使用默认扩展名，无需写入')
    return
  }
  if (!Array.isArray(current.value) || !current.value.length) throw new Error('现有上传策略格式异常')
  const missing = added.filter(ext => MEDIA_ALLOWED_EXTENSION_VALUES.includes(ext) && !current.value.includes(ext))
  console.log(JSON.stringify({ key: query.key, apply, before: current.value.length, add: missing.length, missing }))
  if (!apply || !missing.length) return
  if (!backup || !(await stat(path.join(backup, 'settings.bson'))).size) throw new Error('缺少 settings.bson 备份')
  // 用原数组做条件，管理员同时调整上传设置时停止，避免覆盖新配置。
  const result = await settings.updateOne(
    { ...query, _id: current._id, value: current.value },
    { $addToSet: { value: { $each: missing } }, $inc: { revision: 1 }, $currentDate: { updatedAt: true } }
  )
  if (result.modifiedCount !== 1) throw new Error('上传设置已变动，请重新预演')
  console.log('已更新上传设置 1 项')
}

try {
  await mongoose.connect(env.mongodbUri, { autoIndex: false, autoCreate: false })
  await updateExtensions()
} finally {
  await mongoose.disconnect()
}
