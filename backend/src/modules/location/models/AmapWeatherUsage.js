import mongoose from 'mongoose'

const amapWeatherUsageSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  weatherCalls: { type: Number, default: 0 },
  manualCalls: { type: Number, default: 0 },
  manualCities: { type: Map, of: Date, default: () => new Map() }
}, { versionKey: false, collection: 'amap_weather_usage' })

export const AmapWeatherUsage = mongoose.models.AmapWeatherUsage ||
  mongoose.model('AmapWeatherUsage', amapWeatherUsageSchema)
