import {MathUtils} from 'three'

// Sheet heights are measured from the soles in the rest pose. The head and
// acromion already line up. The short blouse ends at the natural waist,
// above the hip pivot, with the original skirt length below that seam.
const smooth=(lo,hi,x)=>MathUtils.smoothstep(x,lo,hi)
export const waistRise=.138
const wrist=y=>.059*(1-smooth(.899,1.274,y))
const hand=x=>Math.sign(x)*.020
function arm(x,y,z){
  // Leave the sewn edge in the same coordinates as the torso panel.
  const free=1-smooth(1.15,1.205,y)
  return [x+hand(x)*(1-smooth(.905,1.208,y))*free,y+wrist(y)*free,z]
}
function pleats(x,y,z){
  const hem=smooth(0,1,(.943-y)/.30)
  return [x*(.90+.146*hem),y+waistRise-.010*hem,z*(.95+.073*hem)]
}

// The high waist sits slightly forward of the hip. Keep the hem and
// knees fixed, with the skirt hanging closer to vertical over the hip.
const waist=y=>.033*smooth(.904,1.109,y)
const hip=y=>.004*smooth(.776,.941,y)*(1-smooth(.941,1.093,y))

// At full stride the back of the tights meets a higher row of pleats.
// Ease this hidden section forward as a unit, keeping its depth.
function lining(x,y,z){
  const stride=.012*smooth(.865,.980,y)*(1-smooth(1.010,1.100,y))
  return [x,y,z+waist(y)-hip(y)+stride]
}

// The back eases into the shoulder blades before the front turns up
// to the collar. Apply the same curve to the cloth and its fastenings.
function balance(x,y,z,claude){
  if(y<=1.117)return [x,y,z+waist(y)-hip(y)]
  if(y>=1.332)return [x,y,z]
  const back=waist(y)*(1-smooth(1.130,1.292,y))
  const d=(y-1.222)/.046
  const roll=(claude ? .007 : .002)*Math.exp(-d*d)*smooth(1.117,1.163,y)
  const front=(waist(y)+roll)*(1-smooth(1.202,1.332,y))
  const depth=back+(front-back)*smooth(-.038,.055,z)
  // Leave the armhole ring fixed. Carry the front panel across the
  // width of the straps and lapels, then turn it into the underarm.
  const edge=(claude ? .084 : .097)+.011*(1-smooth(1.214,1.253,y))
  const side=smooth(1.117,1.214,y)*smooth(.016,edge,Math.abs(x))
  const facing=smooth(.059,.098,z)
  return [x,y,z+depth*(1-side*(1-.72*facing))]
}

function refit(ctx,n,fn){
  const {attributes:a}=ctx.prim(n)
  const pos=ctx.data(a.POSITION),nor=ctx.data(a.NORMAL)
  const p=new Float32Array(pos.length),normals=new Float32Array(nor.length)
  for(let i=0;i<pos.length;i+=3){
    const x=pos[i],y=pos[i+1],z=pos[i+2]
    const center=fn(x,y,z)
    p.set(center,i)
    // Inverse transpose of a map whose vertical coordinate only depends
    // on height. Keep the original split normals along folded edges.
    const e=.00001
    const [sx,,sz]=fn(x+e,y,z)
    const dx=(sx-center[0])/e,dz=(fn(x,y,z+e)[2]-center[2])/e
    const [u,v,w]=fn(x,y+e,z)
    const nz=nor[i+2]/dz,nx=(nor[i]-nz*(sz-center[2])/e)/dx
    const ny=(nor[i+1]*e-(u-center[0])*nx-(w-center[2])*nz)/(v-center[1])
    const len=Math.hypot(nx,ny,nz)
    normals.set([nx/len,ny/len,nz/len],i)
  }
  a.POSITION=ctx.store(p,'VEC3',true,34962)
  a.NORMAL=ctx.store(normals,'VEC3',false,34962)
}

export function proportions(ctx){
  const {rig,nodes,data}=ctx
  const fitted=(x,y,z)=>balance(x,y,z,ctx.tag==='claude')
  const drape=(x,y,z)=>fitted(...pleats(x,y,z))
  for(const n of ctx.keep){
    if(n.mesh==null)continue
    const {piece,garment}=n.extras
    if(garment==='skirt')refit(ctx,n,drape)
    else if(n.name==='Body')refit(ctx,n,lining)
    else if(['blouse','suspenders','vest','cravat','ribbon'].includes(piece))refit(ctx,n,fitted)
    else if(piece==='sleeve'||n.extras.sourceGroup?.includes('/hands/'))refit(ctx,n,arm)
  }
  // Rebind in model space, then derive each local joint offset from the
  // new parent. Animation rotations and grounded leg lengths stay intact.
  const inv=data(rig.inverseBindMatrices)
  const rest=new Map()
  rig.joints.forEach((id,i)=>{
    const k=16*i+12,name=nodes[id].name
    let p=[-inv[k],-inv[k+1],-inv[k+2]]
    if(name.startsWith('Pleat'))p=drape(...p)
    else if(/LowerArm|Elbow|Hand|Index|Middle|Ring|Little|Thumb/.test(name))p=arm(...p)
    else if(name==='Spine')p[1]=1.18
    else if(name==='Chest')p[1]=1.245
    rest.set(id,p)
    inv.set(p.map(t=>-t),k)
  })
  for(const [id,p] of rest){
    for(const child of nodes[id].children??[]){
      if(rest.has(child))nodes[child].translation=rest.get(child).map((t,i)=>t-p[i])
    }
  }
}
