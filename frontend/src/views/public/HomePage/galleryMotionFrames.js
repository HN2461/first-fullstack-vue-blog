const TAU = Math.PI * 2

// 星幕与灯塔都按封面的 16:10 画布取景，与 CSS 的 object-fit: cover 使用同一取景位置。
function fitBackdrop(context, width, height, anchorX, anchorY) {
  const scale = Math.max(width / 1440, height / 900)
  context.translate((width - 1440 * scale) * anchorX, (height - 900 * scale) * anchorY)
  context.scale(scale, scale)
}

function drawAurora(context, width, height, seconds, narrow) {
  fitBackdrop(context, width, height, narrow ? 0.71 : 0.68, narrow ? 0.5 : 0.35)
  // 按不同波长折叠极光屏，明亮的下沿和向上消散的光柱在同一曲线上行进。
  context.globalCompositeOperation = 'screen'
  const drift = Math.sin(seconds * 0.165) * 0.11
  for (let layer = 0; layer < 4; layer++) {
    const gradient = context.createLinearGradient(0, 0, 1440, 0)
    gradient.addColorStop(0, 'rgba(86,151,240,0)')
    gradient.addColorStop(0.23, 'rgba(122,114,239,0.85)')
    gradient.addColorStop(0.52, 'rgba(72,222,204,1)')
    gradient.addColorStop(0.76, 'rgba(143,238,183,0.55)')
    gradient.addColorStop(1, 'rgba(111,202,232,0)')
    context.fillStyle = gradient
    const points = []
    for (let step = 0; step <= 76; step++) {
      const x = step / 76
      const wave = Math.sin(x * 9.2 + drift * 3.5 + layer * 0.085 + seconds * 0.24)
      const fold = Math.sin(x * 16.5 - seconds * 0.32 + layer * 0.12)
      const horizon = 0.56 - 0.31 * x + 0.085 * wave + 0.041 * fold + 0.008 * layer
      const height = 72 + 190 * (0.5 + 0.5 * Math.cos(x * 5.3 + seconds * 0.3 + layer * 0.16))
      points.push({ x: x * 1560 - 60, y: horizon * 900, height })
    }
    // 分层半透明薄幕叠合出柔和边缘，避免逐像素改写全屏图像。
    for (let band = 0; band < 16; band++) {
      const lower = (band / 16) ** 1.35
      const upper = ((band + 1) / 16) ** 1.35
      context.globalAlpha = 0.215 * (1 - lower) ** 1.8
      context.beginPath()
      for (const p of points) context.lineTo(p.x - lower * 50, p.y - p.height * lower)
      for (let i = points.length - 1; i >= 0; i--) {
        const p = points[i]
        context.lineTo(p.x - upper * 50, p.y - p.height * upper)
      }
      context.closePath()
      context.fill()
    }
    context.strokeStyle = gradient
    context.lineWidth = 1.6
    context.globalAlpha = 0.12
    context.beginPath()
    for (const p of points) context.lineTo(p.x, p.y)
    context.stroke()
    if (layer === 1) {
      context.strokeStyle = 'rgba(131,240,196,0.15)'
      context.lineWidth = 0.9
      context.beginPath()
      for (const p of points) {
        const height = p.height * (0.36 + 0.15 * Math.sin(p.x * 0.12 - seconds))
        context.moveTo(p.x, p.y)
        context.lineTo(p.x - height * 0.3, p.y - height)
      }
      context.globalAlpha = 0.54
      context.stroke()
    }
  }
  const passage = (seconds + 2) % 14
  if (passage < 1.8) {
    const x = 420 + passage * 210
    const y = 55 + passage * 96
    const trail = context.createLinearGradient(x - 70, y - 32, x, y)
    trail.addColorStop(0, 'rgba(212,238,244,0)')
    trail.addColorStop(1, '#eafff2')
    context.strokeStyle = trail
    context.globalAlpha = Math.sin(passage * Math.PI / 1.8) * 0.75
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(x - 70, y - 32)
    context.lineTo(x, y)
    context.stroke()
  }
}

function drawBeacon(context, width, height, seconds) {
  fitBackdrop(context, width, height, 0.72, 0.48)
  // 360×225 的整数像素网格沿用原画像素尺寸，光束从画面已有的灯室出发。
  context.scale(4, 4)
  const lampX = 290.5
  const lampY = 94.7
  const sweep = seconds * 0.56 + 0.55
  const reach = Math.cos(sweep)
  const endX = lampX - 260 * reach
  const endY = lampY - 17 - Math.sin(sweep) * 12
  const spread = 2 + Math.abs(reach) * 12
  const beam = context.createLinearGradient(lampX, lampY, endX, endY)
  beam.addColorStop(0, 'rgba(255,244,170,0.65)')
  beam.addColorStop(0.48, 'rgba(255,229,151,0.24)')
  beam.addColorStop(1, 'rgba(255,241,181,0)')
  context.fillStyle = beam
  context.beginPath()
  context.moveTo(lampX, lampY)
  context.lineTo(endX, endY - spread)
  context.lineTo(endX, endY + spread)
  context.closePath()
  context.fill()
  context.fillStyle = '#fff3b6'
  context.fillRect(289, 94, 3, 2)

  // 金色倒影的中心跟随水波，但只落在太阳与两岸轮廓之间的海面上。
  for (let row = 0; row < 43; row++) {
    const depth = row / 43
    const y = Math.floor(127 + row * 2.26)
    for (let stripe = 0; stripe < 3; stripe++) {
      const phase = row * 3.37 + stripe * 2.2 + seconds * (0.95 + depth)
      const offset = Math.sin(phase * 0.66 + row * 0.4) * (3 + depth * 30)
      const glint = 0.5 + 0.5 * Math.sin(phase)
      const x = Math.floor(231 + offset + 3 * Math.sin(row * 0.47 - seconds * 1.2))
      context.fillStyle = 'rgba(255,216,148,' + (glint * 0.8) + ')'
      context.fillRect(x, y, 1 + Math.round(glint * (3 + depth * 6)), 1)
    }
  }
  for (let bird = 0; bird < 4; bird++) {
    const x = Math.round(((seconds * 4.2 + 178 + bird * 7) % 386) - 16)
    const y = Math.round(38 + bird * 1.8 + Math.sin(seconds * 0.8 + bird) * 1.6)
    const wing = Math.sin(seconds * 3.6 + bird * 1.2) > 0 ? 1 : -1
    context.fillStyle = '#7b616c'
    context.fillRect(x, y, 1, 1)
    context.fillRect(x - 2, y - wing, 2, 1)
    context.fillRect(x + 1, y - wing, 2, 1)
  }
}

const inkLayers = [
  { base: 0.35, depth: 0.085, ink: '#446969', line: '#aec1a0' },
  { base: 0.46, depth: 0.095, ink: '#779586', line: '#e5d3a0' },
  { base: 0.57, depth: 0.115, ink: '#c08c69', line: '#f9daa6' },
  { base: 0.68, depth: 0.095, ink: '#477976', line: '#b8ccb4' },
  { base: 0.79, depth: 0.13, ink: '#244e53', line: '#99bcaa' },
  { base: 0.89, depth: 0.095, ink: '#173e45', line: '#69978e' }
]

function drawTide(context, width, height, seconds) {
  context.scale(width / 1000, height / 700)
  context.fillStyle = '#ded1b5'
  context.fillRect(0, 0, 1000, 700)
  // 每层以不同相速生成潮头，等深线会随浪宽收窄、张开，像层层套印的木版。
  inkLayers.forEach((layer, index) => {
    const phase = index * 0.69 + seconds * (0.19 + 0.017 * index)
    const points = []
    for (let i = 0; i <= 74; i++) {
      const x = i / 74
      const shift = x * TAU + phase
      const bend = Math.sin(x * 4.1 - seconds * 0.17 + index * 0.33)
      const wave = 0.89 * Math.sin(shift + bend * 1.22) + 0.31 * Math.sin(2 * shift + 0.85 * bend)
      points.push({ x: x * 1000, y: (layer.base + layer.depth * wave) * 700, compression: 0.65 + 0.26 * Math.cos(shift) })
    }
    context.fillStyle = layer.ink
    context.beginPath()
    context.moveTo(0, 700)
    for (const p of points) context.lineTo(p.x, p.y)
    context.lineTo(1000, 700)
    context.closePath()
    context.fill()
    context.strokeStyle = layer.line
    context.lineWidth = 0.9
    context.globalAlpha = 0.62
    context.beginPath()
    const rows = index === inkLayers.length - 1 ? 45 : 26
    for (let row = 1; row <= rows; row++) {
      for (let i = 0; i < points.length; i++) {
        const p = points[i]
        const offset = row * 5.2 * p.compression + row ** 1.44 * 0.52
        if (i === 0) context.moveTo(p.x, p.y + offset)
        else context.lineTo(p.x, p.y + offset)
      }
    }
    context.stroke()
    context.globalAlpha = 1
  })
}

const frames = { orbit: drawAurora, pixel: drawBeacon, tide: drawTide }

const groups = {
  people: {
    scenes: ['cellist', 'dancer', 'skater'],
    load: () => import('./motion/people/scenes.js').then(module => module.drawPeople)
  },
  living: {
    scenes: ['murmuration', 'fox', 'lotus', 'firefly', 'whale', 'butterfly', 'reef'],
    load: () => import('./motion/living/scenes.js').then(module => module.drawLiving)
  },
  kinetic: {
    scenes: ['origami', 'loom', 'typepress', 'stainedglass', 'prism', 'zoetrope', 'mobile'],
    load: () => import('./motion/kinetic/scenes.js').then(module => module.drawKinetic)
  },
  journeys: {
    scenes: ['airship', 'eclipse', 'record', 'sail', 'volcano', 'book', 'ribbon'],
    load: () => import('./motion/journeys/scenes.js').then(module => module.drawJourneys)
  },
  wildlife: {
    scenes: ['koi', 'jelly', 'snow'],
    load: () => import('./galleryMotionWildlife.js').then(module => module.drawWildlife)
  },
  travel: {
    scenes: ['rain', 'balloon'],
    load: () => import('./galleryMotionTravel.js').then(module => module.drawTravel)
  },
  atelier: {
    scenes: ['bamboo', 'gear'],
    load: () => import('./galleryMotionAtelier.js').then(module => module.drawAtelier)
  }
}

/**
 * 依据本次首页的作品按需装载绘制器，同组作品复用浏览器模块缓存。
 * @param {string} scene 已选作品的场景标识。
 * @returns {Promise<Function|null>} 已适配至统一绘制入口的函数；未知作品返回 null。
 * @throws {Error} 网络错误交由播放器保持静态作品封面。
 */
export async function loadGalleryFrames(scene) {
  if (Object.hasOwn(frames, scene)) return drawGalleryFrame
  const group = Object.values(groups).find(item => item.scenes.includes(scene))
  if (!group) return null
  const render = await group.load()
  return (context, width, height, seconds, sceneId, narrow) => {
    // 每帧先释放上次的车窗、飞叶等透明叠层，静态背景独立保留在下层。
    context.clearRect(0, 0, width, height)
    render(context, width, height, seconds, sceneId, narrow)
  }
}

/**
 * 在透明图层中绘制一帧原创场景。宽高使用画布实际像素，时间按有效播放秒数计算。
 * @param {CanvasRenderingContext2D} context 当前作品的画布环境。
 * @param {'orbit'|'pixel'|'tide'} scene 作品场景。
 * @param {number} width 画布实际宽度。
 * @param {number} height 画布实际高度。
 * @param {number} seconds 自打开作品以来累计的运动时间。
 * @param {boolean} narrow 窄屏裁切按移动版构图对齐。
 * @returns {void} 未知场景或零尺寸仅清空图层，以便静态封面继续可见。
 */
export function drawGalleryFrame(context, width, height, seconds, scene, narrow = false) {
  context.clearRect(0, 0, width, height)
  if (width <= 0 || height <= 0 || !Object.hasOwn(frames, scene)) return
  context.save()
  frames[scene](context, width, height, seconds, narrow)
  context.restore()
}
