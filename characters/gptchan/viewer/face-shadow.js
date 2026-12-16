// Reconstruct the drawing plane used to paint the shading
// from the neutral head in model units. No screen coordinates or orbit angles
// enter the light boundary, even when the lip corners move.
export const portraitGLSL=/* glsl */`
uniform sampler2D fringeMap;
uniform vec3 portraitLight,collarGP[2];
uniform vec2 lidClosure;
uniform float roseShadow;
uniform mat4 fringeProjection;
vec3 studyPoint(vec3 p){
  vec3 s=vec3(p.x,1327.-p.y,p.z-9.)/.28;
  s.xy/=1.-s.z/2007.;
  if(portraitLight.x>0.)s.x=-s.x;
  return s;
}
float square(float x){return x*x;}
float cutAt(float d,float softness){
  float w=max(.65*fwidth(d),softness);
  return smoothstep(-w,w,d);
}
// Sweep the terminator across the temple, orbit, high cheek and chin.
// A separate sliver of sky on the bridge remains as the key grazes the
// side of the face. Blend distances first so the edge stays a single line.
float faceShade(vec3 s){
  float a=degrees(abs(atan(portraitLight.x,portraitLight.z)));
  float side=smoothstep(32.,63.,a);
  float sweep=323.-5.05*min(a,32.)-9.14*clamp(a-32.,0.,31.)
             -3.5*clamp(a-63.,0.,30.)-1.95*max(a-93.,0.);
  float arc=7.*exp(-square((s.y+52.)/43.))-17.*exp(-square(s.y/32.))
           +8.*exp(-square((s.y-63.)/41.));
  float chin=smoothstep(86.,284.,s.y);
  float jawTurn=max(0.,220.-s.z)*smoothstep(118.,223.,s.y);
  float edge=sweep+arc+mix(-118.*chin-.36*jawTurn,42.*chin,side);
  float bridge=-.65*max(a-63.,0.);
  float width=83.-.158*s.y-.15*max(s.y-144.,0.);
  float sky=cutAt(s.x-bridge,1.8)*(1.-cutAt(s.x-bridge-width,3.));
  sky*=smoothstep(43.,60.,a)*(1.-smoothstep(69.,101.,a));
  // Soft bridge bounce ends above the lips. A hard strip here used to
  // split the smile when the key grazed the far cheek.
  sky*=1.-smoothstep(94.,193.,s.y);
  float key=cutAt(s.x-edge,5.+5.*smoothstep(102.,198.,s.y))*(1.-.74*sky)*(.39+.61*side);
  float reach=smoothstep(5.,64.,a);
  float extent=reach*(.57+.43*smoothstep(31.,50.,a));
  float tip=abs((s.x-4.-12.*extent-.31*(s.y-87.))/(5.+19.*extent))
           +square((s.y-89.)/(8.+22.*extent));
  float castShadow=(1.-cutAt(tip-1.,.12))*smoothstep(-2.,2.,s.x);
  return max(key,castShadow*.91*reach);
}

// Only the hair casts into this depth map. Use the moving receiver
// position so the cast travels across the lash fans when blinking.
float fringe(vec3 point){
  vec3 q=(fringeProjection*vec4(point,1.)).xyz*.5+.5;
  float shade=0.;
  for(int i=0;i<16;i++){
    float a=2.4*float(i);
    vec2 penumbra=vec2(cos(a),sin(a))*sqrt(float(i)+.14)*.00196;
    float caster=texture2D(fringeMap,q.xy+penumbra).r;
    shade+=smoothstep(.0003,.003,q.z-caster);
  }
  return shade*.0625;
}
float browCast(){
  return fringe(P)*smoothstep(-.37,.32,portraitLight.z);
}
vec3 skinTone(vec3 base,float shade){
  vec3 tint=mix(vec3(.941,.87,.894),vec3(.807,.756,.892),night);
  vec3 c=base*mix(vec3(1.),tint,shade);
  return mix(c,c*vec3(.994,.939,.957)+vec3(.004,.005,.015)+vec3(-.025,.005,.055)*shade,sunset);
}
vec3 bounced(vec3 c){
  return c*mix(vec3(1.),vec3(.888,.865,1.007),night);
}
vec3 jawTint(float shade){
  return mix(vec3(.897,.731,.718),vec3(.79,.645,.717),night)*(1.-.049*shade);
}
vec3 napeTone(float shade){
  return mix(vec3(.993,.843,.818),vec3(.915,.736,.732),shade);
}
// Continue the jaw colour onto the nape, even behind the lobe.
// The edge is defined once in figure coordinates for both surfaces.
float napeMask(vec3 p){
  float y=1495.-p.y;
  float edge=248.-.87*abs(p.x)-.34*(31.-p.z)-.13*p.x*portraitLight.x;
  return 1.-cutAt(y-edge,2.+6.*(1.-smoothstep(-17.,11.,p.z)));
}
float napeShade(vec3 p){return clamp(.61-.42*portraitLight.z-.018*p.x*portraitLight.x,0.,1.);}
// Positive X is the character's left. studyPoint may mirror the face
// to light it from the other side, so choose the lid on the original mesh.
float eyeClosure(){return rest.x>0.?lidClosure.x:lidClosure.y;}
// Integrate two broad patches of white nylon below the jaw. The angular
// term wraps around the edge of the cheek. Distance and the exposed area
// of the receiver limit the amount of fill as the head turns.
float collarReturn(vec3 n){
  if(jacketGP<.5)return 0.;
  float light=0.;
  for(int i=0;i<2;i++){
    vec3 delta=collarGP[i]-P;
    float d2=max(dot(delta,delta),1.);
    vec3 l=delta*inversesqrt(d2);
    float width=7800./(7800.+d2);
    float catchLight=.74+.26*sun.x*(2.*float(i)-1.);
    float receive=smoothstep(-.64,.59,dot(l,n));
    light+=width*receive*catchLight*smoothstep(.05,.6,-l.y);
  }
  return min(1.,light*2.6);
}

// Keep the face bright across lighting changes. The jaw still receives
// a small reflection from the visible lapels under the chin.
vec3 jawLight(vec3 n,float y,float jaw){
  vec3 tint=mix(vec3(.024,.036,.048),vec3(.019,.028,.051),night);
  tint=mix(tint,vec3(.041,.029,.027),sunset);
  return tint*collarReturn(n)*smoothstep(103.,212.,y)*(.62+.63*jaw);
}
vec3 porcelain(vec3 base,vec3 Nf,vec3 V){
  vec3 s=studyPoint(rest);
  float front=smoothstep(-70.,115.,s.z);
  float shade=faceShade(s);
  float side=1.-smoothstep(-.27,.49,dot(Nf,sun));
  shade=mix(.84*side,shade,front);
  // Follow the same reflected cheek plane as the GLB pigment.
  // Turn the shadow upward from the throat to the earlobe.
  float ax=abs(s.x);
  float jaw=190.-.78*sqrt(ax*ax+square(16.))-.00045*ax*ax-s.z;
  float floorMask=cutAt(jaw,5.8)*smoothstep(87.,133.,s.y);

  // Retain the source accents at the lid and lip, quieting the baked
  // gradients on the rest of the cheek before applying the cel light.
  float shut=eyeClosure();
  float lid=smoothstep(38.,80.,ax)*exp(-square((s.y+9.)/44.))*(1.-.8*shut);
  float mouth=exp(-square(s.x/46.)-square((s.y-179.)/17.));
  float keep=.185+max(.30*lid,.52*mouth);
  vec3 paper=mix(vec3(1.,.917,.892),base,keep);
  paper+=vec3(.006,-.019,-.010)*front*exp(-square((ax-132.)/87.)-square((s.y-55.)/54.));
  // Short warm band just under the socket, with a cool wash towards the
  // outer canthus. Both live on the sculpt when the jaw and hair move.
  float socket=s.y-37.+.0024*square(ax-115.);
  float cheek=front*exp(-square((ax-142.)/62.)-square(socket/23.));
  float brow=front*exp(-square((ax-150.)/73.)-square((s.y+33.-46.*shut)/19.));
  paper+=vec3(.003,-.029,-.015)*cheek+vec3(-.013,-.021,.009)*brow;
  paper+=vec3(.001,.008,.016)*front*exp(-square((s.y-43.)/48.)-square(s.x/39.));
  // Powdered outer shadow. Leave the darkest line on the moving lid
  // and feather this second pass over the socket, below the brow.
  float tail=(ax-164.)/65.;
  float openY=-45.+9.*square(tail)-8.*smoothstep(175.,230.,ax);
  // Upper margin of the closed lid, offset just above the measured
  // lash line. The outer corner travels less than the centre of the eye.
  float closedY=6.-13.*square(clamp((ax-132.)/74.,-.42,1.));
  float centre=mix(openY,closedY,shut);
  float line=s.y-centre;
  float smoke=front*exp(-square((ax-168.)/71.))*smoothstep(37.,79.,ax);
  float powder=smoke*exp(-square(line/(17.+2.*shut)));
  float rose=exp(-square((ax-120.)/54.));
  vec3 wash=mix(vec3(-.213,-.255,-.038),vec3(-.052,-.228,-.121),rose);
  #ifdef FITTED_FACE
    // Warm coral at the mobile edge, feathered out to rose at the temple.
    vec3 coral=mix(vec3(-.025,-.228,-.186),vec3(.003,-.177,-.182),rose);
    wash=mix(wash,coral,roseShadow);
    powder*=mix(.24,.86,roseShadow);
    paper+=vec3(.009,-.048,-.051)*roseShadow*smoke*exp(-square((line+3.)/28.));
  #endif
  paper+=wash*powder*(1.-.16*shut);
  // Match the moving ribbon just ahead of closure. The colour ends
  // on a narrow curve sitting against the closed liner.
  float contact=smoothstep(.58,.94,shut)*exp(-square((ax-136.)/53.));
  contact*=smoothstep(72.,118.,ax);
  paper+=vec3(-.157,-.292,-.196)*contact*front*exp(-square((line-5.)/4.7));
  float canthus=front*exp(-square((ax-199.)/29.)-square((s.y+4.-13.*shut)/19.));
  #ifdef FITTED_FACE
    paper+=vec3(.016,-.068,-.079)*roseShadow*canthus*(1.-.67*shut);
    canthus*=mix(.27,.13,roseShadow);
  #endif
  paper+=vec3(-.083,-.133,-.036)*canthus*(1.-.67*shut);
  float fall=max(1.-smoothstep(-58.,19.,s.y),smoothstep(175.,240.,ax)*(1.-smoothstep(8.,112.,s.y)));
  // Keep the cast tied to the actual side locks as they swing over
  // the outer cheek. Fade it before the jaw colour takes over.
  float curl=smoothstep(107.,186.,ax)*smoothstep(24.,85.,s.y)*(1.-smoothstep(137.,209.,s.y));
  fall=max(fall,.75*curl);
  // Restrict the cast to the hairline. Preserve the blush and the
  // painted powder without laying a second colour over the temples.
  if(portraitGP>.5)fall*=.23;
  float caster=0.;
  if(fall*front>.001)caster=browCast()*fall*front;
  // A broader peach penumbra at the roots of the bangs. The narrow
  // parts crossing the forehead read as softer reflected light.
  float fringeShade=.32*smoothstep(.025,.89,caster)+.063*caster;
  if(portraitGP>.5){
    // Preserve the small graphic accent on the bridge of the nose.
    float nose=(1.-smoothstep(14.,45.,ax))*exp(-square((s.y-86.)/35.));
    shade*=1.-.74*front*(1.-nose);
  }
  float cover=shade+(1.-shade)*fringeShade;
  // Lilac light reflected from the silver underside of the bob.
  paper+=vec3(.001,-.005,.023)*caster*(1.-.55*night);
  paper+=vec3(.014,.007,.002)*front*exp(-square((ax-61.)/63.)-square((s.y-56.)/65.));
  vec3 c=skinTone(paper,cover);
  // Fade the warm terminator out above the lips, especially under a grazing key.
  float transition=4.*shade*(1.-shade)*(1.-smoothstep(105.,162.,s.y));
  c+=vec3(.011,-.009,-.009)*transition*front;
  c+=vec3(.002,.006,.026)*shade*front*smoothstep(110.,240.,ax);
  float bow=exp(-square((s.y-182.)/7.)-square(s.x/27.));
  float central=exp(-square((s.y-192.)/10.)-square(s.x/22.));
  c+=front*(vec3(.009,-.014,-.011)*bow+vec3(.017,.016,.013)*central);
  vec2 plane=vec2((s.x+3.2+.25*(s.y-80.))/6.3,(s.y-80.)/7.8);
  // Move the highlight through the centre before studyPoint flips.
  // At grazing angles the original painted offset is already correct.
  if(portraitGP>.5){
    float offset=(3.2+.25*(s.y-80.))*smoothstep(0.,.18,abs(portraitLight.x));
    plane.x=(s.x+offset)/6.3;
  }
  float tip=.62*exp(-dot(plane,plane))+.38*(1.-smoothstep(.43,1.05,length(plane)));
  c+=front*(1.-.72*shade)*tip*vec3(.081,.113,.093);
  c=mix(c,jawTint(shade),.96*floorMask);
  float border=pow(1.-clamp(dot(Nf,V),0.,1.),3.);
  float edgeLight=smoothstep(-.45,.68,dot(Nf,sun));
  vec3 pearl=mix(vec3(.085,.122,.157),vec3(.067,.218,.312),night);
  float grazing=pow(border,1.6)*(.35+.65*edgeLight);
  // Hold the rim at the outer turn. At low elevations the cheek and
  // lower lip also graze the camera, but are inside the drawn outline.
  grazing*=smoothstep(115.,186.,ax)+.058*(1.-smoothstep(115.,186.,ax));
  c+=sunset*vec3(.08,.09,.036)*grazing*edgeLight;
  c+=pearl*grazing*(1.-.92*floorMask)*smoothstep(-88.,82.,s.z);
  c+=night*front*vec3(.018,.032,.073)*smoothstep(65.,180.,ax)*(.38+.62*shade);
  if(portraitGP>.5)c+=front*jawLight(Nf,s.y,floorMask);
  float fold=(1.-smoothstep(8.,25.,rest.z))*smoothstep(154.,185.,1495.-rest.y);
  float m=napeMask(rest);
  c=mix(c,mix(napeTone(napeShade(rest)),jawTint(napeShade(rest)),.96*m),fold);
  return bounced(c);
}
vec3 eyelid(vec3 base){
  vec3 s=studyPoint(rest);
  // Let the pale end of the lower rim meet the cheek. Keep the warm
  // contact where the lash and vermilion sit against the sclera.
  float blend=.94*smoothstep(.57,.77,base.g)*smoothstep(2.,35.,s.y);
  vec3 rim=vec3(1.,.903,.882)+vec3(-.002,-.049,-.031)*exp(-square((abs(s.x)-139.)/75.)-square((s.y-42.)/24.));
  float shade=faceShade(s);
  rim+=night*vec3(.006,.012,.017);
  float castWeight=browCast()*(1.-smoothstep(-40.,27.,s.y));
  if(portraitGP>.5){
    shade*=.26;
    castWeight*=.23;
  }
  vec3 colour=skinTone(mix(base,rim,blend),shade+.28*(1.-shade)*castWeight);
  if(portraitGP>.5&&mode==12.){
    // Narrow warm tear line with a short reflected edge. Taper it
    // before both corners and let the two rims meet during a blink.
    float x=abs(s.x);
    float lower=-lidDistance.y;
    float focus=exp(-square((x-108.)/48.))*(1.-eyeClosure());
    float line=exp(-square((lower-.58)/.47));
    float glint=exp(-square((lower-1.02)/.25))*exp(-square((x-108.)/14.));
    colour+=focus*(vec3(.012,-.061,-.051)*line+vec3(.048,.105,.151)*glint);
  }
  return bounced(colour);
}
// The contact band belongs to the lid. Optical accents belong to the
// iris, so they share the pupil's gaze transform instead of this band.
vec3 clearEye(vec3 base){
  float x=abs(studyPoint(rest).x);
  float lid=lidDistance.x*(1.-.81*eyeClosure());
  float contact=1.-smoothstep(.35,4.85,lid);
  float closing=smoothstep(.13,.97,eyeClosure());
  #ifdef MAP_GP
    // The two 128 by 96 windows have different pupil offsets. Preserve
    // the tiny flecks and the original hand-painted radial texture.
    vec2 uv=st*vec2(128.,96.);
    float signX=rest.x>0.?1.:-1.;
    vec2 p=(uv-vec2(signX>0.?65.725:60.525,39.3))/vec2(38.7,47.1);
    vec2 core=uv-vec2(signX>0.?62.5:64.1,signX>0.?43.9:44.35);
    core.x+=.032*signX*(uv.y-47.);
    float r=length(p);
    float pearl=smoothstep(.58,.898,min(base.r,base.g));

    float lower=smoothstep(.02,.69,p.y-.19*p.x*p.x);
    float limbus=smoothstep(.78,.978,r);
    float transmission=lower*(1.-limbus);
    // A slim dark pupil with softly tapered ends and an inner
    // blue reflection below it. Keep the upper stroma quiet at a distance.
    #ifndef IRIS_PUPIL
      #define IRIS_PUPIL vec3(5.62,13.4,.18)
    #endif
    vec2 d=core/IRIS_PUPIL.xy;
    float rho=mix(length(d),abs(d.x)+abs(d.y),IRIS_PUPIL.z);
    float pupil=1.-smoothstep(.84,1.065,rho);
    vec3 stroma=mix(vec3(.039,.064,.223),vec3(.048,.31,.811),smoothstep(-.31,.31,p.y));
    stroma=mix(stroma,vec3(.330,.695,.982),lower);
    vec3 c=mix(base,stroma,.30*(1.-limbus));
    c=mix(c,base*vec3(.565,.535,.619)+vec3(.003,.013,.045),pupil);
    c+=vec3(.07,.15,.125)*exp(-square((rho-1.068)/.092))*smoothstep(.37,1.,d.y);
    c=mix(c,vec3(.025,.046,.146),limbus*.36);
    // Broad light enters at the lower arc, below a deeper cobalt ring.
    float arc=exp(-square((r-.751)/.115))*transmission;
    c+=vec3(.119,.069,.041)*arc;
    c+=vec3(.033,.044,.036)*transmission*(1.-pupil);
    c+=sunset*vec3(.067,.019,.002)*(.39+.61*transmission);
    c+=night*vec3(.007,.014,.030)*(.46+.54*transmission);
    c=mix(c,base,pearl);
    c*=1.-vec3(.245,.268,.255)*contact*(1.-.61*pearl);
    c*=1.-vec3(.56,.54,.32)*closing;
    return c;
  #else
    vec3 c=mix(base,vec3(.999,.985,.992),.44);
    float corners=max(1.-smoothstep(66.,98.,x),smoothstep(156.,208.,x));
    c-=vec3(.01,.046,.04)*corners;
    float edge=1.-smoothstep(.25,1.75,lid);
    c-=vec3(.132,.123,.088)*contact+vec3(.05,.064,.064)*edge;
    c-=vec3(.010,.032,.024)*(1.-smoothstep(.15,1.34,lidDistance.y));
    c*=vec3(1.)-closing*vec3(.069,.096,.076)-night*vec3(.135,.12,.034)-sunset*vec3(.012,.046,.044);
    return c;
  #endif
}
vec3 vitreous(vec3 base){
  if(portraitGP>.5)return clearEye(base);
  float shade=faceShade(studyPoint(rest));
  float bright=smoothstep(.84,.995,min(base.r,min(base.g,base.b)));
  vec3 sclera=mix(vec3(.963,.926,.912),vec3(.832,.863,.96),night);
  vec3 iris=mix(vec3(.967,.978,1.),vec3(.84,.95,1.),night);
  vec3 c=base*mix(vec3(1.),mix(iris,sclera,bright),shade*.6);
  // Shade the top of the eye beneath the hair. Retain the glints and
  // lower arc so the iris reads in both the day and night palettes.
  float canopy=browCast()*(1.-smoothstep(-30.,29.,studyPoint(rest).y));
  c*=1.-vec3(.088,.10,.044)*canopy*(1.-smoothstep(.79,.98,min(base.r,base.g)));

  #ifdef MAP_GP
    // The cut glass, reflections and glints are baked on the iris. Keep
    // them in the same position across Blender and the studio viewer.
    float blue=smoothstep(.1,.64,base.b-base.r);
    c+=blue*vec3(.008,.012,.019);
    c+=sunset*blue*vec3(.037,.007,.013);
    c+=night*blue*vec3(.006,.021,.042);
    return c;
  #else
    c=mix(c,vec3(.986,.947,.979),.40*(1.-bright));
    return c;
  #endif
}
vec3 outerEar(vec3 base){
  vec3 s=studyPoint(rest);
  float light=portraitLight.x*portraitLight.x+portraitLight.z*portraitLight.z;
  float shade=.5-.5*portraitLight.z/sqrt(light)+.66*sign(s.x)*abs(portraitLight.x)/sqrt(light);
  vec3 ear=base*vec3(1.02,1.067,1.083);
  float occlusion=fringe(P)*smoothstep(-.24,.54,portraitLight.z);
  return bounced(skinTone(ear,max(.36*occlusion,clamp(shade,0.,1.))));
}
vec3 throat(vec3 base){
  float y=1495.-rest.y;
  float shade=napeShade(rest);
  vec3 c=mix(napeTone(shade),base*vec3(.986,.964,.957),.18*smoothstep(189.,220.,y));
  return bounced(mix(c,jawTint(shade),.96*napeMask(rest)));
}
`
