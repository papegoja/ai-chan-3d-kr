import {Vector3,Quaternion,Euler} from 'three'
// The ankle pivot is 143 mm above the ground. The stocking follows
// LowerLeg through the cuff, so the upper leather and strap must do so too.
// Work on a fresh in-memory copy of the source GLB's joint and weight bytes.
import assert from 'node:assert/strict'

function ramp(a,b,x){return Math.max(0,Math.min(1,(x-a)/(b-a)))}

// Lift the heel bevel and toe tip just enough to clear the floor through
// roll-over. Above the midsole the adjustment and its slope fade to zero.
function lift(x,y,z,rubber){
  const s=(a,b,t)=>{const u=ramp(a,b,t);return u*u*(3-2*u)}
  const rocker=2.4*s(-58,-81,z)+2.45*s(102,141,z)+4.6*s(149,171,z)
  const bevel=2.55*s(85,160,Math.abs(x)+.07*(z-80))
  // The rubber underlayer supplies the roll pivot to the foot solver.
  // Keep its sagittal profile. The tread blocks need the larger rocker.
  return (rubber?bevel+.15:Math.max(rocker,bevel)+.05)*s(57,12,y)
}

function updateBounds(data,accessor){
  const min=[Infinity,Infinity,Infinity],max=min.map(()=>-Infinity)
  for(let i=0;i<data.length;i++){
    min[i%3]=Math.min(min[i%3],data[i])
    max[i%3]=Math.max(max[i%3],data[i])
  }
  Object.assign(accessor,{min,max})
}

function sole(pos,normal,posAttr,normalAttr,rubber){
  const rise=(x,y,z)=>lift(x,y,z,rubber)
  const h=.01
  for(let i=0;i<pos.length;i+=3){
    const x=pos[i]*1000,y=pos[i+1]*1000,z=pos[i+2]*1000
    if(y<57){
      // Inverse transpose of the vertical displacement Jacobian.
      const dx=(rise(x+h,y,z)-rise(x-h,y,z))/(2*h)
      const dy=(rise(x,y+h,z)-rise(x,y-h,z))/(2*h)
      const dz=(rise(x,y,z+h)-rise(x,y,z-h))/(2*h)
      pos[i+1]+=rise(x,y,z)*.001
      const ny=normal[i+1]/(1+dy),nx=normal[i]-dx*ny,nz=normal[i+2]-dz*ny
      const length=Math.hypot(nx,ny,nz)
      normal[i]=nx/length;normal[i+1]=ny/length;normal[i+2]=nz/length
    }
  }
  updateBounds(pos,posAttr)
  updateBounds(normal,normalAttr)
}

function shinWeight(y){
  // Spread compression through the leather rather than concentrating it
  // between the laces and the front edge of the ankle strap.
  const t=ramp(.090,.196,y)
  return t+.15*t*(1-t)*(2*t-1)
}

export function fitBoots({doc,bin}){
  function read(id,Type,width){
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
    assert.equal(a.componentType,Type===Float32Array?5126:5121)
    const stride=width*Type.BYTES_PER_ELEMENT
    assert.equal(v.byteStride??stride,stride)
    return new Type(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*width)
  }
  const bones=doc.skins[0].joints.map(i=>doc.nodes[i].name)
  const stats={cuff:0,ankle:0,sole:0}
  const bootIds=new Set()
  for(const [id,node] of doc.nodes.entries()){
    const group=node.extras?.sourceGroup
    if(!group?.includes('/boots/'))continue
    bootIds.add(id)
    const side=group.endsWith(' L')?'Left':'Right'
    const [foot,toes,shin]=['Foot','Toes','LowerLeg'].map(k=>bones.indexOf(side+k))
    assert(foot>0&&toes>0&&shin>0)
    const mesh=doc.meshes[node.mesh]
    // Keep both stance controls inactive during gait.
    assert.deepEqual(mesh.extras.targetNames,['StepLeft','StepRight'])
    assert((node.weights??mesh.weights??[]).every(w=>w===0))
    for(const {attributes:a,indices} of mesh.primitives){
      const p=read(a.POSITION,Float32Array,3)
      const j=read(a.JOINTS_0,Uint8Array,4),w=read(a.WEIGHTS_0,Uint8Array,4)
      assert(doc.accessors[a.WEIGHTS_0].normalized)
      for(let i=0,k=0;i<p.length;i+=3,k+=4){
        const y=p[i+1]
        let tip=0,base=0
        for(let t=k;t<k+4;t++){
          if(j[t]===foot)base+=w[t]
          if(j[t]===toes)tip+=w[t]
        }
        assert.equal(tip+base,255)
        // Keep every original toe coefficient and split only the portion
        // assigned to Foot. Unused lanes must stay zero in glTF.
        const leg=Math.round(base*shinWeight(y))
        if(y>=.196){assert.equal(leg,255);stats.cuff++}
        if(y<=.080){assert.equal(leg,0);stats.sole++}
        if(!leg)continue
        if(leg<255)stats.ankle++
        j[k]=shin
        w[k]=leg
        j[k+1]=base>leg?foot:0
        w[k+1]=base-leg
        j[k+2]=tip?toes:0
        w[k+2]=tip
        j[k+3]=w[k+3]=0
      }
      if(doc.accessors[a.POSITION].min[1]<.057)
        sole(p,read(a.NORMAL,Float32Array,3),doc.accessors[a.POSITION],doc.accessors[a.NORMAL],node.name==='Boot / rubber')
      if(doc.accessors[a.POSITION].max[1]<=.090||doc.accessors[a.POSITION].min[1]>=.196)continue
      const ic=doc.accessors[indices],iv=doc.bufferViews[ic.bufferView]
      assert.equal(ic.componentType,5123)
      const ids=new Uint16Array(bin.buffer,bin.byteOffset+(iv.byteOffset||0)+(ic.byteOffset||0),ic.count)
      relax(p,j,w,ids,side,shin,foot)
    }
  }
  assert.equal(bootIds.size,26)
  assert(stats.cuff>0&&stats.ankle>0&&stats.sole>0)
  for(const clip of doc.animations)
    assert(!clip.channels.some(c=>bootIds.has(c.target.node)),'Unexpected boot animation override')
  return stats
}
// Keep skin weights across very thin metal strips consistent. A single byte
// step on a 0.05 mm bevel can otherwise turn a face inside out at toe-off.
function relax(p,j,w,indices,side,shin,foot){
  const sign=side==='Left'?1:-1
  const ankle=new Vector3(sign*.101,.143,-.003)
  // Envelope of the two local ankle pitch extremes and lateral roll.
  const poses=[[-42,-2,5],[-40,0,7],[30,0,4],[29,1,7]].map(([x,y,z])=>{
    const q=new Quaternion().setFromEuler(new Euler(x*Math.PI/180,y*sign*Math.PI/180,z*sign*Math.PI/180,'YXZ'))
    const a0=[],d=[],a=[]
    for(let i=0;i<p.length;i+=3){
      const v=new Vector3().fromArray(p,i).sub(ankle)
      a0.push(v.clone().applyQuaternion(q))
      d.push(v.sub(a0.at(-1)).multiplyScalar(1/255))
      a.push(a0.at(-1).clone())
    }
    return {a0,d,a,mid:q.slerp(new Quaternion(),.5)}
  })
  const v=new Vector3(),u=new Vector3()
  const incident=Array.from({length:p.length/3},()=>[])
  const faces=[]
  for(let i=0;i<indices.length;i+=3){
    const ids=[indices[i],indices[i+1],indices[i+2]]
    if(!ids.some(k=>j[4*k]===shin&&w[4*k]<255))continue
    const [a,b,c]=ids.map(k=>new Vector3().fromArray(p,3*k))
    const n=v.subVectors(b,a).cross(u.subVectors(c,a)).clone()
    if(n.length()<4e-9)continue
    n.multiplyScalar(1/n.lengthSq())
    const f={ids,normals:poses.map(m=>n.clone().applyQuaternion(m.mid))}
    faces.push(f)
    for(const k of ids)incident[k].push(f)
  }
  function set(k,val){
    for(const {a0,d,a} of poses)a[k].copy(a0[k]).addScaledVector(d[k],val)
  }
  const prior=Array.from(incident,(_,k)=>j[k*4]===shin?w[k*4]:0)
  prior.forEach((v,i)=>set(i,v))
  function score(f){
    const {ids:[i,j,k],normals}=f
    let loss=0
    for(let t=0;t<poses.length;t++){
      const {a}=poses[t]
      const area=v.subVectors(a[j],a[i]).cross(u.subVectors(a[k],a[i])).dot(normals[t])
      loss+=Math.max(0,.2-area)**2
    }
    return loss
  }
  for(let pass=0;pass<6;pass++){
    let improved=0
    for(const f of faces){
      if(!score(f))continue
      let best=0,preferred
      for(const i of f.ids){
        const k=4*i
        if(j[k]!==shin||j[k+1]!==foot)continue
        const cost=()=>incident[i].reduce((x,f)=>x+score(f),0)
        const prev=cost()
        for(let offset=-6;offset<=6;offset++){
          const x=prior[i]+offset
          if(x<1||x>=255-w[k+2])continue
          set(i,x)
          const gain=prev-cost()-.0001*(offset**2-(w[k]-prior[i])**2)
          if(gain>best){best=gain;preferred=[i,x]}
        }
        set(i,w[k])
      }
      if(preferred){
        const [i,x]=preferred
        set(i,x); w[4*i+1]+=w[4*i]-x;w[4*i]=x;improved++
      }
    }
    if(!improved)break
  }
}
