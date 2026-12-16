import assert from 'node:assert/strict'
// Widen and lower the cuff and carry the glove with it. The wrist and
// knuckles rotate on the hand skeleton. Ease off the
// translation over the palm so the fingertips can curl on a full stride.
export function fitWrists(source){
  const {doc,bin}=source
  const scale=doc.scenes[0].extras.drawingUnitsToMeters
  assert(scale>0)
  const vec3=a=>{
    const v=doc.bufferViews[a.bufferView]
    assert(a.type==='VEC3'&&a.componentType===5126&&!a.sparse&&(v.byteStride??12)===12)
    return new Float32Array(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),3*a.count)
  }
  const nodes=doc.nodes.filter(n=>/\/(Wrist wrap|Half gloves)$/.test(n.extras?.sourceGroup))
  assert.equal(nodes.length,20)
  const seen=new Set()
  for(const node of nodes)for(const {attributes,targets} of doc.meshes[node.mesh].primitives){
    assert(node.skin===0&&!targets&&!seen.has(attributes.POSITION))
    seen.add(attributes.POSITION)
    const a=doc.accessors[attributes.POSITION],b=doc.accessors[attributes.NORMAL]
    const p=vec3(a),n=vec3(b)
    assert.equal(p.length,n.length)
    // The reduced sleeve has long chords across its inner edge. Ease
    // that lining out over the wrist without moving the printed wrap.
    const lining=node.extras.sourceGroup.endsWith('/Half gloves')&&nodes.some(o=>
      o.name==='Fingerless glove'&&doc.accessors[doc.meshes[o.mesh].primitives[0].attributes.POSITION].count<200)
    for(let i=0;i<p.length;i+=3){
      if(node.extras.sourceGroup.endsWith('/Half gloves')&&p[i+1]<.859){
        fitHand(p,n,i,scale)
      }
      const side=Math.sign(p[i]),x=p[i]-.2225*side,y=p[i+1],z=p[i+2]-.0291
      const u=Math.min(1,Math.max(0,(y-.787)/.093))
      const t=u*u*(3-2*u),dt=6*u*(1-u)/.093
      const v=Math.min(1,Math.max(0,(.785-y)/.056))
      const h=v*v*(3-2*v),dh=-6*v*(1-v)/.056
      const sx=1+.24*t,sz=1+.24*t
      p[i]+=.0025*side+.003*side*t+.24*t*x
      p[i+1]-=.011+.022*t+.005*h
      p[i+2]+=.0025+.0024*t+.24*t*z
      // Inverse transpose of the position warp, including both tapers.
      let ax=n[i],ay=n[i+1],az=n[i+2]
      if(lining&&p[i+1]>.805){
        const q=Math.min(1,(p[i+1]-.805)/.040)
        const f=q*q*(3-2*q),df=6*q*(1-q)/.040
        const dx=.114*(p[i]-.228*side)-.0012*side,dz=.103*(p[i+2]-.034)
        p[i]+=f*dx
        p[i+2]+=f*dz
        ax/=1+.114*f
        az/=1+.103*f
        ay-=df*(dx*ax+dz*az)
      }
      const nx=ax/sx,nz=az/sz
      const ny=(ay-dt*((.24*x+.003*side)*nx+(.24*z+.0024)*nz))/(1-.022*dt-.005*dh)
      const len=Math.hypot(nx,ny,nz)
      n[i]=nx/len
      n[i+1]=ny/len
      n[i+2]=nz/len
    }
    for(const [attr,v] of [[a,p],[b,n]]){
      attr.min=[Infinity,Infinity,Infinity]
      attr.max=[-Infinity,-Infinity,-Infinity]
      for(let i=0;i<v.length;i++){
        attr.min[i%3]=Math.min(attr.min[i%3],v[i])
        attr.max[i%3]=Math.max(attr.max[i%3],v[i])
      }
    }
  }
  tailor(source,nodes)
}

// Work in the hand frame, shared by leather, hems, nails
// and skin. U runs across the row of knuckles, V to the fingertips and
// D towards the back of the hand. Solve for V and thumb adduction first
// so both LODs can sample exactly the same field without vertex labels.
function rise(lo,hi,x){
  const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)))
  return t*t*(3-2*t)
}
const bell=x=>Math.exp(-x*x)
function moveHand(X,Y,Z){
  const s=Math.sign(X)
  let u=0,v=(777-Y)/1.02,d,c,b
  for(let j=0;j<9;j++){
    const a=1.22-.238*rise(0,58,v)+(s<0?.04:0)
    c=Math.cos(a);b=Math.sin(a)
    const bend=rise(56,117,v),thumb=rise(-17,-29,u)*rise(13,65,v)
    const lean=.141*Math.min(v,61)+(s<0?5.5:1.65)*rise(8,58,v)-14.5*rise(67,123,v)
    const x=s*X-201-lean-5.9*thumb,z=Z-28-.15*v-(s<0?9:10.8)*bend
    u=c*x-b*z
    d=b*x+c*z
    v=(777-Y+.12*x+2.25*bend)/1.02
  }
  const gate=rise(14,39,v)
  // Palm heel pads separated by a shallow hollow, arched back,
  // thumb saddle and the four staggered heads of the metacarpals.
  const front=rise(0,-9,d),back=rise(0,7,d)
  const thumb=rise(-25,-31,u+.31*d)*(1-rise(82,92,v))
  let du=-u*.058*bell((v-28)/20)-thumb*5.2*rise(22,49,v)
  let dv=thumb*(1.7*rise(46,74,v))
  let dd=front*bell((v-33)/15)*(2.6*bell(u/8)-1.9*bell((u-14)/8)-2.1*bell((u+13)/10))
    +back*bell((v-47)/18)*(1.2-.008*u*u)
    -thumb*(4.7*rise(27,49,v)-1.65*rise(57,78,v))
  let sum=0,U=0,D=0,V=0
  for(const [root,pip,dip,end,flare,curl,reach] of [
    [-18.7,83.75,99.1,112.37,-1.3,3.5,1.9],
    [-6,88.3,106.7,121.83,-.35,-.6,0],
    [6.35,85.1,102.31,116.21,.32,-3,-1.2],
    [18,77.34,91.55,106.61,1.25,-4.4,-4.2]
  ]){
    const mcp=54-(root>12?5:0)
    const center=root+(root>12?4.6:root>0?1.3:root<-12?-1.0:.37)*rise(mcp,dip,v)
    const across=u-center,weight=bell(across/3.55)
    dd+=bell(across/4.8)*bell((v-mcp)/7.6)*(1.05*back-.8*front)
    dv-=.82*bell((v-mcp-10)/5)*bell((Math.abs(across)-6.3)/2.4)
    const t=rise(mcp+5,end-3,v),flex=.24*rise(mcp+8,pip,v)+.76*rise(pip,end,v)
    const joint=bell((v-pip)/3.9)+.8*bell((v-dip)/3.4)
    const taper=.054*joint-.05*rise(pip,end,v)
    U+=weight*(flare*t+across*taper)
    D+=weight*curl*flex
    V+=weight*reach*t
    sum+=weight
  }
  // Separate wrist adduction from finger flexion. The inherited palm
  // turn and longitudinal sweep otherwise carry every distal joint
  // sideways towards the thumb, even on a tightly curled fist.
  const drift=14.5*c*rise(67,123,v)+b*((s<0?9:10.8)*rise(56,117,v)+.15*Math.max(0,v-59))
  const digits=(1-thumb)*rise(48,69,v)
  du+=digits*(.76*drift+U/sum)
  dd+=digits*D/sum
  dv+=digits*V/sum
  return [X+s*gate*(c*du+b*dd),Y-gate*dv,Z+gate*(c*dd-b*du)]
}

// Transport split normals by the cofactor of the same spatial warp.
// Independent of tessellation, including the decimated material seams.
function fitHand(p,n,i,scale){
  const q=[p[i]/scale,p[i+1]/scale,p[i+2]/scale]
  const newPoint=moveHand(...q)
  const [a,b,c]=q.map((x,k)=>{
    const h=.01
    q[k]=x+h
    const plus=moveHand(...q)
    q[k]=x-h
    const minus=moveHand(...q)
    q[k]=x
    return plus.map((y,j)=>(y-minus[j])/(2*h))
  })
  const nx=n[i],ny=n[i+1],nz=n[i+2]
  for(let k=0;k<3;k++){
    const l=(k+1)%3,m=(k+2)%3
    p[i+k]=scale*newPoint[k]
    n[i+k]=nx*(b[l]*c[m]-b[m]*c[l])+ny*(c[l]*a[m]-c[m]*a[l])+nz*(a[l]*b[m]-a[m]*b[l])
  }
}

// The hand template uses separate meshes for each material. The resulting hem
// loops have different counts than their finger and leather neighbours.
// Rebuild the five bands using the actual edge samples on BOTH sides.
// Sharing all four weights at each edge keeps them closed as fingers move.
function tailor(source,nodes){
  const {doc,bin}=source
  const chunks=[bin]
  let length=bin.length
  const types={5126:Float32Array,5123:Uint16Array,5121:Uint8Array}
  function unpack(node){
    const p=doc.meshes[node.mesh].primitives[0]
    const table={...p.attributes,INDEX:p.indices}
    const attr={}
    for(const [key,id] of Object.entries(table)){
      const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
      const count=Number(a.type.slice(-1))||1,Type=types[a.componentType]
      assert(!v.byteStride||v.byteStride===count*Type.BYTES_PER_ELEMENT)
      attr[key]=new Type(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*count)
    }
    const verts=[]
    for(let i=0;i<attr.POSITION.length/3;i++){
      const v={}
      for(const [key,id] of Object.entries(p.attributes)){
        const width=Number(doc.accessors[id].type.slice(-1))
        v[key]=Array.from(attr[key].subarray(i*width,i*width+width))
      }
      verts.push(v)
    }
    return {table,verts,index:Array.from(attr.INDEX)}
  }
  function repack({table,verts,index}){
    for(const [key,id] of Object.entries(table)){
      const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],Type=types[a.componentType]
      const values=key==='INDEX'?index:verts.flatMap(p=>p[key])
      const data=new Type(values),width=Number(a.type.slice(-1))||1
      if(a.min||a.max){
        a.min=Array(width).fill(Infinity);a.max=Array(width).fill(-Infinity)
        for(let j=0;j<data.length;j++){
          a.min[j%width]=Math.min(a.min[j%width],data[j])
          a.max[j%width]=Math.max(a.max[j%width],data[j])
        }
      }
      a.count=data.length/width;a.byteOffset=0
      v.byteOffset=length;v.byteLength=data.byteLength
      const bytes=Buffer.alloc(Math.ceil(v.byteLength/4)*4)
      Buffer.from(data.buffer).copy(bytes)
      chunks.push(bytes)
      length+=bytes.length
    }
  }
  function rims({index:I,verts}){
    const edges=new Set(),next=new Map(),result=[]
    for(let i=0;i<I.length;i++){
      const a=I[i],b=I[i%3===2?i-2:i+1]
      if(!edges.delete(b+','+a))edges.add(a+','+b)
    }
    for(const e of edges)next.set(...e.split(',').map(Number))
    while(next.size){
      let i=next.keys().next().value
      const loop=[]
      while(next.has(i)){
        loop.push(verts[i])
        const k=i
        i=next.get(i);next.delete(k)
      }
      assert(loop[0]===verts[i])
      const centre=[0,1,2].map(k=>loop.reduce((t,v)=>t+v.POSITION[k],0)/loop.length)
      result.push({loop,centre})
    }
    return result
  }
  for(const side of ['Right','Left']){
    const pick=name=>unpack(nodes.find(n=>n.name===name&&n.extras.sourceGroup.endsWith('/'+side+' arm/Half gloves')))
    const skin=pick('Fingers'),leather=pick('Fingerless glove'),hem=pick('Turned hems')
    const fingers=rims(skin),glove=rims(leather)
    assert(fingers.length===5&&glove.length===6)
    hem.verts=[];hem.index=[]
    for(const a of fingers){
      const dist=b=>Math.hypot(...b.centre.map((x,k)=>x-a.centre[k]))
      glove.sort((u,v)=>dist(u)-dist(v))
      const b=glove.shift()
      assert(dist(b)<.013)
      const A=a.loop,B=b.loop.reverse(),m=A.length,n=B.length
      // Pick a shortest non-crossing sequence of bridges by a monotone
      // path on the product of the loops. Try every possible initial edge.
      let best=Infinity,faces
      for(let start=0;start<n;start++){
        const row=n+1,cost=new Float64Array((m+1)*row),step=new Uint8Array(cost.length)
        for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
          if(!i&&!j)continue
          const k=i*row+j
          const u=i?cost[k-row]:Infinity,v=j?cost[k-1]:Infinity
          const x=A[i%m].POSITION,y=B[(j+start)%n].POSITION
          cost[k]=Math.min(u,v)+x.reduce((s,t,l)=>s+(t-y[l])**2,0)
          step[k]=u<v?1:0
        }
        if(cost.at(-1)>=best)continue
        best=cost.at(-1);faces=[]
        let i=m,j=n
        while(i||j){
          const x=i%m,y=m+(j+start)%n
          if(step[i*row+j])faces.push(x,--i,y)
          else faces.push(x,m+(--j+start)%n,y)
        }
      }
      const base=hem.verts.length
      hem.verts.push(...A,...B)
      hem.index.push(...faces.map(i=>i+base))
    }
    // The print gets a matching perimeter cut directly from its leather.
    const print=pick('Cobalt print'),rim=glove[0].loop
    print.verts=rim.slice()
    const center=print.verts.length
    const middle={}
    for(const key of Object.keys(rim[0])){
      middle[key]=rim[0][key].map((_,k)=>rim.reduce((s,p)=>s+p[key][k],0)/center)
    }
    const n=middle.NORMAL,l=Math.hypot(...n)
    middle.NORMAL=n.map(x=>x/l)
    middle.JOINTS_0=rim[0].JOINTS_0
    middle.WEIGHTS_0=rim[0].WEIGHTS_0
    print.verts.push(middle)
    print.index=[]
    for(let i=0;i<center;i++)print.index.push(center,(i+1)%center,i)

    const neighbours=new Map()
    for(const m of [leather,hem,skin,print]){
      const {index:I,verts:v}=m
      for(let j=0;j<I.length;j++){
        const a=v[I[j]],b=v[I[j%3===2?j-2:j+1]]
        if(!neighbours.has(a))neighbours.set(a,new Set())
        neighbours.get(a).add(b)
      }
    }
    // A few relaxation steps remove inherited folds in the finger webs.
    // Only the thumb saddle gets the extended pass. Lock both hem heights
    // to keep the rolled leather edges level, and leave the print corners.
    const held=new Set(hem.verts)
    for(let i=0;i<12;i++){
      const next=new Map()
      for(const [v,adj] of neighbours){
        const [x,y,z]=v.POSITION
        const saddle=rise(.77,.789,y)*rise(.042,.063,z)*rise(.197,.21,Math.abs(x))
        const f=.54*rise(.75,.772,y)*(1-rise(.80,.82,y))*(i<3?1:saddle)
        if(!f||rim.includes(v))continue
        next.set(v,v.POSITION.map((q,k)=>{
          if(k===1&&held.has(v))return q
          return q*(1-f)+[...adj].reduce((s,p)=>s+p.POSITION[k],0)*f/adj.size
        }))
      }
      for(const [v,p] of next)v.POSITION=p
    }
    // Ease the thumb web and the inside of the first finger bends.
    // Requantize to the existing normalized four-byte weight format.
    for(let pass=0;pass<6;pass++){
      const next=new Map()
      for(const [v,adj] of neighbours){
        const [,y,z]=v.POSITION
        const saddle=rise(.766,.789,y)*rise(.044,.061,z)*(1-rise(.803,.818,y))
        const bend=pass===0 ? .44*rise(.737,.746,y)*rise(.786,.764,y) : 0
        const f=.6*Math.max(saddle,bend)
        if(!f)continue
        const sum=new Map()
        function add(q,t){
          q.WEIGHTS_0.forEach((w,i)=>{
            const id=q.JOINTS_0[i]
            if(w)sum.set(id,(sum.get(id)||0)+w*t)
          })
        }
        add(v,1-f)
        for(const q of adj)add(q,f/adj.size)
        const a=[...sum].sort((a,b)=>b[1]-a[1]).slice(0,4)
        const total=a.reduce((s,p)=>s+p[1],0)
        const weights=[0,0,0,0],joints=[0,0,0,0]
        a.forEach(([id,w],i)=>{
          weights[i]=Math.round(255*w/total)
          if(weights[i])joints[i]=id
        })
        weights[0]+=255-weights.reduce((a,b)=>a+b,0)
        next.set(v,{WEIGHTS_0:weights,JOINTS_0:joints})
      }
      for(const [v,attr] of next)Object.assign(v,attr)
    }
    // Refit normals across the welded boundaries before splitting
    // materials again. Leave the smoother nail bed and wrist untouched.
    const normals=new Map()
    for(const m of [leather,hem,skin,print]){
      for(let i=0;i<m.index.length;i+=3){
        const face=m.index.slice(i,i+3).map(k=>m.verts[k])
        const [a,b,c]=face.map(v=>v.POSITION)
        const axis=a.map((x,k)=>{
          const j=(k+1)%3,l=(k+2)%3
          return (b[j]-a[j])*(c[l]-a[l])-(b[l]-a[l])*(c[j]-a[j])
        })
        const len=Math.sqrt(Math.hypot(...axis))
        for(const v of face){
          if(!normals.has(v))normals.set(v,[0,0,0])
          const n=normals.get(v)
          axis.forEach((x,k)=>n[k]+=x/len)
        }
      }
    }
    for(const [v,n] of normals){
      const y=v.POSITION[1]
      const f=.74*rise(.747,.771,y)*rise(.834,.804,y)
      if(!f)continue
      const len=Math.hypot(...n)
      const blended=v.NORMAL.map((x,k)=>x*(1-f)+f*n[k]/len)
      v.NORMAL=blended.map(x=>x/Math.hypot(...blended))
    }
    for(const m of [leather,hem,skin,print])repack(m)
  }
  source.bin=Buffer.concat(chunks)
  doc.buffers[0].byteLength=length
}
