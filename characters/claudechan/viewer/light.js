import {fabric} from '../../geminichan/viewer/fabric.js'
import {portraitMaterial} from './portrait.js'

// Silver with warm reflected light. Use the longitudinal strand tangent,
// including where a braid turns sideways. The warm underlayer is dyed
// in the mesh, so the same locks stay apricot throughout a stride.
const lustre=/* glsl */`
  vec3 T=dFdx(P)*dFdy(st.x)-dFdy(P)*dFdx(st.x);
  T*=inversesqrt(max(1.e-15,dot(T,T)));
  vec3 H=normalize(sun+v);
  float a=dot(T,H);
  float scatter=smoothstep(-.45,.9,nl)*.31+.29*lit+.23*smoothstep(-.46,.71,n.y)+.17*nv;
  float edgeFall=1.-smoothstep(.07,.84,nv);
  float lift=smoothstep(-.24,.95,dot(n,H));
  float gloss=pow(max(0.,1.-a*a),19.)*lift;
  float glint=exp(-square((abs(a)-.16)/.043))*lift;
  float fiber=st.x*138.23+1.65*sin(6.*st.y+st.x*18.85);
  float fine=1.-smoothstep(.72,3.5,fwidth(fiber));
  float stroke=sin(fiber)*fine + .41*cos(fiber*2.41)*fine*fine;
  o=c*(1.-vec3(.233,.25,.242)*(1.-scatter));
  o-=edgeFall*vec3(.085,.081,.072);
  o+=vec3(.088,.067,.049)*rim;
  o+=vec3(.065,.056,.055)*gloss;
  if(finishGP>.5){
    o+=vec3(.065,.061,.061)*glint*(.26+.74*lit);
    o+=vec3(.023,.021,.019)*stroke*(.58+gloss);
    float x=rest.x;
    float broken=abs(sin(.215*x+.43*sin(.59*x)))+.31*cos(.613*x);
    float span=rest.y-1396.-.0054*x*x+3.5*broken;
    float band=exp(-square(span/(3.1+3.9*broken)));
    float crestFace=smoothstep(.35,.98,nv)*smoothstep(4.,73.,rest.z);
    o=mix(o,vec3(1.08,.986,.902),.70*band*crestFace);
    // Paired bright and dark filaments follow each growing section.
    float arc=st.x*62.8319+.94*sin(4.*st.y+st.x*12.5664);
    float line=sin(arc)+.23*cos(3.*arc-1.);
    float fade=1.-smoothstep(.6,2.,fwidth(arc));
    float hairline=exp(-square((line-.21)*4.4))-exp(-square((line+.3)*3.5));
    o+=vec3(.029,.026,.023)*fade*hairline*lift;
    float occlusion=exp(-square((rest.y-1452.)/6.)-square((rest.x+10.)/23.));
    o-=vec3(.13,.14,.13)*occlusion*crestFace;
    o+=vec3(.026,.012,.012)*smoothstep(.41,.86,c.g);
    o-=vec3(.021,.019,.016)*edgeFall;
  }
`
// Pearl ivory returns soft skylight across the broad faces of the cotton.
// Let the narrow folds and inked seams retain the warm occlusion beneath.
const ivory = /* glsl */`
  if(finishGP>.5 && clay<.5){
    float yarn=.235*min(paint.r-.92,.045);
    float tone=dot(o,vec3(.23,.65,.12))-yarn;
    float wrap=smoothstep(-.64,.75,n.y+.34*nv);
    float fill=smoothstep(.56,.85,tone)*(1.-smoothstep(.86,1.04,tone));
    o+=vec3(.039,.033,.037)*fill*(.68+.32*wrap)*(1.-.48*night);

    // Roll off the key and rim together, retaining hue and visible yarn.
    float bright=max(o.r,max(o.g,o.b))-yarn;
    // Leave extra headroom for the warm glow in the sunset pass.
    float knee=.929-.016*sunset;
    float excess=max(bright-knee,0.);
    float peak=knee+.048*(1.-exp(-excess/.048));
    if(excess>0.)o=(o-yarn)*(peak/bright)+yarn;
  }
`
export function dressMaterial(m){
  fabric(m)
  portraitMaterial(m)
  if(m.userData.finish==='Cotton'){
    const output='gl_FragColor=vec4(clamp(o,0.,1.),alpha);'
    if(!m.fragmentShader.includes(output))throw new Error('Missing cloth output')
    m.fragmentShader=m.fragmentShader.replace(output,ivory+output)
  }
  if(m.uniforms.mode.value===3)
    m.fragmentShader=m.fragmentShader.replace('o=silkLight(c,n,v,lit,nl,ndh);',lustre)
}
