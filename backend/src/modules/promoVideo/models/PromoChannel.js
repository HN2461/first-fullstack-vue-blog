import mongoose from 'mongoose'

const asset = new mongoose.Schema({
  mediaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Media', required: true },
  size: Number,
  seconds: Number
}, { _id: false })

const edition = new mongoose.Schema({
  title: { type: String, required: true },
  description: String,
  landscape: asset,
  portrait: asset,
  poster: asset,
  mobilePoster: asset,
  captions: String,
  allowDownload: Boolean,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
  publishedAt: Date,
  publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
})

// 单个站点只维护一个发布位。版本和当前指针在一次条件写入中改变，独立 MongoDB 无需事务。
const schema = new mongoose.Schema({
  _id: String,
  active: { type: mongoose.Schema.Types.ObjectId, default: null },
  revision: { type: Number, default: 0 },
  versions: [edition]
}, { versionKey: false })

export const PromoChannel = mongoose.model('PromoChannel', schema)
export const PROMO_KEY = 'site'
export const PROMO_ROUTE = '/console/manage/promo-video'
export const PROMO_MENU = {
  code: 'content.promo', name: '宣传视频', icon: 'DesktopOutlined',
  routePath: PROMO_ROUTE, routeKey: 'admin.promo-video', sortOrder: 48
}
export const assetScenes = {
  landscape: 'promo-video', portrait: 'promo-video', poster: 'promo-poster', mobilePoster: 'promo-poster'
}
