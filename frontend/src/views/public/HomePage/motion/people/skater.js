import { ink, line, linear, oval } from './illustration.js'
import { skaterPose, wheelRadius } from './skaterPose.js'

const outline = '#253740'
const skin = '#d99a70'

// 天际线留在远景，贴着街面的护栏、接缝和道钉在动态层随跟拍镜头向左移动。
export function street(c, { left, right, top, bottom }) {
  c.fillStyle = linear(c, 0, top, 0, 0, [[0, '#91bdc5'], [0.64, '#f3dec0'], [1, '#f5c496']])
  c.fillRect(left, top, right - left, bottom - top)
  oval(c, 88, -201, 44, 44, '#ffebbd')
  for (let k = Math.floor(left / 270) - 1; k <= Math.ceil(right / 270); k++) {
    c.save()
    c.translate(k * 270, 0)
    ink(c, 'M0 -77V-111H11V-122H32V-107H50V-143H57V-147H76V-143H83V-124H98V-105H118V-133H145V-118H157V-132H173V-153H200V-119H217V-128H246V-110H270V-77Z', '#a6b4ac')
    ink(c, 'M56 -135H76 M56 -130H76 M124 -126H138 M181 -145H193 M221 -120H241', null, '#d0ccae', 1.2)
    c.restore()
  }
  c.fillStyle = '#9cbab3'
  c.fillRect(left, -87, right - left, 45)
  for (let x = Math.floor(left / 90) * 90; x < right; x += 90) {
    line(c, [[x, -79], [x + 37, -79]], '#cccfb6', 1.3)
    line(c, [[x + 53, -72], [x + 66, -72]], '#d6d4ba', 0.9)
  }
  c.fillStyle = '#db9d72'
  c.fillRect(left, -47, right - left, 43)
  c.fillStyle = '#f7c696'
  c.fillRect(left, -47, right - left, 3)
  c.fillStyle = linear(c, 0, -4, 0, bottom, [[0, '#dc9972'], [0.52, '#b77b69'], [1, '#815e60']])
  c.fillRect(left, -4, right - left, bottom + 4)
}

function pavement(c, { left, right, bottom }, distance) {
  const railingOffset = distance * 0.58 % 116
  for (let x = Math.floor(left / 116) * 116 - railingOffset; x <= right + 116; x += 116) {
    c.fillStyle = '#777f75'
    c.fillRect(x, -69, 2.8, 23)
    line(c, [[x + 2, -68], [x + 2, -46]], '#eee0bb', 0.9)
    line(c, [[x, -39], [x, -7]], '#bf8468', 1)
    inkAt(c, x + 3, -33, 'M0 0H14L7 9H-7Z', '#e9b58a')
  }
  line(c, [[left, -69], [right, -69]], '#72796f', 2.6)
  line(c, [[left, -70], [right, -70]], '#ecddbb', 1.1)
  const curbOffset = distance % 148
  for (let x = Math.floor(left / 148) * 148 - curbOffset; x < right + 148; x += 148) {
    line(c, [[x, -3], [x - 11, 15], [x - 58, bottom]], '#ba816c', 1.1)
    line(c, [[x + 2, -3], [x - 9, 15]], '#f3bb89', 0.9)
    line(c, [[x + 50, 8], [x + 64, 8]], '#ebbb91', 1.4)
    line(c, [[x + 34, 23], [x + 40, 23]], '#b98270', 1)
  }
}

function inkAt(c, x, y, path, fill) {
  c.save()
  c.translate(x, y)
  ink(c, path, fill)
  c.restore()
}

function board(c, pose) {
  c.save()
  c.translate(0, pose.deck.y)
  c.rotate(pose.deck.angle)
  for (const x of [-29, 29]) {
    inkAt(c, x, 0, 'M-5 0H4L2 5H-1Z', '#7c8b83')
    oval(c, x, 5.2, wheelRadius + 0.5, wheelRadius + 0.5, outline)
    oval(c, x, 5.2, wheelRadius, wheelRadius, '#f4cb87')
    c.save()
    c.translate(x, 5.2)
    c.rotate(pose.wheelAngle)
    line(c, [[1, -1], [2.6, -1.55]], '#be7660', 1)
    oval(c, 0, 0, 1.35, 1.35, '#5b6b68')
    c.restore()
  }
  ink(c, 'M-47 -6Q-43 -1 -32 -1H30Q41 -1 47 -6L47 -3Q42 2 31 2H-32Q-43 2 -48 -3Z', '#dda357', outline, 1.25)
  ink(c, 'M-47 -6Q-42 -2 -32 -2H31Q40 -2 47 -6', null, '#3c5355', 2.2)
  c.restore()
}

function shoe(c, foot, near) {
  c.save()
  c.translate(foot.x, foot.y)
  c.rotate(foot.angle)
  ink(c, 'M-8 -12Q-4 -10 1 -12L6 -8L11 -6Q17 -6 19 -3L18 -1H-8Q-11 -1 -10 -4Z', near ? '#f1deb5' : '#d4c5a4', outline, 1)
  ink(c, 'M-9 -4Q-1 -3 4 -6L6 -6L3 -4L1 -3H-9Z', near ? '#477086' : '#536774')
  ink(c, 'M-10 -2.8Q6 -1 19 -3L19 -1Q16 0 10 0H-9Z', '#f9e7c2', outline, 0.65)
  ink(c, 'M4 -9L7 -10 M6 -7.5L9 -8.5', null, '#95866c', 0.85)
  c.restore()
}

function segment(c, start, end, draw) {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  c.save()
  c.translate(...start)
  c.rotate(Math.atan2(dy, dx) - Math.PI / 2)
  c.scale(1, Math.hypot(dx, dy) / 50)
  draw()
  c.restore()
}

function trouserLeg(c, hip, foot, near) {
  const ankle = [foot.x - 3, foot.y - 10]
  const dx = ankle[0] - hip[0]
  const dy = ankle[1] - hip[1]
  const reach = Math.max(1, Math.hypot(dx, dy))
  const bend = Math.sqrt(Math.max(0, 53 ** 2 - (reach / 2) ** 2))
  const knee = [(hip[0] + ankle[0]) / 2 + dy / reach * bend, (hip[1] + ankle[1]) / 2 - dx / reach * bend]
  const cloth = near ? '#355954' : '#2d4647'
  const light = near ? '#628074' : '#50685e'
  segment(c, knee, ankle, () => {
    ink(c, 'M-9 -6Q-1 -9 9 -5L8 9L7 33L8 44L6 48H-7L-9 45L-7 36L-10 12Z', cloth, outline, 1.25)
    ink(c, 'M6 8L5 34L3 42 M-6 45L5 44', null, light, 1.15)
    ink(c, 'M-6 48L5 47L5 51H-6Z', '#e6ddc1')
  })
  segment(c, hip, knee, () => {
    ink(c, 'M-12 -5Q-1 -9 12 -5L13 12L11 38Q13 47 8 52Q4 57 -3 55L-10 52L-11 46L-9 39L-13 17Z', cloth, outline, 1.2)
    ink(c, 'M8 6Q10 19 7 32 M8 43Q4 44 1 47 M7 48L3 50', null, light, 1.1)
  })
}

function hand(c, elbow, wrist) {
  c.save()
  c.translate(...wrist)
  c.rotate(Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]))
  ink(c, 'M-2 -3Q2 -4 4 -3L8 -5Q10 -5.5 9 -3.7L6 -1.8L12 -1.8Q14 -1.3 12.7 -.3L10.7 .2Q12.8 .6 11.1 1.6L8.5 2.3L5.6 3.7Q2 4.2 -2 2.7Z', skin, '#765349', 0.75)
  c.restore()
}

function sleeve(c, shoulder, elbow, wrist, near) {
  const blue = near ? '#3d77a0' : '#355a75'
  segment(c, elbow, wrist, () => {
    ink(c, 'M-7 -6Q0 -8 7 -4L6 10L5 38L4 48H-4L-6 38L-8 12Z', blue, outline, 1.05)
    ink(c, 'M-6 4L-4 29L-3 38', null, '#8ba9a8', 1.25)
    ink(c, 'M-5 41L5 42L4 50H-4Z', '#273e50')
  })
  hand(c, elbow, wrist)
  segment(c, shoulder, elbow, () => {
    ink(c, 'M-9 -6Q0 -11 9 -6L10 11L8 37L8 47Q5 53 -2 52L-7 50L-9 40L-10 14Z', blue, outline, 1.15)
    ink(c, 'M-7 3Q-10 18 -7 32L-5 39L-4 14L-3 2Z', '#e0cf98')
    ink(c, 'M6 41L0 44 M5 46L2 47', null, '#2e4d66', 0.95)
  })
}

// 侧脸以一张固定底稿画出眉弓、鼻尖、下颌和耳廓。头与帽子共用刚体变换。
function portrait(c) {
  ink(c, 'M-8 -16Q-2 -16 4 -14L6 -3L3 3L-8 2L-11 -2Z', '#bd795a', outline, 0.9)
  ink(c, 'M-14 -29Q-16 -40 -7 -43Q2 -47 11 -41Q16 -38 16 -31L15.8 -27Q16 -25 19 -22.2Q19.9 -20.8 17.9 -20L15.7 -19.7L15.8 -17.8Q15.7 -16.5 14.7 -16.2Q15.2 -13.2 12.5 -11.9Q8.7 -10.6 5 -11.3Q.2 -12.5 -5 -17L-10 -19L-13 -22Z', skin, '#634a42', 1.05)
  ink(c, 'M-9 -31Q-7 -35 -3 -34L.5 -31.5L2 -34L7 -32L9 -35L14 -34L15 -37Q9 -44 -1 -43L-12 -39L-15 -31Q-19 -24 -16 -20L-14 -19Q-16 -15 -11 -13Q-9 -11 -6 -11L-4 -18L-6 -26Z', '#34373a')
  ink(c, 'M-7 -26Q-12 -29 -12 -24Q-12 -20 -8.5 -19Q-6 -19 -5.7 -21 M-10 -24.5Q-8.5 -25 -8 -22', skin, '#95674f', 0.8)
  ink(c, 'M6.2 -29.3Q10 -31.4 13.3 -29.4', null, '#493c3a', 1.25)
  ink(c, 'M7.8 -26.6Q11 -28.3 13.4 -26.6Q11.5 -25.6 9 -25.8Z', '#f0d4ac', '#604539', 0.55)
  oval(c, 11.6, -26.7, 0.88, 1, '#313537')
  ink(c, 'M15.5 -21.3L16.9 -21.1 M11.9 -17.6Q13.7 -17.1 15.6 -17.8', null, '#8e5448', 0.75)
  ink(c, 'M-7 -17Q-1 -14 2 -11L4 -7Q-2 -8 -7 -13Z', '#a96f55')
  ink(c, 'M-17 -31Q-20 -35 -17 -42Q-14 -49 -8 -50Q-3 -54 5 -51Q12 -50 14 -44L15 -39Q1 -40 -17 -31Z', '#a54f3d', outline, 1.2)
  ink(c, 'M-17 -36Q-3 -42 13.5 -42L16.5 -38.6L16 -35Q3 -35.5 -14 -29.7L-18 -31Z', '#c66b4d', outline, 0.9)
  ink(c, 'M-13 -35L-12 -32 M-8 -36.7L-7 -33.8 M-3 -38L-2 -35.3 M2 -39L3 -36.5 M7 -39.7L8 -37 M12 -40L13 -37.6 M-11 -45Q-9 -48 -6 -49', null, '#e49768', 0.85)
}

function upperBody(c, pose) {
  c.save()
  c.translate(pose.hipX, pose.hipY)
  c.rotate(0.15 + 0.17 * pose.crouch + 0.11 * pose.push - 0.08 * pose.lift)
  // 随蹬地脚的位置摆臂平衡，收腿滑行时自然垂肘，腾空时再向两侧展开。
  const swing = Math.max(-1, Math.min(1, (-25 - pose.rear.x) / 44)) * (1 - pose.lift)
  sleeve(c, [-11, -53], [-33 - 6 * pose.lift, -32 - 17 * pose.lift + 4 * swing],
    [-47 - 19 * pose.lift - 5 * swing, -20 - 39 * pose.lift - 7 * swing], false)
  ink(c, 'M-10 -66Q0 -70 10 -65L20 -55L18 -38L15 -20L15 -5L10 1Q-4 5 -23 0L-26 -5Q-22 -15 -24 -22L-22 -42Q-22 -57 -10 -66Z', '#397098', outline, 1.5)
  ink(c, 'M-18 -58Q-10 -65 0 -65L11 -59L16 -53L13 -49Q0 -57 -13 -50L-20 -45Z', '#e6d9aa')
  ink(c, 'M-23 -5Q-8 0 14 -5L14 0Q-3 6 -24 1Z', '#273e50')
  ink(c, 'M-14 -29Q-12 -20 -16 -13 M-19 -13L-14 -10 M5 -45Q9 -33 6 -16L6 -8', null, '#234b68', 1.15)
  ink(c, 'M-13 -63Q-17 -69 -12 -75Q-3 -79 7 -75L12 -71L8 -66L0 -64L-8 -60Z', '#2b4c63', outline, 1)
  c.save()
  c.translate(2, -67)
  c.rotate(-0.13 - 0.1 * pose.crouch)
  portrait(c)
  c.restore()
  sleeve(c, [10, -55], [30 + 5 * swing + 10 * pose.lift, -33 - 9 * swing - 12 * pose.lift],
    [47 + 9 * swing + 18 * pose.lift, -32 - 22 * swing - 30 * pose.lift], true)
  c.restore()
}

export function skater(c, bounds, seconds) {
  const pose = skaterPose(seconds)
  pavement(c, bounds, pose.distance)
  oval(c, 0, 1.6, 48 - pose.lift * 12, 3.2 - pose.lift, '#ab7b67')
  trouserLeg(c, [pose.hipX - 5, pose.hipY + 2], pose.rear, false)
  shoe(c, pose.rear, false)
  // 远侧蹬地脚经过板沿时由板面遮挡，鞋底不会穿过画面前侧的滑板。
  board(c, pose)
  trouserLeg(c, [pose.hipX + 3, pose.hipY], pose.front, true)
  shoe(c, pose.front, true)
  upperBody(c, pose)
}
