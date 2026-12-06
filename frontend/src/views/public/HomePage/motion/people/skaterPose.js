const cycle = 4.4
const speed = 88
export const wheelRadius = 3.8

function eased(t) {
  return t * t * (3 - 2 * t)
}

function boardFoot(x, deck) {
  return {
    x: x * Math.cos(deck.angle) + 2 * Math.sin(deck.angle),
    y: deck.y + x * Math.sin(deck.angle) - 2 * Math.cos(deck.angle),
    angle: deck.angle
  }
}

/**
 * 计算跟拍镜头内的滑板、鞋底和骨盆位置。世界坐标向右为正，鞋底接地点位于 y=0。
 * @param {number} seconds 已播放秒数。
 * @returns {object} 前进距离、轮相位、板姿态、两只鞋及身体控制量。循环边界保持连续。
 */
export function skaterPose(seconds) {
  const time = (seconds + 1.05) % cycle
  const distance = speed * seconds
  const flight = Math.max(0, Math.min(1, (time - 2.87) / 0.69))
  const lift = 4 * flight * (1 - flight)
  const crouch = time < 2.87 && time > 2.26
    ? Math.sin(Math.PI * (time - 2.26) / 0.61) ** 2
    : time > 3.56 && time < 4.21 ? Math.sin(Math.PI * (time - 3.56) / 0.65) ** 2 * 0.7 : 0
  const deck = { y: -9 - 46 * lift, angle: -0.24 * Math.sin(2 * Math.PI * flight) * (1 - flight) }
  const front = boardFoot(24, deck)
  let rear = boardFoot(-25, deck)
  let push = 0
  // 落脚前收腿越过板尾，着地段令鞋相对镜头的速度恰好抵消滑板前进速度。
  if (time < 0.52) {
    const u = time / 0.52
    rear = {
      x: -25 + 41 * eased(u) + speed * 0.52 * u * u * (1 - u),
      y: -11 + 11 * eased(u) - 10 * Math.sin(Math.PI * u) ** 2,
      angle: -0.13 * Math.sin(Math.PI * u)
    }
  } else if (time < 1.37) {
    const contact = time - 0.52
    rear = { x: 16 - speed * contact, y: 0, angle: 0 }
    push = Math.sin(Math.PI * contact / 0.85)
  } else if (time < 2.12) {
    const u = (time - 1.37) / 0.75
    const releaseX = 16 - speed * 0.85
    rear = {
      x: releaseX + (-25 - releaseX) * eased(u) - speed * 0.75 * u * (1 - u) ** 2,
      y: -11 * eased(u) - 22 * Math.sin(Math.PI * u) ** 2,
      angle: 0.38 * Math.sin(Math.PI * u)
    }
  }
  return {
    distance, deck, front, rear, lift, crouch, push,
    wheelAngle: distance / wheelRadius,
    hipX: -5 + 4 * push - 8 * crouch,
    hipY: -101 + 6 * push + 21 * crouch - 34 * lift
  }
}
