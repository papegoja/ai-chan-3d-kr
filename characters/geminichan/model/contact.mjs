// Local bounce loss between layers of a garment. Approximate each triangle
// by a disk of equal area, indexed by its centre. Positions are in metres.
// Only pieces that move together can cast into one another's baked colour.
const radius=.016
const key=(x,y,z)=>Math.floor(x/radius)+128*(Math.floor(y/radius)+128*Math.floor(z/radius))
const nearby=[]
for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)
  nearby.push(x+128*(y+128*z))

function collect(ctx,n,grid){
  const p=ctx.attr(n,'POSITION').array,index=ctx.attr(n,'indices').array
  for(let i=0;i<index.length;i+=3){
    const a=3*index[i],b=3*index[i+1],c=3*index[i+2]
    const x=p[a],y=p[a+1],z=p[a+2]
    const u=p[b]-x,v=p[b+1]-y,w=p[b+2]-z
    const l=p[c]-x,m=p[c+1]-y,h=p[c+2]-z
    const nx=v*h-w*m,ny=w*l-u*h,nz=u*m-v*l
    const area2=Math.sqrt(nx*nx+ny*ny+nz*nz)
    if(area2<1e-10)continue
    const cx=x+(u+l)/3,cy=y+(v+m)/3,cz=z+(w+h)/3
    const id=key(cx,cy,cz)
    if(!grid.has(id))grid.set(id,[])
    grid.get(id).push({x:cx,y:cy,z:cz,nx,ny,nz,area2})
  }
}

// Cosine-weighted solid angle. A soft distance cutoff avoids discontinuities
// at the cell boundaries. The facing term is double sided for open trim.
function cover(grid,x,y,z,nx,ny,nz){
  const id=key(x,y,z)
  let sum=0
  for(const delta of nearby){
    const disks=grid.get(id+delta)
    if(!disks)continue
    for(const d of disks){
      const a=d.x-x,b=d.y-y,c=d.z-z
      const r=a*a+b*b+c*c
      if(r>=radius*radius||r<1e-8)continue
      const facing=a*nx+b*ny+c*nz-.00017
      if(facing<=0)continue
      const angle=Math.abs(a*d.nx+b*d.ny+c*d.nz)
      const falloff=1-r/(radius*radius)
      sum+=facing*angle*falloff*falloff/(r*(2*Math.PI*r+d.area2))
    }
  }
  return 1-Math.exp(-1.46*sum)
}

export function contact(ctx){
  const groups=new Map()
  for(const n of ctx.keep){
    if(n.mesh==null)continue
    const {piece,garment}=n.extras??{}
    if(!['blouse','vest','cravat','suspenders','ribbon','sleeve'].includes(piece)&&garment!=='skirt')continue
    const group=piece==='sleeve'?n.name.split(' ')[0]:'torso'
    if(!groups.has(group))groups.set(group,[])
    groups.get(group).push(n)
  }
  const tint=ctx.tag==='claude'?[.81,1,.99]:[.94,1,.77]
  for(const group of groups.values()){
    const grid=new Map()
    for(const n of group)collect(ctx,n,grid)
    for(const n of group){
      const kind=ctx.glb.materials[ctx.prim(n).material].extras?.finish
      const strength={Cotton:.46,Twill:.53,Silk:.48,Grosgrain:.44}[kind]
      if(!strength)continue
      const p=ctx.attr(n,'POSITION'),normal=ctx.attr(n,'NORMAL')
      const colors=ctx.attr(n,'COLOR_0')
      for(let i=0;i<p.count;i++){
        const shade=strength*cover(grid,p.getX(i),p.getY(i),p.getZ(i),
          normal.getX(i),normal.getY(i),normal.getZ(i))
        for(let k=0;k<3;k++)colors.array[colors.itemSize*i+k]*=1-shade*tint[k]
      }
    }
  }
}
