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
    const dx=(fn(x+e,y,z)[0]-center[0])/e,dz=(fn(x,y,z+e)[2]-center[2])/e
    const [u,v,w]=fn(x,y+e,z)
    const nx=nor[i]/dx,nz=nor[i+2]/dz
    const ny=(nor[i+1]*e-(u-center[0])*nx-(w-center[2])*nz)/(v-center[1])
    const len=Math.hypot(nx,ny,nz)
    normals.set([nx/len,ny/len,nz/len],i)
  }
  a.POSITION=ctx.store(p,'VEC3',true,34962)
  a.NORMAL=ctx.store(normals,'VEC3',false,34962)
}

export function proportions(ctx){
  const {rig,nodes,data}=ctx
  for(const n of ctx.keep){
    if(n.mesh==null)continue
    const {piece,garment}=n.extras
    if(garment==='skirt')refit(ctx,n,pleats)
    else if(piece==='sleeve'||n.extras.sourceGroup?.includes('/hands/'))refit(ctx,n,arm)
  }
  // Rebind in model space, then derive each local joint offset from the
  // new parent. Animation rotations and grounded leg lengths stay intact.
  const inv=data(rig.inverseBindMatrices)
  const rest=new Map()
  rig.joints.forEach((id,i)=>{
    const k=16*i+12,name=nodes[id].name
    let p=[-inv[k],-inv[k+1],-inv[k+2]]
    if(name.startsWith('Pleat'))p=pleats(...p)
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
