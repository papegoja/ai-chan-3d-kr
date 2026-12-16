import {Matrix4,Quaternion,Euler} from 'three'

// Parent the fall to the upper back so turning the head doesn't swing
// the entire train through an arm. The crown still follows Head.
export function sway(ctx){
  const {rig,nodes,store,data,glb}=ctx
  const chest=nodes.findIndex(n=>n.name==='Chest')
  let parent=chest
  const old=data(rig.inverseBindMatrices),base=rig.joints.length
  const inv=new Float32Array(old.length+48)
  inv.set(old)
  const i=16*rig.joints.indexOf(chest)+12
  let prev=Array.from(old.slice(i,i+3),v=>-v)
  const bones=['HairRoot','HairWave','HairTip'].map((name,j)=>{
    const pivot=[[0,1.42,-.084],[0,1.29,-.14],[0,1.12,-.184]][j]
    const node={name,translation:pivot.map((v,k)=>v-prev[k])}
    const index=nodes.push(node)-1
    ;(nodes[parent].children??=[]).push(index)
    ctx.keep.add(node)
    rig.joints.push(index)
    new Matrix4().makeTranslation(...pivot.map(x=>-x)).toArray(inv,(base+j)*16)
    prev=pivot
    parent=index
    return index
  })
  rig.inverseBindMatrices=store(inv,'MAT4')
  for(const a of glb.animations){
    const {input}=a.samplers[0],times=data(input)
    const speed=a.extras.speed/5,amp=.016+.105*speed
    for(const [j,index] of bones.entries()){
      const keys=new Float32Array(times.length*4)
      times.forEach((time,k)=>{
        const phase=2*Math.PI*time/times.at(-1)-j*.63
        const lift=speed*[.39,.22,.08][j]+amp*Math.sin(2*phase+.6)
        const side=amp*Math.sin(phase-.28)
        new Quaternion().setFromEuler(new Euler(lift,.65*side,side)).toArray(keys,k*4)
      })
      const sampler=a.samplers.push({input,output:store(keys,'VEC4'),interpolation:'LINEAR'})-1
      a.channels.push({target:{node:index,path:'rotation'},sampler})
    }
  }
}
