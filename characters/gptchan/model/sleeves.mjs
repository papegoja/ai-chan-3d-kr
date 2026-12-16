// The sleeve template extends farther from the ribs. Take up the inside of the
// sleeve, keep the slack around the outside and centre the cuff on the
// glove. All distances in the fitting map are millimetres.
function ramp(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

function drape(x,y,z){
  const u=Math.abs(x),cap=ramp(1160,1310,y),cuff=ramp(997,915,y)
  const inside=ramp(180,138,u+.24*(y-1088))
  const elbow=ramp(885,983,y)*ramp(1230,1170,y)
  const crown=13*ramp(1260,1320,y)*ramp(141,103,u)
  const seam=2*ramp(1175,1240,y)*ramp(153,101,u)
  const outer=15*ramp(1105,1190,y)*ramp(94,164,u)
  const ease=ramp(1165,1240,y)*((35+1.6*ramp(120,149,u))*ramp(-48,20,z)-8)
  // Taper the outer sleeve along the arm. Leave room on its front
  // and back edges where the deltoid moves into the cloth in a sprint.
  const taper=12*ramp(1130,1230,y)*ramp(162,195,u+.24*(y-1220))
  const rear=7*ramp(1150,1210,y)*ramp(1315,1270,y)*ramp(106,147,u)*ramp(-43,-61,z)
  // Raise the outer cap under the hood and dip the inner edge into the
  // facing. Keep the inner sleeve behind the chest panel during a swing.
  const capLift=ramp(1240,1315,y)
  const roll=(4*ramp(114,92,u)-.8)*capLift*ramp(137,89,u)
  const facing=(2.8+1.75*ramp(1308,1265,y))*ramp(1215,1265,y)*ramp(141,104,u)*ramp(-12,20,z)
  return [
    x+Math.sign(x)*(5.5*cuff+2*cap+crown+roll+seam+outer-taper-elbow*(5+29*inside)),
    y+30*cap+(2.75-7.5*ramp(117,91,u))*capLift-11*cuff,
    z+5*cuff+ease+3.6*elbow+rear-facing
  ]
}

function follow(joints,weights,start,bone,influence){
  if(influence<=0)return
  let lane=start
  for(let j=start;j<start+4;j++){
    if(joints[j]===bone){lane=j;break}
    if(weights[j]<weights[lane])lane=j
  }
  let remain=1
  for(let j=start;j<start+4;j++)if(j!==lane){
    weights[j]*=1-influence
    remain-=weights[j]
    if(!weights[j])joints[j]=0
  }
  joints[lane]=bone
  weights[lane]=remain
}

export function fitSleeve(part,pieces){
  const {positions,normals,joints,weights,bones,material}=part
  for(let i=0,j=0;i<positions.length;i+=3,j+=4){
    const x=1000*positions[i],y=1000*positions[i+1],z=1000*positions[i+2]
    const v=drape(x,y,z)
    const side=x>0?'Left':'Right'
    // Keep the crown on the yoke and carry the compressed elbow folds
    // with the forearm so they stay clear through deep bends.
    const crown=.56*ramp(1225,1330,v[1])*ramp(103,140,Math.abs(v[0]))
    if(crown>0)follow(joints,weights,j,bones.indexOf(side+'Shoulder'),crown)
    if(y<1118&&y>922){
      const bend=.84*ramp(-16,30,z)*ramp(1118,1008,y)
      follow(joints,weights,j,bones.indexOf(side+'LowerArm'),bend)
    }
    // Inverse transpose. Both x and y now vary across the cap.
    // Only depth depends on z, so the remaining system is 2 by 2.
    const [a,b,c]=drape(x+.001,y,z),[d,e,f]=drape(x,y+.001,z)
    const nz=normals[i+2]*.001/(drape(x,y,z+.001)[2]-v[2])
    const rx=.001*normals[i]-nz*(c-v[2]),ry=.001*normals[i+1]-nz*(f-v[2])
    const det=(a-v[0])*(e-v[1])-(b-v[1])*(d-v[0])
    const nx=(rx*(e-v[1])-ry*(b-v[1]))/det
    const ny=(ry*(a-v[0])-rx*(d-v[0]))/det
    const len=Math.hypot(nx,ny,nz)
    normals[i]=nx/len
    normals[i+1]=ny/len
    normals[i+2]=nz/len
    for(let k=0;k<3;k++)positions[i+k]=v[k]/1000
  }
  if(material.name==='Sleeve • spiral blue'||material.name==='Sleeve • thread'){
    embroider(part,pieces.find(p=>p.material.name==='Sleeve • pearl nylon'&&p.positions[0]>0))
  }
}

// Intersect a ray from the left side of the garment with its outermost
// triangle. The badge lies entirely on the outward-facing sleeve.
function project({positions:p,indices:idx},y,z){
  let hit
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3
    const dy=y-p[a+1],dz=z-p[a+2]
    const by=p[b+1]-p[a+1],bz=p[b+2]-p[a+2],cy=p[c+1]-p[a+1],cz=p[c+2]-p[a+2]
    const det=by*cz-cy*bz
    if(Math.abs(det)<1e-12)continue
    const wb=(dy*cz-cy*dz)/det,wc=(by*dz-dy*bz)/det,wa=1-wb-wc
    if(Math.min(wa,wb,wc)<0)continue
    const x=p[a]*wa+p[b]*wb+p[c]*wc
    if(!hit||x>hit.x)hit={x,tri:[a,b,c],w:[wa,wb,wc]}
  }
  if(!hit)throw new Error('Sleeve badge outside fitted panel')
  return hit
}

// Resizing in place would sink the spiral into the cloth at the sides.
// Reproject the corners, preserve the embroidered lip and interpolate
// skin weights from the underlying nylon to travel with the arm.
function embroider({far,material,positions,normals,joints,weights},nylon){
  const thread=material.name==='Sleeve • thread'
  for(let i=0,j=0;i<positions.length;i+=3,j+=4){
    const y=positions[i+1],z=positions[i+2]
    const q=project(nylon,y,z)
    const py=1.241+(y-1.252)*.90,pz=-.004+(z+.003)*.75
    const h=project(nylon,py,pz)
    const relief=thread ? (far ? .0042 : .0027) : Math.min(.0017,Math.max(.0001,positions[i]-q.x))
    positions[i]=h.x+relief
    positions[i+1]=py
    positions[i+2]=pz
    const mixed=new Map()
    for(let t=0;t<3;t++){
      for(let k=0;k<3;k++){
        normals[i+k]+=h.w[t]*nylon.normals[h.tri[t]+k]-q.w[t]*nylon.normals[q.tri[t]+k]
      }
      const base=h.tri[t]/3*4
      for(let k=base;k<base+4;k++)if(nylon.weights[k]>0){
        const b=nylon.joints[k]
        mixed.set(b,(mixed.get(b)||0)+h.w[t]*nylon.weights[k])
      }
    }
    const length=Math.hypot(normals[i],normals[i+1],normals[i+2])
    for(let k=0;k<3;k++)normals[i+k]/=length
    const items=[...mixed].sort((a,b)=>b[1]-a[1]).slice(0,4)
    const sum=items.reduce((s,p)=>s+p[1],0)
    for(let k=0;k<4;k++){
      joints[j+k]=items[k]?.[0]||0
      weights[j+k]=(items[k]?.[1]||0)/sum
    }
  }
}
