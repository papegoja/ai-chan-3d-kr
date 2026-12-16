// Tangent, window reflection and fibre strokes are attached to the hair UVs.
// The oval cross sections use U around the lock, V in the direction of fall.
export const silkGLSL=/* glsl */`
// Use the head's hair depth pass for close contact. Correct the receiving
// plane before testing each tap so curved locks don't darken themselves.
float lockShadow(vec3 n,float nl){
  vec3 q=(fringeProjection*vec4(P+n*.34,1.)).xyz*.5+.5;
  vec2 slope=(mat3(fringeProjection)*n).xy*168./max(nl,.32);
  float cover=0.;
  for(int i=0;i<12;i++){
    float a=float(i)*2.4;
    vec2 d=vec2(cos(a),sin(a))*(.15+.18*float(i));
    float gap=(q.z-texture2D(fringeMap,q.xy+d/336.).r)*400.+dot(d,slope);
    cover+=smoothstep(.40,1.88,gap);
  }
  return (cover/12.)*smoothstep(.01,.33,nl);
}
float crownKey(){
  vec3 shell=normalize(vec3(rest.x,rest.y-1368.,rest.z));
  return dot(shell,portraitLight);
}
float taper(float x,float w){
  float aa=max(fwidth(x)*.68,.00015);
  return (1.-smoothstep(w-aa,w+aa,abs(x)))*min(1.,w/aa);
}
// The pearl overlay is untextured. Project a fan of fine interruptions
// down from the part in rest space, following the elevation of the
// painted reflection. This also survives simplification of the strip.
vec3 pearlFlash(vec3 c){
  float width=max(1.,length(rest.xz));
  float arc=atan(rest.x,rest.z)*width;
  float sweep=arc+(rest.y-1406.)*(.08+.34*smoothstep(-32.,44.,rest.x));
  float phase=sweep*.433+.41*sin(sweep*.28)+.072*sin(sweep*1.061);
  float warm=1.-smoothstep(-58.,58.,rest.x);
  float edge=1.-smoothstep(.931,.984,c.g);
  float light=smoothstep(.15,.85,sin(phase));
  float split=.5+.5*cos(phase*.869);
  float notch=taper(sin(phase+1.2),.035+(.07+.17*split)*edge);
  notch*=.28+.67*split;
  float room=1.-smoothstep(.48,1.7,fwidth(phase));
  float dim=.50*edge+.39*light+notch*(.29+.82*edge);
  vec3 tint=mix(vec3(.133,.086,.036),vec3(.041,.094,.052),warm);
  vec3 paint=c-tint*mix(.22,dim,room)+vec3(.009,.008,.006)*(1.-edge);
  if(finishGP<=0.)return paint;
  // Interrupt the painted scallop along its length without tracing a
  // second contour around the white core of the reflection.
  float splitArc=phase*1.49+.71*sin(phase*.51);
  float cuts=taper(sin(splitArc),.18+edge*.11)*(.53+.47*split);
  float pool=.21*light+.79*cuts;
  paint+=finishGP*room*(vec3(.013,.011,.007)*(1.-light)-vec3(.113,.139,.070)*pool);
  if(portraitGP>0.){
    float keySide=smoothstep(-.33,.77,crownKey());
    paint+=portraitGP*(mix(vec3(-.095,-.099,-.030),vec3(.012,.013,.007),keySide)
                      +vec3(.024,-.009,-.034)*keySide*sunset);
  }
  return paint;
}
// Paired hairline glints and violet furrows lie on the same rail.
// Keep them in rest space for motion and fade them before the sample
// footprint exceeds the separation between the fibres.
vec3 filaments(float white,float rear,float low,float shimmer){
  float u=st.x, y=st.y;
  float room=1.-smoothstep(.013,.054,fwidth(u));
  float envelope=smoothstep(.014,.15,y)*(1.-smoothstep(.93,.998,y));
  float seed=sin(rest.x*.041+rest.z*.024);
  float glints=0.,shade=0.,blue=0.,glow=0.;
  for(int i=0;i<5;i++){
    float j=float(i), phase=2.4*j+seed*1.6;
    float k=sin(phase), lean=cos(phase*.74);
    float bend=.024*sin(4.6*y+phase)+.009*lean;
    float centre=mix(.315+.091*j,.118+.144*j,rear)+bend;
    float len=.31+.17*fract(.74*j);
    float fade=max(0.,1.-square((y-.51-.23*k)/len))*envelope;
    float d=u-centre;
    float w=(.0031+.002*lean*lean)*fade;
    float line=taper(d,w);
    float shoulder=taper(d+.008*lean+.014,w*.61);
    float groove=taper(d-.009,w*.72);
    // A short cool stroke peeks out of the blue lining at the fold.
    float point=max(0.,1.-square((y-.81-.08*lean)/.16));
    float flick=taper(d+.024+.022*k,.009*point);
    blue+=(1.-white)*point*flick*(1.+.86*k);
    float glint=max(0.,1.-square((y-.48+.20*lean)/.17));
    float fan=taper(d-.025+.007*k,glint*.009*fade);
    float turn=smoothstep(.006,.029,abs(d-.016+.013*lean));
    glow+=(1.-turn)*fade*fade*lean;
    glints+=(line*(.7-.44*lean)+.49*shoulder+.86*glint*fan)*fade;
    shade+=(.89*groove+.17*shoulder+.5*line)*fade*(1.+lean);
    float azure=taper(d-.035-.018*lean,(.005+.008*lean*lean)*fade);
    blue+=smoothstep(.32,.91,k)*(.91*azure+.43*line+.37*fan)*fade;
  }
  vec3 light=mix(vec3(.06,.121,.166),vec3(.167,.133,.115),white);
  vec3 dark=mix(vec3(.048,.064,.068),vec3(.124,.147,.102),white);
  vec3 enamel=mix(vec3(.022,.147,.237),vec3(-.30,-.148,.103),white);
  return room*(glints*light*shimmer-shade*dark+enamel*blue*(.49+.76*low)-glow*vec3(.066,.069,.028));
}
vec3 silkLight(vec3 c,vec3 n,vec3 v,float direct,float nl,float ndh){
  vec3 t=dFdx(P)*dFdy(st.x)-dFdy(P)*dFdx(st.x);
  t*=inversesqrt(max(1e-16,dot(t,t)));
  // A derivative follows the sweep on twists but changes discontinuously
  // between triangles. Blend it into the projected fall on the dome.
  vec3 fall=vec3(.22*rest.x,-73.,.27*rest.z);
  fall-=n*dot(fall,n);
  float fall2=dot(fall,fall);
  fall*=inversesqrt(max(1e-6,fall2));
  float trust=smoothstep(25.,520.,fall2)*smoothstep(.12,.86,abs(dot(fall,t)));
  t=mix(t,fall*sign(dot(fall,t)),.90*trust);
  t*=inversesqrt(max(1e-16,dot(t,t)));
  float white=smoothstep(.38,.77,c.r);
  float h=1495.-rest.y;
  float low=smoothstep(125.,242.,h);
  float curl=1.-min(abs(dot(n,v)),1.);
  float part=1.-smoothstep(32.,60.,h);
  float shine=smoothstep(.906,.99,c.g)*white;
  vec3 key=normalize(sun+v);
  float spec=pow(max(0.,1.-square(dot(t,key))),19.);
  // A soft ground reflection and a cooler skylight across the dome
  // prevent the back and crimped ends from turning into one dark band.
  float top=smoothstep(-.44,.65,n.y+.13*nl);
  float fill=.235+.245*top+.33*smoothstep(-.28,.53,nl)+.19*direct;
  float shadow=1.-fill;
  float contact=1.-direct;
  vec3 cool=mix(vec3(.092,.118,.072),vec3(.156,.194,.108),low);
  vec3 col=c*(1.-(cool*shadow+vec3(.032,.037,.033)*contact)*(1.-.91*shine));
  // A low-frequency gradient over several neighbouring locks. Their
  // shared colour turn follows height while the specular follows the rail.
  col+=white*(vec3(.003,.001,.007)*top-vec3(.074,.066,.009)*low);
  col-=white*vec3(.055,.065,.032)*smoothstep(26.,61.,h)*(1.-smoothstep(94.,145.,h))*(1.-.74*shine);
  col=mix(col,col*vec3(.91,.94,1.035)+vec3(.012,.022,.062),low*.44*(1.-white));
  float side=smoothstep(.38,.82,abs(n.x));
  col+=vec3(.032,.036,.048)*side*low*white;
  float glaze=spec*smoothstep(.2,.85,dot(n,key))*(.022+.038*direct);
  col+=(glaze+.009*pow(ndh,19.)*direct)*mix(vec3(.26,.62,1.),vec3(.94,.98,1.),white)*(1.-.68*shine);
  float rear=1.-smoothstep(-72.,12.,rest.z);
  float shimmer=.54+.39*spec+.32*direct;
  // Lavender pooled on the shadow side under the broken band of sky.
  float valley=smoothstep(.89,.995,c.b)*(1.-shine);
  float roll=square(sin(9.4*st.x+.8*st.y+.71*sin(.051*rest.x)));
  float breakLight=smoothstep(.55,.949,roll);
  float cover=smoothstep(.17,.58,st.y)*(1.-smoothstep(.84,1.,st.y));
  float room=1.-smoothstep(.013,.052,fwidth(st.x));
  // Let one or two fine grooves break away from the wider lock
  // rather than stamping the same stripe over all tips.
  float gather=smoothstep(.15,.78,st.y);
  float offset=sin(.053*rest.x+.033*rest.z+.83*st.y);
  float slip=st.x-.611-.098*offset-.071*gather;
  float width=.019+.012*sin(5.1*st.y);
  float rimLine=taper(slip,width*cover);
  float flare=taper(slip-.024,.0067*cover);
  col-=white*room*cover*(breakLight*.83*(.8+.2*valley)+.89*rimLine)*vec3(.073,.079,.051);
  col+=white*room*cover*flare*vec3(.103,.084,.067);
  col-=white*vec3(.029,.032,.017)*smoothstep(45.,66.,h)*(1.-smoothstep(130.,187.,h))*(1.-shine);
  col+=filaments(white,rear,low,shimmer)*(1.-.33*shine);
  // Warm pearl in the lit centre, blue-violet at the folded hem.
  float body=white*(1.-shine)*rear;
  col+=body*vec3(.033,.022,.008)*smoothstep(38.,126.,h)*(1.-smoothstep(162.,219.,h));
  col-=body*vec3(.019,.023,.009)*smoothstep(173.,234.,h);
  // The turned tips reflect cobalt from the lining. Let the pearl
  // side of a lock catch a last accent before it turns underneath.
  float tucked=smoothstep(.18,.75,-n.y)*smoothstep(141.,218.,h);
  float curlLight=smoothstep(.48,.89,dot(n,v))*smoothstep(.48,.99,spec);
  col-=body*vec3(.091,.080,.022)*tucked;
  col+=body*vec3(.079,.074,.08)*curlLight*low;
  // Two rim sources. The cool one traces the shaded edge, the warm one
  // reaches the crown and the tips on the side facing the sunset.
  float left=max(0.,dot(n,normalize(vec3(-.89,.42,-.42))));
  float right=max(0.,dot(n,normalize(vec3(.84,.38,-.51))));
  float back=smoothstep(.06,.72,v.z);
  float sweep=pow(curl,2.)*(.3+.7*back);
  float rim=(smoothstep(.55,.90,left)+.25*left)*sweep;
  float sideLight=smoothstep(35.,94.,abs(rest.x));
  float keyLeft=1.-smoothstep(-78.,38.,rest.x);
  vec3 rimTint=mix(vec3(.18,.27,.41),vec3(.34,.198,.098),keyLeft);
  float streak=pow(curl,3.)*(.41+.59*spec)*sideLight;
  col+=rimTint*streak;
  col+=vec3(.053,.016,-.021)*sideLight*keyLeft*white;
  col-=vec3(.062,.034,.005)*sideLight*(1.-keyLeft)*white;
  col+=vec3(1.,.61,.37)*(.16+.11*sunset)*rim;
  col+=vec3(.14,.22,.33)*right*sweep;
  col+=.045*pow(right,4.)*vec3(.74,.83,1.);
  // Local reflections on the rolled edges of a lock. A softer gradient
  // ties the silver to the adjacent locks. Reserve violet for the ends.
  float field=exp(-square((h-120.)/89.));
  float facing=smoothstep(.19,.82,dot(n,normalize(vec3(rest.x,1396.-rest.y,rest.z))));
  float cream=white*(1.-shine)*field;
  col+=cream*(vec3(.016,.012,-.008)+vec3(.015,.011,.009)*(1.-facing));
  float fold=smoothstep(.40,.56,dot(n,normalize(vec3(rest.x,35.,rest.z))));
  float hemi=smoothstep(.13,.46,dot(n,normalize(vec3(rest.x,35.,rest.z))));
  col-=cream*vec3(.051,.057,.045)*(1.-fold)*hemi;
  // Keep a little depth around the parting, including on a grazing key.
  col-=white*vec3(.038,.041,.022)*part*(1.-smoothstep(12.,80.,abs(rest.x)));
  float cobalt=smoothstep(.14,.32,c.b-c.r);
  float blueWash=smoothstep(166.,238.,h);
  col=mix(col,col*vec3(.97,1.,.94)+vec3(.023,.025,.032)*blueWash,.84*cobalt);
  // A broad mirrored stripe follows the bend of the lock. A thinner
  // blue glint peels off towards the nape. Hold the warm painted
  // diamonds clear, and fade the fine separation on distant hair.
  float angle=dot(t,key)*sign(dot(t,fall));
  float ripple=.049*sin(13.*st.x+3.*st.y+offset)*room;
  float ribbon=exp(-square((angle+.128-ripple)/.158));
  float glint=taper(angle-.174-ripple,.031)*(.12+.51*breakLight+.17*low);
  float foil=smoothstep(.07,.83,dot(n,key))*(.29+.71*direct)*(1.-.84*shine);
  float foot=smoothstep(134.,234.,h);
  float hollow=(1.-facing)*smoothstep(.16,.73,contact);
  col-=white*(1.-shine)*(vec3(.039,.041,.017)*(.47+.53*low)+vec3(.068,.062,.035)*hollow);
  col-=white*(1.-shine)*vec3(.028,.032,.012)*exp(-square((h-93.)/31.));
  col+=foil*white*(vec3(.069,.061,.048)*ribbon+vec3(.056,.082,.121)*glint);
  col+=foil*(1.-white)*vec3(.036,.104,.176)*(.66*ribbon+.37*glint)*foot;
  col+=white*vec3(-.041,-.018,.042)*foot*(.49+.51*rear);
  if(finishGP<=0.)return col;
  // A second reflected band follows the turn of the bob. Keep it
  // below the painted crown lights and let it fade into the fringe.
  float height=h-7.*offset+11.*(n.y-.23);
  float fringe=smoothstep(55.,99.,rest.z);
  float bow=exp(-square((height-155.)/28.))*(1.-.82*fringe);
  float rolloff=exp(-square((height-122.)/26.));
  float edgeFold=1.-smoothstep(.12,.76,dot(n,v));
  float turning=smoothstep(-.37,.64,nl)*.44+.56*smoothstep(.07,.92,dot(n,v));
  vec3 satin=vec3(.107,.096,.087)*bow*turning;
  satin-=vec3(.061,.067,.033)*rolloff*(.63+.37*contact);
  satin-=vec3(.076,.081,.042)*(edgeFold*.49+.51*hollow)*smoothstep(20.,87.,h);
  // Follow broader bundles and the small hairs within them. Filter
  // each separately as the sample footprint grows.
  float drift=1.7*st.y+1.1*offset+.33*sin(7.*st.y+offset);
  float cord=st.x*49.+drift;
  float lock=sin(cord+.47*sin(.47*cord))*.5+.5;
  float partings=room*cover*(lock*lock-.39);
  float fibre=st.x*254.+drift*2.3+.57*sin(cord);
  float detail=1.-smoothstep(.64,2.97,fwidth(fibre));
  float threads=detail*cover*(.54*sin(fibre)+.46*sin(fibre*.61+cord*.13));
  float glowBand=smoothstep(.02,.85,dot(n,key))*(.35+.65*direct);
  float window=exp(-square((angle+.066+.047*lock)/.234))*glowBand;
  float crest=taper(sin(.54*cord),.044+.09*window)*cover*room;
  float streaks=(.12+.69*window+.33*bow)*(.132*partings+.091*threads+.12*crest);
  vec3 strands=mix(vec3(.46,.84,1.),vec3(.92,.94,1.),white)*streaks;
  float foldBand=exp(-square((height-202.)/39.));
  vec3 lining=vec3(.051,.096,.152)*foldBand*(.39+.61*turning)*(.70+.30*lock*room);
  vec3 delta=mix(lining,satin,white)+strands;
  col+=finishGP*(1.-.81*shine)*delta;
  if(portraitGP>0.){
    float castWeight=lockShadow(n,nl);
    float dome=crownKey();
    float sideKey=smoothstep(-.38,.78,dome);
    float wrap=smoothstep(-.09,.60,.75*nl+.25*dome);
    float beam=wrap*(1.-.86*castWeight);
    float groove=1.-smoothstep(.22,.89,dot(n,v));
    float bed=smoothstep(12.,64.,h)*(1.-smoothstep(188.,262.,h));

    // Separate lit edges from the neighbouring recessed lock. The broad
    // light turn belongs to the head, the narrow cast to each moving tip.
    vec3 keyTint=vec3(.106,.099,.065)+sunset*vec3(.029,-.006,-.028)+night*vec3(-.019,-.007,.040);
    vec3 shadeTint=vec3(.110,.103,.059)+night*vec3(-.009,-.019,.003);
    vec3 modeling=keyTint*(beam*.62+sideKey*.26)-shadeTint*(.54+.26*(1.-beam));
    modeling-=vec3(.130,.137,.079)*(castWeight+.47*groove*(1.-wrap))*(.54+.46*bed);
    // On the underside of the bob, return a little blue light to
    // upward-facing folds that still have a clear view of the sky.
    float returnSky=smoothstep(.02,.74,n.y+.28)*(1.-sideKey)*(1.-castWeight);
    modeling+=vec3(.051,.070,.093)*returnSky;

    // A soft edge source grazes the upper curve. The bright key reflects
    // along the fall, with cooler sky light returning on the far contour.
    float peak=smoothstep(.26,.82,n.y)*smoothstep(-.16,.72,dome);
    float reflection=exp(-square((angle+.047)/.31))*smoothstep(.16,.94,dot(n,key));
    float edge=smoothstep(.42,.98,curl);
    vec3 fill=vec3(.076,.142,.244)+night*vec3(.04,.026,.078);
    vec3 sunlit=vec3(.231,.167,.109)+night*vec3(-.093,.028,.149);
    vec3 line=mix(fill,sunlit,sideKey);
    vec3 accents=line*edge*(.58+.42*bed)*(.68+.32*spec);
    accents+=keyTint*(.51*peak+.53*reflection)*beam;
    // A narrow cool trace from above turns into peach in low sunlight.
    float halo=smoothstep(.32,.88,curl)*smoothstep(.24,.87,n.y);
    accents+=mix(vec3(.097,.144,.215),vec3(.214,.138,.097),sideKey)*halo;
    // Leave headroom in the pale fringe for the existing pearl lights.
    float headroom=1.-.74*smoothstep(.68,.935,max(col.r,col.g));
    vec3 relief=modeling*mix(.32,1.,white)*(.98-.52*shine);
    // Rebalance the fixed warm and cool reflectors as the lamp passes
    // over the crown. At a grazing angle retain the fine edge on both sides.
    float opposite=smoothstep(-.03,.61,portraitLight.x);
    float balance=(smoothstep(-38.,78.,rest.x)-keyLeft)*opposite;
    vec3 switchKey=balance*(vec3(.117,.050,-.016)*white*sideLight+vec3(.16,-.072,-.312)*streak);
    vec3 turn=relief+accents*(1.-.73*shine)+switchKey;
    col+=portraitGP*(turn-max(turn,vec3(0.))*(1.-headroom));
  }
  return col;
}
`
