// Attach the clothing once in the upright pattern, before mesh reduction.
// Dimensions are drawing units. Colours are linear in both exported levels.
import {BufferAttribute} from 'three'
const {abs,exp,hypot,max,min,cos,sin}=Math
const saturate=x=>max(0,min(1,x))
const smooth=x=>(x=saturate(x),x*x*(3-2*x))
// Use identical cutting lines for the coarse material probes and the
// full resolution colour texture. Only the latter gets narrow trim.
function sampler(fine){
  const band=(t,w,aa=fine?.17:.64)=>smooth((w+aa-abs(t))/(2*aa))
  const bell=d=>exp(-d*d)
  const lerp=(a,b,w)=>a+(b-a)*w
  const tint=(a,w)=>[a[0]*w,a[1]*w,a[2]*w]
  const blend=(a,b,w)=>[lerp(a[0],b[0],w),lerp(a[1],b[1],w),lerp(a[2],b[2],w)]
  const graphite=[.035,.031,.041],knit=[.047,.041,.051],black=[.009,.008,.011]
  const piping=[.084,.073,.085],silver=[.56,.56,.61]
  const blue=[.003,.22,1],panel=[.201,.135,.131]
  const arm=[1,.742,.691],leg=[.936,.646,.597],smoke=[.145,.093,.087]
  const overlap=(a,b,r)=>min(a,b)-max(0,r-abs(a-b))**2/(4*r)
  const box=(x,y,w,h,r=.5)=>max(abs(x)-w,abs(y)-h,abs(x)-w+abs(y)-h+r)
  const inside=d=>smooth(.5-d*(fine?3.25:.83))
  function seam(c,d,weight=1){
    if(fine){
      c=blend(c,piping,.52*weight*band(d-.52,.16))
      c=blend(c,black,.75*weight*band(d,.23))
      return tint(c,1-.14*weight*bell(d/.6))
    }
    c=blend(c,piping,.46*weight*band(d-1.2,.64))
    return blend(c,black,.82*weight*band(d,.62))
  }
  function line(x,y,a,b,c,d,r=.72){
    const t=saturate(((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2))
    return band(hypot(x-lerp(a,c,t),y-lerp(b,d,t)),r)
  }
  function badge(c,x,y,r){
    // Three equal-weight strips measured normal to the enamel edges.
    const edge=max((y+1.49*x-r)/1.795,-y-r*.48)
    if(fine){
      const light=.82+.16*bell((y+2)/3)
      c=blend(c,black,band(edge+.8,1.38))
      c=blend(c,tint(blue,light),band(edge+.8,.97))
      return blend(c,[.21,.78,1],.42*band(edge+.035,.14))
    }
    c=blend(c,black,band(edge+1,1.94))
    return blend(c,blue,band(edge+1,1.015))
  }
  function hardware(c,u,v,w,h){
    const d=box(u,v,w,h,.85)
    const shine=.52+.16*cos(.79*u+.38*v)+.19*bell((v-h)/1.3)-.28*bell((v+2)/2.9)
    if(fine){
      c=blend(c,black,band(d,1.34))
      c=blend(c,tint(silver,shine+.21*bell((v-.18*u)/1.16)),band(d,.82))
      c=blend(c,silver,.80*band(d-.60,.15))
      return blend(c,black,.51*band(d+.62,.13))
    }
    c=blend(c,black,band(d,1.68))
    return blend(c,tint(silver,shine),band(d,.78))
  }
  function snap(c,u,v,s=1.1){
    if(fine){
      const d=hypot(u,v)
      c=blend(c,black,band(d,s+.28))
      c=blend(c,tint(silver,.38+.49*smooth(v+.48)),band(d,s*.77))
      return blend(c,[1,1,1],.88*band(hypot(u+.19,v-.17),s*.25))
    }
    c=blend(c,black,band(hypot(u,v),s+1))
    return blend(c,tint(silver,.62+.26*smooth(v+.5)),band(hypot(u,v),s))
  }

  // The exposed halter has a single continuous seam from neck to waistband.
  // Front and rear binding meet underneath the arm on a shared rising arc.
  function halter(x,y,z){
    const middle=5-14*smooth((y-130)/54),front=z>middle
    const rise=190-y,side=abs(z-middle)
    // The collar lip crosses pattern row 194.5. Wrap the last rows
    // inside it and keep the sides of the exposed throat skin-coloured.
    if(y>=196)return graphite
    const strap=3.25*smooth((y-149)/35)
    const outer=(front?12.4+.416*rise+.003*rise**2:13.8+.345*rise+.00345*rise**2)+strap
    // Follow the outer chest towards the armhole. Taper the widening
    // through the side, leaving the central mesh and the back unchanged.
    const panelWidth=bell((y-144)/13.3)*smooth((z-middle+10)/20)
    const underarm=124+13.4*panelWidth+.96*hypot(side,6)-y+.14*max(y-142,0)**2
    // In profile the front binding descends along the pectoral fold,
    // then sweeps under the arm. A width-only cut turns too abruptly
    // when the front of the armhole is almost parallel to the ribs.
    const widthCut=overlap(outer-x+5.8*panelWidth,underarm,5)
    const drop=max(158-y,0)
    const curve=13.15-.015*drop*drop
    const arc=overlap((z-curve)*.83,22.6+.85*(170-y)-x,4.4)
    const cut=lerp(widthCut,arc,smooth((z-middle+1)/6)*smooth((y-126)/10)*smooth((174-y)/13))
    const keyhole=overlap(175-y,overlap(y-86-.57*x-.017*x*x,
      overlap(6.4+.335*rise-2.6*smooth((y-154)/21)+.00335*rise**2-x,34.6-x,7),7),2.5)
    const edge=front?cut:min(cut,max(-keyhole,6-side))
    const cover=max(inside(-edge),smooth((y-194)/2))
    // Broad ambient shadows under the collar and along the spine. Keep
    // them soft so that the moving relief supplies the ridges and highlights.
    const collarBone=176.2+.128*x+.70*bell((x-29)/7)
    const hollow=front
      ? .051*bell((y-collarBone+2.4)/3.2)*bell((x-26)/13)
      : (.082*bell(x/3.8)+.063*bell((x-14-.13*(y-149))/6.5))*bell((y-147)/27)
    const skin=tint(arm,1-hollow-.19*bell((edge+1)/1.75))
    if(!cover){
      if(fine&&front){
        const ridge=y-collarBone
        const shape=bell((x-30)/11)*smooth((y-166)/5)
        return blend(tint(skin,1-.035*bell((ridge+2.1)/1.5)*shape),
          [1,.935,.87],shape*.44*bell(ridge/1.08))
      }
      return skin
    }
    const sidePanel=1-.23*smooth((x-22)/12)
    const ripples=front?
        .12*bell((y-93+.24*x)/3)*bell((x-22)/9)-.15*bell((y-90+.24*x)/2.2)*bell((x-22)/10):
        .2*bell((y-68-.32*x)/3)-.22*bell((y-72-.32*x)/2.6)+.1*bell((y-62+.21*x)/3)
    let c=tint(knit,(.95-.27*bell((y-41)/3)+ripples)*sidePanel)
    if(front){
      // A curved underbust, then lacing between the princess seams. Each
      // short enamel accent follows a segment of the same stitch path.
      const a=y-119+.056*x*(36-x)/2.4
      const dart=14.4+8.4*smooth((y-80)/28)+3.6*smooth((y-110)/47)+8.2*smooth((78-y)/40)
      const centreGather=.2*bell((y-125)/1.8)-.15*bell((y-121)/2)+.12*bell((y-129)/2.3)
      const fold=.19*bell((a-2.8)/1.9)-.21*bell((a+2.3)/1.6)
      const shoulder=.32*bell((y-138)/10)*bell((x-21)/12)
      c=tint(c,1+shoulder-.36*bell((a-4)/7)+fold+centreGather*bell(x/10))
      c=seam(c,a)
      c=seam(c,x-dart)
      c=seam(c,x,.82)
      if(y<115&&x<36){
        // Each diamond extends between two centre studs.
        const node=abs((y-37)%25-12.5)
        const thread=x-dart*node/12.5
        c=seam(c,.55*thread,.77)
        c=snap(c,x,node,.87)
        c=snap(c,x-dart,12.5-node,.74)
        if(fine){
          const flash=max(line(x,y,24,100,15.7,93,.72),line(x,y,15.7,93,15.35,89,.48),
            line(x,y,18.8,62,28.6,43.2,.78),line(x,y,25.6,88,21.6,82,.47))
          const chevron=max(line(x,y,27,82,24,77,.51),line(x,y,24,77,26,74,.51),
            line(x,y,26,74,21,67,.51))
          c=blend(c,black,.64*max(flash,chevron))
          c=blend(c,tint(blue,.91+.11*cos(.8*y)),max(flash,chevron))
          c=snap(c,x-24,y-100,.58)
        }else c=blend(c,blue,max(line(x,y,22,99,14.4,93,.83),line(x,y,29,57,34,40,1.48)))
      }
      c=blend(c,blue,band(x,.74)*band(y-117.5,1.56))
      if(y>141){
        const inset=y-144-.61*x
        const frame=outer-6.4-x-.70*strap
        const opening=min(inset,frame)
        const softMesh=.9-.22*bell(x/3.3)*bell((y-145)/7)
                       -.15*bell((y-178-.26*x)/1.64)+.1*bell((y-176-.26*x)/1.65)
                       -.16*bell((y-187)/3.3)
        let mesh=tint(panel,softMesh)
        if(fine){
          const weave=cos(4.76*x)*cos(4.14*y)
          const throat=bell((y-collarBone)/3.1)
          mesh=tint(mesh,1+.20*weave-.24*max(0,-weave)**2-.13*throat)
        }
        mesh=badge(mesh,x,y-164.5,7.4)
        c=seam(c,opening)
        c=blend(c,mesh,inside(1-opening))
        c=snap(c,x-23.8,y-159,.86)
      }
    }else{
      const edgePanel=15+.44*(87-y)
      c=seam(c,x-edgePanel,.8)
      c=seam(c,x-3.6)
      c=blend(c,black,band(x,3.25))
      if(y>176)c=hardware(c,x,y-183,4.1,3.8)
      if(y>60&&y<87){
        const pull=max(box(x,y-79,1.6,5),-box(x,y-79,.45,3.2))
        c=blend(c,blue,max(inside(pull),inside(box(x,y-67,1.46,3.82))))
        c=blend(c,silver,.48*band(hypot(x,y-82),.8))
      }
      c=blend(c,blue,line(x,y,26,56,31,40,1.27))
      if(y<58){
        const tail=3.6+(58-y)*.35
        c=blend(c,graphite,inside(x-tail))
        c=seam(c,x-tail)
        c=seam(c,y-53,inside(x-tail))
      }
    }
    c=blend(c,graphite,smooth((4-edge)/2))
    if(fine){
      c=blend(c,black,band(edge-.25,.37))
      c=blend(c,piping,.74*band(edge-.94,.17))
      const path=.61*y+.55*x+.43*z
      c=blend(c,piping,.75*band(edge-2,.10)*smooth(.62+1.8*sin(path*3.1)))
    }else c=seam(c,edge-1)
    return blend(skin,c,cover)
  }

  function waist(x,z,left,v){
    const front=z>5
    const web=.82+.055*cos(x*2.7)-.17*bell(v/4)
    let c=tint(graphite,web)
    c=seam(c,abs(v)-6.7)
    if(front){
      c=blend(c,blue,band(x-39,1.28)*band(v,3.75))
      if(left)c=blend(c,blue,band(x-17.9,.72)*band(v,5.2))
      c=hardware(c,x-28,v,3.45,7.1)
      c=blend(c,black,inside(x-15.4))
      c=blend(c,tint(graphite,1.3+.15*cos(.23*v)),inside(x-12.5))
      c=hardware(c,x,v,13.38,7.55)
      c=badge(c,x,v-.05,6.04)
    }else{
      c=seam(c,x-5.3)
      c=seam(c,x-31)
    }
    return c
  }

  function shorts(x,y,z,left){
    const front=z>0
    const dart=34-.21*(y+10),zip=dart+10
    const pleat=y+22-.36*x
    const folds=.21*bell(pleat/2.8)-.28*bell((pleat+3.6)/2.9)
               +.15*bell((pleat-11)/3.2)-.1*bell((pleat-15)/3.1)
    const shade=1+.08*cos(.16*x+.03*y)-.22*bell((y-20)/3)-.16*bell((y+29)/3)
    let c=tint([.038,.032,.039],shade+folds*bell((x-23)/21)*(front?1:.23))
    c=seam(c,x)
    c=seam(c,x-dart,.87)
    if(front){
      // Fly seam returns into the centre. The pocket zipper rides above
      // the folded short cuff and is visible on the turn towards the side.
      if(left&&y>-17)c=seam(c,x-9*smooth((y+17)/7),.77)
      const v=y+4
      const u=x-zip
      c=seam(c,x-dart-5,.7)
      c=blend(c,black,inside(box(u,v,3.65,16)))
      c=blend(c,blue,inside(box(u,v,1.45,14)))
      if(fine)c=blend(c,black,.82*band(u,.46)*band(v,13.6))
      c=blend(c,piping,inside(box(u,v-9,2,5)))
      c=blend(c,blue,inside(box(u,v-9,1.65,4.4)))
      c=blend(c,silver,.8*band(u,.71)*band(v-10,1.81))
      if(fine)c=blend(c,black,inside(box(u,v-8,.76,1.8)))
    }else{
      const v=y-9+.046*x
      c=blend(c,black,inside(box(x-27,v,15,2.84)))
      c=blend(c,graphite,inside(box(x-27,v-.3,14.34,1.9)))
      c=seam(c,v+3.1,inside(abs(x-27)-14))
    }
    return c
  }

  function lower(left,x,y,z){
    // The hem drops farther across the seat. Carry the two webbing
    // bands, their mounting strip and the stocking tops down together.
    const u=x-32,a=abs(u),v=y+(left?100:81)+.077*u
    const density=.79+.31*bell(u/17)-.22*bell((y+177)/16)-.16*bell((y+211)/6)
    let stocking=tint(smoke,density)
    if(y<-124)return stocking
    stocking=blend(stocking,tint(smoke,.63),smooth((v+12)/1.56))
    stocking=seam(stocking,v+11.7,.62)
    stocking=seam(stocking,v+1,.82)
    if(!left){
      stocking=blend(stocking,blue,max(line(a,v,6,-26,13,-15),line(a,v,13,-15,28,-11)))
    }
    const edge=y+46.4-.103*u+8.3*smooth((8-z)/16)
    const dim=1-.17*bell((v-1)/1.8)-.23*bell((edge+1)/2)
    let c=blend(stocking,tint(leg,dim),inside(-v))
    if(left){
      const h=y+93.5-.025*u
      const link=abs(h)-12.5
      const rail=band(u-18,2.67)*smooth((h-13)/1.68)
      c=blend(c,graphite,rail)
      c=blend(c,black,band(link,5.97))
      c=blend(c,tint(graphite,.85+.17*sin(u*.2)),band(link,4.83))
      if(abs(link)<7){
        c=hardware(c,u,link,4.65,5.63)
        c=seam(c,u-11,.8)
      }
      if(h>28)c=blend(c,blue,.84*band(u-18,.84)*band(h-36,2.9))
      // The 3D pouch sits on a plain mounting strip between the bands.
      c=blend(c,graphite,smooth((u-11)/6)*inside(box(z-1,h,13,16,2)))
    }
    let turn=tint(graphite,1.17+.12*cos(u*.24)+.08*sin(.48*edge))
    turn=seam(turn,a-10,.72)
    c=blend(c,turn,inside(-edge))
    c=blend(c,shorts(x,y,z,left),inside(11.7-edge))
    return seam(seam(c,edge-1),edge-11.7)
  }
  return (X,y,z,bare=false)=>{
    const x=abs(X),v=y-32-.00085*x*x
    if(bare)return tint(arm,1-.07*bell((y-92)/8)-.07*smooth((36-y)/17))
    const c=v>9?halter(x,y,z):v>=-9?waist(x,z,X>0,v):y>-22?shorts(x,y,z,X>0):lower(X>0,x,y,z)
    // Catch the thread under grazing light without tinting the mesh panel,
    // skin, blue ink, metal or stockings.
    if(fine&&c[0]>.017&&c[0]<.086&&c[2]<.095&&y>-110){
      const s=5.6*x+2.7*z
      const twill=.027*cos(s+.6*y)*cos(y*4.7)+.021*cos(3.2*y+1.3*z-.6*x)
      return tint(c,1+twill)
    }
    return c
  }
}
const probe=sampler(false)
export const dye=sampler(true)

export function wardrobe(geometry,regions){
  const {position}=geometry.attributes
  const color=new BufferAttribute(new Float32Array(position.count*3),3)
  geometry.setAttribute('color',color)
  // The shoulder bridge follows the wrist vertices in each arm block.
  // Continue the same armhole cut across it, keeping the arm itself bare.
  const armEnds=geometry.userData.wrists.map(r=>r.at(-1))
  for(let i=0;i<position.count;i++){
    const bare=abs(regions[i])===1&&i<=armEnds[regions[i]>0?0:1]
    color.setXYZ(i,...probe(position.getX(i),position.getY(i),position.getZ(i),bare))
  }
}
