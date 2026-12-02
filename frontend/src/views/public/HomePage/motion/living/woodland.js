import { TAU, ellipse, line, seed, shape, wash } from './illustration.js'

const birds = Array.from({ length: 880 }, (_, i) => ({
  u: seed(i + 0.2),
  v: (seed(i + 0.4) + seed(i + 0.6) + seed(i + 0.8) - 1.5) * 0.81,
  scale: 0.8 + seed(i + 1.1) * 1.95,
  beat: seed(i + 1.7) * TAU
}))

export function murmuration(ctx, t) {
  ctx.fillStyle = wash(ctx, 0, 560, '#746d94', '#d99591', '#ffcd99', '#ffe7ad')
  ctx.fillRect(0, 0, 1000, 625)
  ellipse(ctx, '#ffe7ae', 561, 373, 46)
  for (let i = 0; i < 5; i++) {
    const x = (i * 229 + t * 1.8) % 1260 - 145
    const y = 115 + 50 * seed(i + 19)
    shape(ctx, 'rgba(255,219,192,0.22)', [[x - 81,y],[x - 18,y - 2,x + 9,y - 14,x + 60,y - 5],[x + 100,y - 4,x + 130,y],[x + 58,y + 3,x + 23,y + 4,x - 81,y]])
  }
  for (let layer = 0; layer < 4; layer++) {
    const pts = [[-3,625]]
    for (let x = -3; x <= 1010; x += 9) {
      const y = 438 + layer * 31 + Math.sin(x * 0.009 + layer) * 20
        + Math.sin(x * 0.021 + layer * 2) * 6 - 24 * Math.cos(x * 0.004 + layer)
      pts.push([x, y])
    }
    pts.push([1010,625])
    shape(ctx, ['#b293a3','#997e94','#655e77','#3b3c51'][layer], pts)
  }
  // 群形沿三维带面折叠；翅尖的转向比相邻个体略迟，形成掠过群体的波。
  ctx.fillStyle = '#302e40'
  ctx.beginPath()
  for (const bird of birds) {
    const { u, v, beat, scale } = bird
    const envelope = Math.pow(Math.sin(Math.PI * u), 0.68)
    const turn = u * 7.2 - t * 0.47
    const x = 148 + u * 705 + 39 * Math.sin(turn) * envelope + v * 44 * Math.cos(turn)
    const y = 249 - 66 * Math.sin(turn - 0.3) - 42 * Math.sin(u * 3 + t * 0.32)
      + v * envelope * (22 + 97 * (0.5 + 0.5 * Math.cos(turn))) + 3 * Math.sin(beat + t * 1.9)
    const flap = Math.sin(t * 6.6 + beat + u * 17)
    const tilt = -0.6 * Math.cos(turn)
    ctx.moveTo(x - 2.4 * scale, y - (flap + tilt) * scale)
    ctx.lineTo(x, y + 0.7 * scale)
    ctx.lineTo(x + 2.2 * scale, y + (tilt - flap) * scale)
    ctx.lineTo(x, y - 0.35 * scale)
    ctx.closePath()
  }
  ctx.fill()
  ctx.strokeStyle = '#383646'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  for (let i = 0; i < 100; i++) {
    const x = seed(i + 81.5) * 1000
    const h = 12 + seed(i + 61.3) * 52
    const bend = Math.sin(t * 0.65 + x / 100) * 4
    ctx.moveTo(x, 625)
    ctx.quadraticCurveTo(x, 625 - h / 2, x + 10 + bend, 625 - h)
    for (let k = 0; k < 4; k++) {
      ctx.moveTo(x + 8 + bend, 628 - h + k * 2)
      ctx.lineTo(x + 6 + bend + (k % 2 ? 5 : -4), 618 - h + k * 2)
    }
  }
  ctx.stroke()
}

function birches(ctx, t, depth, color, bark) {
  const gap = [71,137,570][depth]
  const speed = [2,9,42][depth]
  const offset = t * speed + (depth === 2 ? 206 : 28)
  const first = Math.floor(offset / gap)
  for (let i = first; i < first + Math.ceil(1100 / gap) + 2; i++) {
    const x = i * gap - offset
    const bend = 22 * Math.sin(5 * i)
    const base = [370,430,574][depth] + 24 * Math.sin(i * 3.2)
    const radius = [4,10,24][depth]
    shape(ctx, color, [[x - radius,base],[x + bend - radius * 0.7,170,x + bend * 2,-20],[x + bend * 2 + radius,-20],[x + bend + radius * 0.5,165,x + radius,base]])
    const side = i % 2 ? -1 : 1
    line(ctx, color, radius * 0.45, [[x + bend,144],[x + side * 30 + bend,100,x + side * 61 + bend,61]])
    line(ctx, color, radius * 0.26, [[x + bend * 1.4,97],[x - side * 18 + bend,55,x - side * 29 + bend,39]])
    for (let j = 0; j < 10; j++) {
      const y = j * 39 + seed(j + i * 10) * 23
      const cx = x + bend * 2 * (1 - y / base)
      shape(ctx, bark, [[cx - radius * 0.51,y],[cx + radius * 0.34,y + 1],[cx - radius * 0.4,y + 4]])
    }
  }
}

function foxBody(ctx, t) {
  ctx.save()
  ctx.translate(508 + 29 * Math.sin(t * 0.42), 335 - 6 * Math.cos(t * 6.4))
  ctx.scale(1.02, 1.02)
  // 远、近侧足错半拍，着地时降低肩胛，跃起时后腿收回。
  const leg = (x, front, phase, color) => {
    const swing = Math.sin(t * 3.2 + phase)
    const lift = (1 - Math.cos(t * 3.2 + phase)) * 7
    const knee = front ? -5 : -23
    const paw = x + swing * 32
    shape(ctx, color, [[x - 9,-2],[x + 11,0],[x + 10 + swing * 13,22,x + knee + swing * 21,34 - lift / 3],
      [paw - 1,58 - lift],[paw + 9,59 - lift],[paw + 12,63 - lift],[paw - 7,64 - lift],
      [x + knee + swing * 17 - 7,36 - lift / 3],[x - 13,18,x - 9,-2]])
  }
  leg(-48, false, 0, '#623e34')
  leg(42, true, 3.6, '#744034')
  ctx.save()
  ctx.translate(-57,-13)
  ctx.rotate(-0.09 + Math.sin(t * 3.2 - 0.8) * 0.13)
  shape(ctx, '#af492c', [[11,0],[-12,-29,-34,-34,-64,-20],[-87,-10,-105,2,-138,-6],[-125,19,-101,35,-74,28],[-40,25,-8,9,11,0]])
  shape(ctx, '#f8dca8', [[-89,-8],[-110,2,-121,-1,-138,-6],[-130,10,-117,24,-100,28],[-104,20,-98,21],[-98,16,-84,18],[-90,7,-78,4]])
  ctx.restore()
  shape(ctx, '#c9562e', [[-74,-6],[-81,-29,-48,-47,-12,-40],[25,-35,40,-48,58,-57],[70,-48,77,-35,70,-15],[53,7,27,15,5,8],[-17,4,-39,12,-57,13],[-66,13,-69,4,-74,-6]])
  shape(ctx, '#de7842', [[-66,-23],[-39,-47,-13,-36,11,-38],[43,-41,49,-55,61,-54],[53,-37,33,-28,6,-30],[-15,-33,-45,-28,-66,-23]])
  leg(-45, false, Math.PI, '#ab482c')
  leg(40, true, 0.45, '#b74b29')
  shape(ctx, '#f6d8a7', [[33,3],[47,-6,43,-28,56,-38],[68,-47,76,-32,74,-18],[65,-6,51,6,38,11],[43,5,42,4],[34,9]])
  ctx.save()
  ctx.translate(57,-50)
  ctx.rotate(Math.sin(t * 3.2 + 1.2) * 0.035)
  shape(ctx, '#b6492c', [[-15,4],[-16,-25],[-2,-16],[6,-38],[19,-19],[26,-7],[54,4],[39,14],[15,14],[-1,22],[-10,13]])
  shape(ctx, '#432d30', [[6,-38],[12,-28],[8,-23]])
  shape(ctx, '#532f2d', [[-16,-25],[-9,-21],[-14,-14]])
  shape(ctx, '#ffe2b1', [[-4,0],[8,3,18,7,25,4],[36,2,44,4,50,5],[34,17,20,15,10,16],[-1,22],[-8,19],[-2,10]])
  ellipse(ctx, '#332826', 23,-5,2.2,1.7)
  shape(ctx, '#342629', [[46,1],[55,4],[50,8],[45,5]])
  ctx.restore()
  ctx.restore()
}

export function fox(ctx, t) {
  ctx.fillStyle = wash(ctx, 0, 625, '#ddaa77', '#e8c395', '#b57651')
  ctx.fillRect(0,0,1000,625)
  ellipse(ctx, '#f3d39e', 545,157,76)
  birches(ctx, t, 0, '#cb966e','#bd8766')
  shape(ctx, '#af7253', [[0,300],[180,268,365,365,537,343],[721,321,885,263,1000,275],[1000,625],[0,625]])
  birches(ctx, t, 1, '#ebc996','#a4775f')
  shape(ctx, '#a06750', [[0,363],[289,320,406,431,591,394],[751,359,902,374,1000,353],[1000,625],[0,625]])
  shape(ctx, '#efd5aa', [[0,421],[215,376,521,396,707,368],[824,355,943,349,1000,355],[1000,441],[719,395,431,445,0,449]])
  foxBody(ctx, t)
  shape(ctx, '#795244', [[0,448],[251,438,406,455,608,427],[805,403,925,422,1000,431],[1000,625],[0,625]])
  birches(ctx,t,2,'#64463d','#483940')
  for (let i = 0; i < 57; i++) {
    const x = ((i * 81 + 3000 - (t * 28 % 1040)) % 1040) - 20
    const y = 454 + seed(i + 38) * 191
    const r = 3 + seed(i) * 4
    shape(ctx, i % 3 ? '#aa7252' : '#c8915a', [[x-r,y],[x,y-r,x+r*1.7,y-r*0.6],[x+r,y+2,x-r,y]])
  }
  for (let i = 0; i < 13; i++) {
    const x = (i * 91 + t * 15 + 20 * Math.sin(t + i)) % 1040 - 20
    const y = (i * 61 + t * (9 + i % 5)) % 485
    ellipse(ctx, i % 2 ? '#b76840' : '#f2c474', x,y,3.8,1.8,Math.sin(t + i))
  }
}

function fern(ctx, x, y, size, lean, color) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size,size)
  ctx.rotate(lean)
  line(ctx,color,2,[[0,0],[2,-40,22,-90]])
  for (let j = 0; j < 12; j++) {
    const u = j / 12
    const xx = 22 * u * u
    const yy = -87 * u
    const r = Math.sin((u * 0.85 + 0.11) * Math.PI) * 22
    for (const side of [-1,1]) {
      shape(ctx,color,[[xx,yy],[xx+side*r*0.3,yy-6,xx+side*r,yy-r*0.9],[xx+side*r*0.8,yy+1,xx,yy]])
    }
  }
  ctx.restore()
}

export function firefly(ctx, t) {
  const light = ctx.createRadialGradient(538,190,8,530,231,491)
  light.addColorStop(0,'#8bb9a3')
  light.addColorStop(0.4,'#3b7874')
  light.addColorStop(1,'#112f3d')
  ctx.fillStyle = light
  ctx.fillRect(0,0,1000,625)
  ellipse(ctx, '#deedc4', 541,168,31)
  for (let i = 0; i < 25; i++) {
    const x = i * 45 - 44 + seed(i + 4) * 14
    const y = 353 + seed(i + 9) * 64
    const color = i % 3 ? 'rgba(23,72,72,0.44)' : 'rgba(30,81,76,0.37)'
    shape(ctx,color,[[x-7,y],[x-13,190,x+25,67,x+6,-15],[x+12,-15],[x+36,64,x+1,206,x+6,y]])
    line(ctx,color,3,[[x+10,140],[x-8,119,x-21,80]])
  }
  shape(ctx, '#285854', [[0,285],[196,279,405,389,540,359],[648,329,820,284,1000,333],[1000,625],[0,625]])
  shape(ctx, '#4d7f74', [[541,350],[719,370,433,384,535,399],[668,426,573,447,452,467],[327,485,382,526,706,625],[160,625],[204,503,407,461,510,444],[650,420,399,401,507,380],[550,368,605,364,541,350]])
  // 溪上的石拱用真实开口勾出，拱下仍能看到流动的反光。
  shape(ctx, '#203f43', [[334,366],[429,341,548,328,666,349],[692,356],[685,371],[647,371],[633,354,611,351,590,350],[523,339,483,353,467,380],[442,385],[431,371,407,369,369,382],[340,389]])
  line(ctx,'#669084',3,[[338,366],[453,337,564,328,671,350]])
  for (let i = 0; i < 12; i++) {
    const y = 387 + i * 18
    const xx = 490 + Math.sin(i * 0.49) * 37
    line(ctx,'rgba(165,208,164,0.33)',1+i/13,[[xx,y],[xx+8+9*Math.sin(t+i),y],[xx+17+i*2,y-1]])
  }
  for (const side of [-1,1]) {
    ctx.save()
    if (side === 1) {
      ctx.translate(1000,-16)
      ctx.scale(-0.86,1)
    }
    shape(ctx, '#143c40', [[0,0],[229,0],[238,80,195,181,146,261],[112,329,124,408,146,449],[109,423,73,446,19,498],[0,508]])
    shape(ctx, '#102e36', [[0,0],[117,0],[147,105,132,155,106,229],[188,177,232,94,321,78],[273,109,220,230,119,285],[63,365,85,443,158,502],[97,481,64,483,0,570]])
    shape(ctx, '#163c41', [[56,0],[319,0],[327,15,349,17,366,21],[341,51,317,40,301,38],[301,61,272,59,257,55],[249,76,225,71,203,61],[181,91,124,85,92,71]])
    for (let i = 0; i < 30; i++) {
      const x = 92 + seed(i + 63) * 205
      const y = 116 + 0.0026 * (x - 316) ** 2 + seed(i + 36) * 19
      const tip = 7 + 7 * seed(i + 12)
      shape(ctx,'#13383e',[[x,y],[x+4,y+4,x+tip,y-2],[x+7,y+8,x,y]])
    }
    for (let i = 0; i < 7; i++) {
      const x = 77 + i * 32
      fern(ctx,x,555+seed(i)*58,0.69+seed(i+5)*0.7,-0.77+i*0.2 + Math.sin(t*0.55+i)*0.04,'#0d3135')
    }
    ctx.restore()
  }
  shape(ctx,'#0c292f',[[0,508],[167,474,277,549,382,586],[461,625,579,598,658,565],[798,515,911,502,1000,493],[1000,625],[0,625]])
  for (let i = 0; i < 62; i++) {
    const x = 190 + seed(i+1.5)*635 + 18*Math.sin(t*0.47+i)
    const y = 174 + seed(i+3.8)*356 + 13*Math.cos(t*0.7+i*2)
    const pulse = (Math.sin(t*(0.9+seed(i))+i*3.9)+1)/2
    const r = 0.6 + pulse*2.5
    const aura = ctx.createRadialGradient(x,y,0,x,y,3+r*3)
    aura.addColorStop(0,'rgba(252,230,119,0.6)')
    aura.addColorStop(1,'rgba(229,229,101,0)')
    ellipse(ctx,aura,x,y,3+r*3)
    ellipse(ctx,'rgba(255,244,164,'+(0.26+pulse*0.74)+')',x,y,r,r*0.78)
  }
}
