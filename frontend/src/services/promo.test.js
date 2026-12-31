import { describe, expect, it, vi } from 'vitest'
import { selectFilm } from './promo'
vi.mock('ant-design-vue', () => ({ message: {} }))
vi.mock('./http', () => ({ default: {} }))

describe('宣传片方向选择', () => {
  const portrait = { url: 'portrait' }
  const landscape = { url: 'landscape' }
  const poster = { url: 'poster' }
  const mobilePoster = { url: 'mobile' }
  it('只加载当前方向的一个地址，封面跟随版本', () => {
    const item = { landscape, portrait, poster, mobilePoster }
    expect(selectFilm(item, true)).toEqual({ vertical: true, video: portrait, poster: mobilePoster })
    expect(selectFilm(item, false)).toEqual({ vertical: false, video: landscape, poster })
  })
  it('单版和共用封面不丢失', () => {
    expect(selectFilm({ portrait, poster }, false)).toEqual({ vertical: true, video: portrait, poster })
    expect(selectFilm({ landscape, mobilePoster }, true)).toEqual({ vertical: false, video: landscape, poster: mobilePoster })
  })
})
