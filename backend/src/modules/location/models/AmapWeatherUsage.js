import mongoose from 'mongoose'

const amapWeatherUsageSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  period: { type: String, enum: ['day', 'month'], required: true },
  month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
  weatherCalls: { type: Number, min: 0, default: 0 },
  locationCalls: { type: Number, min: 0, default: 0 },
  manualCalls: { type: Number, min: 0, default: 0 },
  manualCities: { type: Map, of: Date, default: () => new Map() },
  lastRequestAt: { type: Date, default: null },
  resetAt: { type: Date, default: null }
}, { versionKey: false, collection: 'amap_weather_usage' })

export const AmapWeatherUsage = mongoose.models.AmapWeatherUsage ||
  mongoose.model('AmapWeatherUsage', amapWeatherUsageSchema)
