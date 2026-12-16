// Quarter-size separable bloom. Extract highlights from the character
// in display space, before compositing any backdrop or contour lines.
import * as T from 'three'
const vertexShader=`
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const fragmentShader=`
uniform sampler2D source;
uniform vec2 delta;
uniform bool extract;
varying vec2 st;
vec3 emission(vec2 uv){
  vec4 col=texture2D(source,uv);
  if(!extract)return col.rgb;
  float l=dot(col.rgb,vec3(.26,.58,.16));
  float mask=max(smoothstep(.84,.988,l),.45*smoothstep(.84,.995,col.b)*smoothstep(.42,.74,col.g));
  return col.rgb*mask;
}
void main(){
  vec3 c=.227027*emission(st);
  c+=.316216*(emission(st+1.384615*delta)+emission(st-1.384615*delta));
  c+=.070270*(emission(st+3.230769*delta)+emission(st-3.230769*delta));
  gl_FragColor=vec4(c,1.);
}`
export function glowPass(renderer){
  const a=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const b=a.clone()
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={source:{value:null},delta:{value:new T.Vector2()},extract:{value:false}}
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false})))
  return function blur(target){
    const w=Math.max(1,Math.round(target.width/4)),h=Math.max(1,Math.round(target.height/4))
    a.setSize(w,h);b.setSize(w,h)
    const step=1/385
    function run(src,dst,x,y,extract){
      uniforms.source.value=src.texture
      uniforms.delta.value.set(x*h/w,y)
      uniforms.extract.value=extract
      renderer.setRenderTarget(dst)
      renderer.render(scene,camera)
    }
    run(target,a,step,0,true)
    run(a,b,0,step,false)
    return b.texture
  }
}
