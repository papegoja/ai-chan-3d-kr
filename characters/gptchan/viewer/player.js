import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {studio} from './light.js'
import {setRoseShadow} from './makeup.js'
import {poseGuides} from './pose-guides.mjs'
import {flexWeights} from './knee.mjs'
import {acting} from './acting.js'

export function start(options){
  return preview(options).catch(e=>{
    document.querySelector('#status').textContent=document.querySelector('h1').textContent+'을 불러오지 못했습니다. 브라우저에서 WebGL 2를 사용할 수 있는지 확인해 주세요.'
    console.error(e)
  })
}

async function preview({drape, garment, dressMaterial, accessories}){
  const $=q=>document.querySelector(q),canvas=$('canvas')
  const root=new T.Group(),hair=new T.Group()
  hair.name='hair'
  root.add(hair)
  const assets=JSON.parse($('#assets').textContent)
  $('#assets').remove()
  const rigs=[]
  const {jacket:hasJacket,headView={width:345,height:362,offset:-18}}=assets[0]
  const initialOutfit=hasJacket?'jacket':assets[0].outfit
  const hasLevels=assets.length>1
  let outfit=initialOutfit
  // Local XYZ rotations in degrees. Keep both stance shapes at rest.
  const gesture={
    Spine:[0,-3,1],Chest:[0,5,-1],Neck:[2,4,-3],Head:[-2,6,-7],
    LeftElbow:[-8,0,-1.5],RightElbow:[-3,0,.5],LeftKnee:[2.5,0,0],
    LeftUpperArm:[-5,0,11],LeftLowerArm:[-16,0,-3],LeftHand:[4,0,-4],
    RightUpperArm:[4,0,-6],RightLowerArm:[-6,0,1],
    LeftUpperLeg:[-13,0,1],LeftLowerLeg:[5,0,0],LeftFoot:[11,0,-1]
  }
  const proof=document.documentElement.classList.contains('proof')
  const feet=Array.from({length:4},()=>new T.Vector3())
  const portrait=new T.Vector3(),toRest=new T.Matrix4()
  const post={feet:{value:feet},stride:{value:0},travel:{value:0},trackMix:{value:0},curve:{value:0},toRest:{value:toRest}}
  for(const {data,triangles,halterTriangles,scale,headScale,headPivot,speeds} of assets){
    const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer,'')
    const locks=new T.Group(),meshes=[],bones=new Map()
    root.add(scene);hair.add(locks)
    scene.scale.setScalar(1/scale)
    locks.scale.copy(scene.scale)
    scene.traverse(o=>{
      if(o.isBone)bones.set(o.name,{bone:o,q:o.quaternion.clone(),p:o.position.clone(),
        mixQ:new T.Quaternion(),mixP:new T.Vector3(),angles:gesture[o.name]?.map(T.MathUtils.degToRad)})
      if(o.isSkinnedMesh){meshes.push(o);o.frustumCulled=false}
    })
    for(const m of meshes)if(m.userData.sourceGroup?.split('/')[1]==='hair')locks.add(m)
    if(!locks.children.length)throw Error('머리카락 모델이 없습니다.')
    // Sample each clip absolutely, including the final key. Bind to local
    // bones so swapping detail never reuses a track from the other armature.
    const clips={},morphs=new Map()
    for(const clip of animations){
      const shapes=[]
      const channels=clip.tracks.map(track=>{
        const {nodeName,propertyName}=T.PropertyBinding.parseTrackName(track.name)
        const interpolant=track.createInterpolant()
        if(propertyName==='morphTargetInfluences'){
          // Resolve the loader's unique node name locally, then use the
          // stable source group when passing samples between applications.
          const mesh=scene.getObjectByName(nodeName),group=mesh?.userData.sourceGroup
          const influences=mesh?.morphTargetInfluences
          if(!group||influences?.length!==track.getValueSize()||morphs.has(group)&&morphs.get(group)!==mesh)
            throw Error('애니메이션 변형 대상이 올바르지 않습니다. '+track.name)
          morphs.set(group,mesh)
          const apply=(t,w)=>{
            const sample=interpolant.evaluate(t)
            for(let i=0;i<sample.length;i++)influences[i]+=w*sample[i]
          }
          shapes.push(apply)
          return apply
        }
        const property=bones.get(nodeName).bone[propertyName]
        return t=>property.fromArray(interpolant.evaluate(t))
      })
      clips[clip.name]={duration:clip.duration,sample:(t,w)=>{for(const channel of channels)channel(t,w)},
        sampleShapes:(u,w)=>{for(const apply of shapes)apply(u*clip.duration,w)}}
    }
    scene.updateMatrixWorld()
    // Restore drawing coordinates for head landmarks and contour masks.
    const inv=1/headScale
    const toDrawing=new T.Matrix4().makeScale(inv,inv,inv)
      .setPosition(...headPivot.map(x=>x*(1-inv)/scale))
    const skull=bones.get('Head').bone,neutral=skull.matrixWorld.clone().premultiply(toDrawing)
    const pads=['LeftFoot','LeftToes','RightFoot','RightToes'].map((name,i)=>{
      const bone=bones.get(name).bone
      const p=bone.getWorldPosition(new T.Vector3())
      p.y=0
      p.z+=(i%2?16:-43)
      return {bone,local:bone.worldToLocal(p)}
    })
    // Sample the exported outsole in ankle space, including its toe weights.
    // Blending two poses by joint alone can stretch one heel through the floor.
    const contact=['Left','Right'].map(side=>{
      const sole=meshes.find(m=>m.userData.sole===side) ??
        meshes.find(m=>m.name.startsWith('Boot__rubber')&&m.userData.sourceGroup.endsWith(side[0]))
      if(!sole)throw Error('발바닥 접지용 메시가 없습니다. '+side)
      const {position,skinIndex,skinWeight}=sole.geometry.attributes
      const foot=bones.get(side+'Foot').bone,toe=bones.get(side+'Toes').bone
      const hinge=toe.position,origin=foot.getWorldPosition(new T.Vector3()).multiplyScalar(scale)
      const joint=sole.skeleton.bones.indexOf(toe)
      const points=[]
      for(let i=0;i<position.count;i++){
        if(position.getY(i)>.078)continue
        let w=0
        for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===joint)w+=skinWeight.getComponent(i,j)
        const y=position.getY(i)-origin.y,z=position.getZ(i)-origin.z
        points.push(y,z,w*(y-hinge.y),w*(z-hinge.z))
      }
      const low=(q,roll,trace)=>{
        const pitch=2*Math.atan2(q.x,q.w),r=pitch+2*Math.atan2(roll.x,roll.w)
        const c=Math.cos(pitch),s=Math.sin(pitch),dc=Math.cos(r)-c,ds=Math.sin(r)-s
        let y=Infinity,idx=0
        for(let i=0;i<points.length;i+=4){
          const h=c*points[i]-s*points[i+1]+dc*points[i+2]-ds*points[i+3]
          if(h<y){y=h;idx=i}
        }
        if(trace){
          const z=i=>s*points[i]+c*points[i+1]+ds*points[i+2]+dc*points[i+3]
          trace.before=z(trace.index??idx)
          trace.current=z(idx)
          trace.index=idx
        }
        return -y/scale
      }
      return {foot,toe,low}
    })
    const animated=new Set(morphs.values())
    const expressions=meshes.filter(m=>m.morphTargetDictionary&&!animated.has(m))
    const wardrobe=meshes.filter(m=>m.userData.wardrobe)
    const refit=garment?.(bones)
    const props=accessories?.(meshes,bones,refresh)
    rigs.push({props,refit,contact,scene,locks,meshes,bones,morphs,expressions,wardrobe,triangles,halterTriangles,scale,speeds,clips,skull,neutral,pads,toDrawing})
  }
  const gaze={value:new T.Vector2()}
  const {draw,setFinish,setJacket,setPortraitLight}=studio(canvas,root,{post,portrait,proof})
  const query=new URLSearchParams(location.search),initialFinish=!query.has('classic')
  const initialPortrait=query.get('portrait')!=='off'
  let portraitLight=initialPortrait
  let finish
  function useFinish(enabled){
    if(finish===enabled)return
    finish=enabled
    setFinish(enabled)
    $('#studio').setAttribute('aria-pressed',String(enabled))
    $('#classic').setAttribute('aria-pressed',String(!enabled))
    $('#portrait').hidden=!enabled
  }
  useFinish(initialFinish)
  // Studio preset numbers predate the chronological order of the controls.
  const lights=['day','night','sunset']
  const initialLight=Math.max(0,lights.indexOf(query.get('light')))
  let light
  function useLight(preset){
    if(light===preset)return
    light=lights[preset]?preset:0
    for(const id of lights)$('#'+id).setAttribute('aria-pressed',String(id===lights[light]))
    document.documentElement.classList.toggle('night',light===1)
  }
  useLight(initialLight)
  const roseButton=$('#rose'),initialRose=!!roseButton&&query.has('rose')
  let rose=false
  function setRose(enabled){
    if(!roseButton||rose===enabled)return
    rose=enabled
    setRoseShadow(root,rose)
  }
  setRose(initialRose)
  for(const {meshes,scale,toDrawing,scene} of rigs)for(const [m,group] of new Map(meshes.map(o=>[o.material,o.userData.sourceGroup?.split('/')[1]]))){
    const headMesh=group==='face'||group==='hair'
    // A reshaped face can retain its pre-fit bind coordinates for the
    // painted masks. The eye travel and skinning still use the live mesh.
    const bindPortrait=group==='face'&&scene.userData.portraitBind
    const origin=bindPortrait?'_portrait':'position'
    if(bindPortrait){
      m.vertexShader='attribute vec3 _portrait;\n'+m.vertexShader
        .replace('float x=abs(position.x)*1000.,y=position.y*1000.;','float x=abs(_portrait.x)*1000.,y=_portrait.y*1000.;')
    }
    // Evaluate painted nose and eyelid shadows in the pre-lift coordinates.
    const lift=group==='face'&&scene.userData.faceLiftMm
    const undo=lift?`
      float lifted=1000.*${origin}.y;
      float original=lifted;
      for(int j=0;j<4;j++){
        original=lifted${lift.map(([a,b,d])=>`-${d.toFixed(6)}*smoothstep(${a}.,${b}.,original)`).join('')};
      }
      rest.y+=(original-lifted)*${.001/scale};
    `:''
    if(headMesh)m.uniforms.toDrawing={value:toDrawing}
    m.vertexShader='#include <skinning_pars_vertex>\n'+(headMesh?'uniform mat4 toDrawing;\n':'')+m.vertexShader.replace('rest=position;',`
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <skinning_vertex>
      rest=${origin}*${1/scale};
      ${undo}
      ${headMesh?'rest=(toDrawing*vec4(rest,1.)).xyz;':''}
    `)
    // Shift the pupil, painted flecks and shader reflections together while
    // keeping the limbus on its curved, lid-clipped mesh. Both UV windows
    // run image-left to image-right. The neutral sample remains unchanged.
    if(m.uniforms.mode.value===4&&m.uniforms.pigmentMap.value){
      m.uniforms.gaze=gaze
      // Low-intensity moving reflection on the curved cornea. Keep the
      // painted window highlight as the primary light at all angles.
      m.uniforms.toHead=post.toRest
      m.fragmentShader='uniform mat4 toHead;\n'+m.fragmentShader.replace('c=vitreous(c);',`{
        c=vitreous(c);
        vec3 look=normalize(mat3(toHead)*(cameraPosition-P));
        vec2 q=st*vec2(128.,96.)-vec2(rest.x>0.?65.725:60.525,39.3);
        vec2 glint=(q-vec2(15.,8.)-vec2(19.,-9.)*look.xy)/vec2(2.6,1.24);
        float AA=min(12.,length(fwidth(glint)));
        float shine=exp(-dot(glint,glint)/(1.+AA*AA*.19))/(1.+AA*.32);
        c+=vec3(.41,.30,.16)*shine*smoothstep(.1,.5,c.b-c.r);
      }`)
      m.vertexShader='uniform vec2 gaze;\n'+m.vertexShader.replace('st=uv;',`
        vec2 size=vec2(128.,96.);
        vec2 centre=vec2(rest.x>0.?65.725:60.525,39.3);
        vec2 radius=(uv*size-centre)/vec2(38.7,47.1);
        float follow=1.-smoothstep(.41,.968,length(radius));
        st=uv-vec2(8.75,-6.4)*gaze*follow/size;
      `)
    }
    dressMaterial?.(m)
  }
  const {clamp,smoothstep,lerp,degToRad:rad}=T.MathUtils
  // Follow the underlying joints, so changing the deformation does not
  // shift the camera. All coordinates use the player's drawing scale.
  const details={
    ...assets[0].details,
    ...(hasJacket?{
      coat:{a:'RightUpperArm',b:'LeftUpperArm',t:.5,yaw:25,pitch:2,span:680,height:697,drop:178},
      hood:{a:'RightShoulder',b:'LeftShoulder',t:.5,yaw:151,pitch:16,span:550,height:393,drop:74,lamp:146}
    }:{}),
    swing:{a:'RightUpperArm',b:'RightLowerArm',t:.47,yaw:-48,pitch:-5,span:552},
    seat:{a:'RightUpperLeg',b:'RightLowerLeg',t:.12,yaw:-136,pitch:2,span:469},
    knees:{a:'LeftLowerLeg',b:'RightLowerLeg',t:.5,yaw:87,pitch:0,span:610},
    knee:{a:'RightLowerLeg',b:'RightFoot',t:.04,yaw:-74,pitch:-2,span:432},
    boots:{a:'LeftFoot',b:'RightFoot',t:.5,yaw:-76,pitch:4},
    calf:{a:'RightLowerLeg',b:'RightFoot',t:.38,yaw:-122,pitch:0,span:484},
    collar:{a:'RightShoulder',b:'LeftShoulder',t:.5,yaw:-12,pitch:8,span:392,height:220,drop:11,lamp:74},
    arm:{a:'RightUpperArm',b:'RightLowerArm',t:.22,yaw:-29,pitch:-5,span:288},
    fold:{a:'RightUpperArm',b:'RightLowerArm',t:.22,yaw:-152,pitch:-9,span:293},
    blade:{a:'RightUpperArm',b:'LeftUpperArm',t:.5,yaw:-171,pitch:3,span:392,height:220,lamp:33},
    elbow:{a:'RightLowerArm',b:'RightHand',t:.05,yaw:-110,pitch:15,span:245},
    hip:{a:'RightUpperLeg',b:'RightLowerLeg',t:.17,yaw:-90,pitch:-7,span:373},
    thigh:{a:'RightUpperLeg',b:'RightLowerLeg',t:.50,yaw:-110,pitch:3,span:452}
  }
  const detail=$('#detail'),framingPoint=new T.Vector3(),framingEnd=new T.Vector3()
  const yawPresets={front:0,quarter:58,side:90,rear:180}
  let clay=false
  let model=0,head=false,yaw=58,pitch=6,zoom=1,dx=0,dy=0,serial=0,version=0,last=''
  let clip='Run',phase=0,playing=!proof,then=null,queue=0,span=0
  const value=id=>$('#'+id).valueAsNumber/100
  const modes=['Run','Walk','Idle','Pose']
  const target=name=>Object.fromEntries(modes.map(id=>[id,Number(id===name)]))
  let weights=target(clip),fade=null,steps=0,idle=0,travel=0,clock=0
  const strideOf=(rig,mode)=>rig.speeds[mode]*rig.clips[mode].duration
  const marks={Run:10,Walk:7}
  // Profiles build on the same footfalls as Run and Walk. Keep the
  // distance between floor marks fixed when changing the stride.
  const profiles={
    Sprint:{base:'Run',duration:.5,marks:12,stance:.325,pivot:.218},
    Stroll:{base:'Walk',duration:1.2,marks:6,stance:.60,pivot:.26}
  }
  let profile='',power=0,effort=0
  const profileOf=mode=>profiles[mode==='Run'?'Sprint':'Stroll']
  function paceTargets(rig){
    const mode=weights.Run?'Run':'Walk',run=mode==='Run'
    const {stance,pivot,marks:n}=profileOf(mode)
    const delta=strideOf(rig,mode)*(n/marks[mode]-1)
    const bone=id=>rig.bones.get(id).bone
    // Preserve the boot angle and toe roll. In stance the extra travel
    // is exactly linear. Return that distance in flight with a quintic
    // whose velocity and acceleration vanish at both contact events.
    const targets=rig.contact.map(({foot,toe,low},i)=>{
      const goal=foot.getWorldPosition(new T.Vector3()),attitude=foot.getWorldQuaternion(new T.Quaternion())
      const f=fract(steps+i*.5),u=clamp((f-stance)/(1-stance),0,1)
      const sweep=u*u*u*(10+u*(-15+6*u))
      const lift=Math.sin(Math.PI*u)**2
      goal.z+=power*delta*(pivot-f+sweep)/rig.scale
      goal.y+=power*lift*(run?.053/rig.scale:-.24*(goal.y-low(attitude,toe.quaternion)))
      return {goal,attitude}
    })
    const a=steps*2*Math.PI,hip=bone('Hips').position
    hip.x+=power*(run?-.004*Math.sin(a+.6):.004*Math.sin(a-.06))
    hip.y+=power*(run?-.019-.009*Math.cos(2*a)+.013*Math.sin(2*a):.008+.004*Math.cos(2*a-.46))
    // Drive the torso ahead of the stance leg while holding the gaze
    // near level. The slower walk relaxes the shoulder and wrist arc.
    const lean=power*(run?5.2:-1.9)
    for(const [id,f] of [['Spine',.7],['Chest',.3],['Neck',-.45],['Head',-.33]])
      bone(id).rotateX(rad(lean*f))
    if(hasJacket&&run)bone('BackBobTip').rotateX(rad(lean))
    for(const [side,s] of [['Left',1],['Right',-1]]){
      const trail=s*Math.cos(a+(run?.95:.20))
      bone(side+'Shoulder').rotateX(rad(power*((run?4.2:-6.5)*trail-(run?3.7:-1))))
      bone(side+'Hand').rotateX(rad(power*(run?-3.1:3.5*s*Math.sin(a-.24))))
      if(!hasJacket)continue
      if(run){
        // Flare the left panel as the thigh carrier sweeps under it.
        const rise=((1-s*Math.sin(a))*.5)**2
        bone(side+'Hem').rotateX(rad(-power*(2+(s>0?9:4)*rise)))
        if(s>0)bone(side+'Hem').rotateZ(rad(14.5*power*rise))
      }else{
        // Keep the relaxed cuff outside the lower front edge of the coat.
        bone(side+'UpperArm').quaternion.premultiply(
          new T.Quaternion().setFromAxisAngle(axis,rad(s*power*(1.8-.7*trail))))
      }
    }
    return targets
  }
  function spacing(rig){
    const gait=weights.Run+weights.Walk
    return lerp(strideOf(rig,'Walk')/marks.Walk,strideOf(rig,'Run')/marks.Run,gait?weights.Run/gait:0)
  }
  const length=12,fract=x=>x-Math.floor(x),ramp=u=>u*u*u*(1-u*.5)
  let sequence=0,bridge=null,impulse=0,live='Run'
  // Progress in gait cycles and in metres have different units. Integrate
  // both rates through the smooth change of speed. Queue a transfer on the
  // next footfall. Idle starts and stops each use a single short step.
  const interval=(from,to)=>(from==='Idle'||to==='Idle') ? .48 : .8
  function transfer(rig,item,t){
    const {from,to,start,origin}=item,T=interval(from,to)
    const u=clamp(t/T,0,1),w=smoothstep(u,0,1)
    const a=from==='Idle'?1:1/rig.clips[from].duration,b=to==='Idle'?1:1/rig.clips[to].duration
    weights=target(from)
    weights[from]=1-w;weights[to]=w
    const p=T*(a*u+(b-a)*ramp(u))
    steps=fract(start+p)
    const d=T*(rig.speeds[from]*u+(rig.speeds[to]-rig.speeds[from])*ramp(u))
    travel=fract(origin+d/spacing(rig))
    bridge={from,to,u,p,w,start,d}
    impulse=(rig.speeds[to]-rig.speeds[from])*Math.sin(Math.PI*u)**2
  }
  // Same transitions in the reel and the viewer. Absolute times allow
  // scrubbing in either direction without replaying a simulation.
  function rehearse(rig,time){
    power=0
    sequence=time
    bridge=null;impulse=0
    let t=time-.46,origin=0
    weights=target('Idle');idle=fract(time/rig.clips.Idle.duration)
    steps=travel=0
    for(const [from,to,hold] of [['Idle','Walk',1.52],['Walk','Run',16/3],['Run','Walk',1.5],['Walk','Idle',0]]){
      if(t<0)break
      const T=interval(from,to)
      if(t<T){
        transfer(rig,{from,to,origin,start:from==='Walk'&&to==='Idle' ? .5 : 0},t)
        break
      }
      t-=T
      weights=target(to)
      const period=spacing(rig)
      origin=fract(origin+T*.5*(rig.speeds[from]+rig.speeds[to])/period)
      const advancing=Math.min(hold,t),start=from==='Idle'?.48:0
      steps=fract(start+advancing/rig.clips[to].duration)
      travel=origin=fract(origin+advancing*rig.speeds[to]/period)
      t-=hold
    }
    const curve=s=>.86*smoothstep(s,3.55,4.51)-1.68*smoothstep(s,5.01,6.45)+.82*smoothstep(s,6.9,8.17)
    turn=curve(time);lead=curve(time+.14)
    phase=time/length
  }
  // Change cadence and stride together. Increasing stride moves the ankle
  // relative to the pelvis even at a fixed phase. Pay that distance back
  // to the ground under the stance boot. Transfer support during flight
  // on the run and during double support on the walk.
  function paceStep(rig,mode,seconds,increasing){
    const data=profileOf(mode),base=marks[mode],run=mode==='Run'
    const parts=Math.max(1,Math.ceil(seconds*120)),dt=seconds/parts
    const ease=run?.52:.66
    let ticks=0
    if(power===0||power===1)effort=power
    for(let i=0;i<parts;i++){
      // While both boots carry weight, changing their separation would
      // drag at least one sole. Lengthen or shorten the walking step only
      // during single support, easing off before the other heel lands.
      const phase=fract(2*steps)*.5
      const drive=run?1:smoothstep(phase,.10,.17)*(1-smoothstep(phase,.42,.49))/.64
      effort=clamp(effort+drive*(increasing?dt:-dt)/ease,0,1)
      const next=smoothstep(effort,0,1),w=(power+next)*.5
      const cycles=dt*lerp(1/rig.clips[mode].duration,1/data.duration,w)
      const f=fract(2*steps+cycles)*.5
      const support=run?f-.5*smoothstep(f,data.stance,.5):f+.5*(1-smoothstep(f,0,data.stance-.5))
      ticks+=cycles*lerp(base,data.marks,w)-(next-power)*(data.marks-base)*(data.pivot-support)
      steps=fract(steps+cycles)
      power=next
    }
    travel=fract(travel+ticks)
    return ticks
  }
  function advance(rig,dt){
    const seconds=dt*value('Speed')
    if(clip==='Sequence'){
      if(playing){
        rehearse(rig,(sequence+seconds)%length)
        clock=sequence
      }
      return
    }
    const desired=value('Turn')
    turn=lerp(turn,desired,1-Math.exp(-dt/.155))
    lead=lerp(lead,desired,1-Math.exp(-dt/.063))
    steering=Math.abs(turn-desired)>.0004
    if(!steering)turn=lead=desired
    if(!playing&&clip!=='Pose')return
    if(fade?.pose){
      fade.elapsed+=dt
      const k=smoothstep(fade.elapsed,0,.26)
      for(const id of modes)weights[id]=lerp(fade.from[id],Number(id===clip),k)
      if(k===1){live=clip;weights=target(clip);fade=null}
    }
    if(!playing)return
    // Finish easing out of a pace before starting the next transfer.
    if((profile&&!fade)||power){
      paceStep(rig,live,seconds,profile&&!fade)
      phase=steps
      idle=fract(idle+seconds/rig.clips.Idle.duration)
      clock=(clock+seconds)%13.2
      return
    }
    let remaining=seconds
    while(remaining>1e-9){
      if(fade&&!fade.pose&&fade.from){
        const T=interval(fade.from,fade.to)
        const part=Math.min(remaining,T-fade.elapsed)
        fade.elapsed+=part
        transfer(rig,fade,fade.elapsed)
        remaining-=part
        if(fade.elapsed>=T-1e-9){
          live=fade.to;bridge=null;impulse=0
          weights=target(live)
          fade=live===clip?null:{}
        }
        continue
      }
      const action=rig.clips[live],moving=live==='Run'||live==='Walk'
      let part=remaining
      if(fade&&!fade.pose){
        const contact=live==='Idle'?0:Math.ceil(2*steps-1e-8)*.5
        const delay=live==='Idle'?0:(contact-steps)*action.duration
        if(delay<=remaining){
          part=Math.max(0,delay)
          const to=live==='Walk'||clip==='Walk'?clip:'Walk'
          fade={from:live,to,start:fract(contact),elapsed:0,origin:fract(travel+part*rig.speeds[live]/spacing(rig))}
        }
      }
      if(moving){
        steps=fract(steps+part/action.duration)
        travel=fract(travel+part*rig.speeds[live]/spacing(rig))
      }
      remaining-=part
    }
    idle=fract(idle+seconds/rig.clips.Idle.duration)
    clock=(clock+seconds)%13.2
    phase=clip==='Idle'?idle:steps
  }
  // A smile and a few changes of focus over several strides. The short
  // closing stroke, hold and longer return are independent of the legs.
  // Interpolate expression weights together so simultaneous Blink and
  // Wink never exceed closed. Preserve the in-flight pose if interrupted.
  let expressionStart=null,previousFace=null,moodWeight=1,partLips,roundLips
  function expression(now){
    const auto=$('#autoBlink').checked?(weights.Walk+weights.Idle):0
    const t=clock
    const stay=(a,b,r)=>smoothstep(t,a,a+r)*(1-smoothstep(t,b,b+r))
    const blink=Math.max(...[1.205,4.88,9.19,12.06].map(a=>
      smoothstep(t,a,a+.083)*(1-smoothstep(t,a+.121,a+.265))))
    const interest=proof&&!timedExpression?0:auto
    const manualX=value('GazeX'),manualY=value('GazeY')
    const look=interest*(1-Math.max(Math.abs(manualX),Math.abs(manualY)))
    const glance=.44*stay(.73,1.49,.13)-.57*stay(3.83,5.02,.15)+.33*stay(8.75,10.2,.16)
    const nod=.24*stay(1.52,2.8,.19)-.49*stay(4.74,5.55,.215)-.31*stay(9.37,9.95,.24)
    const x=manualX+look*glance,y=manualY+look*nod
    const warmth=.21*stay(1.48,2.63,.72)+.13*stay(6.85,8.17,.88)+.22*stay(9.58,10.51,.62)
    const smile=lerp(value('Smile'),1,interest*warmth)
    const halfLid=.119*Math.max(0,-y)+.027*interest*warmth
    const lid=lerp(value('Blink'),1,halfLid)
    // Separate the breath cycle from the stride. Let effort part the
    // lips a little farther on the exhale without pulsing on each step.
    const active=$('#autoBlink').checked&&(!proof||timedExpression)
    const exhale=1-Math.cos(2*Math.PI*t/2.2)
    const breath=active?weights.Run*(.19+.086*exhale)+interest*.19*stay(6.12,6.83,.48):0
    const naturalSmile=$('#autoBlink').checked&&rigs[model].scene.userData.grin
    const getFace=name=>{
      const lift=name==='Natural'&&naturalSmile?lerp(smile,1,.68):smile
      return acting(name,lerp(lid,1,auto*blink),lift,interest,weights.Run,glance,warmth,
        {x,y,time:t,breath,part:partLips,round:roundLips})
    }
    const face=getFace($('#Mood').value)
    if(expressionStart||moodWeight<1){
      const from=expressionStart?.face??getFace('Natural')
      const time=expressionStart?Math.max(0,now-expressionStart.at):0
      const amount=expressionStart?smoothstep(time,0,expressionStart.duration):moodWeight
      for(const key in face)face[key]=lerp(from[key],face[key],amount)
      // A near-closed mouth can hide the painted opening when the
      // previous pose was pursed. Release its corners first.
      const release=1-smoothstep(face.PartLips,.02,.16)
      for(const key of ['LipPress','HalfSmile','HalfSmileRight','Smile'])face[key]*=release
      if(amount===1)expressionStart=null
    }
    previousFace=face
    return {face,x,y}
  }
  function support(rig){
    rig.scene.updateMatrixWorld()
    rig.pads.forEach(({bone,local},i)=>feet[i].copy(local).applyMatrix4(bone.matrixWorld))
    return Math.min(...feet.map(p=>p.y))
  }
  // Viewer-only cornering. On the arc a boot at lateral offset x
  // has radius R-x and advances through angle z/R. The local tread
  // follows that tangent. The baked toe rock remains in foot space.
  const radius=3
  let turn=0,lead=0,steering=false
  const up=new T.Vector3(0,1,0),axis=new T.Vector3(0,0,1)
  function transferTargets(rig,samples){
    const {start,d,p,w,u,from,to}=bridge
    const landing=from==='Idle',braking=to==='Idle'
    const strideLength=id=>id==='Idle'?0:strideOf(rig,id)
    const width=strideLength('Walk')*.24
    return rig.contact.map(({low,toe},index)=>{
      const a=samples[from][index],b=samples[to][index]
      const goal=a.point.clone().lerp(b.point,w),attitude=a.q.clone().slerp(b.q,w)
      const ground=low(attitude,toe.quaternion)
      // Near contact, preserve the measured clearance over the outsole.
      // In flight let the ankle follow its authored arc so a change of
      // support vertex under the sole cannot kick the knee.
      const lift=lerp(a.h,b.h,w)
      goal.y=lerp(ground+lift,goal.y,smoothstep(lift*rig.scale,.026,.082))
      const supportSide=start===index*.5
      let correction=0
      if(landing||braking){
        // Bring the planted ankle forward only through the boot roll.
        // Carry the other foot through to the next landing.
        const l=landing?w:1-w
        if(supportSide){
          correction=(landing?0:width)-d-l*(width-strideLength('Walk')*p)
        }else{
          const lift=Math.sin(Math.PI*u)**2
          goal.y+=.023*lift/rig.scale
          correction=(landing?1:-1)*.055*lift
        }
      }else{
        // Ground travel at the middle footfall is known independently
        // of the viewer frame rate. Ease each correction out in flight.
        const stride=lerp(strideLength(from),strideLength(to),w)
        const strike=id=>id==='Walk'?width:.201
        const step=lerp(strike(from),strike(to),w)
        if(supportSide){
          const before=strike(from)-d-step+stride*p
          const after=strike(to)+.4*(rig.speeds[from]+rig.speeds[to])-d-step+stride*(p-1)
          correction=before*(1-smoothstep(p,.30,.63))+after*smoothstep(p,.64,1)
        }else{
          let lo=0,hi=1
          const hz=id=>1/rig.clips[id].duration
          for(let j=0;j<14;j++){
            const m=(lo+hi)*.5
            if(.8*(hz(from)*m+(hz(to)-hz(from))*ramp(m))<.5)lo=m
            else hi=m
          }
          const middle=.8*(rig.speeds[from]*lo+(rig.speeds[to]-rig.speeds[from])*ramp(lo))
          const reach=lerp(strike(from),strike(to),smoothstep(lo,0,1))
          correction=(middle+reach-d-step+stride*(p-.5))*smoothstep(p,.1,.48)*(1-smoothstep(p,.80,1))
        }
        correction=.08*Math.tanh(correction/.08)
      }
      goal.z+=correction/rig.scale
      return {goal,attitude}
    })
  }
  function bendPath(rig,targets){
    const gait=weights.Run+weights.Walk
    const k=turn*rig.scale/radius
    post.curve.value=k
    if(!targets&&(!gait||(!lead&&!turn)))return
    const yaw=rad(lead)*(weights.Run*18+weights.Walk*15)
    const bank=-Math.atan((weights.Run*rig.speeds.Run**2+weights.Walk*rig.speeds.Walk**2)*turn/(9.81*radius))*.64
    const bone=id=>rig.bones.get(id).bone
    function tilt(id,twist,roll){
      const q=bone(id).quaternion
      q.premultiply(new T.Quaternion().setFromAxisAngle(up,twist*yaw))
      q.premultiply(new T.Quaternion().setFromAxisAngle(axis,roll*bank))
    }
    tilt('Spine',.17,.65)
    tilt('Chest',.24,.35)
    tilt('Neck',.26,-.28)
    tilt('Head',.33,-.17)
    if(impulse){
      // Shift weight into the first step and settle back over the heels.
      for(const [id,f] of [['Spine',2.4],['Chest',.8],['Neck',-1.25],['Head',-1.15]])
        bone(id).rotateX(rad(impulse*f))
    }
    // The rib cage banks over the waist on the inside of a turn. Let
    // the inside elbow open to give the glove a clean path past the hem.
    for(const [name,side] of [['Left',1],['Right',-1]]){
      const open=-.64*bank*smoothstep(side*turn,0,.32)
      bone(name+'UpperArm').quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis,open))
      if(!hasJacket)continue
      // The inside panel rolls with the sleeve. Share some of the
      // extra opening with its separate fold just below the shoulder.
      rig.bones.get(name+'Armhole')?.bone.quaternion.premultiply(
        new T.Quaternion().setFromAxisAngle(axis,.64*open))
      rig.bones.get(name+'Yoke')?.bone.quaternion.premultiply(
        new T.Quaternion().setFromAxisAngle(axis,.60*open))
      // Blending toward idle lowers the hem before the transfer step
      // has finished. Preserve ease over the front closure through it.
      if(bridge&&(bridge.from==='Idle'||bridge.to==='Idle'))
        bone(name+'Hem').rotateX(rad(-4*Math.sin(Math.PI*bridge.u)**2))
    }
    // Clear the storm flap with the cobalt ends during steering and push-off.
    if(hasJacket)rig.bones.get('BackBobTip')?.bone.rotateX(rad(weights.Run*(2.65+3.5*power)*turn*turn+1.85*Math.max(0,impulse)))
    if(!k&&!targets)return
    const point=b=>b.getWorldPosition(new T.Vector3())
    const rotation=b=>b.getWorldQuaternion(new T.Quaternion())
    let drop=0
    const legs=['Left','Right'].map((side,i)=>{
      const upper=bone(side+'UpperLeg'),lower=bone(side+'LowerLeg'),foot=bone(side+'Foot')
      const hip=point(upper),knee=point(lower),end=point(foot)
      const thigh=knee.clone().sub(hip),shin=end.clone().sub(knee)
      const a=thigh.length(),b=shin.length()
      const {goal,attitude}=targets?.[i]??{goal:end,attitude:rotation(foot)}
      const angle=k*goal.z,s=Math.sin(angle),c=Math.cos(angle)
      if(k)goal.set(goal.x*c+(1-c)/k,goal.y,(1/k-goal.x)*s)
      const dx=goal.x-hip.x,dz=goal.z-hip.z
      // Give the outside leg the small amount of extra reach it needs
      // by lowering the pelvis instead of stretching the shin.
      // Leave a small bend in the knee under braking. A hard reach clamp
      // straightens the leg for one frame and produces a visible snap.
      const soft=power ? .005*power/rig.scale : targets ? .005*smoothstep(bridge.u,0,.11)*(1-smoothstep(bridge.u,.89,1))/rig.scale:0
      const low=hip.y-goal.y-Math.sqrt(Math.max(0,(a+b-soft)**2-dx*dx-dz*dz))
      drop=(drop+low+Math.hypot(drop-low,soft*1.5))*.5
      return {side,upper,lower,foot,hip,thigh,shin,a,b,goal,angle,attitude}
    })
    bone('Hips').position.y-=drop*rig.scale
    for(const {side,upper,lower,foot,hip,thigh,shin,a,b,goal,angle,attitude} of legs){
      hip.y-=drop
      const dir=goal.sub(hip),d=dir.length()
      dir.normalize()
      const along=(a*a+d*d-b*b)/(2*d),out=Math.sqrt(Math.max(0,a*a-along*along))
      const pole=thigh.clone().projectOnPlane(thigh.clone().add(shin))
        .applyAxisAngle(up,angle*.5).projectOnPlane(dir).normalize()
      const toKnee=dir.clone().multiplyScalar(along).addScaledVector(pole,out)
      const toAnkle=dir.multiplyScalar(d).sub(toKnee)
      const swing=(a,b,joint)=>new T.Quaternion().setFromUnitVectors(a.normalize(),b.normalize()).multiply(rotation(joint))
      const U=swing(thigh,toKnee,upper),L=swing(shin,toAnkle,lower)
      const F=new T.Quaternion().setFromAxisAngle(up,angle).multiply(attitude)
      upper.quaternion.copy(rotation(upper.parent).invert().multiply(U))
      lower.quaternion.copy(U.invert().multiply(L))
      foot.quaternion.copy(L.invert().multiply(F))
      bone(side+'Knee').quaternion.identity().slerp(lower.quaternion,.5)
      // The pose surface depends on the final IK bend, including turns
      // and changes of pace. Leave the three support pulses independent.
      const flex=2*T.MathUtils.radToDeg(Math.acos(Math.min(1,Math.abs(lower.quaternion.w))))
      const response=flexWeights(flex)
      for(const mesh of rig.morphs.values()){
        const keys=mesh.morphTargetDictionary
        if(keys['KneeBend'+side]==null)continue
        for(const [i,name] of ['KneeBend','KneeFold','AirFold'].entries())
          mesh.morphTargetInfluences[keys[name+side]]=response[i]
      }
    }
  }
  function applyPose(rig,pose){
    const samples={}
    let total=0,height=0
    // Accumulate clip-driven correctives independently from the face.
    // Pose or an action without a track contributes the neutral shape.
    for(const mesh of rig.morphs.values())mesh.morphTargetInfluences.fill(0)
    const blend=modes.filter(id=>weights[id]>0)
    for(const id of blend){
      const w=weights[id]
      total+=w
      for(const {bone,q,p,angles} of rig.bones.values()){
        bone.position.copy(p)
        bone.quaternion.copy(q)
        if(id==='Pose'&&angles){
          const [x,y,z]=angles
          bone.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(x*pose,y*pose,z*pose)))
        }
      }
      const action=rig.clips[id]
      if(action){
        // A settled pace uses the exported bones and shapes together.
        // During a cadence change only, let the live ankle solver ease
        // between gait lengths while blending the matching shape tracks.
        const pace=id==='Run'?'Sprint':id==='Walk'?'Stroll':''
        const portion=pace?power:0
        if(portion===1)rig.clips[pace].sample(steps*rig.clips[pace].duration,w)
        else {
          action.sample((id==='Idle'?idle:steps)*action.duration,w*(1-portion))
          if(portion)rig.clips[pace].sampleShapes(steps,w*portion)
        }
      }
      if(blend.length>1){
        height+=w*support(rig)
        if(bridge)samples[id]=rig.contact.map(({foot,toe,low})=>{
          const point=foot.getWorldPosition(new T.Vector3()),q=foot.getWorldQuaternion(new T.Quaternion())
          return {point,q,h:point.y-low(q,toe.quaternion)}
        })
        for(const {bone,mixQ,mixP} of rig.bones.values()){
          mixQ.slerp(bone.quaternion,w/total)
          mixP.lerp(bone.position,w/total)
        }
      }
    }
    // A joint-space interpolation can shorten or extend the planted leg.
    // Restore the lowest heel/toe height, retaining flight during the run.
    if(blend.length>1){
      for(const {bone,mixQ,mixP} of rig.bones.values()){
        bone.quaternion.copy(mixQ)
        bone.position.copy(mixP)
      }
      if(!bridge)rig.bones.get('Hips').bone.position.y+=(height-support(rig))*rig.scale
    }
    bendPath(rig,power>0&&power<1?paceTargets(rig):bridge&&blend.length>1?transferTargets(rig,samples):null)
    // A settled clip carries its baked cloth. Blends, turns and gestures
    // need the cloth fitted to the leg angles after the contact solver.
    if(turn||blend.length>1||weights.Pose||(power>0&&power<1))rig.refit?.()
    if(proof&&window.fitPose)drape?.(rig,window.fitPose)
    poseGuides(n=>rig.bones.get(n).bone.quaternion,$('#response').checked)
    if(!$('#response').checked)for(const mesh of rig.morphs.values()){
      if(mesh.material.uniforms.mode.value===24)mesh.morphTargetInfluences.fill(0)
    }
    rig.props?.grip()
    support(rig)
  }
  let timedExpression=false
  function readout(id,text){
    $('output[for='+id+']').value=text
    $('#'+id).setAttribute('aria-valuetext',text)
  }
  function sync(){
    document.documentElement.classList.toggle('tracking',!!detail.value)
    const fixed=clip==='Pose'
    $('#Turn').disabled=fixed||clip==='Idle'||clip==='Sequence'
    const v=value('Turn')
    readout('Turn',v?(v>0?'왼쪽 ':'오른쪽 ')+(radius/Math.abs(v)).toFixed(1)+'m':'직진')
    $('#Phase').parentNode.hidden=$('#transport').hidden=fixed
    $('#Pose').parentNode.hidden=!fixed
    $('#play').textContent=playing?'일시 정지':'재생'
    $('#portrait').setAttribute('aria-pressed',String(portraitLight))
    if(roseButton)roseButton.setAttribute('aria-pressed',String(rose))
    const current=rigs[model]
    $('#count').textContent='삼각형 '+(outfit==='halter'?current.halterTriangles:current.triangles).toLocaleString('ko-KR')+'개'
    if(hasJacket){
      $('#outfit').textContent=$('#'+outfit).textContent
      for(const button of $('#wardrobe').children)button.setAttribute('aria-pressed',String(button.id===outfit))
    }
    for(const [id,flag] of Object.entries({head,clay,body:!head&&!detail.value,...(hasLevels?{near:!model,far:!!model}:{}),Sprint:profile==='Sprint',Stroll:profile==='Stroll',Run:!profile&&clip==='Run',Walk:!profile&&clip==='Walk',Idle:clip==='Idle',static:fixed,Sequence:clip==='Sequence',
      ...Object.fromEntries(Object.entries(yawPresets).map(([id,a])=>[id,yaw===a]))}))
      $('#'+id).setAttribute('aria-pressed',String(flag))
    for(const id of ['Pose','Blink','Smile','GazeX','GazeY'])readout(id,$('#'+id).value+(id.startsWith('Gaze')?'':'%'))
    $('output[for=Speed]').value=value('Speed').toFixed(2)+'×'
    $('#Speed').setAttribute('aria-valuetext',value('Speed')+'배속')
  }
  function render(now){
    queue=0
    const rig=rigs[model],action=rig.clips[clip]
    if(!proof){
      advance(rig,then===null?0:clamp((now-then)/1000,0,.1))
      then=playing||steering||fade&&clip==='Pose'?now:null
      if(clip==='Sequence'){
        const status=weights.Run>.5?'달리기':weights.Walk>.5?'걷기':'대기'
        readout('Turn',status+' · '+(Math.abs(turn)<.02?'직진':turn>0?'왼쪽':'오른쪽'))
        $('#Turn').value=turn*100
      }
      $('#Phase').value=phase*1000
      readout('Phase',(phase*(clip==='Sequence'?length:profiles[profile]?.duration||action?.duration||0)).toFixed(2)+'초')
    }
    const pose=value('Pose'),{face,x,y}=expression(now)
    gaze.value.set(x,y)
    rig.props?.update(face)
    const signature=[outfit,window.fitPose,$('#response').checked,model,clip,power,impulse,travel,steps,idle,pose,...Object.values(face),turn,lead,...Object.values(weights)].join('/')
    if(signature!==last){
      version++;last=signature
      for(const r of rigs)r.scene.visible=r.locks.visible=r===rig
      // Switching layers invalidates the shadow maps without changing the pose.
      for(const m of rig.wardrobe)m.visible=m.userData.wardrobe===outfit
      canvas.dataset.outfit=outfit
      applyPose(rig,pose)
      for(const m of rig.expressions)for(const [name,i] of Object.entries(m.morphTargetDictionary))
        m.morphTargetInfluences[i]=face[name]??0
      const gait=weights.Run+weights.Walk
      const period=spacing(rig)
      post.trackMix.value=gait
      post.stride.value=period/rig.scale
      post.travel.value=travel*post.stride.value
      toRest.copy(rig.skull.matrixWorld).invert().premultiply(rig.neutral)
      portrait.set(0,1354,0).applyMatrix4(new T.Matrix4().copy(toRest).invert())
    }
    const panel=$('aside').getBoundingClientRect(),w=canvas.clientWidth,h=canvas.clientHeight
    const dock=!proof&&panel.width>=w-1
    const availW=proof||dock?w:panel.left,availH=dock?panel.top-60:h
    const focus=details[detail.value]
    if(focus){
      rig.bones.get(focus.a).bone.getWorldPosition(framingPoint)
      rig.bones.get(focus.b).bone.getWorldPosition(framingEnd)
      framingPoint.lerp(framingEnd,focus.t)
      // Center the chest just below the shoulder pivot.
      framingPoint.y-=focus.drop??0
      if(detail.value==='boots'){
        // Keep the floor level and the lens steady through each step.
        // Track the boot pair horizontally, with room for the raised cuff.
        const gait=weights.Walk+weights.Run
        const rise=weights.Run*(1+power*.25)
        const width=508+gait*570+weights.Run*power*188
        framingPoint.y=213+32*weights.Walk+87*rise
        framingPoint.z+=33
        span=Math.max((550+150*rise)*h/availH,width*h/availW)*zoom
      }else span=Math.max((focus.height??focus.span)*h/availH,focus.span*h/availW)*zoom
    }else{
      framingPoint.set(head?portrait.x:0,head?portrait.y+headView.offset:1495-focusY,head?portrait.z+18:0)
      span=Math.max((head?headView.height:1720)*h/availH,(head?headView.width:760+560*weights.Run+270*weights.Walk)*h/availW)*zoom
    }
    const offset=dx+(w-availW)*span/(2*h),ratio=proof?devicePixelRatio:Math.min(2048/Math.max(w,h),Math.max(devicePixelRatio,1.25))
    // Keep the same side light when switching between clay and colour.
    const cameraOptions={width:Math.round(w*ratio),height:Math.round(h*ratio),yaw,pitch,span,fov:6,light,
      x:framingPoint.x+offset*Math.cos(rad(yaw)),z:framingPoint.z-offset*Math.sin(rad(yaw)),
      y:1495-framingPoint.y+dy+(dock?(h-panel.top-60)*span/(2*h):0),poseVersion:version,clay,lamp:focus?.lamp}
    if(proof)proofCamera=window.studyCamera?{...cameraOptions,...window.studyCamera}:cameraOptions
    // Bounce follows the visible garment, including the halter-only players.
    setJacket(outfit==='jacket')
    setPortraitLight(portraitLight)
    draw(proof?proofCamera:cameraOptions)
    canvas.dataset.serial=String(++serial)
    $('#status').textContent=''
    canvas.dataset.steering=String(steering)
    canvas.dataset.blending=String(!!fade||power!==Number(!!profile))
    if(playing||steering||expressionStart||fade&&clip==='Pose')queue=requestAnimationFrame(render)
  }
  let focusY=754,proofCamera
  if(proof){
    window.setFrame=({clip:name='Run',phase:t=0,yaw:a=58,pitch:b=6,head:close=false,zoom:k=1,level=0,
      portraitLight:portraitEnabled=initialPortrait,
      light:preset=initialLight,finish:materialFinish=initialFinish,rose:roseTint=initialRose,outfit:layer=initialOutfit,focus="",surface=false,correctives=true,bootMarkers,framing=754,gazeX=0,gazeY=0,blink,smile,mood='Natural',moodMix=1,expressionTime,part,round,turn:curve=0}={})=>{
      const pace=profiles[name]
      portraitLight=portraitEnabled
      useLight(preset)
      useFinish(materialFinish)
      setRose(roseTint)
      outfit=hasJacket&&layer==='halter'?'halter':initialOutfit
      detail.value=focus;clay=surface;$('#response').checked=correctives
      profile=pace?name:'';power=Number(!!pace)
      focusY=framing;model=hasLevels?level:0;clip=pace?.base??name;phase=t;yaw=a;pitch=b;head=close;zoom=k
      weights=target(clip);bridge=null;impulse=0
      turn=lead=clamp(curve,-1,1)
      idle=steps=t
      const rig=rigs[model]
      travel=(t*(pace?.marks??marks[clip]??0))%1
      timedExpression=expressionTime!=null
      clock=timedExpression?expressionTime%13.2:clip==='Idle'?t*rig.clips.Idle.duration:0
      if(name==='Sequence'){
        rehearse(rig,t*length)
        timedExpression=true;clock=expressionTime??t*length
      }
      roundLips=round==null?undefined:clamp(round,0,1)
      partLips=part==null?undefined:clamp(part,0,1)
      moodWeight=clamp(moodMix,0,1);expressionStart=null
      $('#Mood').value=mood
      $('#GazeX').value=gazeX*100;$('#GazeY').value=gazeY*100
      const oldBlink=$('#Blink').value,oldSmile=$('#Smile').value
      if(blink!=null)$('#Blink').value=blink*100
      if(smile!=null)$('#Smile').value=smile*100
      render()
      $('#Blink').value=oldBlink;$('#Smile').value=oldSmile
      // Positions in metres for the flat-stance and reach checks below.
      const ankles=['LeftFoot','RightFoot'].map(id=>
        rig.bones.get(id).bone.getWorldPosition(new T.Vector3()).multiplyScalar(rig.scale).toArray())
      const duration=clip==='Sequence'?length:pace?.duration??rig.clips[clip]?.duration??0
      const speed=pace?spacing(rig)*pace.marks/duration:rig.speeds[clip]??0
      const shape=[...rig.morphs.values()].find(m=>m.userData.sourceGroup.endsWith('/body/Body'))
      let boots
      if(bootMarkers){
        const v=new T.Vector3()
        boots=bootMarkers.flatMap(({name,indices})=>{
          const mesh=rig.scene.getObjectByName(name)
          return indices.flatMap(i=>mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).multiplyScalar(rig.scale).toArray())
        })
      }
      const {x,y,z,lamp,fov}=proofCamera
      const shoulder=focus==='collar'||focus==='blade'?{
        camera:{x,y,z,lamp,fov,yaw,pitch,span},
        swingMm:['Right','Left'].map(side=>{
          const z=name=>rig.bones.get(side+name).bone.getWorldPosition(new T.Vector3()).z
          return (z('LowerArm')-z('UpperArm'))*rig.scale*1000
        })
      }:undefined
      const {poseVersion,light:illumination,...camera}=proofCamera
      return {duration,speed,ankles,turn,weights,boots,shoulder,camera,outfit,rose,finish,portraitLight,light:illumination,
        visibleLayers:rig.wardrobe.filter(m=>m.visible).map(m=>m.userData.wardrobe),body:shape?.morphTargetInfluences.slice()}
    }
    window.setFrame({})
    return
  }
  function refresh(){sync();if(!queue)queue=requestAnimationFrame(render)}
  function view(close,a=yaw){
    detail.value=''
    head=close;yaw=a;pitch=head?0:6;zoom=1;dx=dy=0;refresh()
  }
  function select(request){
    const name=profiles[request]?.base??request
    profile=profiles[request]?request:''
    if(name==='Pose')power=0
    if(clip!==name){
      const previous=clip
      clip=name
      if(previous==='Sequence')$('#Turn').value=0
      if(name==='Sequence'){
        fade=bridge=null;steering=false;clock=0
        rehearse(rigs[model],0)
      }else if(name==='Pose'||previous==='Pose'||previous==='Sequence'||fade?.pose){
        fade={from:{...weights},elapsed:0,pose:true}
        bridge=null;impulse=0
        if(!weights.Run&&!weights.Walk)steps=0
        if(!weights.Idle)idle=0
      }else if(!bridge){
        fade=live===name?null:{}
      }
      phase=name==='Sequence'?sequence/length:name==='Idle'?idle:steps
    }
    playing=clip!=='Pose'
    then=null
    refresh()
  }
  $('#body').onclick=()=>view(false)
  $('#head').onclick=()=>view(true)
  $('#clay').onclick=()=>{clay=!clay;refresh()}
  for(const [id,a] of Object.entries(yawPresets))$('#'+id).onclick=()=>{
    if(!detail.value)return view(head,a)
    yaw=a;pitch=0;dx=dy=0;refresh()
  }
  detail.onchange=()=>{
    const focus=details[detail.value]
    if(!focus)return view(false,58)
    head=false;yaw=focus.yaw;pitch=focus.pitch;zoom=1;dx=dy=0;refresh()
  }
  $('#response').onchange=()=>refresh()
  if(hasJacket)for(const button of $('#wardrobe').children){
    button.onclick=()=>{outfit=button.id;refresh()}
  }
  if(hasLevels){
    $('#near').onclick=()=>{model=0;refresh()}
    $('#far').onclick=()=>{model=1;refresh()}
  }
  $('#Sequence').onclick=()=>select('Sequence')
  for(const name of ['Run','Sprint','Stroll'])$('#'+name).onclick=()=>select(name)
  $('#Walk').onclick=()=>select('Walk')
  $('#Idle').onclick=()=>select('Idle')
  $('#static').onclick=()=>select('Pose')
  $('#play').onclick=()=>{if(clip!=='Pose'){playing=!playing;then=null;refresh()}}
  $('#Phase').oninput=()=>seek(value('Phase')/10)
  function seek(t){
    playing=false;phase=t;fade=bridge=null;impulse=0;live=clip;weights=target(clip)
    if(clip==='Sequence'){rehearse(rigs[model],phase*length);clock=sequence;refresh();return}
    idle=steps=phase
    if(clip==='Pose'){clock=0;refresh();return}
    power=Number(!!profile)
    travel=(phase*(profiles[profile]?.marks??marks[clip]??0))%1
    clock=phase*(profiles[profile]?.duration??rigs[model].clips[clip].duration)
    refresh()
  }
  $('#Turn').oninput=()=>{steering=true;canvas.dataset.steering='true';refresh()}
  $('#Turn').ondblclick=()=>{$('#Turn').value=0;$('#Turn').oninput()}
  $('#studio').onclick=()=>{useFinish(true);refresh()}
  $('#classic').onclick=()=>{useFinish(false);refresh()}
  $('#portrait').onclick=()=>{portraitLight=!portraitLight;refresh()}
  lights.forEach((id,index)=>$('#'+id).onclick=()=>{useLight(index);refresh()})
  if(roseButton)roseButton.onclick=()=>{setRose(!rose);refresh()}
  $('#autoBlink').onchange=refresh
  $('#Mood').onchange=()=>{
    if(previousFace)expressionStart={face:previousFace,at:performance.now(),
      duration:$('#Mood').value.startsWith('Wink')?135:218}
    refresh()
  }
  $('#reset').onclick=()=>{
    rigs[model].props?.reset()
    expressionStart=null;moodWeight=1
    portraitLight=initialPortrait
    useFinish(initialFinish)
    useLight(initialLight)
    setRose(initialRose);outfit=initialOutfit;clay=false;$('#response').checked=true;$('#autoBlink').checked=true;$('#Mood').value='Natural'
    for(const el of document.querySelectorAll('input[type=range]'))el.value=el.defaultValue
    turn=lead=power=0;model=0;clip=live='Run';weights=target(clip);fade=bridge=null;impulse=0;clock=travel=phase=idle=steps=0;select('Run');view(false,58)
  }
  window.onkeydown=e=>{
    if(!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.target.tagName!=='SELECT'){
      if(e.code==='KeyM')$(finish?'#classic':'#studio').click()
      if(e.code==='KeyP'&&finish)$('#portrait').click()
      if(e.code==='KeyL')$('#'+lights[(light+2)%3]).click()
      if(roseButton&&e.code==='KeyR')roseButton.click()
      if(hasJacket&&e.code==='KeyJ')$(outfit==='jacket'?'#halter':'#jacket').click()
      if(e.code==='KeyC')$('#clay').click()
    }
    if(e.code==='Space'&&!e.repeat&&e.target.tagName!=='BUTTON'&&e.target.type!=='checkbox'){e.preventDefault();$('#play').click()}
  }
  for(const id of ['Pose','Blink','Smile','GazeX','GazeY','Speed'])$('#'+id).oninput=refresh
  const pointers=new Map()
  function magnify(k){zoom=clamp(zoom*k,.21,2.8);refresh()}
  const dist=()=>{const [a,b]=pointers.values();return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))}
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)}
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId)
    if(!prev)return
    const two=pointers.size===2,d=two&&dist(),x=e.clientX-prev.clientX,y=e.clientY-prev.clientY
    pointers.set(e.pointerId,e)
    if(two)magnify(d/dist())
    else if(e.buttons & 2){const m=span/canvas.clientHeight;dx-=x*m;dy-=y*m}
    else{yaw-=x*210/Math.min(canvas.clientHeight,canvas.clientWidth);pitch=clamp(pitch+y*.22,-80,80)}
    refresh()
  }
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
  canvas.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(clamp(e.deltaY*.001,-.4,.4)))},{passive:false})
  window.addEventListener('resize',refresh)
  // A comparison link opens paused on the source frame. Follow the joint
  // through the rest of the stride when the viewer presses Play.
  function review(){
    const [name,t,part,a,b,finish,layer]=location.hash.slice(1).split('/')
    const close=part==='head',whole=part==='body'||close
    if(!['Run','Sprint','Walk','Stroll','Idle','Pose'].includes(name)||(!whole&&!Object.hasOwn(details,part)))return
    const camera=close?{yaw:0,pitch:0}:whole?{yaw:58,pitch:6}:details[part]
    const yawTarget=a?+a:camera.yaw,pitchTarget=b?+b:camera.pitch
    if(!(t>=0&&t<1&&Math.abs(yawTarget)<=360&&Math.abs(pitchTarget)<=80))return
    if(name==='Pose'){
      if(+t!==0)return
      $('#Pose').value=0
    }
    if(hasJacket&&(layer==='jacket'||layer==='halter'))outfit=layer
    select(name)
    detail.value=whole?'':part;head=close;yaw=yawTarget;pitch=pitchTarget;dx=dy=0;clay=finish==='clay'
    zoom=part==='elbow'?1.78:part==='knee'?1.55:1
    $('#Turn').value=0;$('#Speed').value=25
    seek(+t)
  }
  window.addEventListener('hashchange',review)
  review()
  refresh()
}
