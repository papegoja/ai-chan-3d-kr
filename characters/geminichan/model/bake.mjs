import {mkdirSync,writeFileSync} from 'node:fs'
import {validateBytes} from 'gltf-validator'
import catalog from '../../catalog.json' with {type:'json'}
import {fitCheeks} from '../../gptchan/model/cheek.mjs'
import {restorePortrait} from '../../gptchan/model/face.mjs'
import {model} from './mesh.mjs'
import {portrait,tights} from './fit.mjs'
import {hands} from './hands.mjs'
import {smile} from './smile.mjs'
import {hair} from './hair.mjs'
import {blouse} from './blouse.mjs'
import {sleeves} from './sleeves.mjs'
import {loafers} from './loafers.mjs'
import {animateSkirt} from './motion.mjs'
import {proportions} from './proportions.mjs'
import {shoulders} from './shoulders.mjs'
import {standingIdle} from './stance.mjs'
import {animateSleeves} from './elbow.mjs'
import {contact} from './contact.mjs'
import {weave} from './weave.mjs'
import {finishes} from './finishes.mjs'
import {skirt} from './skirt.mjs'

const root=new URL('../../../',import.meta.url)
const ctx=model(new URL('GP-chan.glb',root))
const {glb,scene,rig}=ctx
glb.asset.generator=scene.name='Gemini-chan'
rig.name='Gemini-chan'
Object.assign(scene.extras,{design:scene.name,source:catalog.source+'/geminichan/original',outfit:'Blouse',portraitBind:true,grin:true})

restorePortrait(ctx)
portrait(ctx,hair)
fitCheeks(ctx)
smile(ctx)
blouse(ctx)
sleeves(ctx)
hands(ctx)
loafers(ctx)
tights(ctx)
skirt(ctx)
standingIdle(ctx)
animateSkirt(ctx)
proportions(ctx)
shoulders(ctx)
finishes(glb)
animateSleeves(ctx)
contact(ctx)
weave(ctx)

// A plain glTF viewer should open on the same expression as the studio.
for(const n of ctx.keep)if(n.mesh!=null){
  const m=glb.meshes[n.mesh]
  const smileIndex=m.extras?.targetNames?.indexOf('Smile')??-1
  if(smileIndex>=0)m.weights[smileIndex]=.68
}

const bytes=ctx.encode()
const {issues}=await validateBytes(bytes,{maxIssues:5000})
if(issues.numErrors||issues.numWarnings){
  const counts={}
  for(const e of issues.messages.filter(x=>x.severity<2)){
    if(!counts[e.code])console.error(e)
    counts[e.code]=(counts[e.code]||0)+1
  }
  throw new Error('Invalid Gemini-chan GLB: '+JSON.stringify(counts))
}
mkdirSync(new URL('build/',root),{recursive:true})
writeFileSync(new URL('build/Gemini-chan.glb',root),bytes)
console.log(scene.name,glb.meshes.length,'meshes',rig.joints.length,'joints',bytes.length,'bytes')
