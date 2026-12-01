const TAU = Math.PI * 2

function ellipse(ctx, x, y, rx, ry, angle, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, angle, 0, TAU)
  ctx.fill()
}

function gradient(ctx, from, to, colors) {
  const g = ctx.createLinearGradient(...from, ...to)
  for (const [stop, color] of colors) g.addColorStop(stop, color)
  return g
}

function glow(ctx, x, y, radius, stops) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius)
  for (const [stop, value] of stops) g.addColorStop(stop, value)
  ctx.fillStyle = g
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

function lily(ctx, x, y, size, angle) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(size, size * 0.86)
  ctx.fillStyle = 'rgba(8,31,33,0.5)'
  ctx.beginPath()
  ctx.ellipse(0.03, 0.08, 1, 1, 0, 0, TAU)
  ctx.fill()
  const green = gradient(ctx, [-1, -1], [1, 1], [[0, '#91aa88'], [0.42, '#658b73'], [1, '#375f59']])
  ctx.beginPath()
  ctx.moveTo(-0.05, 0.03)
  ctx.arc(0, 0, 1, 0.75, TAU + 0.49)
  ctx.closePath()
  ctx.fillStyle = green
  ctx.fill()
  ctx.lineWidth = 0.009
  ctx.strokeStyle = 'rgba(227,230,175,0.43)'
  for (let i = 0; i < 14; i++) {
    const a = 0.82 + i * 0.42
    ctx.beginPath()
    ctx.moveTo(-0.05, 0.03)
    ctx.quadraticCurveTo(0.49 * Math.cos(a - 0.13), 0.48 * Math.sin(a - 0.13), 0.94 * Math.cos(a), 0.94 * Math.sin(a))
    ctx.stroke()
  }
  ellipse(ctx, -0.36, -0.23, 0.06, 0.045, 0, '#b6cdb1')
  ctx.restore()
}

function lotus(ctx, x, y, size) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size * 0.78)
  for (let ring = 0; ring < 3; ring++) {
    for (let i = 0; i < 9; i++) {
      ctx.save()
      ctx.rotate(i * TAU / 9 + ring * 0.34)
      const length = 1 - ring * 0.26
      ctx.fillStyle = gradient(ctx, [0, 0], [0, -length], [[0, '#f0ad9e'], [0.55, '#fff2d5'], [1, '#c7828d']])
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(-0.29, -length * 0.44, -0.18, -length * 0.73, 0, -length)
      ctx.bezierCurveTo(0.18, -length * 0.76, 0.26, -length * 0.36, 0, 0)
      ctx.fill()
      ctx.restore()
    }
  }
  ellipse(ctx, 0, 0, 0.17, 0.17, 0, '#e6b359')
  ctx.restore()
}

function fish(ctx, x, y, rotation, size, phase, dark) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.scale(size, size)
  const bend = Math.sin(phase) * 8
  const tail = Math.sin(phase - 0.6) * 21
  ctx.fillStyle = 'rgba(13,46,45,0.31)'
  ctx.beginPath()
  ctx.ellipse(-8, 13, 68, 17, 0, 0, TAU)
  ctx.fill()
  const fin = dark ? '#899691' : '#efe0bb'
  ctx.fillStyle = fin
  ctx.beginPath()
  ctx.moveTo(-52, bend - 3)
  ctx.quadraticCurveTo(-68, bend, -82, tail - 15)
  ctx.quadraticCurveTo(-84, tail - 3, -76, tail)
  ctx.quadraticCurveTo(-84, tail + 6, -86, tail + 19)
  ctx.quadraticCurveTo(-65, bend + 12, -52, bend + 3)
  ctx.fill()
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(15, side * 11)
    ctx.quadraticCurveTo(4, side * 31, -14, side * 31 + bend * 0.3)
    ctx.quadraticCurveTo(-7, side * 16, 0, side * 12)
    ctx.fill()
  }
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(58, 0)
  ctx.bezierCurveTo(55, -20, 21, -26, -5, -16)
  ctx.bezierCurveTo(-30, -9, -43, bend - 7, -59, bend - 3)
  ctx.lineTo(-59, bend + 3)
  ctx.bezierCurveTo(-33, bend + 8, -14, 16, 4, 19)
  ctx.bezierCurveTo(29, 26, 54, 18, 58, 0)
  ctx.fillStyle = gradient(ctx, [0, -22], [0, 22], [[0, dark ? '#344441' : '#e0d8c2'], [0.55, dark ? '#676e5e' : '#fff6dd'], [1, dark ? '#344743' : '#d8c8a7']])
  ctx.fill()
  ctx.clip()
  for (const [px, py, r] of [[39, -8, 13], [5, 7, 12], [-26, -5, 10], [-43, 6, 7]]) {
    ctx.fillStyle = dark ? '#b99658' : '#c85a33'
    ctx.beginPath()
    ctx.moveTo(px - r, py)
    ctx.bezierCurveTo(px - r - 4, py - r, px - 3, py - r * 1.4, px + r, py - r * 0.64)
    ctx.bezierCurveTo(px + r * 1.35, py, px + r * 0.2, py + r * 1.2, px - r * 0.3, py + r)
    ctx.closePath()
    ctx.fill()
  }
  ctx.lineWidth = 0.9
  ctx.strokeStyle = 'rgba(102,90,68,0.22)'
  for (let k = 0; k < 11; k++) {
    const sx = -34 + k * 6
    for (let j = -2; j <= 2; j++) {
      const sy = j * 6 + k % 2 * 2
      ctx.beginPath()
      ctx.arc(sx, sy, 3.7, -0.8, 0.85)
      ctx.stroke()
    }
  }
  ctx.restore()
  ellipse(ctx, 42, -12, 2.4, 1.7, 0, '#232b28')
  ellipse(ctx, 42, 12, 2.4, 1.7, 0, '#232b28')
  ctx.restore()
}

function koi(ctx, t) {
  ctx.fillStyle = gradient(ctx, [0, 0], [1000, 700], [[0, '#538480'], [0.46, '#386d6a'], [1, '#153e46']])
  ctx.fillRect(0, 0, 1000, 700)
  for (let i = 0; i < 24; i++) {
    const x = (i * 173) % 1010
    const y = (i * 107 + 55) % 710
    ctx.strokeStyle = 'rgba(186,205,162,0.15)'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.ellipse(x, y, 32 + 13 * Math.sin(t * 0.38 + i), 6 + i % 5, -0.16, 0.05, 2.3)
    ctx.stroke()
  }
  const swimmers = [
    [586, 240, 131, 52, 0.095, 1.4, 1.14, false],
    [440, 304, 117, 88, 0.076, 3.6, 0.85, true],
    [490, 425, 169, 67, 0.1, 5.35, 1.2, false],
    [692, 449, 85, 77, 0.09, 2.13, 0.65, true]
  ]
  for (const [cx, cy, rx, ry, speed, angle, size, dark] of swimmers) {
    const theta = angle + t * speed
    fish(ctx, cx + rx * Math.cos(theta), cy + ry * Math.sin(theta), Math.atan2(ry * Math.cos(theta), -rx * Math.sin(theta)), size, t * 2.55 + angle, dark)
  }
  for (const [x,y,r,a] of [[120,97,65,0.45],[167,36,45,-1],[61,162,47,2],[230,70,32,2.8],[173,151,27,3.5],[148,590,76,3],[62,548,52,0.8],[229,616,36,2],[884,172,64,-1],[941,120,44,3],[834,120,34,2],[847,237,41,0.3],[931,236,33,-2]]) {
    lily(ctx, x, y + 1.5 * Math.sin(t * 0.8 + a), r, a + Math.sin(t * 0.34 + x) * 0.025)
  }
  lotus(ctx, 177,110,33)
  lotus(ctx, 118,640,31)
  lotus(ctx, 864,166,32)
}

function medusa(ctx, x, y, size, t, tilt, hue) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.scale(size, size)
  const pulse = (1 + Math.sin(t * 1.7)) / 2
  const rx = 62 + pulse * 11
  const ry = 44 - pulse * 9
  for (let i = 0; i < 20; i++) {
    const u = i / 19
    ctx.strokeStyle = 'hsla(' + (hue + i / 2) + ',70%,76%,' + (i % 4 === 0 ? 0.72 : 0.28) + ')'
    ctx.lineWidth = i % 4 === 0 ? 1.4 : 0.75
    ctx.beginPath()
    for (let j = 0; j <= 32; j++) {
      const v = j / 32
      const xx = (u - 0.5) * rx * 1.82 + v * (Math.sin(v * 12 - t * 1.5 + u * 4) * 12 + Math.sin(v * 17 + u * 9 + t) * 3)
      const yy = Math.sin(Math.PI * u) * 8 + v * (89 + 54 * Math.sin(u * 9 + 1) ** 2)
      ctx.lineTo(xx, yy)
    }
    ctx.stroke()
  }
  for (let arm = 0; arm < 3; arm++) {
    const offset = (arm - 1) * 15
    ctx.fillStyle = 'hsla(' + hue + ',76%,72%,0.29)'
    ctx.beginPath()
    for (const side of [1, -1]) {
      for (let j = 0; j <= 32; j++) {
        const v = side === 1 ? j / 32 : 1 - j / 32
        const fold = Math.sin(v * 26 - t * 1.7 + arm)
        ctx.lineTo(offset + v * 13 * Math.sin(v * 8 - t + arm) + side * (1 - v) * (5.5 + 4 * fold), 4 + v * (108 + arm * 7))
      }
    }
    ctx.fill()
  }
  const shell = gradient(ctx, [0, -ry], [0, 14], [[0, 'hsla(' + hue + ',92%,85%,0.91)'], [0.28,'hsla(' + hue + ',75%,66%,0.65)'], [0.72,'hsla(' + hue + ',75%,60%,0.16)'], [1,'hsla(' + hue + ',92%,74%,0.7)']])
  ctx.lineWidth = 1.3
  ctx.strokeStyle = 'hsla(' + hue + ',85%,88%,0.69)'
  ctx.beginPath()
  ctx.moveTo(-rx, 1)
  ctx.bezierCurveTo(-rx * 0.93, -ry * 0.68, -rx * 0.61, -ry * 1.1, 0, -ry)
  ctx.bezierCurveTo(rx * 0.75, -ry * 0.96, rx * 0.96, -ry * 0.4, rx, 2)
  for (let i = 1; i <= 44; i++) {
    const u = i / 44
    ctx.lineTo(rx * (1 - u * 2), 2 + 7 * Math.sin(u * Math.PI) + 3 * Math.sin(u * 13 * Math.PI))
  }
  ctx.closePath()
  ctx.fillStyle = shell
  ctx.fill()
  ctx.stroke()
  for (let i = -6; i <= 6; i++) {
    const a = i / 6
    ctx.beginPath()
    ctx.moveTo(a * 4, -ry + 3)
    ctx.bezierCurveTo(a * rx * 0.5, -ry * 0.9, a * rx * 0.9, -ry * 0.3, a * rx * 0.94, 2)
    ctx.strokeStyle = 'hsla(' + hue + ',70%,89%,0.29)'
    ctx.lineWidth = 0.8
    ctx.stroke()
  }
  ctx.restore()
}

function jelly(ctx, t) {
  ctx.fillStyle = gradient(ctx, [350, 0], [620, 700], [[0, '#16485f'], [0.36, '#0a2a49'], [1, '#071629']])
  ctx.fillRect(0, 0, 1000, 700)
  for (let i = 0; i < 6; i++) {
    const x = 220 + 112 * i + 16 * Math.sin(t * 0.13 + i)
    ctx.fillStyle = gradient(ctx, [0, 0], [0, 550], [[0,'rgba(147,211,198,0.075)'], [1,'rgba(96,197,196,0)']])
    ctx.beginPath()
    ctx.moveTo(x,0)
    ctx.lineTo(x + 12 + 3 * i,0)
    ctx.lineTo(x - 108,550)
    ctx.lineTo(x - 175,550)
    ctx.closePath()
    ctx.fill()
  }
  for (let i = 0; i < 80; i++) {
    const x = (i * 211 + i * i * 13) % 1010
    const y = 702 - ((i * 107 + t * (1.6 + i % 7)) % 710)
    ellipse(ctx,x,y,0.7 + i % 3 * 0.35,0.9,0,'rgba(163,226,217,0.38)')
  }
  for (const [x,y,s,rotation,hue,phase] of [[181,233,0.37,-0.28,175,1.2],[810,194,0.54,0.25,176,4],[384,399,0.63,-0.31,193,3.1],[573,223,1.22,0.22,258,0.8],[736,439,0.81,-0.26,182,2]]) {
    medusa(ctx,x + Math.sin(t * 0.2 + phase) * s * 12,y + Math.cos(t * 0.31 + phase) * 16 + Math.sin(t * 1.7 + phase) * 2.5,s,t + phase,rotation + Math.sin(t * 0.14) * 0.04,hue)
  }
}

function snow(ctx, t) {
  ctx.fillStyle = gradient(ctx, [0, 0], [0, 700], [[0, '#2b3c55'], [0.45, '#8796ab'], [0.68, '#b9baca'], [1, '#7c889e']])
  ctx.fillRect(0, 0, 1000, 700)
  glow(ctx, 704, 115, 87, [[0,'rgba(253,239,208,0.32)'],[1,'rgba(253,239,208,0)']])
  ellipse(ctx,704,115,26,26,0,'#e9e2cf')
  for (let tier = 0; tier < 3; tier++) {
    const base = 293 + tier * 37
    ctx.fillStyle = ['#738298','#61748a','#445b72'][tier]
    ctx.beginPath()
    ctx.moveTo(0, 515)
    for(let i = 0; i <= 80; i++) {
      const x = i * 12.5
      const y = base - 49 * Math.sin(x * 0.01 + tier * 2) - 29 * Math.cos(x * 0.023 + tier)
      ctx.lineTo(x,y)
    }
    ctx.lineTo(1000,515)
    ctx.fill()
  }
  for (let i = 0; i < 63; i++) {
    const x = i * 16.7 + Math.sin(i * 37) * 12
    const y = 421 + 20 * Math.cos(i * 0.23)
    const h = 21 + 30 * (Math.sin(i * 3.8 + 2) + 1) / 2
    ctx.fillStyle = i % 3 === 0 ? '#3c5367' : '#30495c'
    ctx.beginPath()
    ctx.moveTo(x,y - h)
    ctx.lineTo(x + h * 0.32,y)
    ctx.lineTo(x - h * 0.3,y)
    ctx.fill()
  }
  ctx.fillStyle = '#b4bec9'
  ctx.fillRect(0,450,1000,250)
  ctx.fillStyle = '#7c8fa2'
  ctx.fillRect(0,477,1000,5)
  ctx.fillRect(0,513,1000,9)
  // 窗户、车门、轮轨在同一运动坐标下，隔一会儿整列车离开，站台会安静片刻。
  const train = 860 - ((t * 26 + 690) % 1750)
  for (let car = 0; car < 3; car++) {
    const x = train + car * 198
    ctx.fillStyle = '#42576b'
    ctx.fillRect(x,399,194,68)
    ctx.fillStyle = '#c4c7c6'
    ctx.fillRect(x,395,194,6)
    ctx.fillStyle = '#8c5153'
    ctx.fillRect(x,444,194,12)
    ctx.fillStyle = '#213a4b'
    ctx.fillRect(x + 7,463,179,7)
    for(let i = 0; i < 8; i++) {
      const wx = x + 6 + i * 23
      ctx.fillStyle = i % 5 === 0 ? '#c8b59b' : '#f3ce9c'
      ctx.fillRect(wx,407,18,24)
      ctx.fillStyle = '#a79385'
      ctx.fillRect(wx + 13 + (i % 2) * 2,407,2,24)
      if(i % 3 === 0) ellipse(ctx,wx + 8,430,4,7,0,'#656f77')
    }
  }
  ctx.fillStyle = '#728499'
  ctx.fillRect(0,525,1000,14)
  ctx.fillStyle = '#cbd1d5'
  ctx.fillRect(0,520,1000,5)
  ctx.fillStyle = '#97a6b5'
  ctx.fillRect(0,539,1000,161)
  for (let i=0;i<4;i++) {
    const px = 145 + i * 258
    ctx.fillStyle = '#33495d'
    ctx.fillRect(px,313,7,209)
    ctx.fillRect(px,311,32,4)
    ctx.fillRect(px + 25,311,4,14)
    glow(ctx,px + 27,330,49,[[0,'rgba(251,213,151,0.24)'],[1,'rgba(251,213,151,0)']])
    ctx.fillStyle = '#415467'
    ctx.fillRect(px + 15,326,26,4)
    ctx.fillStyle = '#ffe0a4'
    ctx.fillRect(px + 19,330,18,4)
  }
  ctx.fillStyle = '#687b8c'
  for (let i = 0; i < 3; i++) {
    const x = 335 + i * 18
    ctx.fillRect(x,485,7,35)
  }
  ctx.fillStyle = '#685c65'
  ctx.fillRect(324,481,64,5)
  ctx.fillRect(324,491,64,5)
  ctx.fillStyle = '#bcc2c9'
  ctx.fillRect(322,478,67,4)
  for (let i=0;i<180;i++) {
    const depth = ((i * 17) % 31) / 31
    const drift = t * (6 + 12 * depth) + 8 * Math.sin(t * 0.3 + i)
    const x = ((i * 173.1 + drift) % 1015) - 7
    const y = ((i * 73.91 + t * (12 + depth * 32)) % 713) - 6
    ellipse(ctx,x,y,0.52 + depth * 1.48,0.7 + depth * 1.6,0.3,'rgba(245,248,244,' + (0.34 + depth * 0.49) + ')')
  }
}

const scenes = { koi, jelly, snow }

/**
 * 以 16:10 取景绘制原创风景，窄屏和静态作品共用居中裁切。
 * @param {CanvasRenderingContext2D} ctx 当前画布。
 * @param {number} width 画布宽度（实际像素）。
 * @param {number} height 画布高度（实际像素）。
 * @param {number} seconds 有效播放秒数。
 * @param {string} scene 锦鲤、水母或雪夜的场景标识。
 * @returns {void} 未知场景或零尺寸不会绘制。
 */
export function drawWildlife(ctx, width, height, seconds, scene) {
  if (!Object.hasOwn(scenes, scene) || width <= 0 || height <= 0) return
  const scale = Math.max(width / 1000, height / 625)
  ctx.save()
  ctx.translate((width - scale * 1000) / 2, (height - scale * 625) / 2)
  ctx.scale(scale, scale * 625 / 700)
  scenes[scene](ctx, seconds)
  ctx.restore()
}
