import mongoose from 'mongoose'

const id = mongoose.Schema.Types.ObjectId
const options = { timestamps: true }

// 复合身份直接作为主键，避免线上首次启动依赖自动创建唯一索引。
export const MediaMark = mongoose.model('MediaMark', new mongoose.Schema({
  _id: String,
  owner: { type: id, required: true },
  mediaId: { type: id, required: true },
  favorite: { type: Boolean, default: false },
  tags: [String],
  usedAt: Date
}, options))

export const MediaVersion = mongoose.model('MediaVersion', new mongoose.Schema({
  owner: { type: id, required: true },
  current: { type: id, required: true },
  entries: [{ _id: false, mediaId: id, note: String, addedAt: Date }]
}, options))

export const MediaLimit = mongoose.model('MediaLimit', new mongoose.Schema({
  _id: id,
  capacityMB: Number,
  dailyMB: Number,
  dailyFiles: Number
}, options))

export const MediaEvent = mongoose.model('MediaEvent', new mongoose.Schema({
  actor: id,
  action: String,
  method: String,
  status: Number,
  subject: String,
  bytes: Number,
  count: Number
}, options))

export const StorageSnapshot = mongoose.model('StorageSnapshot', new mongoose.Schema({
  _id: String, bytes: Number, count: Number
}, options))
