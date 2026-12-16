// Dye variation in the threads, independent of light. Each tile covers
// about 40 mm and is embedded once, even for a blouse with many pieces.
import {crc32,deflateSync} from 'node:zlib'
import {sleeveShadows,shirtShadows} from './folds.mjs'
import {sleeveSegments} from './blouse.mjs'

const size=512, tau=2*Math.PI
const {sin,cos}=Math

// A continuous slub along a yarn. The amount of dye varies much more
// slowly along the thread than between neighbours. Wrap the four knots
// of every interpolation, including when a strand drifts across the join.
function slub(x,y,n,m){
  const u=n*x,v=m*y,i=Math.floor(u),j=Math.floor(v)
  const f=u-i,g=v-j,a=f*f*(3-2*f),b=g*g*(3-2*g)
  function dye(k,l){
    let t=Math.imul((k+n)%n+11,1664525)^Math.imul((l+m)%m+17,374761393)
    t=Math.imul(t^(t>>>15),2246822507)
    return (t^(t>>>13))/2147483648
  }
  return (1-b)*((1-a)*dye(i,j)+a*dye(i+1,j))+b*((1-a)*dye(i,j+1)+a*dye(i+1,j+1))
}

function tile(kind,ivory){
  const pixels=Buffer.alloc(size*(size+1))
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=(i+.5)/size,v=(j+.5)/size
    const x=u+.0016*slub(u,v,14,4)+.0007*slub(u,v,38,9)
    const y=v+.0018*slub(v,u,10,5)+.0007*slub(v,u,32,9)
    const a=tau*x,b=tau*y
    const warp=slub(x,y,47,6),weft=slub(y,x,38,6)
    const fibre=slub(x,y,126,12)
    let shade
    switch(kind){
      case 'Cotton': {
        // Plain weave. Alternate the light-facing yarn on each crossing.
        // One cloth is a fine ivory poplin, the other a softer linen blend.
        const p=(ivory?30:23)*a,q=(ivory?21:24)*b
        const pick=cos(p)*cos(q)
        const rib=cos(2*p+.32*sin(q))*(.57+.36*pick)
        const cross=cos(2*q+.32*sin(p))*(.57-.36*pick)
        const groups=slub(x,y,14,4)+.66*slub(y,x,12,4)
        shade=245.3+(ivory?6.4:5.1)*rib+(ivory?3.1:5.3)*cross+4.8*pick+
          2.3*Math.cos(13*(a+b))+.82*Math.cos(15*(a-b))+
          (ivory?3.9:3.2)*warp+(ivory?2.2:3.6)*weft+.75*groups+3.1*fibre
        break
      }
      case 'Twill': {
        // Narrow stepped floats inside a broader diamond twill. Swap
        // diagonal direction at the corners of each small woven lozenge.
        const right=a-b,left=a+b
        const bias=(ivory?.66:.53)+.32*Math.tanh(4*sin(2*right)*sin(2*left))
        const floats=cos(12*right+.33*sin(36*a))*bias+cos(12*left+.33*sin(36*b))*(1-bias)
        const border=cos(4*left)+cos(4*right)
        shade=244+13.5*floats+3.7*sin(24*right)+1.8*border+
          1.2*cos(4*left)*cos(4*right)+3.4*warp+2.5*weft+3.2*fibre
        break
      }
      case 'Silk':
        // Long satin floats. A sparse row of cross threads interrupts
        // the smooth fibres only where a binder tucks beneath them.
        shade=250+3.2*sin(76*a)+1.6*cos(37*a+b)+3.4*warp+
          2.5*fibre-2*Math.max(0,cos(15*a-29*b))**4
        break
      case 'Grosgrain':
        shade=243+11*cos(27*b)+4*cos(54*b)+2.8*sin(61*a)+
          3.6*weft+2.8*fibre+2*cos(27*b)*cos(26*a)
        break
    }
    pixels[j*(size+1)+i+1]=Math.min(255,Math.round(shade))
  }
  return grayscale(size,size,pixels)
}

export function grayscale(width,height,pixels){
  const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
  function chunk(tag,data){
    const bytes=Buffer.concat([Buffer.from(tag),data])
    return Buffer.concat([word(data.length),bytes,word(crc32(bytes))])
  }
  const header=Buffer.concat([word(width),word(height),Buffer.from([8,0,0,0,0])])
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}

// Open the last column of the cylindrical pattern just for UV interpolation.
// Copy all posed attributes together, including the shared armhole normals.
function sleeve(ctx,n,sampler){
  const part=ctx.prim(n),segments=sleeveSegments
  const rows=ctx.attr(n,'POSITION').count/segments
  if(!Number.isInteger(rows))throw Error('Expected complete sleeve rows')
  const columns=segments+1
  const uv=new Float32Array(rows*columns*2)
  const indices=ctx.attr(n,'indices').array
  for(let i=0;i<indices.length;i+=3){
    const wrap=indices[i]%segments===segments-1||indices[i+1]%segments===segments-1||indices[i+2]%segments===segments-1
    for(let k=i;k<i+3;k++){
      const row=Math.floor(indices[k]/segments),col=indices[k]%segments
      indices[k]=row*columns+(wrap&&col===0?segments:col)
    }
  }
  // Duplicate the corrective deltas with the same indices as the base mesh.
  for(const attributes of [part.attributes,...(part.targets??[])]){
    for(const key of Object.keys(attributes)){
      const array=ctx.data(attributes[key]),itemSize=array.length/(rows*segments)
      const expanded=new array.constructor(rows*columns*itemSize)
      for(let j=0;j<rows;j++){
        const a=j*segments*itemSize,dst=j*columns*itemSize
        expanded.set(array.subarray(a,a+segments*itemSize),dst)
        expanded.set(array.subarray(a,a+itemSize),dst+segments*itemSize)
      }
      attributes[key]=ctx.store(expanded,'VEC'+itemSize,key==='POSITION',34962)
    }
  }
  const side=n.name.startsWith('Left')?1:-1
  const atlas=sleeveShadows(rows,columns,side,ctx.tag==='claude')
  shadowMap(ctx,n,sampler,atlas,(side>0?'Left':'Right')+' sleeve folds')
  const p=ctx.attr(n,'POSITION')
  for(let j=0;j<rows;j++)for(let k=0;k<columns;k++){
    const i=j*columns+k
    uv[2*i]=7*k/segments
    // Ease into the cap. The seam itself turns almost vertical.
    uv[2*i+1]=.65*(p.getY(i)-.94)*25+.35*10*j/(rows-1)
  }
  return uv
}

// Unique occlusion follows the cut independently of the repeating weave.
// Keep it on the original material so the maps travel with the garment.
function shadowMap(ctx,n,sampler,atlas,name){
  const {glb,store}=ctx,part=ctx.prim(n)
  part.attributes.TEXCOORD_1=store(atlas.uv,'VEC2',false,34962)
  const bytes=grayscale(atlas.width,atlas.height,atlas.pixels)
  const bufferView=glb.accessors[store(bytes,'SCALAR')].bufferView
  const source=glb.images.push({name,mimeType:'image/png',bufferView})-1
  const mat=glb.materials[part.material]
  mat.occlusionTexture={index:glb.textures.push({source,sampler})-1,texCoord:1}
}

function pattern(ctx,n,sampler){
  if(n.name.endsWith('gathered shirt sleeve'))return sleeve(ctx,n,sampler)
  const p=ctx.attr(n,'POSITION'),uv=new Float32Array(p.count*2)
  if(n.name==='Blouse • tucked cotton'||n.name==='Blouse • pleated ivory bib')
    shadowMap(ctx,n,sampler,shirtShadows(p,ctx.tag==='claude'),'Shirt folds')
  const badge=n.name.includes('shield')
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    uv[2*i]=25*(badge?z-.21*x:x+.41*z+.065*y)
    uv[2*i+1]=25*(y-.09*x+.21*z)
  }
  return uv
}

export function weave(ctx){
  const {glb,keep,prim,store}=ctx
  const maps=new Map()
  const sampler=glb.samplers.push({magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497})-1
  for(const n of keep){
    if(n.mesh==null)continue
    const part=prim(n),mat=glb.materials[part.material]
    const finish=mat.extras?.finish
    if(!['Cotton','Silk','Grosgrain','Twill'].includes(finish))continue
    if(!maps.has(finish)){
      const bufferView=glb.accessors[store(tile(finish,ctx.tag==='claude'),'SCALAR')].bufferView
      const source=glb.images.push({name:finish+' weave',mimeType:'image/png',bufferView})-1
      maps.set(finish,glb.textures.push({source,sampler})-1)
    }
    const map={index:maps.get(finish)}
    mat.pbrMetallicRoughness.baseColorTexture=map
    if(part.attributes.TEXCOORD_0!=null){
      // Keep the continuous skirt and bow charts. An integer repeat
      // gives equal phases at the two ends of a pressed panel wrap.
      const scale=finish==='Twill'?[28,9]:[2,4]
      map.extensions={KHR_texture_transform:{scale}}
      if(!glb.extensionsUsed.includes('KHR_texture_transform'))glb.extensionsUsed.push('KHR_texture_transform')
    }else{
      part.attributes.TEXCOORD_0=store(pattern(ctx,n,sampler),'VEC2',false,34962)
    }
  }
}
