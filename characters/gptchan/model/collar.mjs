// The side profile already fits the sheet. Widen the graphite collar and
// its raised lettering together in bind space, preserving depth and height.
import assert from 'node:assert/strict'

export const collarPrint=n=>n.name==='Halter • azure transfer'&&n.extras.sourceGroup.endsWith('/Halter • graphite')
export const onCollar=y=>y>1.355

export function fitCollar({doc,bin}){
  const width=1.13
  function vec3(a){
    const v=doc.bufferViews[a.bufferView]
    assert(a.type==='VEC3'&&a.componentType===5126&&!a.sparse&&(v.byteStride??12)===12)
    return new Float32Array(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*3)
  }
  function bounds(a,values){
    const min=[Infinity,Infinity,Infinity],max=min.map(()=>-Infinity)
    for(let i=0;i<values.length;i++){
      const j=i%3
      min[j]=Math.min(min[j],values[i])
      max[j]=Math.max(max[j],values[i])
    }
    Object.assign(a,{min,max})
  }
  for(const node of [doc.nodes.find(n=>n.name==='High collar'),doc.nodes.find(collarPrint)]){
    assert(node)
    const [p]=doc.meshes[node.mesh].primitives
    const pos=doc.accessors[p.attributes.POSITION],norm=doc.accessors[p.attributes.NORMAL]
    const v=vec3(pos),n=vec3(norm)
    let count=0
    for(let i=0;i<v.length;i+=3){
      // The print also contains the lower halter pattern, which is discarded.
      if(!onCollar(v[i+1]))continue
      v[i]*=width
      const x=n[i]/width,y=n[i+1],z=n[i+2],len=Math.hypot(x,y,z)
      assert(len>0)
      n[i]=x/len;n[i+1]=y/len;n[i+2]=z/len
      count++
    }
    assert(count>0&&(node.name!=='High collar'||count===pos.count))
    bounds(pos,v)
    bounds(norm,n)
  }
}
