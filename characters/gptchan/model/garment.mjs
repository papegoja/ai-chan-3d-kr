// The entire suit stays on one indexed mesh. Lay the trunk on an annulus,
// with the two legs nested inside it. The arms close on unpainted skin at
// each side of the shoulder. This avoids UV cuts through moving creases.
import {pattern,regions} from './transfer.js'
import {dye} from './wardrobe.js'
import {deflateSync,crc32} from 'node:zlib'
import assert from 'node:assert/strict'
const {sin,cos,abs,hypot,max,min}=Math
const smooth=t=>(t=min(1,max(0,t)),t*t*(3-2*t))
const interp=(a,b,t)=>a+(b-a)*t
const p=pattern.attributes.position,arms=pattern.userData.wrists.map(w=>w.at(-1))
const W=3072
function project(i){
  const r=regions[i],x=p.getX(i),y=p.getY(i),z=p.getZ(i),side=x<0?-1:1
  const arm=abs(r)===1
  const free=arm&&i<=arms[r>0?0:1]
  const d=arm?(free?1:smooth((abs(x)-42)/13)):0
  const zz=z-(13*smooth((y-10)/70)-22*smooth((y-110)/55))
  const a=interp(y,165,d)
  const t=interp(Math.atan2(x,zz),side*Math.PI/2,d)
  const R=interp(.248,.496,(a+30)/236)
  // Flatten the front and rear rows so the neckline, buckle and emblem
  // keep straight edges even when the detail level removes a whole row.
  const scale=interp(1,Math.pow(sin(t)**4+cos(t)**4,-.25),smooth((a-5)/20))
  let X=sin(t)*R,Y=cos(t)*R*scale
  if(y<0&&!arm){
    const shin=smooth((-y-112)/70)
    const u=x-side*(32-2.7*shin),v=z-2+shin*(8+12*smooth((-y-190)/90))
    // Reserve full radial density to just below the second thigh strap.
    const q=y>-121?.101+.00089*(y+36):.02535+.000085*(y+121)
    const l=Math.max(1,hypot(u,v))
    const f=smooth((-y-2)/33)
    const C=interp(.119,.123,smooth((-y-28)/16))
    X=interp(X,C*side+q*u/l,f)
    Y=interp(Y,q*v/l,f)
  }
  return [.5+X,.5-Y]
}
function layout(ids){
  const uv=new Float32Array(2*ids.length)
  ids.forEach((i,k)=>uv.set(project(i),k*2))
  return uv
}


// Keep a positive texel area on reduced triangles. In a polar map the
// chord of a long edge can fall inside the next row, particularly near
// the clasp. Move the three UVs by the least step along the area gradient.
function unfold(uv,ids,index){
  const limit=new Float64Array(index.length/3)
  const q=p.array
  for(let j=0;j<index.length;j+=3){
    const a=ids[index[j]],b=ids[index[j+1]],c=ids[index[j+2]]
    const y=(q[3*a+1]+q[3*b+1]+q[3*c+1])/3
    if(y<-124||y>190||abs(regions[a])===1||abs(regions[b])===1||abs(regions[c])===1)continue
    const ax=q[3*b]-q[3*a],ay=q[3*b+1]-q[3*a+1],az=q[3*b+2]-q[3*a+2]
    const bx=q[3*c]-q[3*a],by=q[3*c+1]-q[3*a+1],bz=q[3*c+2]-q[3*a+2]
    const area=hypot(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx)
    limit[j/3]=area*(y>45?45:y>0?26:2)/(W*W)
  }
  for(let pass=0;pass<96;pass++){
    for(let j=0;j<index.length;j+=3){
      const target=limit[j/3]
      if(!target)continue
      const a=2*index[j],b=2*index[j+1],c=2*index[j+2]
      const dx=uv[b]-uv[a],dy=uv[b+1]-uv[a+1],ex=uv[c]-uv[a],ey=uv[c+1]-uv[a+1]
      const error=target+dx*ey-dy*ex
      if(error<=0)continue
      const gx=dy-ey,gy=ex-dx
      const m=1.01*error/(gx*gx+gy*gy+dx*dx+dy*dy+ex*ex+ey*ey+1e-16)
      uv[a]-=m*gx;uv[a+1]-=m*gy
      uv[b]-=m*ey;uv[b+1]+=m*ex
      uv[c]+=m*dy;uv[c+1]-=m*dx
    }
  }
}

const uint=x=>{const b=Buffer.alloc(4);b.writeUInt32BE(x);return b}
function chunk(name,data){
  const payload=Buffer.concat([Buffer.from(name),data])
  return Buffer.concat([uint(data.length),payload,uint(crc32(payload))])
}
function png(rgb){
  const stride=3*W+1,out=Buffer.alloc(W*stride)
  for(let row=0;row<W;row++){
    const j=stride*row
    out[j]=1
    for(let i=0;i<3*W;i++)out[j+1+i]=rgb[j-row+i]-(i<3?0:rgb[j-row+i-3])
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(W),uint(W),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(out,{level:5})),chunk('IEND',Buffer.alloc(0))])
}
const lookup=Uint8Array.from({length:65536},(_,i)=>{
  const a=i/65535
  return Math.round(255*(a<.0031308?12.92*a:1.055*Math.pow(a,1/2.4)-.055))
})
const srgb=x=>lookup[Math.min(65535,x*65535+.5|0)]
export function garment({patternIds,indices}){
  const q=pattern.attributes.position
  assert(patternIds?.length&&patternIds.every(i=>i<q.count))
  const uv=layout(patternIds)
  unfold(uv,patternIds,indices)
  assert(uv.every(x=>x>=0&&x<=1))
  const rgb=Buffer.alloc(W*W*3)
  // Rasterize in the immutable pattern frame. Fragments inside a triangle
  // get the same barycentric weights in the atlas and in the renderer.
  const px=uv.map(x=>x*W-.5)
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j],b=indices[j+1],c=indices[j+2]
    const ia=patternIds[a],ib=patternIds[b],ic=patternIds[c]
    const ax=px[2*a],ay=px[2*a+1],bx=px[2*b],by=px[2*b+1],cx=px[2*c],cy=px[2*c+1]
    const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,det=dx*ey-dy*ex
    if(det>=0)continue
    const x0=Math.ceil(Math.min(ax,bx,cx)),x1=Math.floor(Math.max(ax,bx,cx))
    const y0=Math.ceil(Math.min(ay,by,cy)),y1=Math.floor(Math.max(ay,by,cy))
    const x=q.getX(ia),y=q.getY(ia),z=q.getZ(ia)
    const sx=q.getX(ib)-x,sy=q.getY(ib)-y,sz=q.getZ(ib)-z
    const tx=q.getX(ic)-x,ty=q.getY(ic)-y,tz=q.getZ(ic)-z
    for(let iv=y0;iv<=y1;iv++)for(let iu=x0;iu<=x1;iu++){
      const s=((iu-ax)*ey-(iv-ay)*ex)/det,t=((iv-ay)*dx-(iu-ax)*dy)/det
      if(s<0||t<0||s+t>1)continue
      const color=dye(x+s*sx+t*tx,y+s*sy+t*ty,z+s*sz+t*tz)
      const k=(iv*W+iu)*3
      rgb[k]=srgb(color[0]);rgb[k+1]=srgb(color[1]);rgb[k+2]=srgb(color[2])
    }
  }
  // Extend the edge across the unused collar and ankle interiors so
  // minification never brings an unpainted pixel onto a visible edge.
  for(let i=0;i<rgb.length;i+=3)if(rgb[i]===0){
    const u=(i/3%W+.5)/W-.5,v=(Math.floor(i/3/W)+.5)/W-.5
    const color=u*u+v*v>.06?[53,49,57]:[95,75,71]
    rgb[i]=color[0];rgb[i+1]=color[1];rgb[i+2]=color[2]
  }
  return {uv,bytes:png(rgb)}
}
