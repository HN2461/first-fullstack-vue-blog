import { oval, TAU } from './drawing.js'

const stride = 86
const plates = 16
const posesPerBound = 8
const framesPerSecond = 8.8

/**
 * 从同一根转轴取得走马灯纸带和观片窗的位相。
 * @param {number} seconds 走马灯运行秒数。
 * @param {number} index 印刷格序号，默认第零格。
 * @returns {object} 画格角度、印在该格上的跳姿和正面观片窗的连续跳姿，均可跨整圈取样。
 */
export function drumExposure(seconds, index = 0) {
  const step = seconds * framesPerSecond
  // 可见的筒面从左向右转，正面窗依次遇到 0、15、14…格，印画要按相反编号排版。
  return { angle: (index + step) * TAU / plates, platePhase: -index / posesPerBound, phase: step / posesPerBound }
}

function pad(phase, planted, landing, lift) {
  const swing = Math.max(0, (phase - planted) / (1 - planted))
  return {
    x: landing - stride * phase + stride * swing * swing * (3 - 2 * swing),
    y: -lift * Math.sin(Math.PI * swing) ** 2
  }
}

const loop = n => n - Math.floor(n)

/**
 * 以足底为基准计算野兔的蜷缩、后足蹬伸、腾空和前足承重。
 * @param {number} cycles 连续跳跃次数，可用负值读取圆筒背面的画格。
 * @returns {object} 身体高度、四个足尖、耳向与地面经过的距离。
 */
export function harePose(cycles) {
  const p = loop(cycles)
  const flight = Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.24) / 0.32))) ** 2
  const back = -17 - 9 * flight - 2 * Math.cos(TAU * (p - 0.11))
  return {
    back, ear: -0.30 - 0.44 * flight, travel: cycles * stride,
    nearHind: pad(p, 0.25, 4, 13), farHind: pad(loop(p + 0.055), 0.25, 4, 14),
    nearFore: pad(loop(p - 0.56), 0.22, 26, 14), farFore: pad(loop(p - 0.51), 0.22, 24, 13),
    pitch: 0.09 * Math.sin(TAU * (p - 0.32))
  }
}

function limb(c, hind, far, paw, back, ink) {
  const hip = hind ? -10 : 10
  const kneeX = hind ? -3 + 0.12 * paw.x : 10 + 0.18 * (paw.x - hip)
  const kneeY = back + (hind ? 6 : 4)
  const hockX = paw.x - (hind ? 9 : 5)
  const hockY = paw.y - (hind ? 4 : 3)
  c.beginPath()
  c.moveTo(hip - 4, back - 3)
  c.quadraticCurveTo(kneeX - 4, kneeY + 1, hockX - 1.5, hockY)
  c.quadraticCurveTo(hockX - 3, hockY + 2, paw.x - 2, paw.y)
  c.quadraticCurveTo(paw.x + 4, paw.y + 0.4, paw.x + (hind ? 6 : 4), paw.y - 0.8)
  c.quadraticCurveTo(paw.x + 4, paw.y - 2.5, paw.x, paw.y - 2.5)
  c.lineTo(hockX + 2, hockY - 1)
  c.quadraticCurveTo(kneeX + 3, kneeY + 1, kneeX + 3, kneeY - 1)
  c.quadraticCurveTo(hip + 5, back - 3, hip + 3, back - 5)
  c.closePath()
  c.fillStyle = far ? '#756074' : ink
  c.fill()
}

function ear(c, x, y, angle, far) {
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(-2,1)
  c.bezierCurveTo(-6,-7,-6,-16,-3,-23)
  c.bezierCurveTo(0,-22,4,-13,3,-6)
  c.quadraticCurveTo(3,-1,1,1)
  c.fillStyle = far ? '#6c5360' : '#383140'
  c.fill()
  c.beginPath()
  c.moveTo(-1,-3)
  c.quadraticCurveTo(-4,-12,-2.7,-19)
  c.quadraticCurveTo(0,-13,0,-5)
  c.fillStyle = far ? '#c19588' : '#da9b87'
  c.fill()
  c.restore()
}

/**
 * 将一帧野兔画在当前局部地面上，印刷格与放大窗使用同一张原画。
 * @param {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D} c 已设置画格位置的上下文。
 * @param {object} pose 由 harePose 计算的有效姿势，落地时足底纵坐标为零。
 * @returns {void} 仅绘图，缩小的画格和放大的观片窗沿用同样的身体比例。
 */
export function paintHare(c, pose) {
  const ink = '#393340'
  const { back, ear: angle, pitch } = pose
  limb(c, true, true, pose.farHind, back, ink)
  limb(c, false, true, pose.farFore, back, ink)
  limb(c, false, false, pose.nearFore, back, ink)
  c.save()
  c.translate(0,back)
  c.rotate(pitch)
  oval(c, -22, -3, 5.4, 4, '#9c7d81', -0.65)
  oval(c, -23.8, -4, 3.5, 2.6, '#e7ceb0', -0.5)
  c.beginPath()
  c.moveTo(-23,-1)
  c.bezierCurveTo(-25,-9,-18,-16,-9,-15)
  c.bezierCurveTo(1,-15,5,-9,12,-12)
  c.bezierCurveTo(15,-15,20,-13,21,-9)
  c.bezierCurveTo(21,-2,15,1,9,2)
  c.bezierCurveTo(1,6,-6,8,-14,7)
  c.bezierCurveTo(-21,6,-24,3,-23,-1)
  c.fillStyle = ink
  c.fill()
  ear(c,15,-13,angle - 0.42,true)
  ear(c,17,-12,angle,false)
  c.beginPath()
  c.moveTo(10,-11)
  c.bezierCurveTo(12,-17,20,-20,26,-15)
  c.quadraticCurveTo(28,-11,32,-10)
  c.quadraticCurveTo(32,-6,26,-5)
  c.quadraticCurveTo(18,-2,13,1)
  c.quadraticCurveTo(16,-4,10,-11)
  c.fillStyle = ink
  c.fill()
  oval(c,24,-12,1.45,1.25,'#f3d89b')
  oval(c,24.25,-12,0.65,0.85,'#292732')
  oval(c,31,-9.3,1.15,0.85,'#976b69')
  c.beginPath()
  c.moveTo(-19,-7)
  c.quadraticCurveTo(-12,-15,-5,-10)
  c.strokeStyle = '#8a7179'
  c.lineWidth = 1.2
  c.stroke()
  c.restore()
  limb(c, true, false, pose.nearHind, back, ink)
}
