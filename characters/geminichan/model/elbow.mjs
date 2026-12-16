import {BufferGeometry,MathUtils,Quaternion,Vector3} from 'three'
import {sleeveSegments} from './blouse.mjs'
import {bendSleeve} from './folds.mjs'

// Bake the fold into the five clips so each sleeve also responds in a
// standard glTF player. Measure the angle between the two bones, excluding
// the rotation around the forearm's long axis.
export function animateSleeves(ctx){
  const {glb,nodes,attr,prim,store,data}=ctx
  for(const side of ['Left','Right']){
    const node=nodes.find(n=>n.name===side+' gathered shirt sleeve')
    const mesh=glb.meshes[node.mesh]
    const sign=side==='Left'?1:-1
    const rest=attr(node,'POSITION'),normal=attr(node,'NORMAL')
    const bent=rest.clone()
    bendSleeve(bent,sleeveSegments,sign,ctx.tag==='claude')

    // Compute the normals on the closed panel before splitting its UVs.
    // Only change the rows in the bend, preserving the sewn edge normals.
    const geo=new BufferGeometry()
    geo.setIndex(attr(node,'indices'))
    geo.setAttribute('position',bent)
    geo.computeVertexNormals()
    const dp=new Float32Array(rest.array.length),dn=new Float32Array(dp.length)
    for(let i=0;i<dp.length;i++)dp[i]=bent.array[i]-rest.array[i]
    for(let j=0;j<dp.length;j+=3*sleeveSegments){
      const lo=Math.max(0,j-3*sleeveSegments),hi=j+6*sleeveSegments
      if(dp.subarray(lo,hi).some(v=>v!==0)){
        for(let i=j;i<j+3*sleeveSegments;i++)dn[i]=geo.attributes.normal.array[i]-normal.array[i]
      }
    }
    geo.dispose()
    prim(node).targets=[{POSITION:store(dp,'VEC3',true,34962),NORMAL:store(dn,'VEC3',false,34962)}]
    mesh.extras={...mesh.extras,targetNames:['SleeveFold'+side]}
    mesh.weights=[0]
    const lower=nodes.findIndex(n=>n.name===side+'LowerArm')
    const upperAxis=new Vector3().fromArray(nodes[lower].translation)
    const forearm=new Vector3().fromArray(nodes.find(n=>n.name===side+'Hand').translation)
    const q=new Quaternion(),axis=new Vector3()
    for(const clip of glb.animations){
      const track=clip.channels.find(c=>c.target.node===lower&&c.target.path==='rotation')
      const {input,output}=clip.samplers[track.sampler]
      const rotations=data(output),weights=new Float32Array(rotations.length/4)
      for(let i=0;i<weights.length;i++){
        axis.copy(forearm).applyQuaternion(q.fromArray(rotations,4*i))
        const angle=MathUtils.radToDeg(upperAxis.angleTo(axis))
        weights[i]=MathUtils.smoothstep(angle,23,104)
      }
      const sampler=clip.samplers.push({input,output:store(weights,'SCALAR'),interpolation:'LINEAR'})-1
      clip.channels.push({target:{node:nodes.indexOf(node),path:'weights'},sampler})
    }
  }
}
