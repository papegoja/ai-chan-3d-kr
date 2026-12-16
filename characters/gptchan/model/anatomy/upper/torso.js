// Drawing coordinates, origin at standing row 561. +X character left, +Y up, +Z front.
import {Color,BufferGeometry,Float32BufferAttribute,Euler,Quaternion,Vector3} from 'three'
const V=(...args)=>new Vector3(...args)
const radians=Math.PI/180
const orientation=([x=0,y=0,z=0]=[])=>new Quaternion().setFromEuler(new Euler(x*radians,y*radians,z*radians,'YXZ'))
const anchor=V(0,76,4)
export function sockets({pelvis,rib}={}){
  const base=anchor.clone().applyQuaternion(orientation(pelvis))
  const arm=s=>V(s*47,168,-10).sub(anchor).applyQuaternion(orientation(rib)).add(base).toArray()
  return {left:arm(1),right:arm(-1)}
}
const mix=(a,b,t)=>a+(b-a)*t,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)}

// Shape-preserving cubic interpolation of the measured stations.
function rows(a,y){
  let j=1
  if(y<=a[0][0])return a[0].slice(1)
  if(y>=a.at(-1)[0])return a.at(-1).slice(1)
  while(j<a.length-1&&y>a[j][0])j++
  const l=a[j-1],r=a[j],h=r[0]-l[0],t=(y-l[0])/h,s=t*t*(3-2*t)
  let out=[]
  for(let k=1;k<r.length;k++){
    const d=(r[k]-l[k])/h
    function tang(i){
      if(!a[i-1]||!a[i+1])return d
      const b=(a[i][k]-a[i-1][k])/(a[i][0]-a[i-1][0]),c=(a[i+1][k]-a[i][k])/(a[i+1][0]-a[i][0])
      return b*c<=0?0:2*b*c/(b+c)
    }
    out.push(mix(l[k],r[k],s)+h*t*(1-t)*((1-t)*tang(j-1)-t*tang(j)))
  }
  return out
}

// This contrast field sets triangle diagonals along the halter and shorts.
// It only controls topology. The visible texture is built by wardrobe.js.
const {abs,exp,sin,cos,PI,min,max,sqrt,floor}=Math
const g=t=>exp(-t*t)
const dist=(x,y)=>sqrt(x*x+y*y)
const skin=0xffd3c9, ink=0x211c37
const shade=(c,f)=>min(255,(c>>16)*f)<<16 | min(255,((c>>8)&255)*f)<<8 | min(255,(c&255)*f)
const blend=(c,d,t)=>mix(c>>16,d>>16,t)<<16 | mix(c>>8&255,d>>8&255,t)<<8 | mix(c&255,d&255,t)

function buckle(x,y,c){
  const d=x*.82+abs(y)
  if(d>8.45)return c
  if(x<.48)return ink
  if(x>1.85 && x*.82+abs(y-0.25)<5.35 && x>2.9+.09*y)return shade(c,.73)
  if(d>8.05)return 0x937446
  if(x<1.2||d>7.8)return 0xffecae
  const facet=y<1.4-x*.42?(x<2.8?0xdac58d:0xe6d8ad):(x<2.4?0x97825b:0xc0a66d)
  return shade(facet,.93+.14*cos(y*.85+x*.57))
}

function shorts(i,y){
  const front=i<40, x=min(i,80-i)*2.1
  // The waist rises toward the back. The hem turns down beneath the
  // seat and rises toward each outer vent.
  const top=529.1+8.4*(.5+.5*cos(PI*i/80))+1.5*g(i/6)-1.25*g((i-29)/9)
  const d=y-top, s=(i-33)*2.16, side=abs(s)
  const hem=(i<36?594.9-4.7*(i/38)**2:594.9+5.0*sin((80-i)*PI/33)-.1)+1.5*g(x/7)
  const h=hem-y
  if(d<0 || h<0)return blend(skin,0xd27d70,.18*g(h/2.45)+.13*g(d/1.25))
  const grain=.014*sin(x*5.5+y*3.4)+.012*cos(x*5-y*2.13)
  let c
  if(d<=11.5){
    const band=1+.14*cos((d-5)*.49)+.18*g((i-16)/9)+.042*cos(x*5.2)
    c=shade(0x342e52,band)
    if(d<.55||d>10.6)c=0x19152e
    else if(d<1.25)c=0x615674
    if(side<6.6 && d>1.8 && d<8.4)c=side<5.6?shade(skin,.91):ink
  }else{
    const fold=front?.065*g((y-582+.6*x)/2)*g((x-18)/17)-.12*g((y-579+.6*x)/2.4)*g((x-16)/19):0
    const light=.91+.13*g((y-561)/17)*g((x-29)/20)+fold+grain-.16*g((d-11.5)/1.7)
    c=shade(0x504967,light)
    if(x<.48)c=0x2b243f
    else if(x<1.05)c=0x706582
    if(front&&abs(x-4.5)<.7&&y<576-x*.6)c=x<4.5?0x312c47:0x645976
    if(front&&x<4.8&&abs(y-576+x*.6)<.5)c=0x302a48
    if(h<.86)c=ink
    else if(h<3.9)c=shade(0x41395a,.88+.23*sin(h-.92))
    else if(h<4.5)c=0x2f2846
    else{
      const f=(front?i:80-i)*2.14
      const tri=abs(f-6.3-12*floor((f-.3)/12))*.98+(h-4.9)*.85
      if(tri<3.9 && h>4.9 && side>9.5)c=tri>3.35?0x9689a6:0x796e8c
    }
    if(side<7.65){
      if(side>6.45)c=ink
      else if(y<568)c=y<546?0xb09a6e:0x242134
      else c=shade(skin,.97-.12*g((side-6.45)/1.2))
    }
  }
  const tail=y-542
  if(tail>0&&tail<15.5&&side<10){
    const width=.8+.142*tail, mid=.44*tail
    if(abs(mid-side)<width&&tail+.47*(side-mid)<14.4)c=shade(0x544c78,.94-.23*(side-mid)/width+.1*cos(tail*.48))
  }
  return front?buckle(x,y-545.2,c):c
}

function pigment(i,y,x){
  if(y>500)return shorts(min(80,i),y)
  const drop=mix(5.45,2.85,smooth(14,61,i))-1.9*smooth(439,459,y)*smooth(24,12,i)
  return halter(i,y-drop*smooth(380,412,y),x)
}

// Evaluate only the rows used by the diagonal test and their neighbours.
function cloth(i,y,x,width){
  if(y<358||y>459&&y<525||y>589)return skin
  let red=0,green=0,blue=0
  const dx=width*PI/80*cos(PI*i/80)
  for(let u=-2;u<=2;u++){
    const t=u*.105
    const xx=abs(x+dx*t)
    for(let v=-2;v<=2;v++){
      const c=pigment(abs(i+t),y+v*.208,xx)
      red+=c>>16;green+=(c>>8)&255;blue+=c&255
    }
  }
  return Math.round(red/25)<<16|Math.round(green/25)<<8|Math.round(blue/25)
}
function halter(i,y,x){
  const ivory=0xe1dfe4, edge=0x2e3759, gold=0xbfa776,pearl=0xf2edf2
  const anterior=i<40
  const collar=366+11.4*smooth(31,7,i)
  const hem=collar-y
  if(hem>0){
    if(anterior&&x<6&&y>362+.8*x&&y<375-1.3*x)return y>367?gold:0xab9163
    if(y<360)return y<359?0xd1d1d4:gold
    if(hem<2+1.9*g((i-17)/9))return edge
    return shade(ivory,.92+.06*cos(x*.19))
  }
  // The side band follows a single pair of curves from the cup edge
  // to the back clasp. Keep the width of the crossed lacing in arc units.
  const top=440.5+11*(1-(1-clamp((i-40)/40))**2)
  const base=454+2.55*smooth(1,18,x)
  if(!anterior){
    if(y<404&&abs(x-abs(y-376)*.47)<1.52)return edge
    const lower=456.55+1.7*smooth(42,63,i)
    if(y<top||y>lower)return skin
    if(x<2.5)return min(y-top,lower-y)<1.3?gold:x<1?edge:ivory
    const t=(y-top)/(lower-top)
    if(i>42&&i<49){
      const u=(49-i)/7
      const inside=abs(u-abs(2*t-1))
      return inside<.2||abs(t-.5)<.106||min(t,1-t)<.089?edge:skin
    }
    if(abs(i-49.3)<.53||abs(i-41.6)<.53||abs(i-51.2)<.31)return edge
    if(y-top<1.3||lower-y<1.1)return edge
    return shade(ivory,.93-.035*cos(t*4))
  }
  const dx=abs(x-strap(y)-1.22*smooth(396,413,y))
  const lateral=clamp((i-15.4)/24.6)
  const neckline=410.5+17.6*max(0,1-x/23.7)+5.1*g(x/2.8)+30*lateral*(1.58-.58*lateral)
  if(y<neckline){
    const k=(y-378)*.43
    if(y>376&&y<391&&abs(x-abs(k-4.3))<1.2)return y<381?gold:edge
    if(y>386&&y<394&&x<(y-385)*.59)return x>(y-385)*.43||y>393?0x88969b:0xd6ddd8
    if(y<413&&dx<2.13)return dx>1.66?0x262846:0x3b5185
    return blend(skin,0xe7907e,.52*g((x-1.3)/3.8)*g((y-431+1.24*x)/8)
      +.23*g((x-43)/7.4)*g((y-413)/7.9))
  }
  if(y>base)return blend(skin,0xbf7c6e,.20*g((y-base)/2.1))
  const trim=y-neckline
  if(trim<1.12+3.0*smooth(13,17,i))return i>13?0x293452:0x66728d
  if(y>base-1.1)return 0x524f6a
  if(abs(i-39.5)<.33)return edge
  const clasp=x+abs(y-441)*.56
  if(y<432&&x<5.4&&x>1.45&&(y-427)+x*.76<6.2)return (x>4.5||y>431)?0x75604b:gold
  if(clasp<3.1)return clasp<1.4?pearl:edge
  if(x<1.5+abs(y-441)*.21){
    if(x>abs(y-441)*.21||x<.82&&y<444)return edge
    return y<434?gold:skin
  }
  if(trim<3.45&&i<13)return trim<2.9?pearl:0xaaa8ab
  const seam=x-24-8.6*g((y-430)/17)
  if(abs(seam)<.66)return seam<0?0xa19ba8:pearl
  const r=dist(x-18,(y-430)*.97)
  const fold=(g((y-438-.31*x)/1.45)-g((y-437-.32*x)/1.15))
    +.75*(g((y-444+.11*x)/1.5)-g((y-443+.11*x)/1.4))
  return shade(ivory,.89+.15*g(r/17)+.24*fold*g(x/12)-.128*g((y-447+.18*x)/8)*g((x-22)/12)
     +.078*g((y-455)/6)+.06*(g((y-449+.28*x)/1.7)-g((y-447+.28*x)/1.7))*g((x-37)/7)-.055*smooth(29,42,x))
}
const profiles=[
 // image row, lateral extent, front, back, inside edge of thigh
 [354,11.9,5,-20,0],[363,12.3,5.5,-22,0],[366,14.3,5.7,-24,0],
 [370,20,6.2,-26,0],[374,32,7.8,-28,0],[378,46,10,-30,0],
 [383,50,13.6,-33,0],[392,51,18.5,-35.3,0],[399,49.3,23,-35.4,0],
 [410,45.4,32,-34,0],[419,43,39,-32,0],[428,41.8,42.9,-30.6,0],
 [435,41.1,43.4,-29.5,0],[443,40.3,44.3,-26.3,0],
 [450,38.6,46.4,-21,0],[462,36.7,45.7,-16.5,0],[475,34.9,43.4,-13,0],
 [484,34.4,41.6,-11.5,0],[494,37.2,40.5,-12.3,0],[508,43.1,40.2,-15.8,0],
 [523,50.0,40.5,-24.2,0],[536,55.2,40.7,-33.3,0],[549,59.3,40.6,-39.1,0],
 [562,62.3,40.1,-42.8,0],[569,63.2,39.8,-43.4,0],[577,64.4,39.6,-42.4,0],
 [585,65.3,39.7,-39.8,0],[590,65.7,40,-37.7,0],
 [597,65.6,40.1,-36.4,2.9],[610,64.8,39.7,-35.3,2.1],
 [622,63.2,39.2,-34.3,2.9],[635,60.7,37.7,-32.8,4.2],
 [650,58.6,35.8,-31.5,5.5],[666,55.8,32.4,-29.4,7.1],
]
// Open half rings run from the front centre over the outside of the hip
// to the back centre. Their ends follow the cloth into the inside leg.
// The missing arc is sewn once at the saddle and continued on each leg.
const saddle=590, count=96, open=80, detail=2
function sample(y,i,[width,front,back,inside]){
  const medial=i>open
  const a=(i-16)*2*PI/count,c=cos(a),s=sin(a)
  const t=i*PI/open,u=sin(t),v=cos(t)
  const leg=smooth(516,saddle,y)
  const centre=(front+back)*.5,depth=(front-back)*.5
  // Keep a single radius curve across the crotch. Let most of the
  // medial displacement happen along the short return inside the leg.
  const fx=.5*(1+s), innerWidth=mix(2.35*smooth(563,595,y),inside,smooth(594,609,y))
  const radius=.5*(width-innerWidth)
  const release=sqrt(smooth(saddle,599,y))
  const legX=innerWidth+2*radius*fx
  const fold=medial?1:Math.max(0,1-Math.min(i,open-i)/13)**2
  let x=medial?release*legX:mix(width*u,legX*(1-fold*(1-release)),leg)
  const seat=smooth(508,saddle,y),upper=smooth(535,saddle,y)
  const transition=mix(seat,upper,smooth(-.28,.28,c))
  let z=centre+depth*(medial?c:mix(v,c,transition))
  // Rounded side wall of the seat, fullness high on the thigh, and
  // a short shallow crease as the shorts turn under the seat.
  const X=x
  if(y<516){
    const sh=smooth(369,391,y)*(1-smooth(396,426,y))
    const lateral=smooth(.49,.98,u)
    z+=sh*lateral*(-6.8+v*7)
    x+=1.55*smooth(415,430,y)*smooth(460,437,y)*u**5
    if(v>0){
      // A wide, gently convex cloth panel with a flatter lower return.
      // The shoulder windows end at row 415 and start at column 22.
      const panel=smooth(393,415,y)*smooth(478,450,y)
      const support=smooth(22,17,i)+smooth(415,427,y)*smooth(17,22,i)
      const breast=g((y-432)/15.5)
      const fitted=g((y-434.1)/17.4)
      const unshaped=breast*(11.8*g((x-20)/15.7)-5.4*g(x/5.8))-1.0*g((x-18)/14)*g((y-451)/5.7)
      const cup=fitted*(9.75*g((x-21.3)/17.6)-5.3*g(x/5.5))
        +.14*g((y-453)/10)+4.55*g((x-33)/8)*g((y-435)/15)
      z+=v*(mix(unshaped,cup,panel*support)
        +1.2*g((y-384+.12*x)/2.6)*g((x-19)/14)
        -1.25*g((y-383)/6)*g(x/5)
        -.42*g(x/2.6)*g((y-483)/33)
        -2*g(x/1.6)*g((y-506)/2.1)
        +1.33*g((x-16)/10)*g((y-489)/20)
        -.9*g((x-24)/5)*g((y-495)/18))
    }else{
      z-=(-v)*(2.05*g((x-24)/13)*g((y-405)/18)
        -1.4*g(x/5.1)*g((y-421)/39))
    }
  }
  const wall=smooth(.0,.35,abs(c))
  if(c<0){
    z+=wall*(-3.2*g((y-557)/19)*g((X-28)/16)
       +3.3*g(X/8)*g((y-576)/28)
       +.7*g((y-600+.09*(X-30))/5)*g((X-34)/20)
       +1.7*g(X/8)*g((y-476)/50))
  }else{
    z+=wall*(3.4*g((X-23)/22)*g((y-558)/14)
      -.95*g((y-569+.46*(X-10))/6)*g((X-19)/21)
      +1.3*g((X-26)/9)*g((y-518)/32))
  }
  // The shorts bridge the two legs until just above the inner seam.
  // Delay the split on the front, then blend into the individual legs.
  if(!medial && y<saddle){
    if(i<16)z+=.7*(front-z)*g(i/11)*smooth(530,558,y)*(1-smooth(566,saddle,y))
    if(i>64)z+=.36*(back-z)*g((80-i)/12)*smooth(520,557,y)*(1-smooth(573,saddle,y))
  }
  // Three-quarter #10, #11, #12 place the high outside of the thigh
  // slightly behind the original ellipse, with more fullness in back.
  const outside=smooth(.02,.72,s)*g(c/1.25)
  z-=outside*(2.25*g((y-639)/36)+.7*g((y-609)/19))
  x+=smooth(.04,.9,s)*g((c+.38)/.39)*g((y-619)/26)*.5
  if(c<0)z+=2.8*wall*g((y-570)/26)*g((s-.62)/.41)
  if(c>0)z+=2.1*wall*g((y-543)/29)*g((s-.55)/.39)
  // Avoid a pointed centre return. Both sides share the same flat
  // inside seam for one row, then open around the adductor.
  if(!medial&&y<saddle){
    const pull=g(Math.min(i,open-i)/7)*smooth(563,saddle-1,y)
    z+=pull*(c<0?2.5:-1.7)*(1-smooth(saddle-6,saddle,y))
  }
  if(y>saddle){
    const quad=g((y-673)/49)*smooth(saddle,612,y)
    const outer=g((s-.65)/.40),inner=g((s+.58)/.33)
    z+=c*(quad*(c>0?1.7*outer+.8*inner-.8*g(s/.25):1.1*outer)
      +.9*g((y-596)/12)*inner*smooth(saddle,saddle+9,y))
  }
  const roll=(.12*X-1.0)*g((y-596)/27)*g(X/41)
  return [x,561-y-roll,z]
}
// Let the front straps follow material columns. Oversampling a diagonal
// alone leaves a small zigzag on thin dark trim. Remap only in the upper
// front panel and preserve the shoulder and side stations exactly.
const strap=y=>10.2+(y-378)*.413
function column(i,y,width){
  if(y<=367||y>=426||i>20)return i
  const f=u=>Math.asin((strap(y)+2.04*u)/width)*80/PI
  const u=i-9.5
  const to=u< -1.5?i*f(-1.5)/8:u>1.5?mix(f(1.5),20,(i-11)/9):f(u)
  return mix(i,to,smooth(367,375,y)*(1-smooth(383,406,y)))
}
function neutral(){
  const vertices=[],indices=[],weld=new Map()
  const colors=[],swatch=new Color()
  function color(n){colors.push(...swatch.setHex(n).toArray())}
  const levels=[]
  for(let y=354;y<saddle;y+=1)levels.push(y)
  for(let y=saddle;y<666;y+=1)levels.push(y)
  levels.push(666)
  const add=(x,y,z)=>{
    vertices.push(x,y,z)
    return vertices.length/3-1
  }
  const face=(a,b,c)=>indices.push(a,b,c)
  const distance=(a,b)=>abs(colors[3*a]-colors[3*b])+abs(colors[3*a+1]-colors[3*b+1])
  let top=[]
  const strips=[]
  for(const sign of [1,-1]){
    const strip=[]
    strips.push(strip)
    let prev
    for(const y of levels){
      const p=rows(profiles,y),ring=[]
      for(let i=0;i<(y<saddle?open*detail+1:count*detail);i++){
        const j=column(i/detail,y,p[0])
        const [x,h,z]=sample(y,j,p)
        const shared=y<=saddle&&(i===0||i>=open*detail)
        const key=y+'/'+i
        if(shared&&sign<0)ring.push(weld.get(key))
        else{
          const v=add(shared?0:sign*x,h,z)
          color(cloth(j,y,x,p[0])); ring.push(v)
          if(shared)weld.set(key,v)
        }
      }
      if(!prev)top=sign>0?ring:top.concat(ring.slice(1,-1).reverse())
      if(prev)for(let i=0;i<(y<=saddle?open*detail:count*detail);i++){
        const j=(i+1)%(count*detail)
        const a=prev[i],b=prev[j],c=ring[j],d=ring[i]
        // Follow diagonal piping on the garment. Choose this edge once
        // in material space so the connectivity stays fixed during motion.
        const clothEdge=(y>415&&y<460)||(y>358&&y<=415&&i<39)||(y>525&&y<590)
        if(clothEdge&&distance(a,c)+.08<distance(b,d)){
          if(sign===1){face(a,d,c);face(c,b,a)}
          else{face(a,c,d);face(c,a,b)}
        }else if(sign===1){face(a,d,b);face(b,d,c)}
        else{face(a,b,d);face(b,c,d)}
      }
      strip.push(ring)
      prev=ring
    }
    const [w,f,b,m]=rows(profiles,666)
    const end=add(sign*(w+m)/2,-105,(f+b)/2)
    color(skin)
    prev.forEach((p,i)=>{
      const q=prev[(i+1)%(count*detail)]
      sign===1?face(end,q,p):face(end,p,q)
    })
  }
  const start=add(0,207,-7)
  color(skin)
  top.forEach((p,i)=>face(start,p,top[(i+1)%top.length]))
  // Fair the shared return as a continuous patch, leaving the two
  // outline curves, leg stations and end planes unchanged.
  const adj=new Map()
  for(let j=0;j<indices.length;j++){
    const a=indices[j], b=indices[j%3===2?j-2:j+1]
    if(abs(vertices[3*a])>48||abs(vertices[3*a+1]+19)>75)continue
    if(!adj.has(a))adj.set(a,[])
    adj.get(a).push(b)
  }
  const weights=Array.from(adj,([i,nb])=>[i,nb,
    .8*g(vertices[3*i]/19)*g((vertices[3*i+1]+25)/35)])
  const tmp=new Float64Array(vertices.length)
  for(let pass=0;pass<45;pass++){
    tmp.set(vertices)
    for(const [i,nb,f] of weights)for(let k=0;k<3;k++){
      let mean=0
      for(const j of nb)mean+=tmp[3*j+k]
      vertices[3*i+k]=mix(tmp[3*i+k],mean/nb.length,f)
    }
  }
  // Average along a material line, across the changing profile knots
  // above the thigh. Leave the medial return and cut planes undisturbed.
  const seam=levels.indexOf(saddle)
  tmp.set(vertices)
  for(const strip of strips){
    for(let j=seam-30;j<=seam+26;j++)for(let i=5*detail;i<=(open-5)*detail;i++){
      const w=smooth(4,17,Math.min(i/detail,open-i/detail))*g((levels[j]-saddle)/25)
      let x=0,z=0,total=0
      for(let l=j-9;l<=j+9;l++){
        const h=g((levels[l]-levels[j])/8)
        const at=3*strip[l][i]
        x+=h*tmp[at];z+=h*tmp[at+2];total+=h
      }
      const at=3*strip[j][i]
      vertices[at]=mix(tmp[at],x/total,w)
      vertices[at+2]=mix(tmp[at+2],z/total,w)
    }
  }

  return {vertices,indices}
}
// Rotate the pelvis independently of the upper waist. The front of
// the thigh lifts toward the waistband, while the seat rolls over the
// back of the femur. The uncut inner strip must move as a single patch.
// Close stance rotates around a point below the anatomical hip.
// The lateral offset preserves clearance along the entire rigid shaft.
export const stanceOffset=(angle=0)=>2.27*clamp((abs(angle)-2.8)/2.25)

export function hipMotion({left,right,hip,shift=[0,0,0]}){
  const q=new Quaternion(),tmp=V()
  const pivot=orientation(hip),l=orientation(left),r=orientation(right)
  const drive=smooth(0,3,max(abs(left?.[2]||0),abs(right?.[2]||0),abs(hip?.[0]||0)))
  const maxLift=max(-(left?.[0]||0),-(right?.[0]||0))
  const overlap=1-smooth(65,115,abs((left?.[0]||0)-(right?.[0]||0)))
  // When both legs flex, compress the front panel toward its buckle,
  // lift the outer hem, and spread the side of each upper thigh.
  const common=min(-(left?.[0]||0),-(right?.[0]||0))
  const seated=smooth(14,32,common)
  const hemLift=5.8*(1-.48*smooth(45,65,maxLift))
  const brace=smooth(22,65,maxLift)
  const both=smooth(30,64,common)
  // Each side has its own thigh frame. Solve before mixing the narrow
  // strip shared between the legs, so both sides meet on one trajectory.
  function femur(p,x,y,z,s,w){
    p.set(x-26*s,y,z-1).applyQuaternion(q.identity().slerp(s>0?l:r,w))
    p.x+=s*(26+stanceOffset((s>0?left:right)?.[2])*smooth(-9,-60,y));p.z+=1
    // In the plane bisecting the two solids, U is depth into the
    // corner and V measures clearance. The fixed pelvis and rigid
    // quadriceps first touch at d = radius * tan(half the lift).
    const lift=-(s>0?left:right)?.[0]||0
    if(lift>2&&y>-62&&z>1){
      const a=lift*radians,h=.5*a,sa=sin(h),ca=cos(h)
      const d=abs(y),r=z-1,travel=r*sa/ca
      // Round the floor of the fold. The two branches share a tangent at
      // y=0 and return to their own axial material coordinates beyond it.
      const axis=d*(1-g(d/5)),t=axis/62
      const D=axis+.81*travel*(1-t)**2
      const u=ca*r+sa*(D-1.8*g(d/7))
      const gap=.107*d+1.52*Math.tanh(d/3.35)
      const free=D*ca-r*sa
      const v=Math.sign(y)*(gap+.5*(free-gap+Math.hypot(free-gap,4.8))*(1-g(d/7)))
      const strength=smooth(2,32,lift)*smooth(1,24,z)*mix(smooth(0,19,abs(x)),1,both)*smooth(62,45,d)
      p.y+=strength*(sa*u+ca*v-(y*cos(w*a)+r*sin(w*a)))
      p.z+=strength*(ca*u-sa*v-(r*cos(w*a)-y*sin(w*a)))
    }
    // The seat keeps its own rounded lower edge over a moving hamstring.
    // Spread the turn at the back, terminating at the inner and outer seams.
    if(z<-5&&y<0&&y>-62){
      const tuck=smooth(-5,-28,z)*g((abs(x)-29)/21)*smooth(-62,-48,y)*smooth(0,-14,y)
      const depth=tuck*max(.29*drive,smooth(0,45,lift))
      const arc=y+37+.17*(abs(x)-33)
      const amount=depth*(2.5*g(arc/6.4)-2.8*g((arc-15)/13))
      p.z+=amount*cos(w*lift*radians)
      p.y+=amount*sin(w*lift*radians)
    }
    // Carry the outer seam forward on the thigh while its front edge
    // settles below the iliac crest. Let the posterior pad rise separately.
    if(lift>22&&y>-62&&y<37){
      const turn=smooth(22,77,lift)*smooth(-62,-32,y)*smooth(37,14,y)
      const side=smooth(36,54,abs(x))
      // The moving thigh carries this edge only partway on a free stride.
      // A seated leg needs more compression to clear the waistband.
      const pad=side*g((z-16)/23)*g((y+18)/40)*smooth(30,63,lift)*(.25+.75*seated)
      const advance=turn*(5.4*side*g((y+36)/19)-3.8*pad)
      const angle=lift*radians
      p.z+=advance*sin(angle)
      p.y-=advance*cos(angle)+turn*pad*(12.2+9*g((y+34)/22)*smooth(5,25,z))
      const cheek=smooth(-11,-35,z)*g((abs(x)-32)/26)*g((y+35)/21)
      p.y+=turn*6.8*cheek
      p.z+=turn*5.0*g((y+8)/21)*smooth(-14,-36,z)
      p.x+=s*turn*side*(2.8*g((z+14)/19)*g((y+4)/15)
        +1.1*g((z-6)/22)*g((y+27)/15))
    }
  }
  return function(p){
    let {x,y,z}=p
    const s=x<0?-1:1
    if(y<62){
      if(seated&&z>0&&y>-60){
        const weight=seated*smooth(-60,-36,y)*smooth(62,40,y)
        const pull=weight*smooth(0,26,z)
        const rise=hemLift*g((y+27)/22)*smooth(19,56,abs(x))
        const dip=12.5*g((y-17)/22)*g(x/24)
        x+=s*6.8*weight*smooth(0,18,z)*smooth(24,53,abs(x))*g((y+24)/28)
        y+=pull*(rise-dip)
      }
      const face=smooth(-27,32,z)
      const w=mix(smooth(11,-62,y),smooth(45,-38,y),face)
      const join=.5*(1-smooth(0,22,abs(x)))*smooth(-62,-35,y)
      if(join>0)femur(tmp,x,y,z,-s,w)
      femur(p,x,y,z,s,w)
      if(join>0)p.lerp(tmp,join)
      // Local redistribution around the outer hip as the thigh adducts.
      const load=drive*smooth(-62,-22,y)*smooth(40,12,y)
      p.x-=s*load*(3.8-1.25*smooth(10,-25,z))*smooth(38,64,abs(x))
      // At stance, restore the breadth of the iliac crest above the
      // narrower lateral thigh. Relax this response as the seat takes load.
      const support=drive*(1-seated)*smooth(33,56,abs(x))*smooth(-62,-44,y)*smooth(51,28,y)
      p.x+=s*support*(2.95*g((y-7)/20)*g((z+5)/23)-1.4*g((y+40)/19))
      // The waistband bridges the moving legs and dips at the front.
      p.y-=load*(1-brace)*(9.5*face*g(x/35)+3.9*(1-face))*g((y-23)/20)
      if(seated){
        // Roll the seat over the hamstring. Keep the front crease
        // separate from the lower edge of the compressed waistband.
        const radius=abs(x)
        const rear=seated*smooth(-62,-44,y)*smooth(44,18,y)*smooth(0,-24,z)
        p.x-=s*rear*3.0*smooth(33,57,radius)*g((y+27)/26)
        p.y+=rear*1.7*g((y+45)/15)*g((radius-41)/20)
        p.z-=seated*2.8*smooth(0,-14,z)*smooth(31,53,y)*smooth(62,53,y)
        p.y-=seated*smooth(5,28,z)*g(x/21)*(6*g((y-13)/22)+8*both*g((y+29)/18))*smooth(-59,-42,y)*smooth(55,31,y)
        p.y-=seated*(1-both)*smooth(28,57,radius)*smooth(0,21,z)*3*g((y+24)/19)*smooth(-60,-46,y)*smooth(54,30,y)
      }
      // Carry the adductor up to the saddle. Compress only the material
      // next to the separating plane, leaving the distal shaft untouched.
      const contact=drive*smooth(1.1,2.8,-s*(s>0?left:right)?.[2]||0)
      const k=overlap*contact*smooth(-28,-37,y)*smooth(-62,-50,y)
      p.x-=p.x*k*.968*(1-smooth(1.6,12,abs(p.x)))
    }
    if(y<=0)p.applyQuaternion(pivot)
    else if(y<68+24*brace)p.applyQuaternion(q.identity().slerp(pivot,smooth(68+24*brace,24*brace,y)))
    const t=smooth(66+24*brace,24*brace,y)
    p.x+=shift[0]*t;p.y+=shift[1]*t;p.z+=shift[2]*t
    return p
  }
}

let rest
export function torso({pelvis,rib,left,right,hip,shift}={}){
  rest??=neutral()
  const {vertices,indices}=rest
  const position=new Float32Array(vertices.length)
  const p=V(),q=new Quaternion()
  const base=orientation(pelvis),turn=base.clone().invert().multiply(orientation(rib))
  const move=hipMotion({left,right,hip,shift})
  for(let i=0;i<position.length;i+=3){
    p.fromArray(vertices,i)
    const y=p.y
    move(p)
    if(y>25){
      const w=smooth(25,114,y)
      p.sub(anchor).applyQuaternion(q.identity().slerp(turn,w)).add(anchor)
    }
    p.applyQuaternion(base).toArray(position,i)
  }
  const geometry=new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new Float32BufferAttribute(position,3))
  geometry.computeVertexNormals()
  return geometry
}
