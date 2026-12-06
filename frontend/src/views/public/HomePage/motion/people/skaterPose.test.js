import { describe, expect, it } from 'vitest'
import { skaterPose, wheelRadius } from './skaterPose.js'

describe('街角的滑板手', () => {
  it('实际蹬地时鞋底固定在地面同一点，滑板持续向右且轮子按路程顺时针滚动', () => {
    let previous = skaterPose(0)
    let plantedFrames = 0
    for (let frame = 1; frame <= 4.4 * 120; frame++) {
      const pose = skaterPose(frame / 120)
      const travel = pose.distance - previous.distance
      expect(travel).toBeGreaterThan(0)
      expect((pose.wheelAngle - previous.wheelAngle) * wheelRadius).toBeCloseTo(travel, 8)
      if (pose.rear.y === 0 && previous.rear.y === 0) {
        expect(previous.distance + previous.rear.x).toBeCloseTo(pose.distance + pose.rear.x, 8)
        plantedFrames++
      }
      previous = pose
    }
    expect(plantedFrames).toBeGreaterThan(90)
  })

  it('腾空及跨循环时前脚跟随板面，回到板上的后脚随板起落', () => {
    let airborneFrames = 0
    for (let frame = 0; frame < 9 * 60; frame++) {
      const pose = skaterPose(frame / 60)
      const { angle, y } = pose.deck
      // 逆转板面的旋转，直接比较落在防滑面上的鞋底坐标。
      function boardSpace(foot) {
        const dy = foot.y - y
        return [foot.x * Math.cos(angle) + dy * Math.sin(angle), -foot.x * Math.sin(angle) + dy * Math.cos(angle)]
      }
      const front = boardSpace(pose.front)
      expect(front[0]).toBeCloseTo(24, 8)
      expect(front[1]).toBeCloseTo(-2, 8)
      if (pose.lift > 0) {
        const rear = boardSpace(pose.rear)
        expect(rear[0]).toBeCloseTo(-25, 8)
        expect(rear[1]).toBeCloseTo(-2, 8)
        airborneFrames++
      }
    }
    expect(airborneFrames).toBeGreaterThan(72)
  })
})
