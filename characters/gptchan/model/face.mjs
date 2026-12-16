// Shape the lower face in drawing space.
// First fit the cheek and jaw, then raise the facial planes together.
import assert from 'node:assert/strict'
import {eyeShift} from '../viewer/eye-shape.js'

export const eyeLiftMm=6.5
// Offsets accumulate upward from the chin. Use one continuous field for
// the shell, the eyes and their ink so even the closed lids stay registered.
const bands=[[1408,1440,1.7],[1440,1476,2.6],[1471,1499,eyeLiftMm-4.3]]
function height(y){
  let h=y
  for(const [a,b,d] of bands)h+=d*smooth(a,b,y)
  return h
}
const bell=(x,r)=>Math.exp(-x*x/(r*r))
function smooth(a,b,x){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return u*u*(3-2*u)
}
function offset(x,h,z){
  const a=Math.abs(x)
  const mask=smooth(13.5-4.3*smooth(43,51.5,a),14.8,h)*smooth(71,67,h)*smooth(39,53,z)*smooth(61,52,a)
  // Carry the cheek out from just beneath the lower lid and through
  // the turn past the outside of the mouth.
  const cheek=bell(a-48,6)*bell(h-18,6.3)
  const mound=bell(a-31,16)*bell(h-43,16)
  const flank=smooth(12,22,a)*smooth(66,54,h)
  const roll=flank*(.192*cheek+.37*mound)
  // Soften the two small flats where the chin meets the jaw in
  // three-quarter view. Keep the underside free of a second point.
  const jaw=bell(a-20,13)*bell(h-54,9)
  const bevel=bell(a-14,10)*bell(h-61.5,5)
  const wing=smooth(3,14,a)*smooth(37,45,h)*(1-smooth(17,12,a)*smooth(53,47,h))*(.70*jaw+.49*bevel)
  const chin=smooth(48,53,h)*bell(h-57,9)*bell(a,12)*smooth(54,65,z)
  const bed=bell(h-67.8,3.6)*bell(z-51.3,5.6)*bell(a-7,5)*smooth(0,4,a)
  const dx=.59*bed+.72*roll+.60*wing
  const dz=.026*bell(a-35,8)*bell(h-14,4)+.67*roll+.83*wing+.62*chin
  return [Math.sign(x)*mask*dx,mask*dz]
}

// A broad turn below the cheek. The chin tip, ear and lip opening are anchors.
function lowerJaw(x,y,z){
  return Math.sign(x)*smooth(11,32,Math.abs(x))*smooth(10,45,z)*bell(y-1429.5,12.5)*smooth(1464,1454,y)
}

export function fitFace({doc,bin},{jawMm=1.8}={}){
  const scene=doc.scenes[doc.scene??0]
  const scale=scene.extras.drawingUnitsToMeters
  assert(scale>0)
  const head=doc.nodes.find(n=>n.name==='Head shell')
  const {POSITION,NORMAL}=doc.meshes[head.mesh].primitives[0].attributes
  function read(id){
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
    assert(a.type==='VEC3'&&a.componentType===5126&&(!v.byteStride||v.byteStride===12)&&!a.sparse)
    return new Float32Array(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*3)
  }
  const p=read(POSITION),n=read(NORMAL)
  const step=.01
  function partial(a,b){return [(a[0]-b[0])/(2*step),(a[1]-b[1])/(2*step)]}
  let count=0,peak=0
  for(let i=0;i<p.length;i+=3){
    const x=p[i]/scale,h=1327-p[i+1]/scale,z=p[i+2]/scale-9
    if(h<=9.2||h>=71||Math.abs(x)>=61||z<=39)continue
    const [u,v]=offset(x,h,z)
    if(u===0&&v===0)continue
    p[i]+=scale*u
    p[i+2]+=scale*v
    count++
    peak=Math.max(peak,Math.hypot(u,v))
    // Inverse transpose of the local deformation Jacobian transports
    // the original smoothed normals, including across split vertices.
    const [ux,vx]=partial(offset(x+step,h,z),offset(x-step,h,z))
    const [uy,vy]=partial(offset(x,h-step,z),offset(x,h+step,z))
    const [uz,vz]=partial(offset(x,h,z+step),offset(x,h,z-step))
    const det=(1+ux)*(1+vz)-uz*vx
    assert(det>0)
    const nx=((1+vz)*n[i]-vx*n[i+2])/det
    const nz=((1+ux)*n[i+2]-uz*n[i])/det
    const ny=n[i+1]-uy*nx-vy*nz
    const length=Math.hypot(nx,ny,nz)
    n[i]=nx/length
    n[i+1]=ny/length
    n[i+2]=nz/length
  }
  function bounds(id,data){
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
    for(let i=0;i<data.length;i++){
      min[i%3]=Math.min(min[i%3],data[i])
      max[i%3]=Math.max(max[i%3],data[i])
    }
    Object.assign(doc.accessors[id],{min,max})
  }
  scene.extras.faceLiftMm=bands
  for(const node of doc.nodes){
    if(node.mesh==null||node.extras?.sourceGroup?.split('/')[1]!=='face')continue
    for(const part of doc.meshes[node.mesh].primitives){
      const {POSITION,NORMAL}=part.attributes
      const base=read(POSITION),normal=read(NORMAL)
      // The same spatial field acts on the shell, eye whites, ink and
      // clipped irises. Only the shell enters the jaw region.
      const lash=/^Lashes • (central|high|sweep)\./.test(node.name)
      function project(x,y,z){
        // Taper the upturned tips of the three lash fans. Their root and
        // the fully closed lashes remain on the underlying ink.
        if(lash&&y>1495)y-=.43*(y-1495)
        return [x+jawMm*lowerJaw(x,y,z),height(y+eyeShift(x,y,z,smooth))]
      }
      doc.materials[part.material].extras.fittedFace=true
      const colour=part.attributes.COLOR_0!=null?read(part.attributes.COLOR_0):null
      const targets=(part.targets??[]).map(t=>read(t.POSITION))
      for(let i=0;i<base.length;i+=3){
        const x=base[i]*1000,y=base[i+1]*1000,z=base[i+2]*1000
        const [rx,ry]=project(x,y,z)
        // Re-fit endpoints rather than scaling the animated deltas.
        for(const target of targets){
          const u=target[i],v=target[i+1],w=target[i+2]
          if(u===0&&v===0&&w===0)continue
          const [tx,ty]=project(x+u*1000,y+v*1000,z+w*1000)
          target[i]=(tx-rx)*.001
          target[i+1]=(ty-ry)*.001
        }
        if(colour){
          // Lift the powder under the fringe while retaining the warm
          // contact line. Use the same vertex pigments in GLB and Blender.
          let tint=0
          if(node===head)tint=.38*smooth(38,64,z)*smooth(12,25,Math.abs(x))*bell(y-1499,14)
          else if(node.name.startsWith('Lid • vermilion'))tint=.53
          else if(node.name.startsWith('Crease.'))tint=.49
          if(node.name.startsWith('Liner • arch')||node.name.startsWith('Lashes •')){
            colour[i+1]*=.76
            colour[i+2]*=.43
          }
          if(tint){
            colour[i]+=(1-colour[i])*tint
            colour[i+1]+=(.769-colour[i+1])*tint
            colour[i+2]+=(.707-colour[i+2])*tint
          }
        }
        base[i]=rx*.001
        base[i+1]=ry*.001
        // Transport the artist normals through the full deformation.
        const [xx,yx]=partial(project(x+step,y,z),project(x-step,y,z))
        const [xy,yy]=partial(project(x,y+step,z),project(x,y-step,z))
        const [xz,yz]=partial(project(x,y,z+step),project(x,y,z-step))
        const det=xx*yy-yx*xy
        assert(det>0)
        const nx=(yy*normal[i]-yx*normal[i+1])/det
        const ny=(xx*normal[i+1]-xy*normal[i])/det
        const nz=normal[i+2]-xz*nx-yz*ny
        const length=Math.hypot(nx,ny,nz)
        normal[i]=nx/length
        normal[i+1]=ny/length
        normal[i+2]=nz/length
      }
      if(colour)bounds(part.attributes.COLOR_0,colour)
      part.targets?.forEach((t,j)=>bounds(t.POSITION,targets[j]))
      bounds(POSITION,base)
      bounds(NORMAL,normal)
    }
  }
  return {count,peakMm:peak*scale*1000}
}
