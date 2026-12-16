import {lowerInk,outerLid} from '../../geminichan/model/eyelid.mjs'
import {rgbMap} from '../../geminichan/model/rgb-map.mjs'
import {Color, MathUtils} from 'three'

const smooth=(a,b,x)=>MathUtils.smoothstep(x,a,b)
const bell=t=>Math.exp(-t*t)
const mix=(a,b,t)=>a+(b-a)*t

// Preserve the original texture coordinates, including the distinct left
// and right iris windows used by the gaze controller.
function iris(left){
  const dark=[33,24,45],violet=[92,84,146],rose=[171,138,163],honey=[250,211,184]
  const edge=[37,24,46],core=[34,29,58],glow=[251,212,195]
  const light=(x,y)=>Math.exp(-x*x-y*y)
  return rgbMap(1024,768,(i,j)=>{
    const x=((i+.5)/8-(left?65.725:60.525))/40.1
    const y=((j+.5)/8-39.3)/47.1
    const r=Math.sqrt(x*x+y*y),a=Math.atan2(x,y)
    const offset=left?-.046:.046
    const pupil=Math.hypot((x-offset+.028*y)/.241,(y-.146)/.254)
    const fibre=Math.sin(a*41+r*4)+.54*Math.cos(a*65-5*r)+.34*Math.sin(a*99+6*r)
    const fluted=Math.cos(14*a+.53*Math.cos(17*a))
    const rays=(fibre*.65+.52*fluted)*bell((r-.61)/.245)*smooth(-.2,.55,y)
    // A dark vaulted band separates the violet canopy and the open pool.
    const base=y-.246*Math.abs(x)-.126*x*x+.009*fibre
    const arc=bell((r-.719+.044*fluted)/.142)*smooth(.2,.72,y)
    const glint=light((x+.038)/.15,(y+.082)/.13)
    const spot=1-smooth(.87,1.04,Math.hypot((x+.038)/.130,(y+.082)/.092))
    const mote=light((x+.237)/.045,(y+.158)/.024)+light((x-.55)/.046,(y-.336)/.06)
    const fleck=light((x+.37)/.044,(y-.537)/.044)+light((x-.446)/.013,(y-.404)/.027)
    const cove=bell((pupil-1.1)/.084)*smooth(.12,.49,y)
    // Small faceted petals along the amber transition.
    const petals=bell((r-.562+.044*fluted)/.09)*smooth(.04,.48,y)*(.48+.52*fluted)
    const flare=light((x+.74)/.121,(y-.45)/.071)
    const bead=light((x+.742)/.142,(y-.405)/.068)+light((x-.51)/.029,(y-.38)/.042)
    return dark.map((_,k)=>{
      let c=mix(dark[k],violet[k],smooth(-.62,-.11,base))
      c=mix(c,rose[k],smooth(.098,.192,base))
      c=mix(c,honey[k],smooth(.189,.492,base))
      // Darker violet wedges below the pupil, with small facets at their tips.
      const wedge=bell((base-.29)/.235)*smooth(.24,.58,Math.abs(x))
      c=mix(c,rose[k]*.74,wedge*(.48+.45*fluted))
      c=mix(c,glow[k],arc*.30)+rays*6.1
      c-=bell((base-.078)/.081)*[57,49,58][k]
      c=mix(c,core[k]+[34,20,48][k]*smooth(.09,.54,y),1-smooth(.87,1.07,pupil))
      c+=bell((pupil-.54)/.4)*[15,15,32][k]+cove*[48,44,45][k]
      c=mix(c,edge[k],smooth(.755,.913,Math.hypot(x,y*.872)))
      c+=bell((r-.827)/.038)*[29,17,30][k]*smooth(-.2,.58,y)
      // Small, round glint inside a dark ring against the shadow of the lid.
      c=mix(c,core[k]*.63,.91*(1-smooth(.80,1.18,Math.hypot((x+.038)/.231,(y+.082)/.146))))
      c=mix(c,255,glint*.21+spot*(1-glint*.21))
      // Keep a dark vertical rim and break up the arc below the pupil.
      const shard=bell((r-.605+.06*fluted)/.174)*smooth(.32,.59,Math.abs(x))*smooth(0,.28,y)
      c=mix(c,rose[k]*.75,shard*(.4+.23*fluted))
      c+=mote*37+fleck*102
      c+=flare*[66,57,107][k]+bead*205+petals*[48,30,21][k]
      // Small warm facets alternate with a plum band around the lower edge.
      const facet=bell((r-.702+.055*fluted)/.081)*smooth(.22,.43,y)
      c+=facet*(.58+.42*fluted)*[28,21,18][k]
      return c
    })
  })
}

// Keep the inner canthus in place. The iris sits slightly lower beneath
// the upper lid, with a softer step into the outer corner. Apply this to
// the whole socket, so the margins still meet at the closed endpoint.
function eyePitch(x,y){
  const span=smooth(.018,.030,x)*(1-smooth(.062,.074,x))
  const upper=smooth(1.481,1.494,y)*(1-smooth(1.505,1.516,y))
  const turn=smooth(.042,.056,x)*(1-smooth(.058,.066,x))
  const tip=smooth(.057,.065,x)*(1-smooth(1.495,1.500,y))
  return span*(.00086+upper*(.00078+.00046*turn-.00101*tip))
}

// Keep the head and ears in the original bind frame. Apply the same map to
// both endpoints of every morph so the lid, lash and eyeball move together.
function shape(x,y,z,name){
  const brow=name.startsWith('Eyebrow')
  const ax=Math.abs(x),front=smooth(.047,.068,z)
  const orbit=front*smooth(1.455,1.475,y)*(1-smooth(1.506,1.535,y))
  const wing=smooth(.042,.063,ax),lid=1-smooth(.046,.064,ax)
  const mouth=front*bell((y-1.438)/.010)*(1-smooth(.012,.030,ax))
  // The lower eye sockets stop at the nasal bridge. Preserve the
  // donor's rounded tip and the slope down to the lip seam.
  const centre=front*(1-smooth(.004,.017,ax))*smooth(1.442,1.455,y)*(1-smooth(1.47,1.495,y))
  const cheek=front*bell((y-1.442)/.024)
  // Remap the complete eye patch. The iris broadens through the
  // middle while both canthi stay near the original socket boundary.
  const spacing=.002+.0019*Math.tanh((ax-.038)/.008)
    +.00175*(1-smooth(.014,.031,ax))-.00385*smooth(.047,.069,ax)
  const shift=orbit*spacing*smooth(.004,.016,ax)*(1-smooth(.068,.081,ax))
  const lower=smooth(.012,.039,z)*smooth(.008,.023,ax)*bell((y-1.429)/.016)
  const chin=.181*bell((y-1.412)/.0068)*smooth(.003,.015,ax)*smooth(.013,.044,z)
  // Hold the cheek a little longer beside the mouth before turning
  // towards the chin. Leave the lip seam and nose profile independent.
  const turn=.00254*bell((y-1.437)/.0105)*smooth(.024,.042,ax)*smooth(.012,.038,z)
  const bridge=.00134*bell((y-1.461)/.011)*bell(ax/.012)*front
  const stretch=1+.014*cheek-(.052-.022*bell((y-1.43)/.006))*lower-chin+.322*mouth
  // Start the turn above the mouth, tapering the sidewall only. Leave
  // the forward cheek and the plane under the lower lip unchanged.
  const wall=.00193*bell((y-1.442)/.011)
    *smooth(.025,.042,ax)*smooth(.008,.029,z)*(1-smooth(.044,.061,z))
  // Blend the outermost points into a rounded section across the
  // corner. The falloff in depth keeps the oblique cheek intact.
  const hJaw=(y-1.445)*1000
  const jawArc=(52.77+.55*hJaw-.018*hJaw*hJaw)*.001
  const side=smooth(.031,.035,z)*(1-smooth(.041,.046,z))
    *smooth(1.432,1.438,y)*(1-smooth(1.447,1.452,y))
  const gap=jawArc-ax*stretch-turn+wall
  const fair=.88*side*(1-smooth(.00045,.0015,gap))*gap
  // Lift the inner end of the brow, then let it settle into a shallow arch.
  const raise=brow ? .00035-.0021*smooth(.044,.065,ax)+.00119*(1-smooth(.016,.046,ax))
    +.0011*bell((ax-.034)/.012)+.0017*smooth(.047,.059,ax) : 0
  const [dx,dy]=outerLid(x,y,z,.00176)
  // Give the lid a continuous arc, with the high point just beyond
  // the pupil. Ease the inner third into the bridge of the nose.
  const inner=bell((ax-.024)/.010)
  const arch=bell((ax-.036)/.012)
  const top=orbit*smooth(1.489,1.497,y)*(1-smooth(1.505,1.511,y))
  const height=smooth(1.490,1.498,y)*(1-smooth(1.504,1.512,y))
  const crown=smooth(.026,.040,ax)*(1-smooth(.050,.070,ax))
  const sweep=smooth(.046,.058,ax)*(1-smooth(.058,.069,ax))
  const contour=orbit*height*(.00092*crown+.00042*sweep)
    +top*(.00165*arch+.00070*inner-.00025*wing-.00046*bell((ax-.049)/.007))
  // A small, tapered inner corner with the iris anchored in the socket.
  // Fit the complete opening in bind space, including its closing morphs.
  const socket=orbit*smooth(.009,.018,ax)*(1-smooth(.067,.080,ax))
  const tear=1-smooth(.018,.030,ax)
  const centreIris=smooth(.020,.028,ax)*(1-smooth(.049,.061,ax))
  const inset=socket*(.00198*tear+.0011*smooth(.054,.071,ax)-.00066*centreIris)
  // A fuller iris along the bottom arc. Carry the adjacent white and
  // lower lid with it, and taper to zero at the two corners of the eye.
  const bowl=socket*smooth(.020,.031,ax)*(1-smooth(.045,.056,ax))
    *Math.tanh((ax-.038)/.005)*(.00070+.00048*(1-smooth(1.484,1.494,y)))
  const rise=socket*(.00087+.00102*tear+(.00136*inner+.00062*wing)*(1-smooth(1.481,1.493,y)))
  const waterline=orbit*(1-smooth(1.482,1.490,y))
    *(.00015*bell((ax-.028)/.009)-.00016*bell((ax-.045)/.007))
  // Pull the lower edge of the return down from the wing, meeting
  // the rim at a fine point. Let these accents close with the lid.
  let ink=0,fan=0
  if(name.startsWith('Liner • arch')){
    const rim=smooth(1.496,1.503,y)
    ink=-.00132*rim*(1-smooth(.042,.053,ax))-.00055*inner*smooth(1.492,1.498,y)
      +.00195*wing*smooth(1.496,1.502,y)
    // Turn the last third into a fuller corner with a fine tip.
    ink+=rim*(.00086*bell((ax-.061)/.007)-.00048*bell((ax-.035)/.010))
      +.00103*smooth(.060,.071,ax)*smooth(1.489,1.496,y)
  }
  else if(name.startsWith('Liner • inner')){
    const split=1-smooth(.019,.025,ax)
    fan=-.00141*split*smooth(1.490,1.496,y)
    ink=(-.00112-.00023*split)*smooth(1.490,1.496,y)
  }
  else if(name.startsWith('Liner • return')){
    const open=smooth(1.483,1.487,y)
    fan=open*(.0024*smooth(.0565,.062,ax)+.00029*(1-smooth(.057,.060,ax)))
    ink=open*(.00124*smooth(1.49,1.496,y)-.00153*(1-smooth(1.485,1.492,y)))
  }
  else if(name.startsWith('Lashes • central')){
    const flick=smooth(.043,.051,ax)*smooth(1.495,1.502,y)
    ink=.00225*flick
    fan=-.00031*flick
  }
  else if(name.startsWith('Lashes • high'))
    ink=.00194*smooth(.048,.062,ax)*smooth(1.494,1.502,y)
  else if(name.startsWith('Lashes • sweep'))
    ink=-.00097*smooth(.059,.071,ax)*smooth(1.490,1.498,y)
  else if(name.startsWith('Crease')){
    const root=bell((ax-.020)/.010)
    ink=-(.00356*root+.00147*arch)*smooth(1.499,1.504,y)
    fan=-.00094*root
  }
  const taper=.00115*orbit*(1-smooth(1.482,1.491,y))*bell((ax-.025)/.007)
  const sockets=orbit*(.229*lid*(y-1.49)+.0006*wing-.00505)
  const px=dx-.00048*socket*centreIris+x*stretch+Math.sign(x)*(shift+fan+taper+inset+bowl+turn-wall+fair)
  const py=y+rise+dy+contour+waterline+ink-orbit*eyePitch(ax,y)+mix(sockets,-.00165,centre)+raise-bridge
      +mouth*(.00337*smooth(.0002,.013,ax)-.0015)
  const pz=z-.00036*centre+.00025*mouth+(brow?.00142:0)
  // Follow the lowest edge in the fitted face, in millimetres. A small
  // radius rounds the tip. Fade out before the underside of the jaw.
  const radius=Math.abs(px)*1000
  const run=Math.hypot(radius,1.65)-1.65
  const edge=1406.585+.55*run+.001*radius*radius
  const offset=edge-py*1000
  // Round the edge in depth as well so a small downward look does
  // not expose a second ridge immediately behind the front contour.
  const depth=pz*1000-76+.75*run
  const rounded=offset+.60*Math.tanh(.017*depth*depth/.60)
  const lift=.00090*rounded*smooth(-2,-.48,offset)*smooth(.042,.061,pz)*(1-smooth(25,34,radius))
  return [px,py+lift,pz]
}

function refit(ctx,n){
  const {attributes:a,targets=[]}=ctx.prim(n)
  const base=ctx.data(a.POSITION),next=new Float32Array(base.length)
  // Blink and the corresponding one-eye wink use the same accessor.
  // Fit and store their shared endpoint only once.
  const ids=[...new Set(targets.map(t=>t.POSITION))]
  const fields=ids.map(id=>ctx.data(id).slice())
  for(let i=0;i<base.length;i+=3){
    const x=base[i],y=base[i+1],z=base[i+2]
    const to=shape(x,y,z,n.name)
    next.set(to,i)
    for(const d of fields){
      const moved=shape(x+d[i],y+d[i+1],z+d[i+2],n.name)
      for(let k=0;k<3;k++)d[i+k]=moved[k]-to[k]
    }
  }
  a._PORTRAIT=a.POSITION
  a.POSITION=ctx.store(next,'VEC3',true,34962)
  const outputs=fields.map(field=>ctx.store(field,'VEC3',true,34962))
  for(const target of targets)target.POSITION=outputs[ids.indexOf(target.POSITION)]
}

function tint(ctx,n){
  const p=ctx.prim(n),m=ctx.glb.materials[p.material]
  const name=n.name
  if(name.startsWith('Iris')){
    const map=m.pbrMetallicRoughness.baseColorTexture
    const image=ctx.glb.images[ctx.glb.textures[map.index].source]
    const png=iris(name.endsWith('.L'))
    image.bufferView=ctx.glb.accessors[ctx.store(png,'SCALAR')].bufferView
    image.mimeType='image/png'
    m.name='Viola and amber • '+name.slice(-1)
    return
  }
  const brow=name.startsWith('Eyebrow')
  const liner=/^(Lashes|Liner)/.test(name)&&!name.includes('lower')
  const lower=name.startsWith('Liner • lower')
  const nose=name.startsWith('Nose')
  const lip=name.startsWith('Smile • commissure')
  const lid=/^(Lid • vermilion|Crease)/.test(name)
  const skin=name==='Head shell'
  if(!brow&&!liner&&!lower&&!lip&&!lid&&!skin&&!nose)return
  if(brow)m.name='Warm chestnut'
  const color=ctx.attr(n,'COLOR_0'),point=ctx.attr(n,'POSITION')
  const c=new Color(),shadow=new Color(0xfbb092),rim=new Color(0xffe4de)
  for(let i=0;i<color.count;i++){
    c.fromBufferAttribute(color,i)
    if(brow)c.setRGB(.336,.218,.180).multiplyScalar(.7+3.1*color.getX(i))
    if(liner){
      const value=Math.sqrt(c.b)
      c.setRGB(.004+.100*value,.002+.043*value,.005+.048*value)
      // A narrow warm reflection between the two dark edges of the ink.
      if(name.startsWith('Liner • arch')){
        const x=Math.abs(point.getX(i))-.040
        const line=point.getY(i)-1.50148+9.4*x*x
        const lustre=bell(x/.010)*bell(line/.00130)*(.77+.23*Math.cos(1050*x))
        c.r+=.238*lustre
        c.g+=.154*lustre
        c.b+=.143*lustre
      }
    }
    if(lip)c.lerp(shadow,.09)
    if(lower)c.lerp(rim,.30+.55*(1-smooth(.027,.034,Math.abs(point.getX(i)))))
    if(name.startsWith('Lashes • lower'))c.lerp(rim,.30)
    if(nose)c.lerp(shadow,.86)
    if(lid)c.lerp(shadow,name.startsWith('Crease')?.04:.21)
    if(name.startsWith('Crease')){
      const fade=smooth(.026,.052,Math.abs(point.getX(i)))
      c.multiplyScalar(.45).lerp(shadow,.40).lerp(rim,.66*fade)
    }
    if(skin){
      const x=Math.abs(point.getX(i)),y=point.getY(i),z=point.getZ(i)
      const blush=bell((x-.047)/.023)*bell((y-1.468)/.014)*smooth(.03,.065,z)
      const fold=bell((x-.026)/.014)*bell((y-1.512+.19*(x-.026))/.005)*smooth(.052,.070,z)
      c.lerp(shadow,.34*blush+.41*fold)
    }
    color.setXYZ(i,Math.min(1,c.r),Math.min(1,c.g),Math.min(1,c.b))
  }
  p.attributes.COLOR_0=ctx.store(color.array,'VEC3',false,34962)
}

export function portrait(ctx){
  ctx.scene.extras.portraitBind=true
  for(const n of ctx.nodes.filter(n=>n.extras?.sourceGroup?.split('/')[1]==='face')){
    ctx.keep.add(n)
    n.extras.sourceGroup=n.extras.sourceGroup.replace('지피쨩','클로드쨩')
    lowerInk(ctx,n)
    tint(ctx,n)
    refit(ctx,n)
  }
}

// Fit the head about the crown, letting the long locks return to the
// original shoulder and back drape. Keep _PORTRAIT in drawing space.
export function crownFit(ctx){
  const top=1.654,scale=1.045
  ctx.scene.extras.crownFit={top,scale}
  for(const n of ctx.keep){
    if(n.mesh==null)continue
    const face=n.extras?.sourceGroup?.includes('/face/')
    if(!face&&!/^(Hair|Pins|Ribbon|Flower) • /.test(n.name)&&n.extras?.accessory!=='glasses')continue
    const {attributes:a,targets=[]}=ctx.prim(n)
    const p=ctx.data(a.POSITION),normal=ctx.data(a.NORMAL)
    for(let i=0;i<p.length;i+=3){
      const y=p[i+1],u=MathUtils.clamp((y-1.29)/.115,0,1)
      const s=1+(scale-1)*u*u*(3-2*u)
      if(s===1)continue
      if(u<1){
        const derivative=(scale-1)*6*u*(1-u)/.115
        const nx=normal[i],nz=normal[i+2]
        const ny=(s*normal[i+1]-derivative*(p[i]*nx+p[i+2]*nz))/(s+derivative*(y-top))
        const len=Math.hypot(nx,ny,nz)
        normal.set([nx/len,ny/len,nz/len],i)
      }
      p[i]*=s
      p[i+1]=top+s*(y-top)
      p[i+2]*=s
    }
    a.POSITION=ctx.store(p,'VEC3',true,34962)
    a.NORMAL=ctx.store(normal,'VEC3',false,34962)
    const changed=new Map()
    for(const target of targets){
      const id=target.POSITION
      if(!changed.has(id)){
        const d=ctx.data(id).map(v=>v*scale)
        changed.set(id,ctx.store(d,'VEC3',true,34962))
      }
      target.POSITION=changed.get(id)
    }
  }
}
