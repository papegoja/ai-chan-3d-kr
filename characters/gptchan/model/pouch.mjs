// The carrier uses the thigh bindings. The thigh is
// narrowest at full stride. Align the pouch with the slope of the outer
// thigh, then deepen only the padded back where it bears on the bands.
import assert from 'node:assert/strict'

export function fitPouch({doc,bin}){
  function vec3(a){
    const view=doc.bufferViews[a.bufferView]
    assert(a.type==='VEC3'&&a.componentType===5126&&!a.sparse&&(view.byteStride??12)===12)
    return new Float32Array(bin.buffer,bin.byteOffset+(view.byteOffset||0)+(a.byteOffset||0),3*a.count)
  }
  // Metres in the bind pose. Drop the carrier onto the relocated bands
  // with enough backing for the narrowest part of a full stride.
  const rake=.045,yaw=.26,pad=.015,falloff=.0055
  const nodes=doc.nodes.filter(node=>node.extras?.sourceGroup?.endsWith('/Equipment pouch'))
  assert.equal(nodes.length,8)
  const seen=new Set()
  for(const node of nodes)for(const {attributes,targets} of doc.meshes[node.mesh].primitives){
    assert(node.skin===0&&!targets&&!seen.has(attributes.POSITION))
    seen.add(attributes.POSITION)
    const a=doc.accessors[attributes.POSITION],b=doc.accessors[attributes.NORMAL]
    const p=vec3(a),n=vec3(b)
    assert.equal(p.length,n.length)
    for(let i=0;i<p.length;i+=3){
      // Distance normal to the slightly yawed backing, in metres.
      const depth=p[i]-.04*(p[i+2]-.016)
      const t=Math.max(0,Math.min(1,(.1465-depth)/falloff))
      // Through the swing the front lip needs more clearance than
      // the rear. Keep the strips centred under the carrier.
      p[i]+=.006+rake*(p[i+1]-.743)+yaw*(p[i+2]-.016)-pad*t*t*(3-2*t)
      p[i+1]-=.020
      p[i+2]-=.002
      // Inverse transpose of the sheared mount and padded backing.
      const slope=6*pad/falloff*t*(1-t)
      const x=n[i]/(1+slope),y=n[i+1]-rake*x,z=n[i+2]+(.04*slope-yaw)*x
      const len=Math.hypot(x,y,z)
      n[i]=x/len
      n[i+1]=y/len
      n[i+2]=z/len
    }
    for(const [attr,v] of [[a,p],[b,n]]){
      attr.min=[Infinity,Infinity,Infinity]
      attr.max=[-Infinity,-Infinity,-Infinity]
      for(let i=0;i<v.length;i++){
        attr.min[i%3]=Math.min(attr.min[i%3],v[i])
        attr.max[i%3]=Math.max(attr.max[i%3],v[i])
      }
    }
  }
}
