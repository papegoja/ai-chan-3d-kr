// Three stills on GP-chan's own rig. Angles in degrees, YXZ order.
// These are separate from her locomotion clips and leave all bones at
// their original length. The preview updates the helper bones afterwards.
import {Euler,MathUtils} from 'three'
import {flexWeights} from './knee.mjs'
const rad=MathUtils.degToRad
export function drape(rig,mode){
 const bone=id=>rig.bones.get(id).bone
 const seated=mode==='seated',run=mode==='running'
 for(const {bone,q,p} of rig.bones.values()){
   bone.position.copy(p)
   bone.quaternion.copy(q)
 }
 for(const mesh of rig.morphs.values()){
   mesh.morphTargetInfluences.fill(0)
   const shape=mesh.morphTargetDictionary['Fit'+mode[0].toUpperCase()+mode.slice(1)]
   if(shape!=null)mesh.morphTargetInfluences[shape]=1
 }
 function set(name,x,y=0,z=0){bone(name).quaternion.setFromEuler(new Euler(rad(x),rad(y),rad(z),'YXZ'))}
 if(run){set('Hips',4,4,-4);set('Spine',4,-4,3);set('Chest',4,-9,3);set('Neck',3);set('Head',-6,8)}
 if(seated){set('Hips',-9);set('Spine',8);set('Chest',2);set('Head',1)}
 for(const [s,side] of [[-1,'Right'],[1,'Left']]){
   const near=s<0
   const [hip,knee,roll,foot]=seated?
      [near?-76:-72,near?103:113,-s*3,-13]:
     run?[near?-25:-15,near?111:42,near?0:-7,near?9:2]:[0,0,-s*2,0]
   set(side+'UpperLeg',hip,seated?s*2:0,roll)
   set(side+'LowerLeg',knee)
   set(side+'Knee',knee/2)
   set(side+'Foot',foot,s*4)
   set(side+'Hem',seated?-48:run?-19:0,0,seated?s*7:0)
   const [swing,twist,lift,elbow,inward]=seated?
     [-7,-s*11,7,near?-63:-61,-s*9]:run?(near?[26,-6,8,-49,0]:[-8,-21,9,-89,-4]):[-1,0,25,-3,0]
   set(side+'UpperArm',swing,twist,s*lift)
   set(side+'Armhole',swing*.56,twist*.54,s*lift*.79)
   set(side+'Yoke',swing*.52,twist*.18,s*lift*.22)
   set(side+'LowerArm',elbow,inward,seated?-s*10:-s*5)
   bone(side+'Elbow').quaternion.slerp(bone(side+'LowerArm').quaternion,.5)
   if(seated)set(side+'Hand',15,0,-s*10)
   const weights=flexWeights(knee)
   for(const mesh of rig.morphs.values()){
     const keys=mesh.morphTargetDictionary
     if(keys['KneeBend'+side]==null)continue
     for(const [i,name] of ['KneeBend','KneeFold','AirFold'].entries())
       mesh.morphTargetInfluences[keys[name+side]]=weights[i]
   }
 }
}
