import {mkdirSync,writeFileSync} from 'node:fs'
import {validateBytes} from 'gltf-validator'
import catalog from '../../catalog.json' with {type:'json'}
import {fitCheeks} from '../../gptchan/model/cheek.mjs'
import {restorePortrait} from '../../gptchan/model/face.mjs'
import {model} from '../../geminichan/model/mesh.mjs'
import {hands} from '../../geminichan/model/hands.mjs'
import {proportions} from '../../geminichan/model/proportions.mjs'
import {portrait,crownFit} from './portrait.mjs'
import {standingIdle} from '../../geminichan/model/stance.mjs'
import {animateSleeves} from '../../geminichan/model/elbow.mjs'
import {contact} from '../../geminichan/model/contact.mjs'
import {weave} from '../../geminichan/model/weave.mjs'
import {finishes} from './finishes.mjs'
import {props} from './props.mjs'
import {hair} from './hair.mjs'
import {shoulders} from '../../geminichan/model/shoulders.mjs'
import {sway} from './sway.mjs'
import {ribbon} from './ribbon.mjs'
import {vest} from './vest.mjs'
import {sleeves} from './sleeves.mjs'
import {loafers} from './loafers.mjs'
import {skirt,tights,animateSkirt} from './skirt.mjs'

const root=new URL('../../../',import.meta.url)
const ctx=model(new URL('GP-chan.glb',root),{label:catalog.characters.claudechan.name,tag:'claude'})
const {glb,scene,rig}=ctx
glb.asset.generator=scene.name='Claude-chan'
rig.name='Claude-chan'
Object.assign(scene.extras,{design:scene.name,source:catalog.source+'/claudechan/original',outfit:'Vest',portraitBind:true})

restorePortrait(ctx)
portrait(ctx)
fitCheeks(ctx)
ribbon(ctx)
vest(ctx)
sleeves(ctx)
hands(ctx)
loafers(ctx)
tights(ctx)
skirt(ctx)
standingIdle(ctx)
animateSkirt(ctx)
proportions(ctx)
shoulders(ctx)
sway(ctx)
hair(ctx)
props(ctx)
crownFit(ctx)
finishes(ctx)
animateSleeves(ctx)
contact(ctx)
weave(ctx)

// A plain glTF viewer should open on the same expression as the studio.
for(const n of ctx.keep)if(n.mesh!=null){
  const m=glb.meshes[n.mesh]
  const smileIndex=m.extras?.targetNames?.indexOf('Smile')??-1
  if(smileIndex>=0)m.weights[smileIndex]=.42
}

const bytes=ctx.encode()
const {issues}=await validateBytes(bytes,{maxIssues:5000})
if(issues.numErrors||issues.numWarnings){
  const counts={}
  for(const e of issues.messages.filter(x=>x.severity<2)){
    if(!counts[e.code])console.error(e)
    counts[e.code]=(counts[e.code]||0)+1
  }
  throw new Error('Invalid Claude-chan GLB: '+JSON.stringify(counts))
}
mkdirSync(new URL('build/',root),{recursive:true})
writeFileSync(new URL('build/Claude-chan.glb',root),bytes)
console.log(scene.name,glb.meshes.length,'meshes',rig.joints.length,'joints',bytes.length,'bytes')
