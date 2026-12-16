// Position the breaks on the open pattern. X goes around the sleeve (0 at
// the outer arm, 70 in front), Y goes from the cuff into the armhole.
// Coordinates in mm, before fitting the panels to the two different arms.
const around=280,base=878,top=1335
export const lowerRows=67,capRows=44
const level=r=>r<=lowerRows?base+(1150-base)*r/lowerRows:
  1150+(top-1150)*(r-lowerRows)/capRows
const bell=x=>Math.exp(-x*x)
function ease(lo,hi,x){
  const t=Math.min(1,Math.max(0,(x-lo)/(hi-lo)))
  return t*t*(3-2*t)
}

// Each crease has a start and end, signed width (the shadowed side),
// pinching depth, bend and tone. Keep empty panels between pulls.
function draft(ivory,s){
  const shoulder=ivory?[
    [53,1334,70,1213, 9,2.25,-4,.78],
    [41,1332,34,1260, 6,1.6,3,.64],
    [29,1332,4,1277, -7,1.35,4,.57],
    [87,1329,77,1150, -13,1.8,6,.55],
    [-55,1332,-66,1215, -9,2.3,5,.75],
    [-34,1329,-12,1221, 10,1.76,3,.58],
    [-76,1327,-89,1118, 11,2.5,-3,.62],
    [42,1250,64,1095, -11,1.7,-5,.56],
    [-5,1207,-37,1098, -9,1.9,-3,.60],
  ]:[
    [55,1333,82,1205, 9,2.5,-3,.74],
    [38,1331,47,1265, -6,1.8,-3,.65],
    [89,1318,77,1176, -12,2.0,6,.48],
    [-48,1332,-81,1197, -9,2.6,3,.75],
    [-30,1331,-23,1248, 7,1.7,3,.60],
    [-87,1300,-104,1160, -12,2.25,-3,.5],
    [14,1305,40,1154, -9,2.3,5,.57],
    [61,1208,42,1102, -12,2.2,-2,.55],
    [-1,1238,-38,1111, 11,2.4,-2,.58],
  ]
  // A sleeve buckles across its length. Trace the hanging lip around
  // part of the circumference, alternating which side carries the load.
  // Each row is start (x,y), end (x,y), width, height, curvature and
  // the change in height at full elbow flexion.
  const rolls=[
    [-17,1114+3*s, 93,1080, 19,2.3,-4, -1.95],
    [  4,1039,  91,1091+3*s, 22,3.4, 3, -1.9],
    [-93,1085-5*s, 23,1059, 20,3.15,-9, -2.3],
    [-82,1092, -6,1130, 14,1.9, 5, -1.7],
    [ 60,1077,119,1014+5*s, 23,3.7, 6, -.8],
    [-129,1027,-44,1060+4*s, 17,3.2,-7,-1.9],
    // Compression on either side of the elbow hollow. Keep its centre
    // clear as the upper and lower parts of the sleeve approach.
    [ -21,1144, 72,1119, 18,0,-6,4.1],
    [ -22,1027, 74,1051, 20,0,6,5.5],
    ...(ivory?[
      [-68,1064, 35,970+7*s, 30,4.3,12],
      [ 28, 958,104,1040+5*s,25,4.4,16],
      [-122,938,-37,1011, 25,3.8,-2],
      [-51, 936, 22,971+4*s, 24,4.0,5],
      [ 38, 943,98,922+4*s, 19,3.5,9],
    ]:[
      [-62,1051, 32,986+5*s, 26,5.4,6],
      [ 42, 947,116,1035+6*s,22,4.3,3],
      [-98,948,-36,1018, 21,5.2,4],
      [-43, 935, 33,971+5*s, 19,5.5,-10],
      [ 16, 950, 65,924+3*s,17,3.15,5],
    ])
  ]
  const runs=rolls.map(([x,y,X,Y,w,h,bow,flex=0])=>({
    x,y,dx:X-x,dy:Y-y,w,h,bow,flex,
    min:Math.min(y,Y)-3*w,max:Math.max(y,Y)+3*w
  }))
  // The fullness is caught by the cuff. Keep the roots much narrower
  // than the ends that roll over them. The taller ivory cuff sits higher.
  const wrist=ivory?[
    [14,-3,58,-10],[38,19,42,7],[62,45,78,-10],[78,90,57,12],[109,119,47,7],
    [-16,-26,51,-9],[-50,-40,76,11],[-79,-86,64,-12],[-110,-118,44,9]
  ]:[
    [7,-12,55,13],[28,39,39,6],[61,40,68,-12],[80,105,46,10],
    [-26,-21,58,9],[-55,-44,62,-12],[-88,-97,54,10],[-119,-110,47,7]
  ]
  const hem=ivory?895:890
  const tucks=wrist.map(([x,end,rise,w],i)=>
    [x,hem,end+s*2,hem+rise+(i%2?-4:3)*s,w,ivory?2.9:2.35,s*(i%2?2:-1),ivory ? .88:.76,true])
  const creases=[...shoulder,...tucks].map(([x,y,X,Y,w,depth,bow,tone,tuck])=>{
    const dx=X-x,dy=Y-y,len=Math.hypot(dx,dy)
    return {x,y,dx,dy,len,w,depth,bow,tone,tuck,ivory,
      min:Math.min(y,Y)-2*Math.abs(w),max:Math.max(y,Y)+2*Math.abs(w)}
  })
  return [...runs,...creases]
}

// A sharp wall on one side turns into a broad falloff on the other.
// Sample the same shape twice: coarse relief on the mesh and fine contact
// shadow in the second UV set. The start and tip taper independently.
function sample(lines,x,y){
  let relief=0,occlusion=0,bend=0
  for(const f of lines){
    if(y<f.min||y>f.max)continue
    let a=x-f.x
    a-=around*Math.round(a/around)
    const b=y-f.y
    if(f.h!=null){
      const t=a/f.dx
      if(t<=0||t>=1)continue
      const arch=t*4*(1-t)
      const turn=(b-t*f.dy-f.bow*arch)/((.32+.68*arch)*f.w)
      if(Math.abs(turn)>3)continue
      // A shallow ramp into a high edge and a steeper return below.
      const crown=bell((turn-.38)/(turn>.38 ? 1.22:.52))
      const hollow=bell((turn+.41)/(turn<-.41 ? 1.25:.55))
      const strength=arch*ease(0,.1,t)*ease(1,.87,t)
      const profile=strength*(crown-.64*hollow)
      relief+=profile*f.h
      bend+=profile*f.flex
      // Reserve a narrow dark return for the underside of each lip.
      // The outer edge of the shadow dissolves into a shallow plane.
      const face=ease(.065,-.037,turn)
      const cut=bell((turn+.12)/.187)
      const span=.55+.93*arch+.58*t
      const returnFace=ease(-span,-.48*span,turn)
      const shadow=face*(.37*cut+.51*returnFace+.12*bell((turn+.28)/.82))
      occlusion=Math.max(occlusion,shadow*strength*.198*(f.h||1.38))
      continue
    }
    const t=(a*f.dx+b*f.dy)/(f.len*f.len)
    if(t<=0||t>=1)continue
    const sweep=4*t*(1-t)
    const peak=f.ivory ? .61:.69
    const tri=Math.min(t/peak,(1-t)/(1-peak))
    const span=f.tuck ? .13+(f.ivory?2.44*t*Math.sqrt(1-t):.63*tri+.43*sweep):
      .035+.47*tri+.64*sweep
    const d=((b*f.dx-a*f.dy)/f.len-f.bow*sweep)/f.w
    if(Math.abs(d)>2.35)continue
    const q=d/span
    let height,shade
    if(f.tuck){
      const edge=Math.abs(q)
      // Keep the wall facing the neighbouring fold in shade. The
      // opposite edge opens into the lit panel as it leaves the band.
      height=.41*bell((q-1.05)/.34)+.22*bell((q+1.)/.58)-bell((q-.34)/.71)
      // A short dark cut leaves the cuff opposite a broad turned plane.
      // Narrow to an angled point instead of ending in a rounded scoop.
      const point=ease(1,.53,t)
      const diagonal=q+.54*ease(.53,1,t)
      const inside=ease(1.23,.67,edge)*ease(.03,.4,point-diagonal*.61)
      const bevel=ease(-.18,.32,q)*ease(1.15,.84,q)
      shade=inside*(.12+.63*bevel+.17*bell((q-.23)/.13))+
        .21*bell((q+.82)/.17)*ease(.21,.64,t)
    }else{
      height=.43*bell((q+.66)/.47)-bell(q/(q<0 ? .36:.84))
      const fall=ease(1.69,.69,q)
      shade=ease(-.13,-.03,q)*(.62*fall+.38*bell(q/.19))
    }
    const strength=f.tuck?ease(0,.11,t)*ease(1,.84,t):ease(0,.14,t)*ease(1,.85,t)
    relief+=f.depth*height*sweep
    occlusion=Math.max(occlusion,shade*strength*f.tone*(f.tuck?1.04:.93))
  }
  const free=ease(891,906,y)*ease(top,top-16,y)
  return {relief:free*relief,shade:ease(888,899,y)*ease(top,top-8,y)*occlusion,bend}
}

export function sculptSleeve(p,columns,side,ivory=false){
  displace(p,columns,side,ivory,'relief')
}

export function bendSleeve(p,columns,side,ivory){
  displace(p,columns,side,ivory,'bend')
}

function displace(p,columns,side,ivory,channel){
  const lines=draft(ivory,side)
  for(let i=0;i<p.count;i++){
    const u=(i%columns)/columns,a=2*Math.PI*u
    const h=sample(lines,around*u,level(Math.floor(i/columns)))[channel]
    const d=h*.001*(1-.68*ease(.78,1,-Math.cos(a)))
    p.setXYZ(i,p.getX(i)+side*Math.cos(a)*d,p.getY(i),p.getZ(i)+Math.sin(a)*d)
  }
}

// Fine, unsculpted half-tones run across each roll. Follow the grain
// at the cuff but cut diagonally across it under the compressed elbow.
// Each entry gives the ends of a brush stroke, its width, bend and tint.
function facets(ivory,s){
  const strokes=[
    [59,1316,77,1181,18,6,.40],
    [37,1326,12,1268,-13,-3,.31],
    [ 6,1308,-7,1250,10,2,.36],
    [-45,1278,-67,1146,26,8,.28],
    [114,1226,92,1081,35, 8,.31],
    [ 84,1108,65,1087,9,-2,.33],
    [ 20,1140,65,1110,14,-2,.28],
    [-62,1140,-19,1092,13, 6,.18],
    [-47,1061,17,1027,17, 2,.25],
    [-118,1092,-87,1051,13,-4,.23],
    [80,1068,102,983+4*s,24,9,.43],
    [75,1072,31,1002+3*s,16,-2,.44],
    [103,989,82,926,16,7,.31],
    [-67,948,-38,1035+3*s,-12,3,.21],
    [ -3,986,-22,921,13, 5,.26],
    ...(ivory?[
      [43,1097,62,1191,19,-4,.35],
      [53,947,24,1014,-20,-5,.37],
      [66,907,43,964,12,-4,.36],
      [24,908,10,952,-10,1,.27],
      [-84,917,-94,978,15,-4,.28]
    ]:[
      [22,1096,46,1179,14,5,.32],
      [79,976,54,930,-15,-4,.27],
      [46,897,60,957,-13,5,.29],
      [-26,901,-3,965,-11,3,.24],
      [-80,895,-69,949,12,2,.27]
    ])
  ]
  return brush(strokes)
}
function brush(strokes){
  return strokes.map(([x,y,X,Y,width,bow,shade])=>{
    const dx=X-x,dy=Y-y,length=Math.hypot(dx,dy)
    const radius=Math.abs(width)+Math.abs(bow)
    return {x,y,dx:dx/length,dy:dy/length,length,width,bow,shade,
      min:Math.min(y,Y)-radius,max:Math.max(y,Y)+radius}
  })
}
function pigment(strokes,x,y,wrap=false){
  let tint=0
  for(const f of strokes){
    let a=x-f.x
    if(wrap)a-=around*Math.round(a/around)
    const b=y-f.y,t=(a*f.dx+b*f.dy)/f.length
    if(t<=0||t>=1)continue
    const span=4*t*(1-t)
    const d=((b*f.dx-a*f.dy)-span*f.bow)/f.width
    const edge=.71*Math.min(1.54*t,2.86*(1-t))+.29*span
    const paint=ease(-.085,.01,d)*ease(edge+.05,.42*edge,d)
    tint=Math.max(tint,paint*f.shade*ease(0,.34,t)*ease(1,.79,t))
  }
  return tint
}

export function sleeveShadows(rows,columns,side,ivory){
  const lines=draft(ivory,side)
  const uv=new Float32Array(2*rows*columns)
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const k=2*(j*columns+i)
    uv[k]=i/(columns-1)
    uv[k+1]=(level(j)-base)/(top-base)
  }
  const strokes=facets(ivory,side)
  const width=768,height=1280
  const bottom=ivory?897:891
  const pixels=Buffer.alloc(height*(width+1))
  for(let j=0;j<height;j++){
    const y=base+(j+.5)*(top-base)/height
    const active=lines.filter(f=>y>=f.min&&y<=f.max)
    const pulls=strokes.filter(f=>y>=f.min&&y<=f.max)
    for(let i=0;i<width;i++){
      const x=around*(i+.5)/width
      const {shade}=sample(active,x,y)
      const tint=pigment(pulls,x,y,true)
      const angular=2*Math.PI*x/around
      const pinch=bell((y-bottom-4-1.4*Math.cos(6*angular))/3)
      const contact=.41*pinch+.23*bell((y-bottom-6)/10)
      const back=.22*ease(.15,.84,-Math.cos(angular))*ease(bottom,975,y)*ease(top,top-30,y)
      const tone=Math.max(shade,tint,contact)+.17*Math.min(shade,tint)+back
      pixels[j*(width+1)+1+i]=Math.round(255*(1-.54*tone))
    }
  }
  return {uv,pixels,width,height}
}

// A broad bias fold pulls away from the placket. Preserve an uninterrupted
// light return on the compressed side of each panel, above the waistband.
// The ivory bib only shows a shorter fan between the waistcoat facings.
function shirtDraft(ivory){
  return brush(ivory?[
    [11,1199,52,1180,-13,6,.46],[-51,1185,-9,1176,7,5,.42],
    [-50,1196,-11,1185,-11,-1,.34],[11,1173,42,1182,6,2,.37],
    [-8,1200,-42,1221,10,4,.35],[10,1210,52,1225,-13,1,.36],
    [17,1176,26,1244,-6,3,.27],[-18,1172,-27,1233,7,-1,.27]
  ]:[
    [-18,1217,-56,1158,-27,2,.55],[10,1213,50,1154,34,-1,.57],
    [-14,1196,-39,1142,16,2,.38],[-38,1179,-46,1152,7,0,.19],
    [10,1190,34,1142,-14,-1,.34],
    [24,1131,5,1150,10,-2,.23],[46,1130,8,1137,-6,3,.44],
    [-46,1138,-5,1126,-9,4,.42],[-58,1121,-37,1130,5,3,.50],
    [-75,1129,-98,1145,9,2,.44],[73,1125,99,1143,-10,-1,.43],
    [76,1144,91,1173,-13,3,.39],[-83,1142,-95,1210,-10,4,.39],
    [85,1212,95,1285,16,-3,.30],[-85,1212,-95,1285,-16,3,.30]
  ])
}

export function shirtShadows(p,ivory){
  const uv=new Float32Array(2*p.count)
  // Keep the reverse panel in a separate half of the map. The shared
  // side seams fall outside the painting, so no seam cuts are needed.
  const span=ivory?160:288,height=ivory?640:1280,width=ivory?384:640
  for(let i=0;i<p.count;i++){
    const x=1000*p.getX(i),y=(1000*p.getY(i)-1080)/320,z=1000*p.getZ(i)-6
    // Put the neckline against the blank centre margin and turn the
    // shared side rows into the unpainted seam allowance at either edge.
    const turn=ivory?0:ease(34,13,Math.abs(z))*ease(48,67,Math.abs(x))
    const edge=Math.max(Math.abs(x),119)
    uv[2*i]=.5+(x+(Math.sign(x)*edge-x)*turn)/span
    uv[2*i+1]=ivory?y:(z>0?y*.5:1-y*.5)
  }
  const front=shirtDraft(ivory)
  const reverse=brush([[-75,1130,-33,1177,15,4,.28],[55,1128,80,1168,-8,-2,.29],
    [-50,1135,21,1129,-10,-4,.29],[17,1295,31,1167,10,1,.26],
    [-14,1297,-34,1175,-9,-2,.27]])
  const pixels=Buffer.alloc(height*(width+1))
  for(let j=0;j<height;j++){
    const v=(j+.5)/height,back=!ivory&&v>.5
    const y=1080+320*(ivory?v:1-Math.abs(2*v-1))
    const lines=(back?reverse:front).filter(f=>y>=f.min&&y<=f.max)
    for(let i=0;i<width;i++){
      const x=((i+.5)/width-.5)*span,w=Math.abs(x)
      const turn=back?1294+8*bell(x/50):ivory?1187:1161
      const lip=back?.28*bell((y-turn+2)/2.6)*ease(95,70,w):
        .28*bell((w-(ivory?9.6:12.3))/1.3)*ease(turn-39,turn-14,y)*ease(1322,1258,y)
      const press=back?1:ease(ivory?7:9,ivory?12:13,w)
      const fold=pigment(lines,x,y)*press
      pixels[j*(width+1)+1+i]=Math.round(255*(1-.51*Math.max(lip,fold)))
    }
  }
  return {uv,pixels,width,height}
}
