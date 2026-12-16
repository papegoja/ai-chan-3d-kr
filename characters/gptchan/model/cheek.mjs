// Shape the turn below the far eye after fitting the individual portrait.
// Intersect the shell at millimetre intervals to separate the envelope
// from vertex density, UV seams, the lash line and overlying hair.
const bell=(x,r)=>Math.exp(-x*x/(r*r))
function ease(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

function envelope(p,index,origin){
  const yaw=44*Math.PI/180,c=Math.cos(yaw),s=Math.sin(yaw)
  const rows=Array(68).fill(-Infinity)
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
    const a=index[i+k]*3,b=index[i+(k+1)%3]*3
    const start=origin-p[a+1]*1000+12,end=origin-p[b+1]*1000+12
    if(start===end)continue
    const top=Math.min(rows.length-1,Math.floor(Math.max(start,end)))
    for(let j=Math.max(0,Math.ceil(Math.min(start,end)));j<=top;j++){
      const t=(j-start)/(end-start)
      const x=p[a]*(1-t)+p[b]*t,z=p[a+2]*(1-t)+p[b+2]*t
      rows[j]=Math.max(rows[j],(c*Math.abs(x)+s*z)*1000)
    }
  }
  if(!rows.every(Number.isFinite))throw new Error('Incomplete cheek section')
  // The residual removes short changes of direction. A separate broad
  // arc controls the volume through the middle of the cheek.
  return rows.map((value,i)=>{
    let sum=0,total=0
    for(let j=0;j<rows.length;j++){
      const w=bell(i-j,10.2)
      sum+=rows[j]*w
      total+=w
    }
    return sum/total-value
  })
}

export function cheekField(head,index,gemini=false){
  const origin=gemini?1493:1487,width=gemini?1.23:1
  const correction=envelope(head,index,origin)
  function amount(x,y,z){
    const d=origin-y,r=Math.abs(x)/width
    if(d<=-10||d>=51||r<=25||r>=70||z<=39*width)return 0
    const socket=ease(13,6,d)
    const weight=ease(25+28*socket,43+14*socket,r)*ease(70,62,r)*ease(39,61,z/width)
    const row=d+12,i=Math.floor(row),t=row-i
    const smooth=correction[i]*(1-t)+correction[i+1]*t
    const roll=2.29*bell(d-33,13)+.34*bell(d-10,8)+(gemini?.83*bell(d-24,13):0)
    return weight*ease(-10,-3,d)*ease(51,38,d)*(smooth+roll)
  }
  // The lower rim, eye whites and every blink endpoint share this
  // mapping. Otherwise the volume added to the skin buries their ink.
  return function apply(p,n,deltas){
    deform(p,n,deltas,amount,.65,.76)
  }
}

// The forward cheek flattens into a different part of the jaw when
// viewed just off centre. Ease that transition below the socket without
// shifting the mouth, changing head depth or lifting the lower lid.
export function sidePlane(p,n,deltas,gemini=false){
  function shift(x,y,z){
    const a=Math.abs(x)
    if(y<=1410||y>=1474||a<=24||z<=16)return 0
    const mask=ease(gemini?1420:1410,1427,y)*ease(1474,1467,y)*ease(24,38,a)*ease(16,32,z)
    if(gemini){
      const hollow=2.30*bell(y-1453,10)*bell(z-69,29)*bell(a-67,13)
      const crest=1.27*bell(y-1461,6)*bell(z-76,17)*bell(a-79,10)
      return mask*(hollow-crest)
    }
    const jaw=1.94*bell(y-1430,19)*bell(z-52,33)
    const hollow=2.6*bell(y-1451,12.75)*bell(z-70,21)
    const crest=1.25*bell(y-1460.4,4.5)*bell(z-70,16)
    return mask*(jaw+hollow-crest)
  }
  deform(p,n,deltas,shift,1,0)
}

function deform(p,n,deltas,amount,across,v){
  for(let i=0;i<p.length;i+=3){
    const x=p[i]*1000,y=p[i+1]*1000,z=p[i+2]*1000
    const move=amount(x,y,z)
    if(y<1410||y>1518)continue
    const u=Math.sign(x)*across
    for(const delta of deltas){
      const a=delta[i],b=delta[i+1],c=delta[i+2]
      if(a===0&&b===0&&c===0)continue
      const change=(amount(x+1000*a,y+1000*b,z+1000*c)-move)/1000
      delta[i]+=u*change
      delta[i+2]+=v*change
    }
    if(!move)continue
    p[i]+=u*move/1000
    p[i+2]+=v*move/1000
    // Inverse transpose for displacement along a fixed oblique axis.
    const h=.1
    const dx=(amount(x+h,y,z)-amount(x-h,y,z))/(2*h)
    const dy=(amount(x,y+h,z)-amount(x,y-h,z))/(2*h)
    const dz=(amount(x,y,z+h)-amount(x,y,z-h))/(2*h)
    const det=1+u*dx+v*dz
    if(!(det>0))throw new Error('Folded cheek surface')
    const w=(n[i]*u+n[i+2]*v)/det
    const nx=n[i]-dx*w,ny=n[i+1]-dy*w,nz=n[i+2]-dz*w
    const len=Math.hypot(nx,ny,nz)
    n.set([nx/len,ny/len,nz/len],i)
  }
}

export function fitCheeks(ctx){
  const head=ctx.nodes.find(n=>n.name==='Head shell')
  const fit=cheekField(ctx.attr(head,'POSITION').array,ctx.attr(head,'indices').array,ctx.tag==='gemini')
  for(const n of ctx.keep){
    if(n.mesh==null||!n.extras?.sourceGroup?.includes('/face/'))continue
    const {attributes:a,targets=[]}=ctx.prim(n)
    const pos=ctx.data(a.POSITION),normal=ctx.data(a.NORMAL)
    const ids=[...new Set(targets.map(t=>t.POSITION))]
    const deltas=ids.map(id=>ctx.data(id).slice())
    fit(pos,normal,deltas)
    if(ctx.tag==='gemini'&&n===head)sidePlane(pos,normal,deltas,true)
    a.POSITION=ctx.store(pos,'VEC3',true,34962)
    a.NORMAL=ctx.store(normal,'VEC3',false,34962)
    const outputs=deltas.map(d=>ctx.store(d,'VEC3',true,34962))
    for(const t of targets)t.POSITION=outputs[ids.indexOf(t.POSITION)]
  }
}
