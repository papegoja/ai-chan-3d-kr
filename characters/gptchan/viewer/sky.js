import {DataTexture, LinearFilter, NoColorSpace} from 'three'

let sky
// Once per studio. In a DataTexture the first scanline is the ground side.
// All colours here are display values, as in the final compositing shader.
export function skyTexture(){
  if(sky)return sky
  const W=864,H=360, data=new Uint8ClampedArray(W*H*4)
  const lattice=new Float32Array(65536)
  let state=9341
  for(let i=0;i<lattice.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    lattice[i]=state/2147483648-1
  }
  const mix=(a,b,t)=>a+(b-a)*t
  const ease=t=>t*t*(3-2*t)
  const step=(a,b,v)=>ease(Math.max(0,Math.min(1,(v-a)/(b-a))))
  const glow=(x,y)=>Math.exp(-x*x-y*y)
  function noise(x,y){
    const i=Math.floor(x), j=Math.floor(y), p=i+j*256
    const a=ease(x-i),b=ease(y-j)
    return mix(mix(lattice[p&65535],lattice[(p+1)&65535],a),
               mix(lattice[(p+256)&65535],lattice[(p+257)&65535],a),b)
  }
  function mist(x,y){
    let sum=0,k=.52
    for(let i=0;i<5;i++){
      sum+=k*noise(x,y)
      const u=x
      x=1.81*u+1.06*y+13
      y=1.81*y-1.06*u-2
      k*=.53
    }
    return sum
  }
  for(let i=0;i<W;i++){
    const x=(i+.5)/H-1.2
    const bank=.405+.04*Math.cos(10*x+1.2)+.072*mist(x*6,70)
    const ridge=.657+.055*Math.sin(x*9)+.112*mist(7*x,32)
    const hill=.779+.047*Math.cos(x*8+1)+.071*mist(5*x,11)
    for(let j=0;j<H;j++){
      const y=(j+.5)/H
      const d=step(-.04,.70,y)
      let r=mix(55,243,d),g=mix(83,183,d),b=mix(137,168,d)
      function wash(R,G,B,a){r=mix(r,R,a);g=mix(g,G,a);b=mix(b,B,a)}
      const light=glow((x+.45)*2.5,(y-.35)*3.8)
      const cirrus=mist(x*3+7,y*30+x*8+2)
      wash(247,178,181,.38*step(.06,.53,cirrus)*step(.04,.42,y))
      wash(255,194,162,.56*light)
      // Two overlapping veils of vapour. Light catches the tops of
      // billows and breaks up into cooler shadow in the thicker parts.
      if(y>.14&&y<.65){
        const warp=mist(x*7,y*8+24)
        for(let layer=0;layer<2;layer++){
          const cloud=mist(x*10+.53*warp+20*layer,y*12-.52*warp)
          const z=y-bank-.115*layer+.125*warp+.063*cloud
          const cover=step(-.063,.004,z)*step(.65,.45,y)
          const rim=step(.20,-.04,z+.062*cloud+.035*noise(32*x,y*32))
          const sun=Math.min(1,.89*rim+.28*light)
          wash(149+107*sun,119+66*sun,153+20*sun,cover*(layer ? .60 : .92))
        }
      }
      wash(255,223,191,.53*glow((x+.42)*4.3,(y-.315)*6.5))
      // Distant ridges melt into the peach haze.
      wash(106,96,139,.55*step(ridge-.012,ridge+.012,y)*step(.83,.62,y))
      wash(91,76,119,.43*step(hill-.023,hill+.023,y)*step(.98,.73,y))
      wash(169,125,158,step(.72,1.15,y))
      const p=((H-j-1)*W+i)*4
      data[p]=r;data[p+1]=g;data[p+2]=b;data[p+3]=255
    }
  }
  sky=new DataTexture(new Uint8Array(data.buffer),W,H)
  sky.minFilter=sky.magFilter=LinearFilter
  sky.colorSpace=NoColorSpace
  sky.needsUpdate=true
  return sky
}
