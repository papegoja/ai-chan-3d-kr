// Alternate diagonals in the slivers left between protected source vertices.
// Score each candidate by its worst signed altitude over the fitted poses.
import {Vector3} from 'three'
export function retriangulate(I,probes,ids){
  const n=probes[0].attributes.position.count
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3()
  function score(i,j,k){
    if(ids){i=ids[i];j=ids[j];k=ids[k]}
    let x=Infinity
    for(const {attributes:{position:p,normal:w}} of probes){
      a.fromBufferAttribute(p,i)
      b.fromBufferAttribute(p,j).sub(a)
      c.fromBufferAttribute(p,k).sub(a)
      const len=Math.max(b.length(),c.length(),b.distanceTo(c))
      d.crossVectors(b,c)
      x=Math.min(x,d.dot(a.fromBufferAttribute(w,i))/len)
    }
    return x
  }
  function next(r){return r%3===2?r-2:r+1}
  const edge=new Map()
  function set(r){edge.set(I[r]*n+I[next(r)],r)}
  for(let r=0;r<I.length;r++)set(r)
  function put(r,i,j,k){
    I[r]=i;I[next(r)]=j;I[next(next(r))]=k
    set(r);set(next(r));set(next(next(r)))
  }
  for(let pass=0;pass<4;pass++){
    let count=0
    for(let f=0;f<I.length;f+=3){
      if(score(I[f],I[f+1],I[f+2])>.000135)continue
      let best=.000135,pick
      for(let r=f;r<f+3;r++){
        const i=I[r],j=I[next(r)],k=I[next(next(r))]
        const t=edge.get(j*n+i)
        if(t===undefined)continue
        const l=I[next(next(t))]
        if(edge.has(k*n+l)||edge.has(l*n+k))continue
        const worth=Math.min(score(k,i,l),score(k,l,j))
        if(worth>best){best=worth;pick={r,t,i,j,k,l}}
      }
      if(!pick)continue
      const {r,t,i,j,k,l}=pick
      edge.delete(i*n+j);edge.delete(j*n+i)
      put(r,k,i,l);put(t,k,l,j)
      count++
    }
    console.log('swaps',count)
    if(!count)return
  }
}
