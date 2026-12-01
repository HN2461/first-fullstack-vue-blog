const TAU = Math.PI * 2

function drawRain(context, seconds) {
  // 同一路面上的雨按近远分为三层，斜线划过招牌，路面积水以独立周期向外扩散。
  for (let layer = 0; layer < 3; layer++) {
    const length = 12 + layer * 8
    context.strokeStyle = ['rgba(170,195,233,.27)', 'rgba(180,211,234,.40)', 'rgba(182,220,231,.53)'][layer]
    context.lineWidth = .8 + layer * .32
    context.beginPath()
    for (let i = 0; i < 59; i++) {
      const phase = (seconds * (315 + layer * 112) + i * 163 + layer * 173) % 1000
      const x = (i * 172.7 + layer * 673 - phase * .14 + 1650) % 1550 - 55
      const y = phase - 42
      context.moveTo(x, y)
      context.lineTo(x - length * .18, y + length)
    }
    context.stroke()
  }
  for (let i = 0; i < 30; i++) {
    const progress = (seconds * .57 + i * .147) % 1
    const x = (i * 127.6 + 143) % 1440
    const y = 578 + ((i * 137) % 318)
    context.strokeStyle = 'rgba(165,204,221,' + ((1 - progress) * .52) + ')'
    context.lineWidth = .8
    context.beginPath()
    context.ellipse(x, y, 1 + progress * 24, .5 + progress * 3.8, 0, 0, TAU)
    context.stroke()
  }
  const reflections = [[273, '#ff7bac'], [398, '#94f4da'], [1172, '#79eeec'], [630, '#efac84']]
  for (const [source, color] of reflections) {
    context.strokeStyle = color
    for (let i = 0; i < 15; i++) {
      const y = 623 + i * 17
      const offset = Math.sin(seconds * 1.7 + i * 2.6 + source) * 6
      const x = source + (source - 834) * (y - 530) / 1200 + offset
      context.globalAlpha = .12 + .15 * (.5 + .5 * Math.sin(seconds * 2 + i * 4.3))
      context.beginPath()
      context.moveTo(x - 3 - i * .5, y)
      context.quadraticCurveTo(x, y + Math.sin(seconds + i) * 2, x + 2 + i, y)
      context.stroke()
    }
  }
}

const canopies = [
  ['#c14e43', '#eaa04c', '#773845'],
  ['#30777a', '#dcc795', '#28535c'],
  ['#be7038', '#f7ca6b', '#945244']
]

function balloon(context, x, y, radius, palette, tilt, flame) {
  context.save()
  context.translate(x, y)
  context.rotate(tilt)
  context.scale(radius, radius)
  const outline = () => {
    context.beginPath()
    context.moveTo(0, -1)
    context.bezierCurveTo(.61, -1, 1.02, -.51, .86, .07)
    context.bezierCurveTo(.76, .47, .41, .87, .15, 1.03)
    context.lineTo(-.15, 1.03)
    context.bezierCurveTo(-.47, .82, -.82, .41, -.88, .03)
    context.bezierCurveTo(-1.01, -.55, -.56, -1.01, 0, -1)
    context.closePath()
  }
  context.fillStyle = palette[0]
  outline()
  context.fill()
  context.save()
  context.clip()
  // 拼布条纹在球冠最大处展开，在顶部、吊篮颈部同时收束。
  for (const [left, right] of [[-.93, -.70], [-.36, -.15], [.25, .48], [.76, .99]]) {
    context.fillStyle = palette[1]
    context.beginPath()
    context.moveTo(left * .12, -.99)
    context.bezierCurveTo(left * 1.20, -.62, left * 1.17, .24, left * .12, 1.06)
    context.lineTo(right * .12, 1.06)
    context.bezierCurveTo(right * 1.17, .24, right * 1.2, -.62, right * .12, -.99)
    context.fill()
  }
  const shade = context.createLinearGradient(-1, -.55, 1, .25)
  shade.addColorStop(0, 'rgba(255,227,134,.45)')
  shade.addColorStop(.53, 'rgba(255,222,148,0)')
  shade.addColorStop(1, 'rgba(67,46,65,.40)')
  context.fillStyle = shade
  context.fillRect(-1, -1, 2, 2.1)
  context.restore()
  context.lineWidth = .019
  context.strokeStyle = palette[2]
  context.beginPath()
  context.moveTo(-.13, 1.00)
  context.lineTo(-.079, 1.29)
  context.moveTo(.13, 1.00)
  context.lineTo(.079, 1.29)
  context.stroke()
  context.fillStyle = '#6b4b3c'
  context.fillRect(-.09, 1.29, .18, .11)
  if (flame > .77) {
    context.fillStyle = '#ffe4a0'
    context.fillRect(-.024, 1.15 - (flame - .77) * .4, .048, .11)
  }
  context.restore()
}

function drawFlights(context, seconds) {
  // 数组顺序由远到近，随升力轻微摆动；云带慢于近处气球，形成远山前的视差。
  const flights = [[438, 365, 22, 1], [720, 308, 34, 2], [1130, 286, 58, 0], [995, 180, 26, 1], [195, 416, 13, 0]]
  for (const [i, [x, y, size, color]] of flights.entries()) {
    const lift = Math.sin(seconds * (.10 + i * .008) + i * 2)
    const sway = Math.cos(seconds * .14 + i)
    balloon(context, x + 22 * sway, y + 45 * lift, size, canopies[color], .045 * sway, Math.sin(seconds * .96 + i))
  }
  for (let i = 0; i < 4; i++) {
    const drift = (seconds * (6 + i * .9) + i * 423) % 1880 - 220
    const y = 405 + i * 29
    context.save()
    context.translate(drift, y)
    context.scale(1, .12)
    const cloud = context.createRadialGradient(0, 0, 2, 0, 0, 162)
    cloud.addColorStop(0, 'rgba(255,230,190,.25)')
    cloud.addColorStop(1, 'rgba(255,230,190,0)')
    context.fillStyle = cloud
    context.fillRect(-162, -162, 324, 324)
    context.restore()
  }
}

/**
 * 绘制与原创风景封面同一坐标系的当帧天气或旅行元素。
 * @param {CanvasRenderingContext2D} context 已清理画布，函数自行保存并恢复坐标变换。
 * @param {number} width 本帧像素宽度。
 * @param {number} height 本帧像素高度。
 * @param {number} seconds 当前有效播放时间，暂停时保持相同帧。
 * @param {string} scene 取 rain 或 balloon，其余场景不绘制。
 * @returns {void} 纯绘制，不启动计时器或访问网络；空画布直接返回。
 */
export function drawTravel(context, width, height, seconds, scene) {
  if (!width || !height || !['rain', 'balloon'].includes(scene)) return
  const scale = Math.max(width / 1440, height / 900)
  context.save()
  context.translate((width - 1440 * scale) * .64, (height - 900 * scale) * .50)
  context.scale(scale, scale)
  if (scene === 'rain') drawRain(context, seconds)
  else drawFlights(context, seconds)
  context.restore()
}
