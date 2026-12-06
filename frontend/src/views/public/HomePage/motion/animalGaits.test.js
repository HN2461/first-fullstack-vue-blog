import { describe, expect, it } from 'vitest'
import { foxPose } from './living/fox.js'
import { drumExposure, harePose } from './kinetic/hare.js'

const paws = ['farFore', 'nearFore', 'farHind', 'nearHind']

describe('赤狐的跟拍与落足', () => {
  it.each([[false, 1000], [true, 289], [true, 223]])('全程向右，每条支撑腿与脚下的地面同步，窄屏 %s，取景宽度 %i', (narrow, width) => {
    const contacts = new Set()
    let last = foxPose(0, narrow, width)
    for (let i = 1; i <= 240; i++) {
      const pose = foxPose(i / 60, narrow, width)
      expect(pose.camera).toBeGreaterThan(last.camera)
      expect(pose.x).toBeGreaterThanOrEqual(last.x)
      expect(pose.x - 152 * pose.scale).toBeGreaterThan(500 - width / 2)
      expect(pose.x + 113 * pose.scale).toBeLessThan(500 + width / 2)
      for (const key of paws) {
        if (Math.abs(last[key].y) > 1e-8 || Math.abs(pose[key].y) > 1e-8) continue
        contacts.add(key)
        expect(pose.x + pose.camera + pose[key].x * pose.scale)
          .toBeCloseTo(last.x + last.camera + last[key].x * last.scale, 7)
      }
      last = pose
    }
    expect(contacts.size).toBe(4)
  })

  it('对角腿同时支持，另一对在下一半步支持', () => {
    const first = foxPose(0.2)
    const second = foxPose(0.71)
    for (const [support, swing] of [[first, second], [second, first]]) {
      const pair = support === first ? ['farHind', 'nearFore'] : ['nearHind', 'farFore']
      for (const name of pair) {
        expect(Math.abs(support[name].y)).toBeLessThan(1e-8)
        expect(swing[name].y).toBeLessThan(-8)
      }
    }
  })
})

describe('走马灯的格序与野兔连跳', () => {
  it('每格固定在转筒上，从正面向右离开，经过正面时与放大窗的姿势一致', () => {
    const turnRate = drumExposure(1).angle - drumExposure(0).angle
    for (let i = 0; i < 16; i++) {
      const plate = drumExposure(0, i)
      const crossing = (2 * Math.PI - plate.angle) / turnRate
      expect(drumExposure(crossing, i).platePhase).toBe(plate.platePhase)
      expect(Math.sin(drumExposure(crossing - 0.01, i).angle)).toBeLessThan(0)
      expect(Math.sin(drumExposure(crossing + 0.01, i).angle)).toBeGreaterThan(0)
      const live = harePose(drumExposure(crossing).phase)
      const printed = harePose(plate.platePhase)
      for (const key of paws) {
        expect(live[key].x).toBeCloseTo(printed[key].x, 7)
        expect(live[key].y).toBeCloseTo(printed[key].y, 7)
      }
    }
  })

  it('后足蹬地、腾空、前足承重，足底在各自的支撑期固定于路面', () => {
    const launch = harePose(0.13)
    const airborne = harePose(0.40)
    const landing = harePose(0.62)
    for (const name of ['nearHind', 'farHind']) expect(launch[name].y).toBeCloseTo(0)
    for (const key of paws) expect(airborne[key].y).toBeLessThan(0)
    for (const name of ['nearFore', 'farFore']) expect(landing[name].y).toBeCloseTo(0)
    for (const [phase, keys] of [[0.13, ['nearHind', 'farHind']], [0.62, ['nearFore', 'farFore']]]) {
      const start = harePose(phase)
      const next = harePose(phase + 0.03)
      for (const key of keys) expect(start.travel + start[key].x).toBeCloseTo(next.travel + next[key].x, 7)
    }
  })
})
