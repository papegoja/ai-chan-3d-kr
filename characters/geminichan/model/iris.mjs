import {MathUtils} from 'three'
import {rgbMap} from './rgb-map.mjs'

const smooth=(a,b,x)=>MathUtils.smoothstep(x,a,b)
const spot=(x,y)=>Math.exp(-x*x-y*y)
const {lerp}=MathUtils

// Use the two inherited atlas windows, so the dark pupil, gold inset,
// lower facets and glints move as a single piece in a gaze change.
export function iris(left){
  const night=[17,25,69],blue=[32,101,187],pool=[138,237,225]
  const edge=[15,31,62],centre=[8,21,41],honey=[255,226,103]
  return rgbMap(1024,768,(i,j)=>{
    const x=((i+.5)/8-(left?65.725:60.525))/38.7
    const y=((j+.5)/8-39.3)/47.1
    // The pupil is centred on the same UV anchor as the gold inlay.
    const u=((i+.5)/8-(left?62.5:64.1))/38.7,v=((j+.5)/8-44)/47.1
    const r=Math.hypot(x,y),angle=Math.atan2(x,y)
    const scallop=Math.cos(11*angle-.17)*.046
    const light=smooth(-.22,.30,y+.03*x)
    const aqua=smooth(.08,.55,y-.21*x*x+scallop)
    const facet=spot((Math.abs(x)-.57)/.115,(y+.22*Math.abs(x)-.36)/.086)
    const gleam=spot((x-.41)/.103,(y-.33)/.11)+.67*spot((x+.37)/.13,(y-.47)/.065)
    const dark=1-smooth(.90,1.04,Math.hypot(u/.164,v/.355))
    const top=1-smooth(.82,1.06,Math.hypot((u+.04)/.104,(v+.228)/.089))
    const gold=1-smooth(.76,1.08,Math.hypot(u/.067,v/.117))
    const pearl=smooth(.74,.97,r)
    return night.map((darkBlue,k)=>{
      let c=lerp(darkBlue,blue[k],light)
      c=lerp(c,pool[k],aqua)
      c=lerp(c,edge[k],pearl)
      c=lerp(c,centre[k],dark)
      c=lerp(c,honey[k],gold)
      return lerp(c,255,Math.min(1,top+.93*facet+.82*gleam))
    })
  })
}
