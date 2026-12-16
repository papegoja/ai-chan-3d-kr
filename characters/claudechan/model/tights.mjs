import {crc32,deflateSync} from 'node:zlib'
import {MathUtils} from 'three'
import {tights as fit} from '../../geminichan/model/fit.mjs'

// The two legs occupy separate polar charts. Radius tracks height, the
// outside of each leg points right. This avoids a UV cut through any knee
// corrective and keeps identical weights and vertex order to the base rig.
const W=4096,H=1024
const bendAngle=a=>2*Math.atan(.36*Math.tan(.5*a))
const chart=(side,y,theta)=>{
  const a=bendAngle(theta)
  const r=Math.min(1,Math.max(0,y/840))
  return [(side>0?.75:.25)+.238*r*Math.cos(a),.5+.47*r*Math.sin(a)]
}
const smooth=(x,lo,hi)=>MathUtils.smoothstep(x,lo,hi)
function uv(x,y,z){
  const bend=smooth(y,440,570)
  const cx=100+6*smooth(y,245,400)-23*bend+4*smooth(y,650,765)
  const cz=-6+3*smooth(y,255,425)+32*bend+9*smooth(y,580,718)
  return chart(x,y,Math.atan2(z-cz,Math.abs(x)-cx))
}

function png(pixels){
  const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
  function chunk(tag,data){
    const bytes=Buffer.concat([Buffer.from(tag),data])
    return Buffer.concat([word(data.length),bytes,word(crc32(bytes))])
  }
  const header=Buffer.concat([word(W),word(H),Buffer.from([8,2,0,0,0])])
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}

function embroidery(){
  const stride=1+3*W,pixels=Buffer.alloc(stride*H)
  const smoke=Buffer.from([101,77,75]),gold=[205,161,92],glint=[243,211,152]
  for(let j=0;j<H;j++)pixels.fill(smoke,j*stride+1,(j+1)*stride)
  // Needle positions are specified as millimetres along and across the seam.
  // Stamp a soft elliptical thread footprint into the two chart axes.
  function stitch(side,x,y,width,color,opacity){
    const radius=24+24*smooth(y,175,380)+23*smooth(y,590,730)
    const [u,v]=chart(side,y,x/radius),cx=W*u,cy=H*v
    const rx=.238*W/840*width,ry=.47*H*y/840/radius*width*.36
    for(let j=Math.floor(cy-ry);j<=cy+ry+1;j++)for(let i=Math.floor(cx-rx);i<=cx+rx+1;i++){
      const d=Math.hypot((i-cx)/(rx+.42),(j-cy)/(ry+.42))
      const fade=opacity*(1-smooth(d,.3,1))
      if(!fade)continue
      const k=j*stride+1+3*i
      for(let c=0;c<3;c++)pixels[k+c]=Math.round(pixels[k+c]*(1-fade)+color[c]*fade)
    }
  }
  // Narrow welt on both legs, with a gold running thread on the left.
  for(const side of [-1,1])for(let y=152;y<=796;y+=.28){
    const fade=smooth(y,152,180)*(1-smooth(y,742,796))
    stitch(side,0,y,1.34,[65,40,35],.36*fade)
    if(side>0)stitch(side,.27,y,.78,gold,.29*fade)
    else stitch(side,.3,y,.51,[174,136,112],.12*fade)
  }
  // An open diamond and opposed curls run into a sprig of leaves high
  // on the left stocking. Keep the right stocking unembroidered.
  function thread(point,width=.96,color=gold){
    for(let i=0;i<=200;i++){
      const t=i/200,[x,y]=point(t)
      stitch(1,x,y,width,color,.3)
    }
  }
  function diamond(x,y,w,h){
    for(const a of [-1,1])for(const b of [-1,1])
      thread(t=>[x+w*a*t,y+h*b*(1-t)],.76)
    stitch(1,x,y,1.42,glint,1)
  }
  diamond(0,622,6,11)
  diamond(0,693,10,19)
  diamond(0,743,4,8)
  for(const s of [-1,1]){
    thread(t=>[s*(14*Math.sin(Math.PI*t)+3*Math.sin(2*Math.PI*t)),633+61*t])
    thread(t=>[s*(12+8*t)*Math.sin(Math.PI*t),696+47*t])
    for(const [x,y] of [[14,666],[19,709],[20,729]]){
      thread(t=>[s*(x+5*t+1.8*Math.sin(2*Math.PI*t)),y+16*t],1.05)
      thread(t=>[s*(x+5*t+2.7*Math.sin(Math.PI*t)),y+16*t],.69)
      stitch(1,s*(x+5),y+16,1.14,glint,.9)
    }
  }
  // The larger spray sweeps toward the front quarter.
  thread(t=>[25+24*Math.sin(Math.PI*t),641+108*t],.87)
  for(const y of [665,694,724])diamond(48,y,4.8,8.5)
  return png(pixels)
}

export function tights(ctx){
  fit(ctx)
  const {glb}=ctx,node=ctx.nodes.find(n=>n.name==='Body')
  const body=ctx.prim(node),p=ctx.attr(node,'POSITION')
  const texcoords=new Float32Array(2*p.count)
  for(let i=0;i<p.count;i++){
    texcoords.set(uv(1000*p.getX(i),1000*p.getY(i),1000*p.getZ(i)),2*i)
  }
  body.attributes.TEXCOORD_0=ctx.store(texcoords,'VEC2',false,34962)
  const bytes=embroidery()
  const bufferView=glb.accessors[ctx.store(bytes,'SCALAR')].bufferView
  const source=glb.images.push({name:'Smoke and antique gold',mimeType:'image/png',bufferView})-1
  const index=glb.textures.push({source,sampler:0})-1
  const m=glb.materials[body.material]
  m.name='Tights / smoke and gold'
  m.pbrMetallicRoughness.baseColorFactor=[1,1,1,1]
  m.pbrMetallicRoughness.baseColorTexture={index}
}
