// Working units are the front sheet's pixels, +Y up from the soles, +Z forward.
// Keep the display ramp in sRGB. All inputs, including vertex paint, are linear.
import * as T from 'three'
import {glowPass} from './glow.js'
import {skyTexture} from './sky.js'
import {silkGLSL} from './silk.js'
import {finishGLSL} from './finish.js'
import {clothMode,clothGLSL} from './cloth.js'
import {undoEyeShift} from './eye-shape.js'
import {portraitGLSL} from './face-shadow.js'

const vert = /* glsl */`
#include <morphtarget_pars_vertex>
uniform float mode,portraitGP;
varying vec3 P,N,pigment,rest;
varying vec4 legPose;
varying vec2 legPhase;
varying vec2 st,lidDistance;
void main(){
  vec3 transformed=position,objectNormal=normal;
  legPose=vec4(0.);
  legPhase=vec2(0.);
  #if defined(USE_MORPHTARGETS) && MORPHTARGETS_COUNT >= 6
    if(mode==9.)legPose=vec4(morphTargetInfluences[2],morphTargetInfluences[3],morphTargetInfluences[4],morphTargetInfluences[5]);
  #endif
  #if defined(USE_MORPHTARGETS) && MORPHTARGETS_COUNT >= 8
    if(mode==9.)legPhase=vec2(morphTargetInfluences[6],morphTargetInfluences[7]);
  #endif
  #include <morphtarget_vertex>
  #include <morphnormal_vertex>
  // Local travel before skeletal motion. The eye surface contracts with
  // the lids, while the painted pupil should disappear behind the lid.
  float eyeTravel=transformed.y-position.y;
  rest=position;
  ${undoEyeShift}
  // Small accessories have local transforms before export. Match the
  // baked rest-space coordinates used by both skinned levels.
  #ifndef USE_SKINNING
    if(mode==7.||mode==8.||(mode>=19.&&mode<=23.))rest=(modelMatrix*vec4(position,1.)).xyz;
  #endif
  P=(modelMatrix*vec4(transformed,1.)).xyz;
  N=(normalMatrix*objectNormal)*mat3(viewMatrix);
  pigment=vec3(1.);
  #ifdef USE_COLOR
    pigment=color.rgb;
  #endif
  st=uv;
  lidDistance=vec2(0.);
  if(portraitGP>.5&&(mode==4.||mode==12.)){
    // Fits to the upper and lower edges of the Pearl mesh in bind mm.
    // Interpolate with the actual triangles. Their vertex order differs
    // between the two detail levels and the iris has separate UVs.
    float x=abs(position.x)*1000.,y=position.y*1000.;
    float inner=max(29.-x,0.);
    #ifdef FITTED_FACE
      float high=1499.32-.0105*(x-42.)*(x-42.);
      float outer=max(x-41.,0.);
      float low=1481.55+.024*outer*outer+.042*inner*inner;
      float verticalRate=34.4;
    #else
      float high=1493.2-.0098*pow(max(42.-x,0.),2.);
      float outer=max(x-39.,0.);
      float low=1477.+.023*outer*outer+.044*inner*inner;
      float verticalRate=38.2;
    #endif
    lidDistance=vec2(high-y,y-low);
    #ifdef MAP_GP
      // UV units per metre from the middle column of the Cobalt mesh.
      if(mode==4.)st.y-=verticalRate*eyeTravel;
    #endif
  }
  // Vermilion is an 8 × 100 strip. Keep the feather attached through blinks.
  if(mode==18.)st=vec2(float(gl_VertexID%100)/99.,float(gl_VertexID/100)/7.);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const frag = /* glsl */`
varying vec3 P,N,pigment,rest;
varying vec4 legPose;
varying vec2 legPhase;
varying vec2 st,lidDistance;
uniform vec3 dye,sun;
uniform bool barrette;
uniform float mode,night,sunset,opacity,cut,clay;
uniform sampler2D pigmentMap,shadowMapGP;
uniform mat4 projector;
uniform mat3 uvMat;
uniform float finishGP,portraitGP,jacketGP;
${portraitGLSL}
${silkGLSL}
${clothGLSL}
${finishGLSL}
float softBand(float x){return exp(-x*x);}
vec3 shoulderLight(vec3 skin,vec3 n,vec3 rest,float lit){
  // Body rest coordinates are in drawing units. Keep the masks wide so
  // the moving relief and light decide which edge is picked up.
  vec3 p=1.12001*rest;
  float x=abs(p.x),y=p.y;
  if(y<1140.||y>1370.||x>190.)return skin;
  float flank=n.x*sign(p.x);
  float planeLight=smoothstep(-.35,.60,n.y+.48*flank);
  // The descending heads of the deltoid terminate higher on the
  // chest and back than they do on the outer face of the arm.
  float wing=softBand((x-143.)/26.);
  float end=1256.-.95*(x-137.);
  float turnUnder=wing*softBand((y-end)/13.)*smoothstep(5.,28.,abs(p.z));
  skin-=vec3(.026,.046,.042)*turnUnder*(1.-.68*planeLight);
  float light=.28+.72*lit;
  if(p.z>0.){
    float front=smoothstep(3.,29.,p.z);
    // Carry the reflected edge over the higher slope into the lateral
    // clavicle. The break is short and fades before the shoulder cap.
    float d=y-(1326.5+.13*x+2.9*softBand((x-73.)/30.)+3.5*smoothstep(54.,100.,x));
    float bone=front*softBand((x-76.)/24.);
    skin+=bone*(vec3(.022,.036,.041)*softBand(d/3.1)*light
              -vec3(.048,.096,.085)*softBand((d+4.4)/4.2));
    float cap=softBand((x-127.)/7.)*softBand((y-1334.)/5.6);
    skin+=vec3(.056,.079,.087)*cap*front*light;
    // Shade the short return under the pectoral fold.
    float ax=x-112.-.29*(y-1242.);
    float inside=softBand(ax/6.7)*softBand((y-1242.)/19.);
    float pec=softBand((y-1248.-.78*(x-110.))/8.)*softBand((x-108.)/16.);
    skin-=vec3(.085,.153,.138)*front*(.84*inside+.46*pec)*(1.-.48*lit);
    float groove=softBand((x-113.+.42*(y-1296.))/9.)*softBand((y-1296.)/23.);
    skin-=vec3(.026,.049,.047)*groove*front*(1.-.65*planeLight);
  }else{
    float h=y-1307.;
    float tip=smoothstep(14.,78.,-h);
    float m=x-(36.+.18*(h+23.)+18.*tip);
    float plane=smoothstep(8.,41.,-p.z)*softBand((h+42.)/43.);
    float turn=clamp(.48+flank*1.65,0.,1.);
    float rear=smoothstep(6.,36.,-p.z);
    float axilla=softBand((x-112.-.16*(y-1240.))/8.)*softBand((y-1240.)/26.);
    float lat=softBand((y-1224.-.89*(x-97.))/12.)*softBand((x-97.)/25.);
    skin-=vec3(.072,.14,.122)*rear*(axilla+.46*lat)*(1.-.57*planeLight);
    float trap=softBand((y-1332.+.44*(x-60.))/11.)*softBand((x-79.)/37.);
    skin+=vec3(.034,.046,.056)*rear*trap*planeLight;
    skin+=plane*(vec3(.063,.079,.079)*softBand((m-10.)/15.)*(.32+.68*turn)
             -vec3(.046,.10,.089)*softBand((m+4.)/(11.-5.*tip))*(1.-.41*turn));
  }
  return skin;
}
float visibility(vec3 n,float nl){
  vec3 q=.5+.5*(projector*vec4(P+(.42+.22*(1.-nl))*n,1.)).xyz;
  // Offset the receiver plane along each sample direction.
  vec3 slope=mat3(projector)*n;
  vec2 grad=slope.xy*875./max(.23,nl);
  // Resolve the narrow contact under a keeper before widening the
  // penumbra of a sleeve shadow falling across the torso. The same
  // light-space test works on both shadow-map resolutions.
  float size=.00037;
  if(finishGP>.5 && clay<.5 && mode!=3.){
    float distanceSum=0.,weight=0.;
    for(int i=0;i<5;i++){
      float a=float(i)*2.4;
      vec2 d=vec2(cos(a),sin(a))*sqrt(float(i))*.00132;
      float gap=(q.z-texture2D(shadowMapGP,q.xy+d).r)*3600.-dot(d,grad)*1750.;
      float cover=smoothstep(1.1,4.,gap);
      distanceSum+=cover*min(gap,92.);
      weight+=cover;
    }
    float gap=distanceSum/(weight+.75);
    size=(1.58+4.26*smoothstep(2.,62.,gap))/6900.;
  }
  float lit=0.;
  for(int i=0;i<16;i++){
    float a=2.4*float(i);
    vec2 d=vec2(cos(a),sin(a))*(sqrt(float(i)+.2)*size);
    float gap=(q.z-texture2D(shadowMapGP,q.xy+d).r)*3600.-dot(d,grad)*1750.;
    lit+=1.-smoothstep(.34,1.33,gap);
  }
  return lit*.0625;
}
void main(){
  vec4 paint=vec4(1.);
  #ifdef MAP_GP
    paint=texture2D(pigmentMap,(uvMat*vec3(st,1.)).xy);
  #endif
  float alpha=paint.a*opacity;
  if(alpha<cut)discard;
  vec3 c=sRGBTransferOETF(vec4(clamp(dye*pigment*paint.rgb,0.,1.),1.)).rgb;
  if(mode==4.||mode==5.||mode==14.||mode==12.||mode==18.||(mode==11.&&clay<.5)){
    if(mode==4.)c=vitreous(c);
    else if(mode==14.){
      // The white scallop is painted on the fringe, but its hue and
      // value follow the sky, including the unlit side of the part.
      float warm=1.-smoothstep(-83.,44.,P.x);
      c=pearlFlash(c);
      c*=vec3(.995,.993,1.)-night*vec3(.10,.094,.018);
      c-=sunset*mix(vec3(.064,.087,.011),vec3(.004,.037,.039),warm);
    }
    else if(mode==5.&&rest.y>1230.){
      float dark=1.-smoothstep(.17,.52,c.g);
      float wing=smoothstep(15.,59.,abs(rest.x));
      c+=dark*(vec3(.028,.018,.035)+vec3(.056,.012,.017)*wing);
      c+=dark*sunset*vec3(.06,.018,.044);
      // Let the blue sheen fall into shade under each moving lock.
      if(abs(rest.x)>13.&&abs(rest.y-1327.)<29.){
        float cover=browCast()*smoothstep(.03,.36,c.b);
        c*=1.-cover*vec3(.12,.20,.15);
        #ifdef LASH_GP
          if(portraitGP>.5){
            // Keep the tapered edge dark, with a warmer ink body and
            // a smaller cobalt reflection on the crest of the arch.
            float satin=smoothstep(.12,.42,c.b);
            c=mix(c,vec3(c.r*.75+.017,c.g*.71+.008,c.b*(.475+.073*satin)),.96*dark);
            c+=vec3(.061,.036,.029)*satin*(1.-.6*cover);
          }
        #endif
      }
    }
    else if(mode==11.)c=outerEar(c);
    else if(mode==12.)c=eyelid(c);
    else if(mode==18.){
      // Fade into the actual moving background, including the shadow
      // of the fringe, instead of leaving a skin-coloured rectangular edge.
      float shade=smoothstep(.02,.62,st.y)*smoothstep(.0,.18,st.x)*(1.-smoothstep(.56,.78,st.x));
      c=eyelid(c);
      #ifdef FITTED_FACE
        // The mobile vermilion ribbon bridges the liner and the powder.
        c=mix(c,vec3(.948,.476,.425),.69*roseShadow);
      #endif
      // As the rim rolls into the skin, hand the last few pixels to
      // the same accent on the socket. This avoids puncturing the paint
      // against the coarser distance mesh at the inner corner.
      alpha*=shade*(1.-smoothstep(.58,.94,eyeClosure()));
    }
    gl_FragColor=vec4(c,alpha);
    return;
  }
  vec3 v=normalize(cameraPosition-P), n=normalize(N);
  if(dot(n,v)<0.) n=-n;
  if(clay>.5&&(mode==1.||mode==2.||mode==11.||mode==13.||mode==24.)){
    float wrap=clamp(dot(n,sun)*.71+.36,0.,1.);
    vec3 bisque=mix(vec3(.60,.61,.72),vec3(1.,.96,.90),wrap);
    if(mode==24.){
      float incidentLight=visibility(n,dot(n,sun));
      // Keep a soft raking light across the back when the key is in front.
      vec3 fill=normalize(vec3(.63,.71,-.44));
      float reflected=dot(n,fill);
      float reflectedRim=pow(max(0.,dot(n,normalize(fill+v))),18.);
      float form=.33*dot(n,sun)+.20*reflected+.50;
      bisque=mix(vec3(.20,.274,.411),vec3(.882,.925,.978),smoothstep(.08,.88,form));
      bisque*=.84+.16*incidentLight;
      bisque+=vec3(.119,.133,.162)*reflectedRim;
    }
    bisque+=.046*pow(max(0.,dot(n,normalize(v+sun))),8.);
    bisque+=.115*pow(1.-max(0.,dot(n,v)),3.);
    if(clay>1.5)bisque=vec3(.99,.97,.945);
    gl_FragColor=vec4(gl_FrontFacing?bisque:vec3(.245,.25,.32),1.);
    return;
  }
  if(mode==13.){
    gl_FragColor=vec4(throat(c),alpha);
    return;
  }
  if(mode==1.){
    gl_FragColor=vec4(clamp(porcelain(c,n,v),0.,1.),alpha);
    return;
  }
  float nl=dot(n,sun), nv=clamp(dot(n,v),0.,1.);
  float lit=visibility(n,nl)*smoothstep(-.05,.19,nl);
  float ndh=max(0.,dot(n,normalize(v+sun)));
  float edge=pow(1.-nv,3.);
  float cool=clamp(.4-.6*n.y+.25*n.x,0.,1.);
  float rim=pow(max(0.,dot(n,normalize(vec3(.76,.46,-.49)))),3.);
  vec3 returnLight=mix(vec3(.89,.84,1.),vec3(.46,.77,1.),night)*rim;
  float shade=1.-(.69+.31*smoothstep(-.32,.79,nl))*lit;
  vec3 o=c;
  if(mode==24.){
    // A single changing surface carries the halter, skin and stockings.
    // Use the paint before any light response so shadow never changes
    // the material. The shoulder highlights follow its deformed normal.
    vec3 localDye=pigment*paint.rgb;
    float red=localDye.r, warmth=red-localDye.b;
    float exposed=smoothstep(.39,.56,red)*smoothstep(.055,.17,warmth);
    float hose=smoothstep(.04,.09,red)*(1.-smoothstep(.28,.42,red))*smoothstep(.012,.048,warmth);
    float panelLight=smoothstep(-.35,.7,nl);
    float spec=pow(ndh,54.)*lit;
    vec3 fabric=c*(1.-shade*.23+.105*(panelLight-.5));
    fabric+=vec3(.072,.083,.109)*spec+.059*returnLight+.033*edge;
    vec3 knit=c*(1.-.26*shade+.16*(panelLight-.5));
    knit+=vec3(.082,.070,.062)*pow(ndh,16.)*lit+.049*edge+.058*returnLight;
    // The second, cooler light grazes both shoulder blades. It follows
    // the surface normals through protraction and retraction.
    vec3 fill=normalize(vec3(.47,.82,-.32));
    float diffuse=1.-smoothstep(-.45,.87,nl+.20*n.y);
    float back=smoothstep(.05,.80,-n.z);
    float rear=dot(n,fill);
    float reflected=pow(max(0.,dot(n,normalize(fill+v))),24.);
    vec3 skin=c*(1.-vec3(.079,.188,.201)*(.32*shade+.68*diffuse));
    skin+=vec3(.109,.097,.102)*back*(.78*rear+.49*reflected-.13);
    skin+=vec3(.043,.037,.032)*spec+.045*returnLight+.017*edge;
    skin=shoulderLight(skin,n,rest,lit);
    o=mix(mix(fabric,knit,hose),skin,exposed);
    if(finishGP>.5)o=dressSurface(o,localDye,n,v,lit,nv,exposed,hose);
  }else if(mode==2.){
    // Broad wrap light on the legs leaves the form under the jacket
    // readable through the narrow shadow projected by the zip pull.
    float wrap=mix(shade,.24*shade+.76*(1.-smoothstep(-.41,.65,nl)),smoothstep(650.,735.,1495.-P.y));
    o*=1.-wrap*vec3(.077,.21,.216);
    o+=.021*pow(ndh,36.)*lit+.072*returnLight;
    // Broader peach terminator and a pearl reflection at the shoulder.
    // The mask uses bind height so it stays put during arm swings.
    float upper=smoothstep(832.,900.,rest.y);
    float horizon=smoothstep(-.29,.41,nl+.18*n.y);
    float shoulder=clothBand(1495.-rest.y-331.,92.);
    float gleam=clothBand(ndh-.979,.038)*lit*shoulder;
    vec3 skin=c*(1.-vec3(.066,.173,.178)*(.32*shade+.68*(1.-horizon)));
    skin+=vec3(.041,.026,.018)*gleam+.046*returnLight;
    skin+=vec3(.03,.003,.002)*edge*(1.-horizon);
    // Narrow reflected edge below the clavicle, broader half-tone
    // across the deltoid. Anchor both to the sculpt, including at LOD.
    float x=abs(rest.x),drop=1495.-rest.y;
    float collar=drop-305.+.18*(x-58.)-1.9*clothBand(x-88.,17.);
    float reach=smoothstep(44.,61.,x)*(1.-smoothstep(83.,105.,x))*smoothstep(15.,33.,rest.z);
    float glint=clothBand(collar-.8,2.55)*(.6+.4*lit);
    skin+=reach*(glint*vec3(.042,.071,.064)-clothBand(collar+3.,5.)*vec3(.021,.049,.045));
    float cap=clothBand(x-110.,25.)*clothBand(drop-321.,35.)*smoothstep(1.,23.,rest.z);
    skin+=cap*vec3(.019,.029,.026)*(.48+.52*lit);
    o=mix(o,skin,upper);
  }else if(mode==3.){
    o=silkLight(c,n,v,lit,nl,ndh);
  }else if(mode==6.&&barrette){
    o*=1.-shade*vec3(.42,.29,.13);
    o+=vec3(.09,.17,.13)*(pow(ndh,60.)*lit+.4*rim);
  }else if(mode==6.){ // cobalt inlays

    // Indigo edges under clear enamel, with a narrow reflection across
    // the turned keepers and a broad blue field over printed appliqué.
    float flare=smoothstep(.905,.986,ndh)*lit;
    vec3 r=reflect(-v,n);
    float polish=clothBand(r.y+.33*r.x-.41,.13)*(.36+.64*lit);
    o+=vec3(.071,.136,.065)*polish;
    o*=1.-vec3(.52,.32,.12)*(.36*(1.-smoothstep(-.42,.76,nl))+.64*shade);
    o+=vec3(.14,.22,.065)*(.53*flare+.54*pow(ndh,98.)*lit+.36*rim+.19*edge);
  }else{
    float white=smoothstep(.32,.9,c.r);
    vec3 occlusion=mix(vec3(.32,.34,.26),vec3(.226,.253,.192),white);
    o*=1.-occlusion*(.69*shade+.23*(1.-smoothstep(-.15,.8,nl))+.08*cool);
    o+=mix(vec3(.036,.044,.064),vec3(.102,.118,.127),white)*rim;
    float spec=pow(ndh,32.)*lit;
    if(mode==7.&&barrette){
      float stripe=smoothstep(.77,.81,sin(9.*n.y+1.8*n.z));
      o=o*(.76+.17*lit)+vec3(.87,.93,1.)*(.24*stripe+.41*pow(ndh,74.)+.2*edge);
    }else if(mode==7.){ // brushed hardware
      // Two broad reflectors and a dark horizon. The source tint carries
      // through both the reflection and the directional brushed highlight.
      vec3 r=reflect(-v,n);
      float field=rest.y-.32*rest.x+.23*rest.z;
      float sweep=r.y+.39*r.x+.14*r.z+.58*sin(.071*field);
      float satin=clothYarn(field*7.4)+.53*clothYarn(4.07*field);
      float booth=smoothstep(-.29,-.16,sweep)-smoothstep(.28,.33,sweep);
      float strip=1.-smoothstep(.01,.105,abs(sweep-.52));
      float sky=smoothstep(.35,.94,sweep);
      float brush=pow(max(0.,1.-abs(r.y-sun.y)),8.);
      o=c*(.38+.12*lit+.35*booth+.66*strip+.50*sky+.26*brush+.043*satin);
      o+=vec3(.90,.93,1.)*(.38*pow(ndh,46.)*lit+.23*edge+.12*rim+.085*booth+.16*clothBand(sweep+.315,.069));
      // A reflected blue floor and a slim warm strip sit on the
      // same brushed plane as the hardware. Broaden the strip at
      // distance, keeping the reflected energy bounded on tiny rivets.
      float footprint=clamp(fwidth(sweep),.0,.68);
      float pin=clothBand(sweep-.045,.038+.55*footprint)*.038/(.038+.55*footprint);
      float mount=smoothstep(831.,878.,rest.y);
      vec3 silver=o*vec3(.938,.961,.999);
      silver+=vec3(.095,.145,.219)*clothBand(sweep+.53,.24);
      silver-=vec3(.113,.108,.082)*clothBand(sweep+.08,.103);
      silver+=vec3(.396,.367,.284)*pin;
      o=mix(o,silver,mount);
    }else if(mode==8.){
      // Keep a single softbox on the upper leather. A second, sharper
      // wash of light falls across its rolled edge and seam returns.
      float roll=smoothstep(.15,.61,n.y+.19*nl);
      float edgeBand=1.-smoothstep(.036,.19,abs(nv-.68));
      float sheen=pow(max(0.,dot(n,normalize(v+vec3(-.71,.47,.15)))),28.);
      float box=1.-smoothstep(.024,.203,abs(dot(reflect(-v,n),vec3(.77,.23,.41))-.49));
      float row=1495.-rest.y;
      float belt=smoothstep(563.,573.,row)*(1.-smoothstep(600.,607.,row))*(1.-smoothstep(99.,103.,rest.z));
      float ribs=clothYarn(4.64*(rest.x+.43*rest.z));
      o*=mix(vec3(.90,.92,.83),vec3(.979,.982,.99),white);
      o*=1.+.089*belt*ribs;
      o+=vec3(.96,.935,1.)*(.125*spec+.036*edge+.057*rim+.054*roll+.078*sheen+.039*edgeBand*(.31+.69*lit)+.052*box*(.24+.76*nv));
      float bound=smoothstep(832.,900.,rest.y);
      float gleam=clothBand(reflect(-v,n).x-.24*n.y+.36,.086);
      o+=bound*gleam*vec3(.071,.081,.106)*(.37+.63*lit);
      float lacquer=clothBand(row+.40*rest.x-588.-8.*v.x,8.5);
      o+=belt*lacquer*vec3(.023,.028,.037)*smoothstep(62.,94.,rest.z);
    }else if(mode==15.||mode==16.||(mode>=19.&&mode<=23.)){
      o=tailoring(c,n,v,lit,nl,rim,edge,shade);
    }else if(mode==17.){
      // Vulcanised tread and the lighter foam welt. The reflected band
      // rolls over the heel and dies out at the ground plane.
      float turn=smoothstep(-.13,.51,n.y+.23*nl);
      float base=smoothstep(-3.,36.,P.y);
      o=c*mix(vec3(.97,.997,.885),vec3(1.045,1.04,1.055),white);
      o*=.65+.165*turn+.095*lit+.09*base;
      o+=vec3(.021,.02,.035)*(1.-white)*smoothstep(-.23,.04,n.y);
      o+=vec3(.069,.058,.087)*white*(1.-lit)*(.72+.28*nv);
      o+=(.016*edge+.026*rim+.034*pow(ndh,8.)*lit)*(.48+.52*base);
    }else if(mode==9.){
      // Cross-fibre luster broadens over stretched areas and retreats as
      // the stocking gathers behind the knee or enters the boot lining.
      float y=1495.-rest.y;
      float knee=exp(-pow(abs(y-993.)/32.,2.));
      float calf=exp(-pow(abs(y-1096.)/66.,2.));
      float flex=knee*smoothstep(.06,.78,-n.z);
      float cuff=smoothstep(1147.,1280.,y);
      float facing=pow(nv,2.7);
      float lightness=.636+.351*facing+.017*pow(nv,14.);
      // The back quarter rolls toward the side seam. The cross-fibre
      // reflection falls away sooner along the outside seam.
      float bias=sign(rest.x)*(n.x*v.z-n.z*v.x);
      float lateral=smoothstep(-.03,.48,n.x*sign(rest.x));
      lightness-=.082*lateral*smoothstep(.27,.81,bias)*smoothstep(-.12,.61,-n.z);
      vec3 h=normalize(v+.17*sun);
      float nap=pow(max(0.,dot(n,h)),27.);
      float satin=pow(max(0.,dot(n,h)),115.);
      float stretch=.57+.36*calf+.23*knee-.58*flex-.48*cuff;
      o=c*lightness*(1.-.054*shade);
      o+=vec3(.018,.016,.018)*(nap+.41*satin)*stretch;
      // At close focus the horizontal courses and diagonal wales follow
      // the rest position. Fade them independently before they can alias.
      float yoke=rest.y*8.+.012*rest.x;
      float warp=st.x*192.*6.2831853+yoke*.5;
      float yarn=cos(yoke)*(1.-smoothstep(1.,3.,fwidth(yoke)));
      float ribs=cos(warp)*(1.-smoothstep(1.,3.,fwidth(warp)));
      o*=1.+.031*yarn+.024*ribs;
      // Shape weights also tension the knit. Keep the crease and the
      // broad patellar reflection fixed to the cloth as the shin turns.
      float height=rest.y*1.12003-536.;
      float across=(abs(rest.x)*1.12003-80.-22.*smoothstep(20.,160.,-height))/45.;
      float depth=rest.z*1.12003-20.+21.*smoothstep(0.,145.,-height);
      float fold=(height-11.*across)/13.;
      float back=1.-smoothstep(-40.,-6.,depth);
      float crease=exp(-fold*fold)+.46*exp(-.13*fold*fold);
      float patella=exp(-pow(abs(height-4.)/24.,2.)-pow(abs(across+.09)/.53,2.));
      // Move the broad highlight up with the contracting gastrocnemius.
      float gather=dot(legPhase,vec2(16.,20.));
      float belly=exp(-pow(abs(height+114.-gather-11.*across)/53.,2.));
      float flank=exp(-pow(abs(across+.29)/.68,2.));
      float thigh=exp(-pow(abs(height-103.-34.*across)/54.,2.));
      // Two short crests taper out before reaching the side seam.
      // Filter over a pixel so distant stockings do not scintillate.
      float tuck=height-11.*across+3.*across*across;
      float thread=max(2.3,fwidth(tuck));
      vec2 pleats=(vec2(tuck-21.+6.*across,tuck+25.-8.*across))/thread;
      vec2 mask=exp(-vec2(3.,4.)*pow(abs(across-vec2(.29,-.21)),vec2(2.)));
      float relief=dot(mask,pleats*exp(-pleats*pleats))*(2.3/thread);
      o*=1.-legPose.w*back*((.235+.06*legPhase.y)*crease+.32*relief);
      o+=vec3(.028,.021,.018)*legPose.z*patella*smoothstep(4.,36.,depth)*(.42+.58*facing);
      o+=vec3(.012,.009,.011)*((legPose.y+dot(legPhase,vec2(.87,1.26)))*belly*back*flank+legPose.x*thigh*(1.-back))*facing;
    }else{
      o+=mix(.045,.034,white)*spec+.032*edge;
    }
  }
  if(mode==10.){
    float nylon=smoothstep(.49,.84,c.r);
    o=mix(o,ripstop(c,n,v,nl,lit,rim,nv),nylon*(1.-.32*night));
  }
  if(finishGP>.5&&!barrette&&(mode==6.||mode==7.||mode==8.||mode==17.)){
    o=hardSurface(o,n,v,lit,edge);
  }
  if(mode!=3.){
    float bounce=pow(max(0.,dot(n,normalize(vec3(-.9,.55,-.23)))),3.)*edge;
    o+=vec3(1.,.78,.67)*(.175+sunset*.31)*bounce;
    vec3 inkLight=(mode==8.||mode>=15.)?vec3(.018,.014,.023):vec3(.030,.024,.048);
    o+=inkLight*(1.-smoothstep(.1,.44,o.r));
  }
  if(night>0.){
    float amount=mode==6.?.22:1.;
    vec3 blueLight=vec3(.27,.61,1.)*rim+vec3(.46,.26,.7)*pow(max(0.,dot(n,vec3(-.93,.24,-.2))),3.);
    o=mix(o,o*mix(vec3(.59,.61,.78),vec3(.91,.91,1.),lit)+blueLight*.34+edge*vec3(.018,.073,.12),night*amount);
  }
  if(sunset>.5){
    float warm=pow(max(0.,dot(n,normalize(vec3(-.86,.41,-.46)))),2.)*smoothstep(.01,.57,v.z);
    o=o*vec3(.942,.906,.965)+vec3(.046,.026,.034);
    o+=vec3(.31,.178,.084)*warm*(.73+.27*edge);
    o+=vec3(.026,.086,.146)*rim;
    // Warm skylight on the exposed edge, cool reflected light in the bob.
    float silver=smoothstep(.37,.73,c.r);
    float cloth=mode==10.?1.:0.;
    if(mode==3.||mode==10.){
      float skyline=pow(1.-nv,2.)*smoothstep(-.16,.63,-n.x+.39*n.y);
      float dim=1.-smoothstep(.12,.87,nl);
      o-=mix(vec3(.052,.044,.027),vec3(.109,.068,.005),dim)*silver;
      o+=vec3(.29,.19,.078)*skyline+vec3(.031,.025,.045)*cloth;
    }
  }
  gl_FragColor=vec4(clamp(o,0.,1.),alpha);
}`

const screen = /* glsl */`
varying vec2 st;
uniform sampler2D beauty,depth,glow,sky;
uniform sampler2D shadowMapGP;
uniform mat4 projector;
uniform vec3 sun;
uniform float sunset,clay,finishGP;
uniform mat4 cameraWorld,toRest; uniform vec3 feet[4]; uniform float travel,stride,trackMix,curve;
uniform vec2 texel,limits;
uniform float lens,night,ink,withoutPaper,paperX,framed;
float zAt(vec2 uv){
  float z=texture2D(depth,uv).x;
  return limits.x*limits.y/(limits.y-z*(limits.y-limits.x));
}
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
// Project the existing light depth onto the studio floor. Fade high
// casters into the broad travelling foot shadows. No extra scene pass.
float soleShadow(vec2 pos){
  vec3 floorPoint=vec3(pos.x,0.,pos.y);
  vec3 q=.5+.5*(projector*vec4(floorPoint,1.)).xyz;
  float coverage=0.;
  for(int i=0;i<16;i++){
    float a=float(i)*2.4;
    float t=(float(i)+.5)*.0625;
    vec2 offset=vec2(cos(a),sin(a))*(2.+32.*t*t);
    vec3 delta=.5*mat3(projector)*vec3(offset.x,0.,offset.y);
    float caster=texture2D(shadowMapGP,q.xy+delta.xy).r;
    float rise=(q.z+delta.z-caster)*3600.*sun.y;
    coverage+=smoothstep(.2,4.,rise)*(1.-smoothstep(54.,315.,rise));
  }
  return coverage*.0625;
}
vec3 studio(vec2 q,vec3 ray){
  vec2 h=q-vec2(-.035,.085);
  float falloff=exp(-2.84*dot(h,h));
  float light=exp(-37.*pow(abs(q.x-.35*q.y+.39),2.));
  float groundGlow=exp(-28.*pow(abs(q.y+.40),2.));
  vec3 day=vec3(.516,.623,.812)+vec3(.27,.205,.133)*falloff+.049*light+.076*groundGlow+vec3(.17,.129,.061)*(.5-q.y);
  vec3 evening=vec3(.035,.059,.121)+vec3(.094,.163,.216)*falloff+.022*light+vec3(.01,.03,.07)*groundGlow;
  vec3 paper=mix(day,evening,night);
  if(sunset>.5)paper=texture2D(sky,vec2(.5+q.x/2.4,.5+q.y)).rgb;
  if(ray.y<-.0001){
    vec2 floorPos=cameraWorld[3].xz-ray.xz*(cameraWorld[3].y/ray.y);

    vec2 pool=(floorPos-vec2(36.,-18.))/vec2(269.,455.);
    float shadow=.157*exp(-dot(pool,pool));
    for(int i=0;i<4;i++){
      float lift=max(0.,feet[i].y);
      vec2 delta=(floorPos-feet[i].xz)/(vec2(56.,83.)+lift*.39);
      float r=dot(delta,delta);
      shadow+=.23*exp(-r*r-lift*.029)+.138*exp(-r-lift*.006);
    }
    if(stride>0.){
      // Inverse of the ankle path below. Length follows the centreline
      // while the two rails take different radii on a bend.
      vec2 p=floorPos;
      if(abs(curve)>1.e-8){
        vec2 r=vec2(1.-curve*p.x,curve*p.y);
        p=vec2((2.*p.x-curve*dot(p,p))/(1.+length(r)),atan(r.y,r.x)/curve);
      }
      p.x=abs(p.x);
      float fade=1.-smoothstep(330.,1120.,abs(p.y));
      vec2 aa=clamp(fwidth(p),vec2(1.),vec2(68.));
      float period=stride;
      float mark=abs(mod(p.y+travel+.5*period,period)-.5*period);
      float tick=(1.-smoothstep(0.,8.+.7*aa.y,mark))*min(1.,16./aa.y);
      float lane=1.-smoothstep(10.,14.+.4*aa.x,abs(p.x-257.));
      float rail=(1.-smoothstep(0.,4.+.6*aa.x,abs(p.x-237.)))*min(1.,8./aa.x);
      float bend=smoothstep(0.,.00027,abs(curve));
      float cue=(1.-smoothstep(1.,4.+.5*aa.x,p.x))*tick;
      paper=mix(paper,vec3(.248,.446,.816),(.29*tick*lane+.14*rail+bend*(.26*rail+.15*cue))*fade*trackMix);
    }
    paper*=1.-min(.62,shadow);

    if(finishGP>.5 && clay<.5 && dot(floorPos,floorPos)<1.15e6){
      float fade=1.-smoothstep(730.,1050.,length(floorPos));
      paper*=1.-vec3(.27,.26,.215)*soleShadow(floorPos)*fade;
    }
  }
  return paper+.008*(grain(gl_FragCoord.xy)-.5);
}
// Depth has a jump where skin rolls into an underarm fold. Only
// lighten short skin-to-skin overlaps. Cloth and clear pixels stay inked.
float skinTone(vec4 c){
  return smoothstep(.55,.8,c.r)*smoothstep(.06,.14,c.r-c.b)*smoothstep(.8,1.,c.a);
}
void main(){
  vec2 q=(st-.5)*vec2(texel.y/texel.x,1.);
  vec3 ray=mat3(cameraWorld)*vec3(2.*q*lens,-1.);
  vec4 rgb=texture2D(beauty,st);
  vec3 paper=studio(q+vec2(paperX,0.),ray);
  float alpha=rgb.a;
  vec3 col=rgb.rgb/max(.001,alpha);
  if(alpha>.001){
    float d=zAt(st),px=d*2.*lens*texel.y;
    vec3 p=(toRest*vec4(cameraWorld[3].xyz+d*ray,1.)).xyz;
    float face=smoothstep(1249.,1265.,p.y)*smoothstep(35.,53.,p.z)*(1.-smoothstep(52.,69.,abs(p.x)))
              *(1.-smoothstep(1364.,1380.,p.y));
    // Keep the contour at the actual profile, but let painted details
    // carry local depth discontinuities at nostrils and the inner lip.
    float y=1495.-p.y;
    // At the ear the jaw turns over a nearby neck. Let the shadow
    // describe that internal boundary while keeping the outer profile.
    float turn=smoothstep(184.,200.,y)*(1.-smoothstep(215.,238.,y))
              *smoothstep(23.,46.,abs(p.x))*(1.-smoothstep(57.,67.,abs(p.x)))
              *(1.-smoothstep(22.,41.,abs(p.z)));
    float nose=(1.-smoothstep(10.,17.,abs(p.x)))*smoothstep(71.,80.,p.z)
              *(1.-smoothstep(13.,20.,abs(y-190.)));
    float lips=(1.-smoothstep(32.,40.,abs(p.x)))*smoothstep(48.,62.,p.z)
              *(1.-smoothstep(8.,12.,abs(y-218.)));
    // Overlap the nose and lip masks at the philtrum. Keep the
    // depth pass from tracing a stray fleck across the far cheek.
    float philtrum=(1.-smoothstep(17.,29.,abs(p.x)))*smoothstep(52.,71.,p.z)
               *(1.-smoothstep(8.,15.,abs(y-205.)));
    float detail=max(philtrum,max(nose,lips));
    // A grazing angle can put the near cheek in front of a lip corner
    // or the ear. Soften those internal ink strokes. Keep the silhouette
    // against the background at full strength.
    float auricle=smoothstep(43.,55.,abs(p.x))*(1.-smoothstep(42.,55.,abs(p.z)))
               *smoothstep(133.,152.,y)*(1.-smoothstep(185.,205.,y));
    float inside=max(detail,auricle*.90);
    // At low elevations the chin can occlude its own underside.
    // Suppress the inner fold, preserving the neck and silhouette.
    float chin=smoothstep(.12,.34,ray.y)*smoothstep(217.,231.,y)*(1.-smoothstep(250.,258.,y))
              *smoothstep(21.,39.,p.z)*(1.-smoothstep(24.,39.,abs(p.x)));
    float underside=smoothstep(197.,221.,y)*(1.-smoothstep(240.,252.,y))
                    *(1.-smoothstep(23.,45.,abs(p.x)))*smoothstep(6.,28.,p.z);
    // When the jaw wraps behind the ear, two points on the same skin
    // can cross the depth threshold. Keep only the outer silhouette.
    float hinge=smoothstep(181.,196.,y)*(1.-smoothstep(210.,226.,y))
              *smoothstep(17.,36.,abs(p.x))*(1.-smoothstep(50.,65.,abs(p.x)))
              *(1.-smoothstep(22.,54.,abs(p.z-23.)));
    // Below the jaw the far-side throat passes behind the lower cheek.
    // Suppress near-depth ink there, preserving the distant silhouette.
    float throat=smoothstep(.19,.45,ray.y)*smoothstep(185.,200.,y)*(1.-smoothstep(225.,242.,y))
               *smoothstep(-6.,12.,p.z)*(1.-smoothstep(39.,53.,p.z))
               *(1.-smoothstep(36.,47.,abs(p.x)));
    inside=max(throat,max(inside,.96*max(underside,hinge)));
    float w=clamp(.62+.53/px,1.05,5.2);
    float bodySkin=skinTone(rgb)*(1.-smoothstep(1210.,1245.,p.y));
    float line=0.,shade=0.,cover=0.,halo=0.;
    for(int i=0;i<12;i++){
      float a=float(i)*.523599;
      vec2 off=texel*w*vec2(cos(a),sin(a));
      float gap=zAt(st+off)-d;
      float inner=zAt(st+.61*off)-d;
      halo+=smoothstep(170.,400.,gap)*max(0.,-cos(a)+.58*sin(a));
      float bias=max(3.6,px*3.7)+face*8.+detail*25.;
      float outerMix=1.-inside*(1.-smoothstep(145.,180.,gap));
      float innerMix=1.-inside*(1.-smoothstep(145.,180.,inner));
      outerMix*=1.-chin*(1.-smoothstep(121.,144.,gap));
      innerMix*=1.-chin*(1.-smoothstep(121.,144.,inner));
      if(bodySkin>.001){
        if(gap>bias && gap<150.)outerMix*=1.-.82*bodySkin*skinTone(texture2D(beauty,st+off))*(1.-smoothstep(65.,150.,gap));
        if(inner>.7*bias && inner<150.)innerMix*=1.-.82*bodySkin*skinTone(texture2D(beauty,st+.61*off))*(1.-smoothstep(65.,150.,inner));
      }
      line+=outerMix*smoothstep(bias,bias+10.,gap)+innerMix*smoothstep(bias*.7,bias+4.,inner)*1.4;
    }
    float surface=finishGP*(1.-smoothstep(1208.,1254.,p.y))*(1.-min(clay,1.));
    float occlusion=0.;
    for(int i=0;i<9;i++){
      float a=2.4*float(i)+.5*grain(gl_FragCoord.xy);
      float r=1.6+float(i)*clamp(1.25/px,1.,5.);
      vec2 off=texel*vec2(cos(a),sin(a))*r;
      vec2 diff=d-vec2(zAt(st+off),zAt(st-off));
      // Short strokes of warm contact shading under the bangs.
      vec2 nearHair=smoothstep(vec2(3.),vec2(7.),diff)*(1.-smoothstep(vec2(20.),vec2(37.),diff));
      cover+=dot(nearHair,vec2(1.))*(1.-smoothstep(1.,5.,r*px));
      vec2 f=diff*inversesqrt(diff*diff+vec2(px*px*r*r));
      vec2 g=f;
      f*=1.-smoothstep(vec2(12.),vec2(45.),abs(diff));
      shade+=max(0.,f.x+f.y-.08);
      // A pair on a flat tilted surface cancels. Count nearby contact
      // only, even at portrait zoom or against a distant limb.
      g*=1.-smoothstep(vec2(23.),vec2(65.),abs(diff));
      occlusion+=max(0.,g.x+g.y-.098)*(1.-smoothstep(6.,17.,r*px));
    }
    // Let the two surfaces share a shadow where the head wraps
    // around the flare of the neck. Keep the external line intact.
    float neckJoin=smoothstep(180.,196.,y)*(1.-smoothstep(220.,240.,y))
        *(1.-smoothstep(34.,46.,abs(p.x)))*(1.-smoothstep(13.,33.,abs(p.z-7.)));
    float pearlHair=smoothstep(1242.,1272.,p.y)*smoothstep(-.015,.048,col.b-col.g)*(1.-smoothstep(.075,.245,col.r-col.b));
    col*=1.-vec3(.029,.036,.024)*(1.-.48*pearlHair)*min(6.,shade)*(1.-.38*bodySkin)*(1.-face*.93)*(1.-.9*detail)*(1.-.92*max(underside,neckJoin));
    float contact=1.-exp(-.47*occlusion);
    col*=1.-surface*contact*mix(vec3(.126,.14,.12),vec3(.052,.105,.111),bodySkin);
    // The fringe overhangs the upper face. Keep its contour violet even
    // when its tips overlap the eyes, without affecting the nose profile.
    float bang=smoothstep(1318.,1323.,p.y)*smoothstep(85.2,89.5,p.z+.0057*p.x*p.x);
    float skin=smoothstep(.04,.13,col.r-col.b)*face*(1.-bang);
    float shadow=framed*min(cover*.155,1.)*skin*smoothstep(102.,132.,y)*(1.-smoothstep(153.,166.,y));
    col*=1.-shadow*vec3(.009,.133,.137);
    vec3 border=mix(col*.18+vec3(.048,.032,.085),col*.25+vec3(.26,.058,.051),face*(1.-bang));
    // Ease the inner rim below the lobe. Keep the outer mandibular edge.
    float lobe=smoothstep(42.,53.,abs(p.x))*(1.-smoothstep(10.,22.,abs(p.z-5.)))
              *(1.-smoothstep(201.,215.,y));
    border=mix(border,col*mix(vec3(.87,.65,.64),vec3(.97,.90,.90),lobe),turn);
    float rimLight=smoothstep(2.,15.,line)*smoothstep(.01,.83,col.b);
    float warmRim=1.-smoothstep(-107.,55.,p.x);
    border=mix(border,col*vec3(.55,.47,.62)+vec3(.043,.016,.06),.62*rimLight*(1.-face));
    border=mix(border,vec3(.98,.76,.76),sunset*.51*warmRim*rimLight);
    col=mix(col,min(col,border),ink*(.69-.115*pearlHair)*smoothstep(.6,9.2,line));
    // A hairline of sunset on the true silhouette only.
    col=mix(col,vec3(1.,.866,.759),sunset*.91*smoothstep(.25,3.6,halo)*smoothstep(.14,.59,col.b)*ink);
  }
  if(clay<.5){
    vec3 halation=texture2D(glow,st).rgb;
    col+=halation*vec3(.97,.78,.98)*(.10+.065*sunset+.03*night)*(1.-.76*col);
    paper+=halation*vec3(.10,.082,.106);
    col+=vec3(.007,.005,.015)*sunset;
  }
  gl_FragColor=withoutPaper>.5 ? vec4(col,alpha) : vec4(mix(paper,col,alpha),1.);
}`

// Orbit, lighting and shadow controls follow the animated rig.
export function studio(canvas,root,motion){
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true})
  const scene=new T.Scene(),cam=new T.PerspectiveCamera()
  scene.add(root)
  const u=value=>({value})
  const depth=new T.DepthTexture(1,1,T.UnsignedInt248Type)
  depth.format=T.DepthStencilFormat
  const target=new T.WebGLRenderTarget(1,1,{samples:4,depthTexture:depth,stencilBuffer:true})
  const size=motion.proof?4096:2048,map=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)})
  const finishGP=u(1)
  const portraitGP=u(1),jacketGP=u(0)
  let portraitOn=true
  function setPortraitLight(enabled){
    portraitOn=enabled
    portraitGP.value=enabled?finishGP.value:0
  }
  function setFinish(enabled){
    finishGP.value=enabled?1:0
    setPortraitLight(portraitOn)
  }
  function setJacket(enabled){jacketGP.value=enabled?1:0}
  const blur=glowPass(renderer),sunset=u(0),porcelainStudy=u(0),night=u(0),sun=u(new T.Vector3()),projector=u(new T.Matrix4())
  // Each visible jacket contributes two broad patches of reflected light.
  // Sample the actual deformed collar on both model levels. Only six
  // selected vertices per panel need CPU skinning, once per pose.
  const collarGP=u([new T.Vector3(),new T.Vector3()])
  const panels=[],sample=new T.Vector3()
  function registerPanel(obj){
    if(!obj.isSkinnedMesh||obj.userData.wardrobe!=='jacket')return
    const p=obj.geometry.attributes.position
    const patches=[-1,1].map(sign=>[
      [.064,1.318,.1],[.086,1.352,.076],[.113,1.362,.058]
    ].map(([x,y,z])=>{
      let index=0,best=Infinity
      for(let i=0;i<p.count;i++){
        const d=(p.getX(i)-sign*x)**2+(p.getY(i)-y)**2+(p.getZ(i)-z)**2
        if(d<best){best=d;index=i}
      }
      return index
    }))
    panels.push({obj,patches})
  }
  function trackCollar(){
    for(const p of collarGP.value)p.set(0,0,0)
    let count=0
    if(jacketGP.value)for(const {obj,patches} of panels){
      let visible=true
      for(let o=obj;o;o=o.parent)if(!o.visible){visible=false;break}
      if(!visible)continue
      for(const [i,ids] of patches.entries())for(const id of ids){
        obj.getVertexPosition(id,sample)
        collarGP.value[i].add(sample.applyMatrix4(obj.matrixWorld))
      }
      count+=patches[0].length
    }
    if(count)for(const p of collarGP.value)p.multiplyScalar(1/count)
  }
  const portraitLight=u(new T.Vector3()),lidClosure=u(new T.Vector2()),eyeshadow=[]
  const shadowCam=new T.OrthographicCamera(-875,875,875,-875,100,3700)
  const shadowMat=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  const crop=new T.WebGLRenderTarget(1024,1024,{depthTexture:new T.DepthTexture(1024,1024)})
  const fringeCam=new T.OrthographicCamera(-168,168,168,-168,50,450)
  const fringeProjection=u(new T.Matrix4()),fringeMap=u(crop.depthTexture)
  fringeCam.layers.set(3)
  const fringe=root.getObjectByName('hair')
  fringe?.traverse(o=>o.layers.enable(3))
  const types={face:1,skin:2,hair:3,eye:4,ink:5,unlit:5,blue:6,metal:7,leather:8,stocking:9}
  function surfaceMode(m){
    if(m.name==='Body')return 24
    if(m.name==='Hair • pearl flash')return 14
    if(m.name==='Neck • warm')return 13
    if(m.name==='Ink • Lid • vermilion')return 18
    if(m.name.startsWith('Ink • Lid'))return 12
    if(m.name==='Auricle')return 11
    const textile=clothMode(m.name)
    if(textile!==undefined)return textile
    if(/^Boot \/ (rubber|castellations|foam wedge)$/.test(m.name))return 17
    return types[m.userData.kind]??0
  }
  // Let some brow ink show through the fringe as in the illustration.
  // The stencil holds only the frontmost hair. Draw the same geometry
  // with the same smile weights, outside the exported model hierarchy.
  const browInk=new T.ShaderMaterial({
    vertexShader:vert,vertexColors:true,fragmentShader:`
      varying vec3 P,pigment;
      void main(){
        vec3 v=normalize(cameraPosition-P);
        float face=smoothstep(.36,.86,v.z);
        float side=smoothstep(.28,.84,dot(v,normalize(vec3(P.x*.012,0.,1.))));
        float fade=smoothstep(14.,22.,abs(P.x))*(1.-smoothstep(48.,61.,abs(P.x))*.23);
        vec3 col=sRGBTransferOETF(vec4(pigment,1.)).rgb;
        gl_FragColor=vec4(col,0.59*face*side*fade);
      }`,side:T.DoubleSide,transparent:true,forceSinglePass:true,
    depthWrite:false,depthFunc:T.GreaterDepth,stencilWrite:true,
    stencilRef:1,stencilFunc:T.EqualStencilFunc})
  cam.layers.enable(4)
  const cache=new Map(), originals=new Map()
  root.traverse(obj=>{
    if(!obj.isMesh||obj.material===browInk)return
    const m=obj.material
    originals.set(obj,m)
    if(m.name==='Parka / milk ripstop')registerPanel(obj)
    // Both eyes can share one material. Register per mesh, before caching,
    // so a wink can drive its own socket on either level of detail.
    if(m.name==='Ink • Lid • vermilion'){
      const left=obj.geometry.attributes.position.getX(0)>0
      const keys=obj.morphTargetDictionary
      eyeshadow.push({obj,side:left?'x':'y',blink:keys.Blink,wink:left?keys.WinkLeft:keys.WinkRight})
    }
    if(!cache.has(m)){
      const tex=m.map
      if(tex&&m.name==='Body')tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
      tex?.updateMatrix()
      const uniforms={sun,finishGP,portraitGP,jacketGP,collarGP,portraitLight,lidClosure,clay:porcelainStudy,night,sunset,projector,fringeProjection,fringeMap,dye:u(m.color),shadowMapGP:u(map.depthTexture),mode:u(surfaceMode(m)),barrette:u(m.name.startsWith('Barrette')),
        roseShadow:u(0),pigmentMap:u(tex),uvMat:u(tex?.matrix),opacity:u(m.opacity),cut:u(m.alphaTest||.005)}
      if(m.aoMap){
        uniforms.occlusionMap=u(m.aoMap)
        uniforms.occlusionStrength=u(m.aoMapIntensity)
      }
      // Keep per-character finish metadata available to the material hook.
      cache.set(m,new T.ShaderMaterial({uniforms,userData:m.userData,defines:{...(/^Ink • (Lashes|Liner)/.test(m.name)?{LASH_GP:1}:{}),...(tex?{MAP_GP:1}:{}),...(m.userData.fittedFace?{FITTED_FACE:1}:{})},vertexShader:vert,fragmentShader:frag,vertexColors:m.vertexColors,
        stencilWrite:true,stencilRef:m.userData.kind==='hair'?1:0,stencilZPass:T.ReplaceStencilOp,
        transparent:uniforms.mode.value===18||m.transparent,depthWrite:uniforms.mode.value!==18&&m.depthWrite,side:m.side,polygonOffset:m.polygonOffset,polygonOffsetUnits:m.polygonOffsetUnits,polygonOffsetFactor:m.polygonOffsetFactor}))
    }
    obj.material=cache.get(m)
    if(obj.name.startsWith('Eyebrow.')){
      const echo=new T.Mesh(obj.geometry,browInk)
      echo.morphTargetInfluences=obj.morphTargetInfluences
      echo.layers.set(4)
      if(obj.isSkinnedMesh){
        // Rigid, head-bound ink, including the translucent part above the bangs.
        const i=obj.skeleton.bones.findIndex(b=>b.name==='Head')
        echo.matrixAutoUpdate=false
        echo.matrix.copy(obj.skeleton.boneInverses[i])
        obj.skeleton.bones[i].add(echo)
      }else scene.add(echo)
    }
  })
  // A clay study needs geometric normals. Re-evaluate only the head at the
  // requested pose, then put its stylized normals back when leaving the study.
  const skin=root.getObjectByName('Head shell')

  const normals=skin?.geometry.attributes.normal
  const paintNormals=normals?.array.slice()
  let clayPose=-1
  function sculpt(on,pose){
    if(!skin||clayPose===(on?pose:-1))return
    clayPose=on?pose:-1
    if(!on)normals.array.set(paintNormals)
    else{
      const scratch=new T.BufferGeometry()
      const {index,attributes,morphAttributes}=skin.geometry
      scratch.setIndex(index)
      const position=attributes.position.clone()
      for(let m=0;m<(skin.morphTargetInfluences?.length||0);m++){
        const t=skin.morphTargetInfluences[m]
        if(!t)continue
        const target=morphAttributes.position[m].array
        for(let i=0;i<target.length;i++)position.array[i]+=t*(target[i]-attributes.position.array[i])
      }
      scratch.setAttribute('position',position)
      scratch.computeVertexNormals()
      normals.array.set(scratch.attributes.normal.array)
    }
    normals.needsUpdate=true
  }
  const plate=new T.Scene(), flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const post={...motion.post,night,finishGP,sunset,projector,sun,shadowMapGP:u(map.depthTexture),sky:u(null),glow:u(null),clay:porcelainStudy,framed:u(0),texel:u(new T.Vector2()),beauty:u(target.texture),depth:u(target.depthTexture),cameraWorld:u(cam.matrixWorld),
    limits:u(new T.Vector2()),lens:u(0),ink:u(1),withoutPaper:u(0),paperX:u(0)}
  plate.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:post,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:screen})))
  renderer.setClearColor(0,0)
  let last=-1,lastLamp,lastPose
  function draw({width:w,height:h,y=760,span=1670,yaw=0,pitch=2,x=0,z=0,fov=10,light=0,ink=1,clear=false,offset=0,lamp,poseVersion=0,clay=false}){
    porcelainStudy.value=Number(clay)
    lidClosure.value.set(0,0)
    for(const {obj,side,blink,wink} of eyeshadow){
      let node=obj
      while(node&&node.visible)node=node.parent
      if(node)continue
      const w=obj.morphTargetInfluences
      lidClosure.value[side]=T.MathUtils.clamp(w[blink]+(w[wink]??0),0,1)
    }
    sculpt(!!clay,poseVersion)
    if(w!==canvas.width||h!==canvas.height||target.width!==w){
      renderer.setSize(w,h,false)
      target.setSize(w,h)
      post.texel.value.set(1/w,1/h)
    }
    if(light!==last||lamp!==lastLamp||poseVersion!==lastPose){
      trackCollar()
      last=light
      lastLamp=lamp
      lastPose=poseVersion
      night.value=Number(light===1)
      sunset.value=Number(light===2)
      if(sunset.value&&!post.sky.value)post.sky.value=skyTexture()
      const lx=-.45-.05*night.value,lz=.72
      const azimuth=lamp==null?Math.atan2(lx,lz):lamp*Math.PI/180
      const radius=Math.hypot(lx,lz)
      sun.value.set(radius*Math.sin(azimuth),.74-.37*night.value-.17*sunset.value,radius*Math.cos(azimuth)).normalize()
      portraitLight.value.copy(sun.value)
      if(post.toRest)portraitLight.value.transformDirection(post.toRest.value)
      shadowCam.position.copy(sun.value).multiplyScalar(1850).add(new T.Vector3(0,735,0))
      shadowCam.lookAt(0,735,0)
      shadowCam.updateMatrixWorld()
      projector.value.multiplyMatrices(shadowCam.projectionMatrix,shadowCam.matrixWorldInverse)
      scene.overrideMaterial=shadowMat
      renderer.setRenderTarget(map);renderer.render(scene,shadowCam)
      fringeCam.position.copy(sun.value).multiplyScalar(250).add(motion.portrait)
      fringeCam.lookAt(motion.portrait)
      fringeCam.updateMatrixWorld()
      fringeProjection.value.multiplyMatrices(fringeCam.projectionMatrix,fringeCam.matrixWorldInverse)
      renderer.setRenderTarget(crop);renderer.render(scene,fringeCam)
      scene.overrideMaterial=null
    }
    const rad=Math.PI/180,lens=Math.tan(rad*fov/2),d=.5*span/lens
    const pivot=new T.Vector3(x,1495-y,z)
    cam.position.setFromSphericalCoords(d,rad*(90-pitch),rad*yaw).add(pivot)
    cam.lookAt(pivot)
    cam.fov=fov;cam.aspect=w/h
    cam.near=Math.max(.5,d-1930);cam.far=d+1930
    if(d<2200)cam.near=Math.max(.5,d-450-1500*Math.abs(Math.sin(rad*pitch)))
    // A close, pitched eye study used to put the near plane almost
    // at the camera. Leave enough depth precision for the separated
    // pupil and glint, even looking up at the head.
    cam.near=Math.max(cam.near,.052*d)
    cam.updateProjectionMatrix()
    post.lens.value=lens;post.limits.value.set(cam.near,cam.far)
    browInk.visible=Boolean(ink&&fringe?.visible)
    post.framed.value=fringe?.visible?1:0
    post.withoutPaper.value=Number(clear);post.ink.value=ink;post.paperX.value=offset
    renderer.setRenderTarget(target);renderer.render(scene,cam)
    if(!clay)post.glow.value=blur(target)
    renderer.setRenderTarget(null);renderer.render(plate,flat)
  }
  return {draw,originals,setFinish,setPortraitLight,setJacket}
}
