import mongoose from 'mongoose'
import { env } from '#config/env'
import { Setting } from '#modules/settings/models/Setting.js'
import { MEDIA_EXTENSION_GROUPS } from '#modules/media/constants/mediaUpload.constants.js'

const apply = process.argv.includes('--apply')
const previous = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.avif']
const additions = MEDIA_EXTENSION_GROUPS.find((group) => group.key === 'image').extensions.filter((ext) => !previous.includes(ext))

// 仅对旧版全选图片且尚未配置任何新格式的站点执行一次。条件更新避免覆盖并发保存。
try {
  await mongoose.connect(env.mongodbUri, { autoIndex: false, autoCreate: false })
  const current = await Setting.findOne({ key: 'mediaAllowedExtensions' }).lean()
  const values = current?.value
  const eligible = Array.isArray(values) && previous.every((ext) => values.includes(ext)) && !additions.some((ext) => values.includes(ext))
  console.log(JSON.stringify({ apply, affected: eligible ? 1 : 0, additions: eligible ? additions : [] }))
  if (apply && eligible) {
    const result = await Setting.updateOne({ _id: current._id, value: values }, { $set: { value: [...values, ...additions] } })
    if (result.modifiedCount !== 1) throw new Error('上传配置已变更，请重新预览')
  }
} finally {
  await mongoose.disconnect()
}
