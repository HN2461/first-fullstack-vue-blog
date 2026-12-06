import { TAU, ellipse, line, shape } from './illustration.js'

const stride = 102
const period = 1.02
const stance = 0.52

function foot(cycle, anchor, lift) {
  const phase = cycle - Math.floor(cycle)
  const swing = Math.max(0, (phase - stance) / (1 - stance))
  // 支撑期足尖与林地具有相同的屏幕速度；摆动期平滑追上下一处着地点。
  const reach = swing * swing * (3 - 2 * swing)
  return {
    x: anchor + stride * (stance / 2 - phase + reach),
    y: -lift * Math.sin(Math.PI * swing) ** 2
  }
}

/**
 * 取向右小跑的一帧，根部和足尖使用同一片林地的坐标尺度。
 * @param {number} seconds 有效播放秒数，零为第一对足落地。
 * @param {boolean} narrow 窄屏跟拍时缩短画面内的前进距离。
 * @param {number} visibleWidth 居中裁切后可见的原画宽度，竖屏按整只狐狸加留白取景。
 * @returns {object} 狐狸的画面位置、镜头行程、背部高度和相对地面的四个足尖。整步边界回到相同姿势。
 */
export function foxPose(seconds, narrow = false, visibleWidth = 1000) {
  const cycle = seconds / period
  const phase = cycle - Math.floor(cycle)
  const scale = Math.min(1, visibleWidth / 335)
  const advance = (narrow ? 17 : 38) * scale * (1 - Math.exp(-seconds * 0.25))
  return {
    x: (narrow ? 500 + 12 * scale : 553) + advance, camera: stride * cycle * scale - advance, phase, scale,
    back: -56 - 3.3 * Math.cos(TAU * (2 * phase - 0.12)),
    nearHind: foot(cycle + 0.5, -39, 17), farFore: foot(cycle + 0.5, 40, 19),
    nearFore: foot(cycle, 42, 21), farHind: foot(cycle, -42, 16)
  }
}

// 后肢在身前屈膝、跗关节向后；前肢的肘在肩后。黑色袜口和掌面随同一条腿前摆。
function limb(ctx, pose, paw, hind, far) {
  const rootX = hind ? -42 : 37
  const rootY = pose.back - (hind ? 3 : 2)
  const lift = -paw.y
  const kneeX = rootX + (paw.x - rootX) * 0.29 + (hind ? 10 : -6) + lift * (hind ? 0.27 : -0.19)
  const kneeY = rootY + 20 - lift * 0.14
  const hockX = paw.x - (hind ? 10 : 3) - lift * (hind ? 0.3 : 0.19)
  const hockY = paw.y - (hind ? 16 : 14) - lift * 0.13
  const upper = far ? '#864735' : hind ? '#ad4c2c' : '#c45c30'
  const stock = far ? '#4c3637' : '#4f302b'
  shape(ctx, upper, [[rootX - 7,rootY - 7],[rootX + 9,rootY - 8],
    [rootX + 13,rootY + 4,kneeX + 7,kneeY - 2],[kneeX + 6,kneeY + 6,hockX + 3,hockY + 3],
    [hockX - 3,hockY + 2],[kneeX - 3,kneeY + 1],
    [rootX - 10,rootY + 10,rootX - 7,rootY - 7]])
  shape(ctx, stock, [[kneeX + 1,kneeY + 2],[hockX + 3,hockY + 1],[paw.x + 1,paw.y - 5],
    [paw.x + 7,paw.y - 5,paw.x + 9,paw.y - 1],[paw.x + 8,paw.y],
    [paw.x - 3,paw.y],[paw.x - 4,paw.y - 2],[hockX - 3,hockY],[hockX - 4,hockY - 3]])
}

function tail(ctx, phase) {
  ctx.save()
  ctx.translate(-47, -10)
  ctx.rotate(0.10 + 0.064 * Math.sin(TAU * phase - 0.65))
  shape(ctx, '#99412c', [[6,-3],[-13,-2,-26,-12,-45,-11],[-69,-13,-80,4,-103,2],
    [-97,15,-79,27,-59,29],[-36,34,-20,17,-5,12],[4,10,10,5,6,-3]])
  shape(ctx, '#ce6a38', [[3,-4],[-19,-2,-27,-18,-48,-14],[-73,-13,-81,4,-103,2],
    [-85,22,-64,22,-47,15],[-28,8,-13,5,1,7]])
  shape(ctx, '#f4d6a6', [[-73,-7],[-88,1,-92,3,-103,2],[-97,14,-86,23,-71,26],
    [-74,20,-66,20],[-71,15,-60,15],[-65,12,-59,8],[-69,6,-63,0],[-71,0,-73,-7]])
  line(ctx, '#dfa168', 1.3, [[-52,-9],[-61,-8,-69,-4,-76,0]])
  ctx.restore()
}

/**
 * 在跟拍镜头中绘制一只赤狐，四足的落点独立于躯干起伏。
 * @param {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D} ctx 当前作品的绘图上下文。
 * @param {object} pose 由 foxPose 生成的一帧。
 * @param {number} ground 支撑足踩实的林地纵坐标。
 * @returns {void} 仅绘图；传入有效的姿势和上下文时恢复原有坐标变换。
 */
export function paintFox(ctx, pose, ground) {
  ctx.save()
  ctx.translate(pose.x, ground)
  ctx.scale(pose.scale, pose.scale)
  limb(ctx, pose, pose.farFore, false, true)
  limb(ctx, pose, pose.farHind, true, true)
  ctx.save()
  ctx.translate(0, pose.back)
  tail(ctx, pose.phase)
  shape(ctx, '#c8582c', [[-63,-1],[-63,-19,-48,-27,-26,-26],[2,-25,23,-31,41,-41],
    [60,-50,75,-34,66,-15],[62,3,49,13,34,13],[12,12,-3,5,-24,8],[-46,13,-59,11,-63,-1]])
  shape(ctx, '#e07b3c', [[-59,-13],[-50,-28,-37,-27,-19,-26],[15,-28,26,-34,44,-42],
    [50,-44,55,-44,60,-39],[44,-29,26,-21,7,-21],[-15,-22,-37,-21,-59,-13]])
  shape(ctx, '#a4482c', [[-61,0],[-52,-6,-43,-5,-34,-2],[-17,3,-5,4,8,5],
    [-15,5,-26,9,-40,12],[-55,13,-61,8,-61,0]])
  ctx.restore()
  limb(ctx, pose, pose.nearHind, true, false)
  limb(ctx, pose, pose.nearFore, false, false)
  ctx.save()
  ctx.translate(0, pose.back)
  shape(ctx, '#eaa16a', [[28,-1],[44,-7,44,-24,53,-31],[63,-27,67,-14,61,-4],
    [55,6,49,12,39,17],[40,11],[34,13],[36,8],[31,10]])
  ctx.translate(56,-31)
  ctx.rotate(0.028 * Math.sin(TAU * (pose.phase * 2 - 0.12)))
  shape(ctx, '#9a452f', [[-10,-7],[-16,-36],[-2,-28],[3,-15]])
  shape(ctx, '#593434', [[-15,-35],[-7,-30],[-12,-25]])
  shape(ctx, '#d66c34', [[-15,-8],[-7,-19,5,-22,15,-18],[26,-18,31,-8,36,-5],
    [43,-1,50,-1,55,0],[53,5,45,9,36,10],[26,13,23,18,12,20],[-1,22,-13,15,-17,13],[-13,7],[-19,8]])
  shape(ctx, '#d86f37', [[-4,-12],[-4,-23,2,-38,5,-42],[12,-32,15,-22,15,-16]])
  shape(ctx, '#4c3533', [[2,-35],[5,-42],[10,-33],[7,-30]])
  shape(ctx, '#a54935', [[1,-18],[3,-31,5,-34],[10,-28,11,-21,11,-19]])
  shape(ctx, '#ffe6bd', [[-8,1],[3,6,12,6,19,3],[30,-1,37,3,51,2],[45,10,34,10,29,13],
    [21,19,12,22,4,25],[6,19],[-1,21],[1,15],[-8,15],[-3,10]])
  shape(ctx, '#54382e', [[18,-9],[23,-12,28,-11,31,-8],[25,-5,21,-5,18,-9]])
  ellipse(ctx, '#f9cc79', 25,-8.7,1.1,0.9)
  shape(ctx, '#472e2b', [[48,-2],[55,-1,57,0,55,2],[52,5],[48,3]])
  line(ctx, '#97563d', 0.9, [[42,7],[44,7,47,6,49,5]])
  ctx.restore()
  ctx.restore()
}
