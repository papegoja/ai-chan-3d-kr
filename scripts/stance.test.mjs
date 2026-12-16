import assert from 'node:assert/strict'
import test from 'node:test'
import {Quaternion,Vector3} from 'three'
import {model} from '../characters/geminichan/model/mesh.mjs'

for(const name of ['Gemini','Claude']){
  test(name+'-chan 대기 자세에서 체중을 옮겨도 양발이 바닥에 고정됨',()=>{
    const {glb,nodes,data}=model(new URL('../'+name+'-chan.glb',import.meta.url))
    const idle=glb.animations.find(clip=>clip.name==='Idle')
    const offset=name=>new Vector3().fromArray(nodes.find(n=>n.name===name).translation)
    function track(name,path){
      const channel=idle.channels.find(c=>nodes[c.target.node].name===name&&c.target.path===path)
      return data(idle.samplers[channel.sampler].output)
    }
    const centres=track('Hips','translation')
    const shift=centres.filter((_,i)=>i%3===0)
    assert(Math.max(...shift)-Math.min(...shift)>.001,'weight shift')
    for(const side of ['Left','Right']){
      const chain=['Hips',side+'UpperLeg',side+'LowerLeg',side+'Foot']
      const joints=chain.map(offset)
      const rotations=chain.map(name=>track(name,'rotation'))
      const planted=joints.reduce((sum,v)=>sum.add(v),new Vector3())
      // Reconstruct each ankle in world space independently of the IK solver.
      for(let i=0;i<shift.length;i++){
        const ankle=new Vector3().fromArray(centres,3*i)
        const q=new Quaternion().fromArray(rotations[0],4*i)
        for(let j=1;j<chain.length;j++){
          ankle.add(joints[j].clone().applyQuaternion(q))
          q.multiply(new Quaternion().fromArray(rotations[j],4*i))
        }
        assert(ankle.distanceTo(planted)<.0001,side+' foot slip at '+i)
        assert(q.normalize().angleTo(new Quaternion())<.001,side+' foot tilt at '+i)
      }
    }
  })

  test(name+'-chan 옆모습에서 허리선과 골반, 상의의 균형',()=>{
    const {nodes,attr,glb,prim}=model(new URL('../'+name+'-chan.glb',import.meta.url))
    const skirt=nodes.find(n=>n.name.startsWith('Skirt / Pressed'))
    const top=nodes.filter(n=>/^(Blouse • (tucked|pleated)|Vest • twill)/.test(n.name))
    const height=id=>nodes.find(n=>n.name===id).translation[1]
    const hip=height('Hips'),chest=hip+height('Spine')+height('Chest')
    const waist=glb.accessors[prim(skirt).attributes.POSITION].max[1]-.005

    // Intersect triangle edges with a horizontal plane. The two skirts
    // have different row spacing, and the moving trim is a separate mesh.
    function profile(parts,y){
      let front=-Infinity,back=Infinity
      for(const n of parts){
        const p=attr(n,'POSITION'),idx=attr(n,'indices').array
        for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
          const a=idx[i+j],b=idx[i+(j+1)%3]
          const ya=p.getY(a),yb=p.getY(b)
          if((ya>y)===(yb>y))continue
          const z=p.getZ(a)+(y-ya)/(yb-ya)*(p.getZ(b)-p.getZ(a))
          front=Math.max(front,z)
          back=Math.min(back,z)
        }
      }
      assert(front>back,'missing section at '+y)
      return {front,back,centre:(back+front)/2}
    }
    const band=profile([skirt],waist),seat=profile([skirt],hip),upper=profile(top,chest)
    assert(band.centre>seat.centre,'waist falls behind the pelvis')
    assert(seat.back<band.back&&upper.back<band.back,'back contour')
    assert(upper.front>band.front,'front contour')
  })
}
