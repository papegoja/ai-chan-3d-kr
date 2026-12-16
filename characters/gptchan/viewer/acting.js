// Face controls stay separate from the joint clips so that a blink or a
// glance can continue across changes of gait. Left is the character's left.
const ease=t=>t*t*(3-2*t)
// Vowel peaks separated by short closures and a longer inhalation.
// This 4.4 second beat divides the viewer's independent 13.2 s face clock.
const beats=[[0,.35],[.14,.8],[.29,.19],[.44,.59],[.52,0],[.64,0],
  [.76,.92],[.95,.48],[1.14,.79],[1.31,.12],[1.54,.5],[1.66,0],
  [1.91,0],[2.05,.38],[2.22,.94],[2.36,.31],[2.48,0],[2.59,.77],
  [2.69,.28],[2.88,.59],[3.02,0],[3.21,0],[3.39,.87],[3.66,.17],
  [3.84,.53],[4,0],[4.26,0],[4.4,.35]]
function syllable(t){
  const phase=((t%4.4)+4.4)%4.4
  const i=beats.findIndex(([x])=>phase<x)
  const [start,a]=beats[i-1],[end,b]=beats[i]
  return a+(b-a)*ease((phase-start)/(end-start))
}
export function acting(mood,blink,smile,interest,effort,glance,warmth,
    {x=0,y=0,time=0,breath=0,part,round}={}){
  const winkL=mood==='Wink left',winkR=mood==='Wink right'
  const wink=winkL||winkR
  const curious=mood==='Curious',soft=mood==='Soft smile'
  const left=mood==='Half smile',right=mood==='Half right',half=left||right
  const speech=mood==='Speaking'
  const intent=mood==='Focused'?1:mood==='Natural'?.44*effort:0
  const focus=interest*Math.abs(glance)
  const raise=focus*.49+interest*warmth*.6
  // Raise the lower edge on an upward look. On a lateral glance the
  // lid over the adducting eye follows a little farther down the globe.
  const up=Math.max(0,y),side=Math.abs(x)
  const squint=wink?0:Math.min(1,(soft?.85:curious?0:half?.42:.48*intent+smile*.39)+.18*up+.12*side)
  const lid=blink+(1-blink)*(wink?.07:.11*intent+(curious?0:.09*squint))
  const tension=wink?0:.068*side*side
  const brow=Math.min(.73,raise+.14*up+.115*side)
  const inhale=breath*(1-ease(Math.min(1,smile/.22)))
  const vowel=part??(speech?syllable(time):mood==='Natural'?inhale:0)
  // Release a pursed lip before the painted inner seam appears.
  const sealed=1-ease(Math.min(1,vowel/.14))
  // Pucker anticipates the vowel. Two consonant holds interrupt the
  // phrase and transfer its emphasis to the opposite side of the face.
  const phase=((time%4.4)+4.4)%4.4
  const pulse=(at,width)=>ease(Math.max(0,1-Math.abs(phase-at)/width))
  const shape=.87*pulse(.39,.25)+pulse(1.085,.37)+.78*pulse(2.55,.28)+.71*pulse(3.78,.245)
  const roundness=round??(speech?shape*(.35+.65*vowel):mood==='Natural'?inhale*.68:0)
  const answer=speech?.73*pulse(1.76,.72)+.84*pulse(3.12,.54):0
  const lift=smile+(1-smile)*(soft?1:wink?.85:curious?.26:half?.21:0)
  const cornerGain=(1-.58*lift)*(1-roundness)*sealed
  const warmthSide=interest*warmth*.55
  return {
    Blink:lid,
    WinkLeft:(1-lid)*(winkL?1:x<0?tension:0),
    WinkRight:(1-lid)*(winkR?1:x>0?tension:0),
    BrowLiftLeft:curious?1:winkL?.08:winkR?.53:soft?.38:left?.63:right?.14:brow*(x>0?.53:1)+.24*answer,
    BrowLiftRight:curious?.31:winkL?.53:winkR?.08:soft?.38:right?.63:left?.14:brow*(x<0?.53:1)+.22*shape*Number(speech),
    BrowKnit:intent,
    Squint:(1-lid)*(1-tension)*squint,
    Smile:lift*sealed,
    HalfSmile:cornerGain*(left?1:speech?.63*pulse(.60,.28)+.54*pulse(3.1,.29):winkL?.44:x>=0?warmthSide:0),
    HalfSmileRight:cornerGain*(right?1:speech?.59*pulse(1.84,.38):winkR?.44:x<0?warmthSide:0),
    RoundLips:roundness,
    PartLips:vowel,
    LipPress:(1-smile)*sealed*.87*intent
  }
}
