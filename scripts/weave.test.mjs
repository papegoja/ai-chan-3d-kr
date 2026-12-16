import assert from 'node:assert/strict'
import test from 'node:test'
import {Quaternion,Vector3} from 'three'
import {model} from '../characters/geminichan/model/mesh.mjs'
import {sleeveSegments} from '../characters/geminichan/model/blouse.mjs'

function checkBend({glb,nodes,data},node,side,slot,count){
  const sleeve=nodes.indexOf(node),elbow=nodes.findIndex(n=>n.name===side+'LowerArm')
  const upper=new Vector3().fromArray(nodes[elbow].translation)
  const lower=new Vector3().fromArray(nodes.find(n=>n.name===side+'Hand').translation)
  const peaks=new Map()
  for(const clip of glb.animations){
    const label=side+' '+clip.name
    function track(id,path){
      const channels=clip.channels.filter(c=>c.target.node===id&&c.target.path===path)
      assert.equal(channels.length,1,label+' '+path)
      return clip.samplers[channels[0].sampler]
    }
    const rotation=track(elbow,'rotation'),bend=track(sleeve,'weights')
    const times=data(rotation.input),q=data(rotation.output),values=data(bend.output)
    assert.deepEqual(data(bend.input),times,label+' times')
    assert.equal(q.length,times.length*4,label)
    assert.equal(values.length,times.length*count,label)
    const weights=values.filter((_,i)=>i%count===slot)
    assert(weights.every(x=>x>=0&&x<=1),label)
    peaks.set(clip.name,Math.max(...weights))
    // Both sides share timestamps. A swapped weight track would still
    // match the clock, but would open the fold at the deepest elbow bend.
    if(clip.name==='Run'||clip.name==='Sprint'){
      const angles=Array.from(times,(_,i)=>
        upper.angleTo(lower.clone().applyQuaternion(new Quaternion().fromArray(q,4*i))))
      const bent=angles.indexOf(Math.max(...angles)),open=angles.indexOf(Math.min(...angles))
      assert(weights[bent]>weights[open],label+' elbow response')
    }
  }
  for(const clip of ['Run','Sprint'])assert(peaks.get(clip)>peaks.get('Idle'),side+' '+clip)
}

function checkSleeve(ctx,node,uv,side){
  const {attr,glb,prim,data}=ctx
  const folds=attr(node,'TEXCOORD_1')
  assert.equal(folds.count,uv.count)
  assert(folds.array.every(x=>x>=0&&x<=1))
  assert.equal(folds.getY(0),0)
  assert.equal(folds.getY(folds.count-1),1)
  const stride=sleeveSegments+1
  assert.equal(uv.count%stride,0)
  const posed=['POSITION','NORMAL','JOINTS_0','WEIGHTS_0'].map(key=>attr(node,key))
  const mesh=glb.meshes[node.mesh],targets=prim(node).targets
  const name='SleeveFold'+side,slot=mesh.extras?.targetNames?.indexOf(name)
  assert(slot>=0&&targets?.[slot],name)
  assert.equal((node.weights??mesh.weights)?.[slot]??0,0,name)
  for(const key of ['POSITION','NORMAL']){
    const index=targets[slot][key],label=name+' '+key
    assert.equal(glb.accessors[index]?.type,'VEC3',label)
    const array=data(index)
    assert.equal(array.length,3*uv.count,label)
    assert(array.every(Number.isFinite)&&array.some(v=>v!==0),label)
    assert(array.subarray(0,3*stride).every(v=>v===0),label+' first row')
    assert(array.subarray(-3*stride).every(v=>v===0),label+' last row')
    posed.push({array,itemSize:3})
  }
  checkBend(ctx,node,side,slot,targets.length)
  for(let start=0;start<uv.count;start+=stride){
    const end=start+sleeveSegments
    for(const {array,itemSize:k} of posed){
      assert.deepEqual(array.subarray(start*k,(start+1)*k),array.subarray(end*k,(end+1)*k))
    }
    assert.equal(folds.getX(start),0)
    assert.equal(folds.getX(end),1)
    assert.equal(folds.getY(start),folds.getY(end))
    const repeats=uv.getX(end)-uv.getX(start)
    assert(repeats>0&&Number.isInteger(repeats))
    assert.equal(uv.getY(start),uv.getY(end))
  }
  // A face closing the original cylinder must use the new seam column.
  const idx=attr(node,'indices').array
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i]%stride,b=idx[i+1]%stride,c=idx[i+2]%stride
    assert.equal(Math.max(a,b,c)-Math.min(a,b,c),1)
  }
}

for(const name of ['Claude','Gemini']){
  test(name+'-chan 직물별 텍스처, 주름 음영과 소매 변형',()=>{
    const ctx=model(new URL('../'+name+'-chan.glb',import.meta.url))
    const {glb,nodes,prim,attr}=ctx
    const finishes=['Cotton','Twill','Silk']
    if(name==='Gemini')finishes.push('Grosgrain')
    const maps=new Map()
    const shadows=new Map([
      [name==='Gemini'?'Blouse • tucked cotton':'Blouse • pleated ivory bib',[1,'Shirt folds']],
      ['Skirt / Pressed twill and bound hem',[0,'Pressed folds']],
      ['Left gathered shirt sleeve',[1,'Left sleeve folds']],
      ['Right gathered shirt sleeve',[1,'Right sleeve folds']]
    ])
    for(const node of nodes){
      if(node.mesh==null)continue
      const material=glb.materials[prim(node).material]
      const kind=material.extras?.finish
      const shadow=material.occlusionTexture
      if(shadows.has(node.name)){
        const [uv,image]=shadows.get(node.name)
        assert(shadow&&((shadow.strength??1)>0),node.name)
        assert.equal(shadow.texCoord??0,uv,node.name)
        assert.equal(glb.images[glb.textures[shadow.index].source].name,image,node.name)
        assert.equal(kind,uv===1?'Cotton':'Twill',node.name)
        if(image==='Shirt folds'){
          const chart=attr(node,'TEXCOORD_1')
          assert.equal(chart.count,attr(node,'POSITION').count)
          assert(chart.array.every(v=>v>=0&&v<=1))
        }
        shadows.delete(node.name)
      }else assert.equal(shadow,undefined,node.name)
      if(!finishes.includes(kind))continue
      const map=material.pbrMetallicRoughness.baseColorTexture
      assert(map,node.name)
      const {source,sampler}=glb.textures[map.index]
      const {minFilter,wrapS,wrapT}=glb.samplers[sampler]
      assert.deepEqual([minFilter,wrapS,wrapT],[9987,10497,10497])
      assert.equal(glb.images[source].name,kind+' weave')
      if(maps.has(kind))assert.equal(maps.get(kind),map.index)
      maps.set(kind,map.index)
      const uv=attr(node,'TEXCOORD_0')
      assert.equal(uv.count,attr(node,'POSITION').count)
      assert(uv.array.every(Number.isFinite))
      assert(uv.array.some((v,i)=>i%2===0&&v!==uv.getX(0)))
      assert(uv.array.some((v,i)=>i%2===1&&v!==uv.getY(0)))
      if(node.name.endsWith('gathered shirt sleeve')){
        checkSleeve(ctx,node,uv,node.name.split(' ')[0])
      }
    }
    assert.deepEqual([...shadows.keys()],[])
    assert.equal(maps.size,finishes.length)
  })
}
