// Reshape the painted pupil without moving the limbus, radial highlights
// or catchlights. Both rig levels carry the same opaque RGBA8 PNGs.
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {rgbMap} from '../../geminichan/model/rgb-map.mjs'

function rows(png){
  assert(png.readUInt32BE(16)===1024&&png.readUInt32BE(20)===768&&png.readUInt16BE(24)===0x0806)
  const chunks=[]
  for(let i=8;i+12<=png.length;){
    const n=png.readUInt32BE(i)
    if(png.toString('ascii',i+4,i+8)==='IDAT')chunks.push(png.subarray(i+8,i+8+n))
    i+=12+n
  }
  const pixels=inflateSync(Buffer.concat(chunks))
  assert.equal(pixels.length,4097*768)
  for(let y=0;y<768;y++){
    const r=y*4097
    assert.equal(pixels[r],2) // Up filter in both source atlases.
    if(y)for(let i=r+1;i<r+4097;i++)pixels[i]+=pixels[i-4097]
  }
  return pixels
}

export function iris(png,left){
  const pixels=rows(png),centre=left?500:512.8,axis=left?351.2:354.8
  const smooth=t=>t<0?0:t>1?1:t*t*(3-2*t)
  return rgbMap(1024,768,(x,y)=>{
    const row=y*4097+1,src=row+x*4
    const dy=y+.5-axis,cx=centre+(left?-.032:.032)*(dy+axis-47*8)
    const dx=x+.5-cx
    if(Math.abs(dx)>107||Math.abs(dy)>108)return pixels.subarray(src,src+3)
    // Pull in the broad corners and fade to the existing points.
    const reach=1-smooth((Math.abs(dx)-47)/60)
    const scale=.55*reach*Math.exp(-((Math.abs(dy)/47)**1.43))*smooth((108-Math.abs(dy))/22)
    const u=x+dx*scale
    // Isolate the white reflection group. Sample unlit colour across
    // the pupil axis in this small area, then restore the lights in place.
    const spot=smooth((-dy-8)/13)*smooth((dy+87)/19)*smooth((-dx-6)/16)
    const gleam=spot*Math.max(smooth((pixels[src]-64)/64),smooth((-dx-52)/14))
    const i=Math.floor(u),a=row+i*4,v=2*cx-u-1,j=Math.floor(v),b=row+j*4
    return [0,1,2].map(k=>{
      const paint=pixels[a+k]+(u-i)*(pixels[a+k+4]-pixels[a+k])
      const reflected=pixels[b+k]+(v-j)*(pixels[b+k+4]-pixels[b+k])
      const c=paint+(reflected-paint)*spot
      return c+(pixels[src+k]-c)*gleam
    })
  })
}
