// The pigment is already on the exported eye. Use the camera direction
// only for corneal reflections, leaving the highlights attached to gaze.
const optics = /* glsl */`
  vec2 uvIris = st*vec2(128.,96.);
  vec2 iris = (uvIris-vec2(rest.x>0.?65.725:60.525,39.3))/vec2(40.1,47.1);
  vec3 sight = normalize(mat3(toHead)*(cameraPosition-P));
  vec2 d = iris-vec2(.30,-.17)*sight.xy;
  float rim = 1.-smoothstep(.67,.94,length(iris));
  float shade = 1.-smoothstep(.14,4.8,lidDistance.x*(1.-.81*eyeClosure()));
  float detail = 1.-smoothstep(.042,.18,max(fwidth(d.x),fwidth(d.y)));
  float arc = d.y-.25-.27*d.x*d.x;
  float gleam = exp(-square(arc/.043))*smoothstep(.16,.49,abs(d.x));
  float flash = exp(-square(arc/.015)-square((d.x-.57)/.14))*detail;
  c += vec3(.08,.055,.096)*gleam*rim + vec3(.48,.4,.41)*flash*rim;
  c += vec3(.038,.022,.004)*sunset+vec3(.014,.018,.065)*night;
  c *= 1.-vec3(.22,.25,.23)*shade*(1.-smoothstep(.69,.96,min(c.r,c.g)));
  c *= 1.-vec3(.45,.44,.37)*smoothstep(.20,.92,eyeClosure());
`
const flush = /* glsl */`
  vec2 apple=vec2(ax-153.,s.y-65.+.16*(ax-153.));
  float cheekWash = exp(-square(apple.x/57.)-square(apple.y/30.))*front;
  float hatch=apple.x-.43*apple.y;
  float dash=pow(.5+.5*cos(.72*hatch),5.)*(1.-smoothstep(1.8,3.9,fwidth(hatch)));
  paper -= cheekWash*(vec3(.001,.046,.039)+vec3(.002,.065,.052)*dash*exp(-square(apple.y/12.)));
`
export function portraitMaterial(m){
  const mode=m.uniforms.mode.value
  if(mode===1)m.fragmentShader=m.fragmentShader
    .replace('float tip=.62*', 'plane.y-=1.1; plane*=.54; float tip=.62*')
    .replace('castShadow*.91','castShadow*.57')
    .replace('float tail=(ax-164.)/65.;',match=>flush+match)
  if(mode===5&&m.defines.LASH_GP){
    m.fragmentShader=m.fragmentShader.replace('float satin=smoothstep(.12,.42,c.b);',
      'c*=vec3(.72,.67,.76); float satin=smoothstep(.12,.42,c.b);')
  }
  if(mode===4&&!m.uniforms.pigmentMap.value){
    // Carry the violet lid shadow across the pearl white of the outer eye.
    m.fragmentShader=m.fragmentShader.replace('c=vitreous(c);',`{
      c=vitreous(c);
      float reach=4.7+2.2*smoothstep(37.,52.,abs(rest.x));
      float lid=1.-smoothstep(reach-1.1,reach+.6,lidDistance.x);
      c-=vec3(.138,.153,.122)*lid*(1.-.8*eyeClosure());
    }`)
  }
  if(mode===4&&m.uniforms.pigmentMap.value){
    m.vertexShader=m.vertexShader.replace('float verticalRate=34.4;', 'float verticalRate=26.75;')
    m.fragmentShader=m.fragmentShader.replace('c=vitreous(c);',optics)
  }
}
