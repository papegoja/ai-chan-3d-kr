// Left temple ornament. The local x axis points towards the back of the
// head and z points out through the flower. All dimensions are millimetres.
import {
  BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute,
  Matrix4, SphereGeometry, TubeGeometry, Vector3
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {abs,cos,exp,PI,sin}=Math
const vec=(...xyz)=>new Vector3(...xyz)
const rad=PI/180
const bell=t=>exp(-t*t)
const mix=(a,b,t)=>new Color(a).lerp(new Color(b),Math.max(0,Math.min(1,t)))

// Use shared vertices for the cloth, piping and the dark line at its edge.
// This keeps the metallic thread registered with every fold.
function panel(batch,columns,rows,sample,reverse=false){
  const points=[],colors=[],faces=[]
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const [p,c]=sample(i/columns,j/rows)
    const d=points.length/3,a=d-columns-2,b=a+1,k=d-1
    p.toArray(points,points.length)
    c.toArray(colors,colors.length)
    if(i&&j){
      if(reverse)faces.push(a,k,b,b,k,d)
      else faces.push(a,b,k,b,d,k)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(points,3))
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  batch.push(g)
}

function bead(batch,p,x,y,z,hex,angle=0){
  const g=new SphereGeometry(1,10,7)
  g.scale(x,y,z).rotateZ(angle).translate(p.x,p.y,p.z)
  const rgb=[]
  for(let i=0;i<g.attributes.position.count;i++){
    const h=(g.attributes.normal.getY(i)+1)*.5
    mix(0x73442e,hex,.45+.55*h).toArray(rgb,rgb.length)
  }
  g.deleteAttribute('uv')
  g.setAttribute('color',new Float32BufferAttribute(rgb,3))
  batch.push(g)
}

function wire(batch,path,radius,hex){
  const g=new TubeGeometry(new CatmullRomCurve3(path),path.length*3,radius,6,false)
  const rgb=[],color=new Color(hex)
  for(let i=0;i<g.attributes.position.count;i++)color.toArray(rgb,rgb.length)
  g.deleteAttribute('uv')
  g.setAttribute('color',new Float32BufferAttribute(rgb,3))
  batch.push(g)
}

// A denser sampling of the selvedge makes the gilt stripes narrow and sharp.
const cross=[-1,-.986,-.963,-.93,-.915,-.8,-.63,-.47,-.32,-.16,0,.16,.32,.47,.63,.8,.915,.93,.963,.986,1]
function satin(batch,path,flip){
  panel(batch,cross.length-1,36,(u,t)=>{
    const w=cross[Math.round(u*(cross.length-1))]
    const [p,light]=path(w,t)
    const edge=abs(w)
    let shade=mix(0x270f20,0x83465a,light)
    if(edge>.99)shade=new Color(0x321624)
    else if(edge>=.93)shade=mix(0x855538,0xffdd9d,light+(edge===.963 ? .25 : -.12))
    else if(edge>.9)shade.lerp(new Color(0x180d17),.6)
    return [p,shade]
  },flip)
}

function bow(silk,gold){
  for(const side of [-1,1]){
    // Fold each wing back on itself. The inner surface falls into shadow
    // as the silk leaves the outer crest and returns to the gathered knot.
    satin(silk,(w,t)=>{
      const arc=sin(PI*t),fold=sin(2*PI*t)
      const crease=bell((w-.08)/.28)
      const spread=6+12*arc
      const x=side*(5+arc*(45+2*w-2*w*w))
      const y=arc*(7-side*10)+w*spread+3*fold
      // Lift the forward loop over the swept temple locks.
      const lift=side<0 ? 20*arc*arc : 0
      const z=-10+lift+14*fold+3*arc*(1-w*w)-4*crease*(1-arc)
      const gloss=.29*bell((t-.33+.047*w*w)/.076)
      const light=.16+gloss+.39*arc+.18*fold-.37*crease*(1-arc)-.16*w*w-.17*t
      return [vec(x,y,z),light]
    },side>0)

    // The longer streamer passes behind the shorter one at the knot.
    // Give both ends a shallow fishtail, with unequal points from the bias cut.
    const length=side>0?144:116
    const tail=(w,t)=>{
      const spread=6+8*Math.pow(t,.6)
      const x=side*(3+20*t+3*sin(t*PI))+21*t+spread*w
      const y=-6-(length-6)*t+(9*(1-abs(w))+side*3*w)*t**9
      const ripple=sin(7*t+side*.85)
      // Turn the free ends so the silk reads in both front and profile views.
      const twist=(4+3*sin(t*7+side))*sin(PI*.61*t)
      const z=-9+14*t+(side<0?17:2)*sin(PI*.72*t)+4*ripple+side*2+twist*w+2.3*(1-w*w)
      const light=.18+.35*t+.13*ripple+.18*bell((t-.36+.05*w)/.08)
                  +.25*bell((w+.27*ripple)/.45)-.17*w*w
      return [vec(x,y,z),light]
    }
    satin(silk,tail,true)
    if(side>0)for(const t of [.47,.57,.67]){
      const [p]=tail(-.12,t)
      p.z+=.29
      bead(gold,p,.86,1.85,.65,0xf5c47a,.18)
    }
  }
}

// A folded leaf has a raised middle vein and shallow lateral fluting.
// Its margins bend under the ivory corolla at the centre.
function leaf(gold,angle,length,width,bend){
  const a=angle*rad
  const point=(t,w)=>{
    const swell=sin(PI*t)
    const r=9+(length-9)*t
    const lateral=(.12+width*swell**.8)*w+bend*swell
    const z=.25+4*swell+1.5*t-abs(w)*swell*2.8+.35*sin(22*t-3*abs(w))*swell
    return vec(r*cos(a)-lateral*sin(a),r*sin(a)+lateral*cos(a),z)
  }
  panel(gold,8,12,(u,t)=>{
    const w=2*u-1
    const shine=.42+.16*w+.16*sin(22*t-3*abs(w))+.42*bell(w/.19)-.24*w**6
    return [point(t,w),mix(0x583023,0xffdb8b,shine)]
  },true)
  wire(gold,[0,.25,.5,.75,.96].map(t=>point(t,0)),.41,0xffdd9a)
}

function flower(ivory,gold){
  bead(gold,vec(0,0,-3),18,18,8,0xa5743c)
  for(const [a,l,b] of [[12,32,-2],[46,29,1],[83,34,-1],[124,28,2],[163,35,-2],
    [203,30,-1],[238,29,-2],[265,36,1],[304,30,-2],[335,27,1]])leaf(gold,a,l,l*.17,b)
  for(const side of [-1,1])for(const flip of [-1,1]){
    const branch=[[12,5,2],[19,9,4],[23,17,5],[29,20,4]].map(([x,y,z])=>vec(side*x,flip*y,z))
    wire(gold,branch,.7,0xd0934f)
    bead(gold,branch.at(-1),2.85,1.3,1.3,0xffdf97,side*flip*.5)
    bead(gold,branch[2],1.25,2.8,1.3,0xeeba71,side*flip*.26)
  }
  for(let k=0;k<5;k++){
    const a=(90+72*k)*rad
    // Each petal cups towards the stamens, then rolls its lip outwards.
    // One edge is lifted to overlap the next petal like a pinwheel.
    panel(ivory,12,16,(u,t)=>{
      const w=2*u-1,s=sin(PI*t)
      const r=1.2+(21+.7*cos(k*2))*t-2.6*w*w*s
      const d=w*(.18+8.8*(s**.64)*(.85+.35*t))
      const z=7+5*t-3.5*t**6+s*(3*w*w+1.55*w-1.65)+.78*bell(w/.19)*s
      const shade=.26+.58*t+.22*abs(w)+.11*bell(w/.19)-.16*bell((w+.32)/.22)*s
      const p=vec(r*cos(a)-d*sin(a),r*sin(a)+d*cos(a),z)
      return [p,mix(0xa26539,0xfff9ea,shade)]
    },true)
  }
  bead(gold,vec(0,0,8),6.1,6.1,3.9,0xd4984f)
  for(let i=0;i<11;i++){
    const angle=2*PI*i/11
    const h=15+1.3*cos(3*angle)
    const strand=[2.5,4.1,5.4].map((d,j)=>vec(d*cos(angle),d*sin(angle)+.54*j,10+j*(h-10)/2))
    wire(gold,strand,.44,0xc5893c)
    bead(gold,strand[2],1.31,.95,1.22,0xffdf95,angle)
  }
  bead(ivory,vec(0,.6,13),3.3,3.3,3.1,0xfff4d9)
}

export function ribbon(ctx,{center=[106,1583,10],yaw=41,tilt=6,scale=1.12}={}){
  const silk=[],gold=[],ivory=[]
  bow(silk,gold)
  flower(ivory,gold)
  const transform=new Matrix4().makeRotationY(yaw*rad)
    .multiply(new Matrix4().makeRotationX(-tilt*rad))
    .scale(vec(scale,scale,scale)).setPosition(...center)
  function add(parts,name,roughness,metalness){
    const geometry=mergeGeometries(parts)
    geometry.applyMatrix4(transform).scale(.001,.001,.001)
    ctx.add(name,geometry,0xffffff,'Head',{roughness,metalness})
  }
  add(silk,'Ribbon • aubergine silk',.42,.03)
  add(ivory,'Flower • ivory petals',.32,.08)
  add(gold,'Flower • gilt leaves and stamens',.31,.56)
}
