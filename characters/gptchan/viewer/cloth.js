// Keep the existing material batches and their exported pigments. A cuff
// and its buckle need different responses even at the same base value.
const surfaces=new Map([
  ['Parka / milk ripstop',10],['Sleeve • pearl nylon',10],
  ['Halter • knit',15],['Halter • smoke mesh',16],['Shorts • twill',19],
  ['Bound webbing',20],['Ballistic nylon',20],['Parka / webbing',20],
  ['Parka / graphite lining',21],['Parka / black inset',21],
  ['Glove • graphite stretch leather',22],['Glove • rolled leather edge',22],
  ['Sleeve • graphite strap',23],['Sleeve • strap binding',23],
])
export function clothMode(name){return surfaces.get(name)}

export const clothGLSL=/* glsl */`
// Narrow reflections move with the light. Thread phases stay in the
// unposed fabric and fade separately near their sampling limits.
float clothYarn(float phase){
  return cos(phase)*(1.-smoothstep(.95,2.88,fwidth(phase)));
}
float clothBand(float x,float width){
  return 1.-smoothstep(.31*width,width,abs(x));
}
float clothLustre(vec3 n,vec3 h,float power,float stretch){
  // The intersection of the deformed surface with a constant row of
  // the pattern gives the weft direction. Even a skinned sleeve has it.
  vec3 across=dFdx(P)*dFdy(rest.y)-dFdy(P)*dFdx(rest.y);
  across-=n*dot(n,across);
  float along=dot(across,h)*inversesqrt(max(dot(across,across),1e-12));
  return pow(max(0.,dot(n,h)),power)*exp(-stretch*along*along);
}
// The garment and hardware share the same studio lights.
float softBox(float d,float radius);

// Concave parts of a moving fold see less reflected light. Estimate the
// bend in surface units so it stays subtle when zooming in to the cuffs.
vec3 pearlShell(vec3 c,vec3 n,vec3 v,float nl,float lit,float rim,float nv){
  vec3 dx=dFdx(P),dy=dFdy(P);
  float curve=(dot(dFdx(n),dx)+dot(dFdy(n),dy))/max(dot(dx,dx)+dot(dy,dy),.01);
  float hollow=smoothstep(.009,.082,-curve);
  float pocket=1.-smoothstep(.59,.95,pigment.g);
  float slope=n.y+.36*nl-.18*pocket;
  float fold=1.-smoothstep(-.20,-.028,slope);
  float valley=1.-smoothstep(-.74,-.27,slope);
  float sky=smoothstep(-.29,.64,n.y);
  float key=smoothstep(-.49,.96,nl);
  float shade=.37*(1.-sky)+.29*(1.-key)+.34*(1.-lit);
  vec3 loss=vec3(.222,.213,.152)*shade+vec3(.088,.103,.086)*fold;
  loss+=vec3(.087,.092,.075)*valley+vec3(.070,.074,.057)*pocket;
  loss+=vec3(.066,.066,.047)*hollow;
  vec3 pearl=c*vec3(.95,.948,.958)*(1.-loss);
  // A wide reflection from the cool ceiling and a smaller warm key.
  // The latter runs along the weft as the sleeve crumples.
  vec3 r=reflect(-v,n);
  float band=r.y+.15*r.x-.49;
  float roll=softBox(band,.245)*smoothstep(-.15,.36,n.y);
  float glint=softBox(band,.085)*smoothstep(-.42,.59,dot(r,sun));
  float satin=clothLustre(n,normalize(v+sun),12.,31.)*lit;
  float edge=pow(1.-nv,2.)*smoothstep(-.44,.63,n.y);
  float side=softBox(r.x+.19*r.y+.48-.36*sun.x,.34)*smoothstep(-.31,.64,r.z);
  vec3 cool=vec3(.088,.104,.148)*(.86*rim+.95*edge+.58*side+.64*roll);
  vec3 hot=vec3(.170,.155,.126)*(satin+.45*glint*lit);
  pearl+=(cool+hot)*(1.-.57*pocket)*(1.-.72*hollow);
  // Compress the key before adding the raised grid so the illuminated
  // face still carries subtle thread variation.
  vec3 high=max(vec3(0.),pearl-.91);
  pearl-=high*high/(.09+high);
  float warp=rest.x+.42*rest.z+.078*rest.y;
  float weft=rest.y-.087*rest.z-.053*rest.x;
  float grid=clothYarn(warp*1.42)+clothYarn(weft*1.42);
  float plain=clothYarn(warp*6.2)+clothYarn(weft*6.2);
  return pearl*(1.+(.004*grid+.009*plain)*(.39+.61*nv));
}
vec3 ripstop(vec3 c,vec3 n,vec3 v,float nl,float lit,float rim,float nv){
  if(finishGP>.5)return pearlShell(c,n,v,nl,lit,rim,nv);
  float sky=smoothstep(-.21,.46,n.y+.08*n.x);
  float pocket=1.-smoothstep(.64,.922,pigment.g);
  float slope=n.y+.27*nl-.06*n.x-.19*pocket;
  float fold=1.-smoothstep(-.145,-.052,slope);
  float deep=1.-smoothstep(-.66,-.25,slope);
  float wash=.39*(1.-sky)+.24*(1.-smoothstep(-.39,.77,nl))+.37*(1.-lit);
  float crest=smoothstep(.26,.61,slope)*(1.-smoothstep(.71,1.,slope));
  vec3 tint=vec3(.135,.149,.108)*wash+vec3(.091,.101,.079)*fold;
  tint+=vec3(.073,.084,.067)*deep+vec3(.046,.052,.035)*pocket;
  vec3 cloth=c*vec3(.987,.977,.987)*(1.-tint);
  // A small cool band travels over the shell next to a broader warm key.
  vec3 h=normalize(v+sun);
  float sheen=clothLustre(n,h,8.,23.)*lit;
  vec3 r=reflect(-v,n);
  float roll=clothBand(r.y+.32*r.x-.54,.21)*smoothstep(-.08,.46,n.y);
  float shoulder=pow(1.-nv,2.)*smoothstep(.07,.55,n.y-.37*n.x);
  cloth+=vec3(.032,.032,.043)*crest +vec3(.04,.043,.065)*rim;
  cloth+=vec3(.082,.069,.045)*sheen+vec3(.052,.061,.072)*roll*(.34+.66*lit);
  cloth+=vec3(.085,.053,.026)*shoulder;
  // A reinforcing thread every few millimetres, with a finer plain weave.
  float warp=rest.x+.42*rest.z+.078*rest.y;
  float weft=rest.y-.087*rest.z-.053*rest.x;
  float check=clothYarn(warp*1.69)+clothYarn(weft*1.69);
  float weave=clothYarn(warp*6.7)+clothYarn(weft*6.7);
  // Roll off the key before it washes the upward-facing folds white.
  vec3 high=max(vec3(0.),cloth-.94);
  cloth-=high*high/(.074+high);
  // A broken glint on the crest of a fold. Use the view incidence to
  // reserve most of the jacket for a quiet, powdery ivory mid-tone.
  float satin=clothBand(r.y+.26*r.x-.45,.084)*smoothstep(-.36,.42,n.y);
  cloth+=vec3(.054,.049,.047)*satin*lit*(1.-pocket);
  cloth-=vec3(.027,.025,.009)*wash*(.44+.56*fold);
  return cloth*(1.+(.0061*check+.012*weave)*(.66+.34*nv));
}
vec3 tailoring(vec3 c,vec3 n,vec3 v,float lit,float nl,float rim,float edge,float shade){
  vec3 h=normalize(v+sun);
  vec3 r=reflect(-v,n);
  float lift=smoothstep(-.36,.62,nl+.24*n.y);
  float selvedge=clothBand(r.y+.29*r.x-.52,.38);
  float width=rest.x+.29*rest.z;
  float height=rest.y+.036*rest.z;
  float facing=clamp(dot(n,v),0.,1.);
  if(mode==16.){
    // Crossed bias yarns over a warm backing. The doubled warp
    // disappears first in the distance, then the broader diamonds.
    float x=rest.x*(1.+.0021*(rest.y-1175.));
    float y=rest.y-.0016*rest.x*rest.x;
    vec2 bias=1.82*x+vec2(1.44,-1.44)*y;
    vec2 footprint=fwidth(bias);
    vec2 yarn=cos(bias)*(1.-smoothstep(1.23,2.92,max(footprint.x,footprint.y)));
    float a=yarn.x,b=yarn.y;
    float twist=clothYarn(3.64*x+2.88*y);
    float knot=max(a,0.)*max(b,0.);
    float trim=1.-smoothstep(0.,5.,abs(y-1134.-abs(rest.x)*.60));
    vec3 gauze=mix(c*vec3(.968,.926,.955),vec3(.235,.19,.252),.16+.08*shade+.2*trim);
    gauze*=1.-.076*(a+b)-.029*twist-.074*knot;
    vec3 fringe=vec3(.83,.9,1.)*(.011*edge+.027*lit*selvedge+.03*max(0.,-a)*max(0.,b));
    return gauze+fringe;

  }
  if(mode==15.||mode==19.){
    // A fine wale in the stretch top and a denser diagonal pick in the
    // shorts. Keep the pressed fabric dark below the crease of a fold.
    float twill=mode==19.?1.:0.;
    float under=1.-smoothstep(-.44,-.19,n.y);
    float crest=smoothstep(.05,.16,n.y+.24*nl);
    float yarns=mix(clothYarn(width*5.6)+.45*clothYarn(height*4.1),
        clothYarn((width-.65*height)*3.9)+.37*clothYarn(height*6.1),twill);
    float press=clothLustre(n,h,10.,31.)*lit;
    float glow=clothLustre(n,normalize(v+vec3(.45,.52,.55)),9.,16.);
    vec3 knit=c*vec3(.903,.927,.841)*(.65+.118*lift+.10*lit+.062*facing);
    knit*=1.+.049*yarns+.093*crest-.145*under;
    knit+=vec3(.95,.91,1.)*(.024*rim+.009*edge+.045*press+.017*glow);
    knit+=vec3(.026,.026,.033)*selvedge*(.2+.8*lit);
    float pleat=clothBand(r.y+.16*r.x-.48,.27)*smoothstep(.14,.86,facing);
    float glint=clothBand(r.y+.16*r.x-.52,.062)*clothBand(r.x+.14,.61);
    knit+=vec3(.96,.91,1.)*(.032*pleat+.028*glint)*(.44+.56*lit);
    // Matte cotton shorts against a finer stretch-knit bodice. Roll
    // the high band off before the highlight meets the armhole.
    float flank=smoothstep(.28,.85,abs(n.x));
    float stretch=clothBand(r.x+.32*r.y+.34,.42)*smoothstep(-.36,.75,r.z);
    float crease=clothBand(r.y+.21*r.x-.39,.11)*smoothstep(-.36,.72,n.z);
    float flankLight=clothBand(facing-.56,.28)*smoothstep(-.22,.74,n.y+.46*nl);
    float course=clothYarn(width*2.13+.37*sin(rest.y*.092));
    float front=smoothstep(24.,58.,rest.z);
    float centre=front*(1.-smoothstep(30.,34.,abs(rest.x)))*smoothstep(930.,958.,rest.y)*(1.-smoothstep(1045.,1074.,rest.y));
    vec3 matte=knit*vec3(.936,.933,.899)+vec3(.012,.009,.009)*(lift+.62*edge);
    vec3 halter=knit*vec3(.925,.937,1.02)*(1.+.019*course-.105*flank);
    halter+=vec3(.86,.92,1.)*(.042*stretch+.043*crease+.062*flankLight)*(.44+.56*lit);
    halter+=centre*vec3(.013,.020,.032)*(.54+.46*lift);
    return mix(halter,matte,twill);
  }
  if(mode==20.){
    // Woven rail tape on the chest, broad ribs at the hem and a biased
    // binding on the pouch. The silk-screened back mark stays matte.
    float y=1495.-rest.y;
    float hem=smoothstep(665.,675.,y)*(1.-smoothstep(713.,725.,y));
    float rail=smoothstep(20.,81.,rest.z)*(1.-smoothstep(415.,452.,y));
    float rib=mix(clothYarn(width*3.67),clothYarn((height+.13*width)*3.78),rail);
    float wale=mix(rib,clothYarn(width*2.39),hem);
    // The dark cable and rear wordmark share the webbing batch.
    float cord=max(smoothstep(144.,163.,abs(rest.x)),smoothstep(711.,729.,y));
    float back=1.-smoothstep(-52.,-28.,rest.z);
    float woven=1.-back*max(cord,1.-hem);
    float grain=clothYarn(height*6.45)+.66*clothYarn((width-height)*3.51);
    float flash=clothLustre(n,h,12.,19.)*lit;
    if(finishGP>.5){
      // A bevel catches the light along the woven straps. Keep the back
      // print matte and the ribbing distinct from the shell.
      float crown=clothLustre(n,h,23.,42.)*lit;
      float exposed=1.-smoothstep(.16,.58,shade);
      float turn=softBox(r.y+.15*r.x-.49,.17);
      float fibre=.07*wale+.033*grain;
      vec3 tape=c*vec3(.902,.918,.91)*(.69+.22*lift+.072*lit+woven*fibre);
      tape+=vec3(.87,.92,1.)*(.025*rim+.026*edge);
      return tape+vec3(.81,.89,1.)*woven*(.071*flash+.064*crown+.078*turn*(.33+.67*exposed));
    }
    return c*vec3(.90,.917,.861)*(.79+.19*lift+.064*lit+woven*(.076*wale+.042*grain))
      +vec3(.88,.92,1.)*(.027*rim+.022*edge+.043*flash+.029*selvedge*(.3+.7*lit));
  }
  if(mode==21.){
    float satin=clothLustre(n,normalize(v+vec3(-.38,.36,.71)),5.,20.);
    float band=clothBand(r.y-.32*r.x-.44,.34);
    if(finishGP>.5){
      float light=clothLustre(n,h,11.,20.)*lit;
      float turn=softBox(r.y+.15*r.x-.49,.22);
      float rib=clothYarn(width*5.1+.56*sin(height*.93));
      vec3 lining=c*vec3(.91,.936,.958)*(.58+.31*lift+.14*lit+.02*rib);
      lining+=vec3(.81,.88,1.)*(.055*rim+.054*edge+.101*turn*(.29+.71*lit)+.035*satin);
      return lining+vec3(.071,.065,.056)*light;
    }
    return c*(.65+.24*lift+.11*lit+.034*clothYarn(width*6.14))
      +vec3(.87,.83,1.)*(.022*rim+.021*edge+.082*satin+.061*band*(.3+.7*lit));
  }
  // Supple leather gloves and the stiffer cinch at the end of the sleeve.
  float glove=mode==22.?1.:0.;
  float grain=clothYarn(6.8*width+sin(3.84*height))*clothYarn(5.16*height+.7*sin(4.12*width));
  float stripe=clothBand(r.x-.17*r.y+.24,.34)*smoothstep(-.36,.66,r.z);
  float side=clothBand(r.z+.17*r.y+.11,.35)*smoothstep(.16,.78,abs(r.x));
  float sky=clothBand(facing-.77,.16)*smoothstep(-.26,.1,n.y);
  float pearl=clothLustre(n,h,18.,22.)*lit;
  float nap=clothYarn((width-.29*height)*4.8);
  vec3 hide=c*vec3(.91,.929,.87)*(.74+.17*lift+.11*lit+.062*grain+.042*(1.-glove)*nap);
  // Break the leather window into a cold, narrow reflection and
  // a broad, low warm return. The leather grain dims the clean edge.
  float bend=r.x-.17*r.y+.24;
  float strip=clothBand(bend-.15,.077)*smoothstep(-.36,.66,r.z);
  float breakUp=clothYarn(4.4*height+1.9*sin(1.13*width));
  hide*=vec3(.903,.909,.951);
  hide+=vec3(.8,.894,1.)*strip*(.098+.024*breakUp)*(.46+.54*lit);
  hide+=vec3(.043,.038,.033)*clothBand(r.y-.33*r.x-.66,.173)*lit;
  return hide+vec3(.97,.94,1.)*(.043*rim+.034*edge+.138*pearl+.085*stripe*(.44+.56*lit)
      +.019*selvedge+.041*side+.036*sky*(.67+.33*glove));
}
`
