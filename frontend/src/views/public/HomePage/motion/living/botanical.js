import { ellipse, line, seed, shape, wash } from './illustration.js'

function lotusPetal(ctx, x, y, angle, length, width, tone) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  const paint = wash(ctx,-length,0,...tone)
  const petal = [[0,0],[-width*0.82,-length*0.11,-width,-length*0.62,0,-length],
    [width*0.81,-length*0.65,width*0.86,-length*0.23,0,0]]
  shape(ctx,paint,petal)
  ctx.strokeStyle = 'rgba(255,213,177,0.67)'
  ctx.lineWidth = 0.9
  ctx.stroke()
  for (let i = -2; i <= 2; i++) {
    line(ctx,'rgba(113,47,72,0.30)',0.85,[[0,-3],[i*width*0.38,-length*0.46,i*width*0.074,-length*0.9]])
  }
  ctx.restore()
}

function pad(ctx,x,y,size,angle) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.scale(size,size)
  shape(ctx,'#35514a',[[0,0],[-35,-7,-76,-8,-91,-25],[-76,-46,-41,-51,-23,-46],
    [0,-57,28,-50,41,-42],[69,-44,90,-30,95,-22],[85,-7,52,0,24,-1],[6,-8],[0,0]])
  for (let i = -4; i <= 4; i++) {
    const ex = i*19
    const ey = -45 + Math.abs(i)*4
    line(ctx,'#899579',1,[[0,-3],[ex*0.42,-15,ex,ey]])
  }
  ctx.restore()
}

export function lotus(ctx,t) {
  ctx.fillStyle = wash(ctx,0,625,'#1d262d','#342c39','#563e43','#73504b')
  ctx.fillRect(0,0,1000,625)
  // 金砂与细水纹保持在花后，让侧面展开的花瓣始终轮廓分明。
  ctx.fillStyle = 'rgba(224,184,130,0.34)'
  ctx.beginPath()
  for (let i=0;i<370;i++) {
    const x = seed(i+2.9)*1000
    const y = seed(i+4.2)*625
    const r = 0.2+seed(i+5)*0.96
    ctx.rect(x,y,r*1.7,r)
  }
  ctx.fill()
  ctx.lineWidth = 0.9
  for (let i=0;i<22;i++) {
    const x = seed(i+73)*1040
    const y = 391 + seed(i+35)*239
    ctx.beginPath()
    ctx.ellipse(x,y,22+seed(i)*76+5*Math.sin(t*0.65+i),2+i%6,0,0.14,2.9)
    ctx.strokeStyle = 'rgba(226,178,128,0.28)'
    ctx.stroke()
  }
  const sway = 6*Math.sin(t*0.42)
  const x = 527+sway
  const y = 356+2*Math.cos(t*0.6)
  for (const [lx,ly,size,angle] of [[336,424,1.05,0.07],[748,390,1.2,-0.16],[262,517,1.4,0.02],[667,552,1.8,-0.09]]) {
    line(ctx,'#8e8e6b',2,[[lx-20,625],[lx+19,ly+64,lx+sway*0.3,ly-13]])
    pad(ctx,lx+sway*0.3,ly,size,angle)
  }
  line(ctx,'#717a60',7,[[475,625],[493,539,548,443,x,y-1]])
  line(ctx,'#c3a479',1.4,[[475,625],[493,536,545,446,x-1,y]])
  line(ctx,'#7e856b',3,[[799,625],[788,518,706,441,734,306]])
  shape(ctx,wash(ctx,248,315,'#dd9a99','#95576d','#694051'),[[734,313],[718,289,728,268,745,248],[754,275,757,291,734,313]])
  for (let ring=0;ring<3;ring++) {
    const count = [7,6,7][ring]
    // 外瓣先舒展，内瓣随后打开；每层从端部到中线保留自然的长度差。
    const bloom = (1+Math.sin(t*0.63+0.65-ring*0.53))/2
    const tone = [['#e3a6a5','#ba7889','#71475a'],['#f6c5b7','#d3919b','#935467'],['#ffe1c3','#eeb0a5','#ab6075']][ring]
    for (let i=0;i<count;i++) {
      const n = i/(count-1)*2-1
      const angle = n*([0.33,0.45,0.61][ring]+bloom*0.96)
      const len = [155,135,105][ring]+Math.cos(n*Math.PI/2)*18+bloom*12
      lotusPetal(ctx,x+n*10,y-ring*0.8,angle,len,34+ring*7,tone)
    }
  }
  for (let i=0;i<23;i++) {
    const a = (i/22)*Math.PI
    const xx = x+Math.cos(a)*29
    const yy = y-21-Math.sin(a)*11
    line(ctx,'#e4af71',1.1,[[x,y-1],[xx,yy]])
    ellipse(ctx,'#f6cc80',xx,yy,2.3,1.6)
  }
  lotusPetal(ctx,x,y+3,-1.25,62,18,['#f1b1aa','#d38a8a','#925962'])
  lotusPetal(ctx,x,y+3,1.2,69,18,['#f1b1aa','#d38a8a','#925962'])
  const drop = (t*0.27+0.12)%1
  const dx = x+68+17*Math.min(drop*2,1)
  const dy = y-36+drop*14+Math.pow(Math.max(drop-0.44,0)*1.8,2)*104
  ellipse(ctx,'#acaaaa',dx,dy,3.3,4.8)
  ellipse(ctx,'#fff1cc',dx-0.8,dy-1.6,1.1)
}

function poppy(ctx,x,y,size,angle,color) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.scale(size,size)
  shape(ctx,color,[[0,3],[-13,9,-31,-1,-36,-14],[-43,-32,-29,-37,-17,-29],[-12,-43,2,-41,8,-30],[24,-44,39,-32,33,-13],[36,1,15,8,0,3]])
  shape(ctx,'rgba(90,42,65,0.20)',[[-30,-28],[-15,-25,-9,-8,-3,0],[-15,-6,-20,-14,-30,-28]])
  shape(ctx,'rgba(255,233,182,0.49)',[[11,-28],[18,-34,27,-34,29,-31],[17,-25,14,-14,6,-10]])
  ellipse(ctx,'#352f45',0,0,8,4)
  for (let i=0;i<5;i++) ellipse(ctx,'#ffe49b',-6+i*3,-2-Math.sin(i)*2,1.3)
  ctx.restore()
}

function meadow(ctx,t,near) {
  const count = near ? 19 : 35
  for (let i=0;i<count;i++) {
    const x = i*1040/(count-1)-24+seed(i)*16
    const h = (near?68:47)+seed(i+17)*(near?126:75)
    const foot = (near?635:459)+Math.cos(i*0.3)*16
    const sway = Math.sin(t*(near?0.77:0.6)+i*0.8)*(near?11:6)
    const top = x+sway+14
    const green = near?'#315a52':'#70957c'
    line(ctx,green,near?3:1.9,[[x,foot],[x-7,foot-h*0.47,top,foot-h]])
    shape(ctx,green,[[x,foot-h*0.21],[x-25,foot-h*0.33,x-31,foot-h*0.64],[x-10,foot-h*0.49,x,foot-h*0.21]])
    poppy(ctx,top,foot-h,near?0.66+seed(i+5)*0.36:0.26+seed(i+5)*0.33,sway*0.02,['#e65443','#ff8963','#e7aa9a','#f8b14e'][i%4])
  }
}

const upperWing = [[1,-3],[17,-34,63,-72,78,-66],[89,-58,83,-36,73,-23],[57,-7,28,-3,2,5]]
const lowerWing = [[3,3],[26,-6,56,-14,65,-11],[70,2,57,22,41,30],[27,39,9,29,3,9]]

function monarch(ctx,x,y,size,t,angle) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.scale(size,size)
  const spread = 0.31+0.69*(0.5+Math.cos(t*4.6)*0.5)
  for (const side of [-1,1]) {
    ctx.save()
    ctx.scale(side*spread,1)
    shape(ctx,'#2a303d',lowerWing)
    shape(ctx,'#f2a551',[[6,6],[21,4,42,-6,59,-7],[60,10,43,26,31,28],[20,29,11,21,6,6]])
    shape(ctx,'#242937',upperWing)
    shape(ctx,'#e88639',[[8,-1],[20,-20,45,-49,64,-56],[67,-48,62,-32,55,-22],[42,-11,20,-7,8,-1]])
    for (const [ex,ey] of [[60,-54],[67,-41],[66,-27],[55,-18],[51,-11],[53,12],[39,25],[22,28]]) {
      line(ctx,'#30303b',1.7,[[7,3],[ex*0.59,ey*0.27,ex,ey]])
    }
    for (let i=0;i<8;i++) {
      const u=i/7
      ellipse(ctx,'#f6e7b9',70+Math.sin(u*Math.PI)*7-u*5,-57+u*34,2.5-i*0.12,1.6,-0.8)
      ellipse(ctx,'#f8db9c',23+i*4.6,29-Math.pow(u,1.5)*17,1.45)
    }
    ctx.restore()
  }
  ellipse(ctx,'#292d3a',0,5,3,18,-0.03)
  ellipse(ctx,'#33333e',0,-12,4.2)
  for (const side of [-1,1]) line(ctx,'#292d3a',1.2,[[0,-13],[side*1,-23,side*7,-28]])
  ctx.restore()
}

export function butterfly(ctx,t) {
  ctx.fillStyle = '#afd3cd'
  ctx.fillRect(0,0,1000,625)
  ellipse(ctx,'#ffdfa0',653,157,58)
  for (let i=0;i<6;i++) {
    const x = ((i*167+18+t*2.4)%1200)-70
    const y = 74+seed(i+10)*75
    shape(ctx,'#dbdfc2',[[x-40,y],[x-28,y-4,x-22,y-5,x-16,y-10],[x-2,y-21,x+14,y-9,x+16,y-5],[x+24,y-5,x+30,y-2,x+42,y]])
  }
  shape(ctx,'#9eb390',[[0,332],[191,321,278,203,496,273],[678,331,793,240,1000,213],[1000,625],[0,625]])
  shape(ctx,'#7d9c75',[[0,301],[295,248,406,409,649,329],[740,296,834,268,1000,294],[1000,625],[0,625]])
  shape(ctx,'#d9c99a',[[0,413],[228,389,393,336,627,356],[795,373,900,335,1000,331],[1000,625],[0,625]])
  meadow(ctx,t,false)
  shape(ctx,'#739375',[[0,432],[266,370,348,495,599,433],[808,384,905,431,1000,389],[1000,625],[0,625]])
  for (let i=0;i<47;i++) {
    const x = (i*67)%1000
    const y = 432+seed(i+9.1)*60
    line(ctx,'#97ac85',2,[[x,y],[x+7,y-17],[x+23,y-23]])
  }
  monarch(ctx,367+67*Math.sin(t*0.43+2),284+20*Math.sin(t*0.76),0.42,t+1.6,0.42)
  const phase=t*0.44
  monarch(ctx,518+74*Math.sin(phase),225+37*Math.sin(phase*2+1.2),1.13,t,-0.29+Math.sin(phase+0.5)*0.37)
  meadow(ctx,t,true)
}
