import assert from 'node:assert/strict'
import test from 'node:test'
import {model} from '../characters/geminichan/model/mesh.mjs'

// Undo the uniform head fit when measuring the original landmark planes.
// The collar check below uses the actual world-space gap.
function portrait(name){
  const ctx=model(new URL('../'+name+'-chan.glb',import.meta.url))
  const fit=ctx.scene.extras?.crownFit
  if(!fit)return ctx
  const {scale,top}=fit
  return {nodes:ctx.nodes,attr(node,key){
    const a=ctx.attr(node,key)
    if(key!=='POSITION')return a
    const p=a.clone()
    for(let i=0;i<p.count;i++)
      p.setXYZ(i,a.getX(i)/scale,top+(a.getY(i)-top)/scale,a.getZ(i)/scale)
    return p
  }}
}

// Trace the far edge by intersecting actual triangle edges at 1 mm
// intervals, so changing vertex density doesn't move the samples.
function outline(idx,along,project,start,count){
  const profile=Array(count).fill(-Infinity)
  for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
    const a=idx[i+j],b=idx[i+(j+1)%3]
    const y=along(a)-start,z=along(b)-start
    if(y===z)continue
    const hi=Math.min(profile.length-1,Math.floor(Math.max(y,z)))
    for(let k=Math.max(0,Math.ceil(Math.min(y,z)));k<=hi;k++){
      const t=(k-y)/(z-y)
      profile[k]=Math.max(profile[k],(1-t)*project(a)+t*project(b))
    }
  }
  assert(profile.every(Number.isFinite))
  return profile
}

function cheek(p,idx,angle,start=1457,count=34){
  const yaw=angle*Math.PI/180
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return outline(idx,i=>1000*p.getY(i),i=>1000*(c*p.getX(i)+s*p.getZ(i)),start,count)
}

// At small yaw angles the far edge crosses from the cheek to the jaw.
// A dip here can be invisible at 45 degrees and in the level portrait.
for(const name of ['GP','Gemini']){
  test(name+'-chan 살짝 돌린 얼굴에서 광대 아래가 움푹 들어가지 않는다',()=>{
    const {nodes,attr}=portrait(name)
    const head=nodes.find(n=>n.name==='Head shell')
    const p=attr(head,'POSITION'),idx=attr(head,'indices').array
    for(const angle of [8,172,13,167]){
      const r=cheek(p,idx,angle,1429,32)
      const turns=r.slice(4,-4).map((x,i)=>Math.atan((r[i+8]-x)/4)-Math.atan((x-r[i])/4))
      const reversal=Math.max(...turns)*180/Math.PI
      assert(reversal<5,angle+'° 광대 아래 역방향 꺾임 '+reversal.toFixed(2)+'°')
    }
  })
}

test('Claude-chan 볼에서 턱까지의 곡선과 턱끝의 윤곽이 매끄럽다',()=>{
  const {nodes,attr}=portrait('Claude')
  const head=nodes.find(n=>n.name==='Head shell')
  const p=attr(head,'POSITION'),idx=attr(head,'indices').array
  for(const angle of [0,180]){
    const r=cheek(p,idx,angle,1433,20)
    const turns=r.slice(2,-2).map((x,i)=>Math.atan((x-r[i])/2)-Math.atan((r[i+4]-x)/2))
    const corner=Math.max(...turns)*180/Math.PI
    assert(corner<11,'볼 아래 턱선 각도 '+corner.toFixed(2)+'°')
  }
  // Sample each side separately, leaving the small radius at the tip free.
  for(const degrees of [-8,0,8]){
    const pitch=degrees*Math.PI/180
    const bottom=i=>1000*(Math.sin(pitch)*p.getZ(i)-Math.cos(pitch)*p.getY(i))
    for(const side of [-1,1]){
      const r=outline(idx,i=>side*1000*p.getX(i),bottom,2,32)
      const ripple=Math.max(...r.slice(2,-2).map((x,i)=>Math.abs(x-(r[i]+r[i+4])/2)))
      assert(ripple<.16,degrees+'° 턱끝 굴곡 '+ripple.toFixed(3)+' mm')
    }
  }
})

// Measurements in mm on the sagittal plane of the neutral bind mesh.
// Use landmarks, not vertex indices, so a new tessellation is harmless.
for(const name of ['GP','Claude','Gemini']){
  test(name+'-chan 비스듬히 본 눈 밑과 광대가 매끄럽게 이어진다',()=>{
    const {nodes,attr}=portrait(name)
    const head=nodes.find(n=>n.name==='Head shell')
    const p=attr(head,'POSITION'),idx=attr(head,'indices').array
    for(const yaw of [35,45,55,60]){
      for(const angle of [yaw,180-yaw]){
        const profile=cheek(p,idx,angle)
        // Measure both the local dip on an 8 mm chord and the broad roll
        // beneath the lid. A flat cheek can pass the first check alone.
        const dip=Math.max(...profile.slice(4,-4).map((x,i)=>(profile[i]+profile[i+8])/2-x))
        if(yaw===45)assert(profile[6]-profile[24]>.25,angle+'° 눈 밑의 볼륨')
        assert(dip<(yaw===45?.4:.90),angle+'° 광대 윤곽이 '+dip.toFixed(2)+' mm 안으로 꺾임')
      }
    }
  })

  test(name+'-chan 옆얼굴에서 코끝이 둥글고 입술 선이 입술 사이에 놓임',()=>{
    const {nodes,attr}=portrait(name)
    const positions=label=>attr(nodes.find(n=>n.name===label),'POSITION')
    function centre(points){
      const line=[]
      for(let i=0;i<points.count;i++){
        if(Math.abs(points.getX(i))<1e-6&&points.getZ(i)>.06)
          line.push({y:1000*points.getY(i),z:1000*points.getZ(i)})
      }
      return line.sort((a,b)=>a.y-b.y)
    }
    const section=centre(positions('Head shell'))
    const nose=section.filter(p=>p.y>1450&&p.y<1480)
    const front=Math.max(...nose.map(p=>p.z))
    const tip=nose.filter(p=>p.z>front-1)
    assert(tip.length>1&&tip.at(-1).y-tip[0].y>3,'코끝이 한 점으로 뾰족해짐')

    const mouth=positions(name==='Gemini'?'Smile • crescent':'Smile • commissure')
    const stroke=centre(mouth)
    const y=(stroke[0].y+stroke.at(-1).y)/2
    const groove=section.find((p,i)=>p.y>1434&&p.y<1442&&
      p.z<section[i-1].z&&p.z<section[i+1].z)
    assert(groove&&Math.abs(groove.y-y)<.6,'입술 선의 높이')
    assert(stroke.every(p=>p.z-groove.z<2.2&&p.z-groove.z>-.1),'입술 선의 깊이')

    if(name==='Gemini'){
      const halfWidth=Math.max(...mouth.array.filter((_,i)=>i%3===0))*1000
      assert(halfWidth>9&&halfWidth<11,'무표정일 때 입 너비')
      for(let i=0;i<mouth.count;i++){
        if(Math.abs(mouth.getX(i))*1000>halfWidth*.98)
          assert(mouth.getY(i)*1000<y-.5,'무표정일 때 입꼬리')
      }
    }
  })
}

test('Claude-chan 턱과 옷깃 사이의 길이와 목 너비',()=>{
  const {nodes,attr,scene}=model(new URL('../Claude-chan.glb',import.meta.url))
  const points=name=>{
    const p=attr(nodes.find(n=>n.name.startsWith(name)),'POSITION')
    return Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)])
  }
  const chin=Math.min(...points('Head shell').map(p=>p[1]))
  const notch=Math.max(...points('Blouse • turned collar').filter(([x,,z])=>Math.abs(x)<.001&&z>.04).map(p=>p[1]))
  const nape=points('Neck skin').filter(([,y])=>Math.abs(y-chin)<.004).map(p=>p[0])
  const height=scene.extras.crownFit.top-chin
  const gap=(chin-notch)/height,width=(Math.max(...nape)-Math.min(...nape))/height
  assert(.10<gap&&gap<.14,'옷깃 위로 드러나는 목의 길이')
  assert(.21<width&&width<.25,'턱 높이에서의 목 너비')
})

test('Gemini-chan 홍채의 양옆은 둥글고 가운데는 위아래 눈꺼풀에 닿는다',()=>{
  const {nodes,attr}=portrait('Gemini')
  // Slice both surfaces in the frontal projection. Sample between vertices
  // so the result follows the actual opening even at a sloping lash line.
  function span(node,axis,value){
    const p=attr(node,'POSITION'),idx=attr(node,'indices').array
    const x=i=>1000*(axis===0?Math.abs(p.getX(i)):p.getY(i))
    const y=i=>1000*(axis===0?p.getY(i):Math.abs(p.getX(i)))
    let lo=Infinity,hi=-Infinity
    for(let k=0;k<idx.length;k++){
      const a=idx[k],b=idx[k%3===2?k-2:k+1]
      if(x(a)===x(b))continue
      const t=(value-x(a))/(x(b)-x(a))
      if(t<0||t>1)continue
      const v=y(a)*(1-t)+y(b)*t
      lo=Math.min(lo,v)
      hi=Math.max(hi,v)
    }
    assert(hi>lo)
    return [lo,hi]
  }
  for(const side of ['.L','.R']){
    const find=label=>nodes.find(n=>n.name.startsWith(label)&&n.name.endsWith(side))
    const iris=find('Iris'),white=find('Sclera')
    for(const x of [41,46,51]){
      const [bottom,top]=span(iris,0,x),[lower,upper]=span(white,0,x)
      assert(bottom<=lower+.1&&top>=upper-.2,side+' 홍채 가장자리의 흰 틈')
      assert(bottom>lower-.6&&top<upper+.6,side+' 눈꺼풀 밖으로 나온 홍채')
    }
    const [inner,outer]=span(iris,1,1492),[a,b]=span(iris,1,1481)
    assert(a>inner+2&&b<outer-1,side+' 홍채 아래쪽 곡률')
    assert(b-a>.7*(outer-inner),side+' 지나치게 좁아진 홍채')
  }
})
