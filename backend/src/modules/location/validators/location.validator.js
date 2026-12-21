import { z } from 'zod'
import { personalScenerySchema } from '#modules/settings/validators/weatherGallery.validator.js'

const city = z.string().regex(/^[1-9]\d{5}$/, '城市编码不正确')
export const optionalCity = z.union([city, z.literal('')]).optional()
export const weatherQuerySchema = z.object({ city, refresh: z.boolean().optional() }).strict()
export const placeQuerySchema = z.object({ address: z.string().trim().min(2).max(100) }).strict()
export const currentPositionSchema = z.object({
  longitude: z.number().finite().min(-180).max(180),
  latitude: z.number().finite().min(-90).max(90)
}).strict()
export const weatherPreferenceSchema = z.object({
  city: optionalCity,
  favorites: z.array(city).max(4, '最多关注 4 个城市').transform(items => [...new Set(items)]),
  mode: z.enum(['off', 'icon', 'temperature']),
  motion: z.boolean(),
  tint: z.boolean(),
  sceneryChange: z.boolean().optional(),
  scenery: personalScenerySchema.optional(),
  trips: z.boolean()
}).strict()
