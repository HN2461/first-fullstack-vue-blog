export const WEATHER_GALLERY_KEY = 'weatherGallery'
export const WEATHER_GALLERY_BINDING = { targetType: 'weather-gallery', targetId: WEATHER_GALLERY_KEY, field: 'works' }

// 编号只用于引用随前端发布的固定图片，严禁让客户端指定文件路径。
export const WEATHER_BUILTINS = [
  'west-lake', 'hangzhou', 'leifeng', 'cloud-sea', 'mist', 'jiuzhai', 'gongga', 'fairy-lake',
  'canal', 'kunming-lake', 'summer-palace', 'longevity-hill', 'palace', 'east-lake', 'bridge',
  'ice', 'rime', 'pujiang', 'oriental-pearl', 'bund', 'tea-house', 'valley', 'tiger-hill'
]
export const WEATHER_GROUPS = [
  'sun', 'partly', 'cloud', 'fog', 'rain', 'storm', 'snow', 'dusk', 'night', 'night-cloud', 'night-rain', 'night-snow'
]
