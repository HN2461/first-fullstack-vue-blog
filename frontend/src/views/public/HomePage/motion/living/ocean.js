import { TAU, ellipse, line, seed, shape, wash } from './illustration.js'

function swell(ctx,base,amplitude,period,phase,fill,rim) {
  const points = []
  for (let x=-5;x<=1010;x+=7) {
    const u=x/period+phase
    points.push([x,base+amplitude*(Math.sin(u)+0.33*Math.sin(u*2+0.8))])
  }
  shape(ctx,fill,[...points,[1010,625],[-5,625]])
  line(ctx,rim,2,points)
}

function flukes(ctx,t,rise) {
  ctx.save()
  ctx.translate(504+12*Math.sin(t*0.45),390-rise*149)
  ctx.rotate(-0.095+0.15*Math.sin(t*0.62))
  ctx.scale(0.75+rise*0.05,0.73+rise*0.20)
  const tail = [[-26,173],[-32,134,-21,88,-38,63],[-49,47,-83,47,-123,31],
    [-147,20,-166,-3,-176,-37],[-161,-31,-143,-21,-124,-20],
    [-97,-18,-65,-22,-44,-10],[-23,-2,-13,9,-5,14],[0,8,1,4,4,-1],
    [20,-8,46,-25,81,-28],[112,-30,136,-27,170,-54],
    [168,-23,151,6,130,21],[109,33,87,35,68,41],[55,48,47,44,37,54],
    [21,69,22,115,38,171]]
  shape(ctx,'#193d50',tail)
  ctx.save()
  ctx.clip()
  shape(ctx,'#326073',[[-168,-32],[-115,-2,-90,-5,-59,9],[-38,17,-27,34,-17,40],[-22,24,-29,9,-55,-9],[-113,-35,-156,-38,-168,-32]])
  shape(ctx,'#446f7b',[[8,24],[17,5,64,-19,92,-17],[118,-15,149,-36,167,-44],[138,-21,121,-9,95,-6],[57,0,36,21,8,24]])
  for (let i=0;i<12;i++) {
    const u=i/11
    line(ctx,i%3?'#6f8e91':'#a4ac9e',0.8+i%3*0.25,[[-171+u*51,-35+u*23],[-151+u*35,4+u*28,-73+u*47,25+u*24]])
    line(ctx,'#789092',1.1,[[162-u*50,-44+u*19],[141-u*38,-11+u*21,75-u*44,13+u*33]])
  }
  line(ctx,'#527c82',3,[[4,38],[1,78,-6,99,15,163]])
  for(let i=0;i<55;i++) {
    const side=i%2?1:-1
    const x=side*(22+seed(i+41)*122)
    const y=20-Math.abs(x)*0.15+seed(i+63)*19
    ellipse(ctx,'#a7b0a0',x,y,0.6+seed(i+2)*1.2,0.8)
  }
  ctx.restore()
  ctx.restore()
}

export function whale(ctx,t) {
  ctx.fillStyle=wash(ctx,0,390,'#e3a18c','#f6c69e','#f6dec1')
  ctx.fillRect(0,0,1000,625)
  ellipse(ctx,'#f9e8c2',546,190,67)
  for(let i=0;i<17;i++) {
    const x=(seed(i+34)*1170+t*2.5)%1170-85
    const y=94+seed(i+23)*158
    const length=16+seed(i+79)*79
    shape(ctx,'rgba(255,235,199,0.62)',[[x,y],[x+length*0.46,y-2,x+length*0.67,y-4,x+length,y],[x+length*0.4,y+1,x,y]])
  }
  shape(ctx,'#bd9996',[[0,310],[200,302],[274,295],[310,291],[332,294],[379,286],[401,290],[453,298],[510,303],[670,312],[1000,315],[1000,373],[0,373]])
  const phase=t*0.69
  const rise=(1+Math.cos(phase))/2
  swell(ctx,319,4,33,phase*0.33,'#809e9a','#e8c8ad')
  swell(ctx,353,7,67,-phase*0.58,'#618d91','#acc1ac')
  for(let i=0;i<54;i++) {
    const x=(seed(i+1.3)*1160+t*(2+i%3))%1160-80
    const y=322+seed(i+8.2)*59
    line(ctx,'#d7c8aa',1.1,[[x,y],[x+11+seed(i)*24,y-1]])
  }
  flukes(ctx,t,rise)
  // 水层在尾柄前遮挡，低位时鲸尾会沉入浪中；水珠从尾缘沿重力轨迹落回水面。
  swell(ctx,387,8,48,phase,'#3f7584','#e4d5b7')
  for(let i=0;i<72;i++) {
    const side=i%2?1:-1
    const u=(t*0.75+seed(i+9))%1
    const r=seed(i+35)*1.4+0.7
    const xx=504+12*Math.sin(t*0.45)+side*(17+seed(i)*89+u*11)
    const start=400-rise*147+(1-Math.abs((xx-504)/125))*26
    const yy=start+110*u*u
    if(yy<384 && rise>0.2) ellipse(ctx,'#e4ddc2',xx,yy,r*0.7,r*(1.1+u))
  }
  for(let row=0;row<5;row++) {
    const base=407+row*47
    swell(ctx,base,9+row*2,51+row*14,-phase*(0.65+row*0.07)+row,
      ['#437b83','#4b8085','#366979','#285a70','#224d61'][row],row%2?'#83a8a2':'#bdd0b8')
    for(let i=0;i<10;i++) {
      const x=(i*110+row*51+t*(3+row))%1120-70
      const y=base+19+Math.sin(x/65+phase)*5
      line(ctx,'rgba(203,211,182,0.61)',row%2?1.5:1,[[x,y],[x+12,y+4,x+25,y+2,x+43+7*Math.sin(i),y-2]])
    }
  }
}

function seaFan(ctx,x,y,size,color,t) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size,size)
  ctx.rotate(Math.sin(t*0.61+x)*0.022)
  ctx.lineCap='round'
  // 枝条由主干向外分叉，并在同一层用微小横枝连接，形成扇珊瑚的网眼。
  ctx.strokeStyle = color
  for (const branchlets of [false, true]) {
    ctx.lineWidth = branchlets ? 1.1 : 3.6
    ctx.beginPath()
    for (let j = -5; j <= 5; j++) {
      const a = j * 0.14
      const h = 106 - Math.abs(j) * 5
      const ex = Math.sin(a) * h
      const ey = -Math.cos(a) * h
      if (!branchlets) {
        ctx.moveTo(0, 0)
        ctx.quadraticCurveTo(ex * 0.31, -30, ex, ey)
        continue
      }
      for (let k = 2; k <= 7; k++) {
        const u = k / 8
        const px = ex * Math.pow(u, 1.6)
        const py = ey * u
        const d = 13 * (1 - u * 0.54)
        for (const side of [-1, 1]) {
          ctx.moveTo(px, py)
          ctx.quadraticCurveTo(px + side * d * 0.45, py - 5, px + side * d, py - 10)
        }
      }
    }
    ctx.stroke()
  }
  ctx.restore()
}

function sponges(ctx,x,y,size) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size,size)
  for(const [xx,yy,r,h] of [[-28,-5,12,62],[21,7,19,91],[-7,7,14,73],[45,11,10,51]]) {
    shape(ctx,wash(ctx,yy-h,yy,'#ce8f99','#8b627f','#674c71'),[[xx-r,yy-h],[xx-r-5,yy-h*0.68,xx-r+4,yy-14,xx-6,yy],[xx+6,yy],[xx+r-4,yy-13,xx+r+3,yy-h*0.61,xx+r,yy-h]])
    ellipse(ctx,'#dca4a2',xx,yy-h,r,5.1)
    ellipse(ctx,'#613f61',xx,yy-h,r*0.72,3.1)
    for(let j=0;j<7;j++) ellipse(ctx,'#9c7688',xx-r*0.4+seed(j+61)*r,yy-h*0.78+j*h*0.09,1.1,1.7)
  }
  ctx.restore()
}

function anemone(ctx,x,y,size,t) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size,size)
  ctx.lineCap='round'
  const tones=['#ba5972','#d66c80','#ef8390','#ffa69b']
  for(let row=0;row<3;row++) {
    for(let j=0;j<17;j++) {
      const u=j/16*2-1
      const px=u*(46-row*4)
      const h=68-row*11+17*seed(j+row*21)
      const sway=Math.sin(t*1.02+u*3+row)*11+6*Math.sin(t*1.7+j)
      const ex=px+u*(18+seed(j+5)*20)+sway
      const ey=-h+Math.abs(u)*15+row*7
      const points=[[px,6],[px+7,-24,ex-sway*1.5,ey+18,ex,ey]]
      line(ctx,tones[row],6+row*0.7,points)
      ellipse(ctx,tones[row+1],ex,ey,4.2+row*0.3)
    }
  }
  shape(ctx,'#ad596d',[[-52,1],[-39,-5,-20,-8,0,-4],[22,-8,42,-5,50,0],[44,11,22,15,0,15],[-22,15,-42,12,-52,1]])
  ctx.restore()
}

function clownfish(ctx,x,y,size,t,dir) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(dir*size,size)
  ctx.rotate(Math.sin(t*1.4)*0.06)
  const flex=Math.sin(t*5)*4
  const body=[[35,1],[32,-15,14,-22,-9,-15],[-19,-13,-23,-5,-32,-3],[-35,-10,-42,-12,-50,-13+flex],
    [-53,-5+flex,-55,5+flex,-51,13+flex],[-41,13,-36,7,-31,4],[-22,5,-16,17,-1,17],[16,20,32,13,35,1]]
  shape(ctx,'#302f47',[[-14,-12],[-6,-25,1,-23,5,-20],[12,-23,18,-18,19,-14]])
  shape(ctx,'#f09949',body)
  ctx.save()
  ctx.clip()
  for(const [ix,w] of [[-34,4],[-11,8],[17,6]]) {
    const p=[[ix-w,-23],[ix+w*0.2,-7,ix-w,9,ix-w*1.2,23],[ix+w*0.6,23],[ix+w*1.6,6,ix+w,-10,ix+w*0.6,-23]]
    shape(ctx,'#353e4b',p)
    line(ctx,'#f8dfb5',w,[[ix-2,-20],[ix+3,-5,ix-3,6,ix-3,19]])
  }
  ctx.restore()
  line(ctx,'#3d3f45',1.2,body)
  ellipse(ctx,'#e97e3f',3,6,8,4,0.43)
  ellipse(ctx,'#f8d591',27,-4,3.3)
  ellipse(ctx,'#293947',27.7,-4.1,2)
  ctx.restore()
}

export function reef(ctx,t) {
  ctx.fillStyle=wash(ctx,0,625,'#98d7c7','#4da9ac','#33878f','#276979')
  ctx.fillRect(0,0,1000,625)
  for(let i=0;i<9;i++) {
    const x=i*136-82+24*Math.sin(t*0.21+i)
    const beam=wash(ctx,0,415,'rgba(229,246,201,0.21)','rgba(210,238,207,0)')
    shape(ctx,beam,[[x,0],[x+25+i%3*11,0],[x-104,415],[x-207,415]])
  }
  for (let i = 0; i < 39; i++) {
    const x = (i * 83 + 8 * Math.sin(t * 0.6 + i)) % 1070 - 35
    const y = 36 + 26 * Math.cos(i * 0.48 + t * 0.22)
    line(ctx,'rgba(228,246,210,0.38)',1.4,[[x,y],[x+11,y-12,x+16,y+1,x+31,y-1],[x+42,y-1,x+46,y-10,x+53,y-9]])
  }
  for(let i=0;i<20;i++) {
    const x=(i*51+t*8)%1080-40
    const y=182+Math.sin(i*0.24+t*0.26)*27+seed(i+3.8)*21
    ellipse(ctx,'rgba(37,111,127,0.35)',x,y,5.5,1.9)
    shape(ctx,'rgba(37,111,127,0.35)',[[x-4,y],[x-10,y-3.3],[x-10,y+3.3]])
  }
  shape(ctx,'#468b8f',[[0,291],[167,306,240,443,385,421],[583,395,647,282,765,316],[862,349,938,306,1000,286],[1000,625],[0,625]])
  for(const [x,y,s] of [[135,386,0.84],[246,408,0.71],[839,358,0.88],[717,369,0.51]]) seaFan(ctx,x,y,s,'#559391',t)
  shape(ctx,'#7aaca1',[[0,397],[177,364,319,483,446,461],[647,439,761,345,1000,394],[1000,625],[0,625]])
  for(let i=0;i<39;i++) {
    const x=seed(i+3)*1000
    const y=408+seed(i+7)*194
    line(ctx,'rgba(221,216,170,0.5)',1.2,[[x,y],[x+6,y-1,x+18,y+1,x+24,y]])
  }
  seaFan(ctx,680,429,1.25,'#d17572',t)
  seaFan(ctx,205,463,1.48,'#bb626a',t+1.1)
  sponges(ctx,776,443,1.09)
  sponges(ctx,270,469,0.86)
  shape(ctx,'#457c77',[[0,421],[81,394,124,447,189,443],[284,435,306,475,405,470],[503,455,539,419,590,437],[668,477,691,413,758,426],[831,439,905,402,1000,404],[1000,625],[0,625]])
  for(const [x,y,s] of [[325,480,0.64],[566,455,1.13],[876,478,1.24]]) anemone(ctx,x,y,s,t+x)
  for(const [cx,cy,rx,ry,s,offset] of [[482,276,47,21,1.34,0.5],[551,328,33,19,0.92,2.2],[400,327,49,22,0.57,1.4]]) {
    const a=t*0.52+offset
    // 在礁盘附近画椭圆游线，转弯时投影压窄，避免鱼直接翻面。
    const heading=Math.tanh(Math.cos(a)*4)
    clownfish(ctx,cx+rx*Math.sin(a),cy+ry*Math.cos(a),s,t+offset,heading)
  }
  shape(ctx,'#36626f',[[0,490],[72,468,133,485,210,517],[293,548,368,512,482,540],[618,574,674,511,760,500],[861,480,932,487,1000,465],[1000,625],[0,625]])
  for(const [x,y,s] of [[50,564,1.5],[713,600,1.4],[927,568,1.42]]) sponges(ctx,x,y,s)
  for(let i=0;i<33;i++) {
    const x=seed(i+99)*1000+Math.sin(t*0.6+i)*4
    const y=608-((seed(i+102)*645+t*(5+seed(i)*5))%645)
    const r=1+seed(i+66)*2.4
    ctx.strokeStyle='rgba(213,242,212,0.66)'
    ctx.lineWidth=0.8
    ctx.beginPath()
    ctx.arc(x,y,r,0,TAU)
    ctx.stroke()
  }
}
