// Use the UV chart of the actual cloth. The mipmapped dye map supplies
// thread colour, and its slope catches a little grazing light. The broad
// folds shade independently so the material still reads at full height.
const fabricLight = /* glsl */`
    vec3 dx=dFdx(P),dy=dFdy(P);
    float curve=(dot(dFdx(n),dx)+dot(dFdy(n),dy))/max(.01,dot(dx,dx)+dot(dy,dy));
    float trough=smoothstep(.008,.105,-curve);
    float crown=smoothstep(.018,.124,curve);
    #ifdef MAP_GP
      vec2 tex=(uvMat*vec3(st,1.)).xy;
    #else
      vec2 tex=st;
    #endif
    vec3 along=dx*dFdy(tex.y)-dy*dFdx(tex.y);
    along-=n*dot(n,along);
    along*=inversesqrt(max(dot(along,along),1.e-15));
    vec3 h=normalize(sun+v);
    float bias=dot(h,along);
    float facing=smoothstep(-.32,.82,nl+.14*n.y);
    float glancing=pow(1.-nv,1.65)*(.28+.72*facing);
    float relief=0.;
    #ifdef MAP_GP
      // Keep the relief signed on mirrored panels. A 512-square
      // tile uses the same trilinear filter for all three samples.
      vec2 delta=1.6/vec2(textureSize(pigmentMap,0));
      vec2 slope=vec2(texture2D(pigmentMap,tex+delta.xy*vec2(1.,0.)).r,
                      texture2D(pigmentMap,tex+delta.xy*vec2(0.,1.)).r)-paint.rr;
      vec2 grad=vec2(dot(dFdx(tex),slope),dot(dFdy(tex),slope));
      vec3 grain=grad.x*cross(dy,n)+grad.y*cross(n,dx);
      relief=dot(grain,sun)*sign(dot(dx,cross(dy,n)))/max(1.e-6,abs(dot(dx,cross(dy,n))));
      relief=clamp(35.*relief,-.25,.25)*(.27+.73*lit);
    #endif
    vec3 ref=reflect(-v,n);
    float soft=softBox(ref.y+.27*ref.x-.54,.37);
    // Filter the turn from skylight into key light over the visible fold.
    // A cast shadow can still cut across the fully illuminated plane.
    float key=nl+.12*n.y;
    float width=.063+min(.19,.52*fwidth(key));
    float plane=smoothstep(.21-width,.21+width,key);
    float shadow=smoothstep(.19,.41,nl)*(1.-lit);
    float curl=trough*(1.-.30*facing);
    float thread=paint.r-.92;
`

const surface = {
  Cotton: /* glsl */`
    // Two broad planes and a narrow compression edge. Filter the breaks
    // in screen space and keep the cast shadow separate from the falloff.
    float form=nl+.27*n.y+.085*nv;
    float aa=.042+min(.16,.58*fwidth(form));
    float sunward=smoothstep(.385-aa,.385+aa,form);
    float full=smoothstep(.71-aa,.71+aa,form);
    float diffusion=smoothstep(-.34,.87,form);
    float occluded=shadow*(.57+.43*shadow);
    float keyLoss=(1.-sunward)*.42+.38*(1.-diffusion)+.20*(1.-full);
    vec3 dyeLoss=warmCloth?vec3(.146,.209,.215):vec3(.218,.224,.131);
    vec3 crease=warmCloth?vec3(.146,.204,.216):vec3(.196,.197,.14);
    vec3 body=c*(1.-dyeLoss*keyLoss-crease*(.64*curl+.73*occluded));
    // Soft skylight wraps up-facing planes, warm bounce along the lower
    // edge. A long, low sheen picks out threads on the rolling fold.
    float sky=smoothstep(-.27,.62,n.y-.32*n.x);
    float nap=exp(-17.*bias*bias)*pow(ndh,6.)*lit*(1.-trough);
    vec3 fill=mix(vec3(.061,.039,.041),vec3(.021,.034,.081),sky);
    body+=fill*keyLoss*(1.-.70*curl)+vec3(.043,.048,.061)*rim;
    body+=vec3(.042,.043,.051)*glancing+.042*crown*lit;
    body+=vec3(.031,.034,.042)*nap+.032*lit*full;
    // Leave the visible weave in the return light, too.
    o=body+.084*relief+.045*thread;
    #ifdef COTTON_FOLDS
      float tuck=1.-texture2D(occlusionMap,foldUV).r;
      vec3 tuckTint=warmCloth?vec3(.32,.433,.453):vec3(.411,.447,.34);
      // Compress the darkest diffuse gradients on the white cloth.
      // The return lip is on the edge closest to the shadowed plane.
      o=mix(o,c*(1.-.15*shade),.07);
      vec2 offset=vec2(1.9,-1.3)/vec2(textureSize(occlusionMap,0));
      float lip=max(0.,1.-texture2D(occlusionMap,foldUV+offset).r-tuck);
      // Compare the same lengthwise thread before and after skinning.
      // The UV determinant cancels. Ease the shade on the extended outer
      // elbow and deepen it where the cloth bunches on the inside.
      vec2 across=vec2(dFdy(foldUV.x),-dFdx(foldUV.x));
      float before=length(dFdx(rest)*across.x+dFdy(rest)*across.y);
      float after=length(dx*across.x+dy*across.y);
      float stretch=after/max(1.e-7,before);
      float compression=1.+.23*(1.-smoothstep(.50,1.,stretch))
                          -.54*smoothstep(1.,1.55,stretch);
      o*=1.-tuckTint*compression*(tuck+.085*smoothstep(.05,.27,tuck));
      o+=lip*.34*facing*compression;
    #endif
    vec3 high=max(o-.912,0.);
    o=o-high+high/(1.+5.5*high);
  `,
  Twill: /* glsl */`

    // Separate the diffuse planes of dense wool from the light combed
    // along its nap. Only the latter carries the strongest thread contrast.
    float weft=dot(h,cross(n,along));
    float comb=exp(-16.*weft*weft)*pow(ndh,5.);
    float nap=exp(-8.*bias*bias)*pow(ndh,9.);
    float fibre=1.+.78*thread+.23*relief;
    float window=softBox(ref.y+.33*ref.x-.37,.32);
    float sideLight=smoothstep(-.19,.71,nl+.35*n.y-.25*n.x);
    float light=.37+.32*facing+.31*lit;
    vec3 fringe=warmCloth?vec3(.136,.122,.139):vec3(.116,.178,.254);
    vec3 dyeLight=c*(.67+.14*sideLight+.145*plane+.116*lit+.068*n.y);
    o=dyeLight*(1.+.12*relief+.09*thread);
    o+=fringe*fibre*((.43*comb+.38*nap+.22*window)*lit+.44*glancing+.18*crown);
    o+=vec3(.039,.045,.065)*rim;
    #ifdef PRESSED_FOLDS
      // The unfolded chart contains twenty leaves and a single hem.
      // Put the origin at the valley in both the inverted and knife cut.
      float leaf=20.*st.x;
      // Filter on the continuous coordinate, before it wraps. Differencing
      // the wrapped distance would flash a line down every other column.
      float footprint=min(.26,.56*fwidth(leaf));
      float x=fract(leaf+(warmCloth?0.:.5))-.5;
      float drop=1.-st.y;
      float reach=smoothstep(.02,.36,drop);
      float face=warmCloth?abs(x)-.164:-x-.082;
      float lining=warmCloth?smoothstep(.045,.12,c.r-c.g):0.;
      float wool=1.-lining;
      vec3 offset=face+vec3(0.,-.097,.050);
      vec3 radius=vec3(.026,.126,.046);
      vec3 variance=radius*radius+footprint*footprint;
      vec3 shape=exp(-offset*offset/variance)*radius*inversesqrt(variance);
      float curlLight=shape.x*(.35+.65*sideLight);
      float faceLight=shape.y;
      float tucked=shape.z;
      // Tension changes the direction of pile across the bend. Resolve
      // the raised lip from the same nonrepeating map as the contact.
      float press=1.-texture2D(occlusionMap,st).r;
      float outer=1.-texture2D(occlusionMap,st-vec2(0.,.016)).r;
      float pull=max(0.,outer-press)*smoothstep(.14,.32,st.y);
      float turn=reach*light*(.41+.59*smoothstep(.0,.57,nv));
      float quiet=warmCloth?1.:smoothstep(.062,.092,st.y);
      float wash=softBox(drop-.54+.12*ref.x+.16*n.y,.33);
      float top=smoothstep(.80,1.,st.y);
      // Screen the return from the crease and the turned-under lining.
      // The near face rolls from a warm key into a cooler hem reflection.
      float broad=wash*(.31+.31*comb+.13*sideLight)+.56*drop;
      float ridge=.53*curlLight+.34*faceLight*(.53+.47*wash);
      o+=fringe*(ridge*fibre+.90*pull)*turn*wool*quiet;
      vec3 sky=warmCloth?vec3(.071,.083,.119):vec3(.047,.075,.098);
      o+=sky*broad*(.54+.46*sideLight)*nv*quiet*(1.-trough)*wool;
      o+=vec3(.12,.041,.068)*lining*(.60*nap+.58*drop)*light;
      o*=1.-.21*tucked*reach*wool-.085*top;
      o*=1.-occlusionStrength*press*(1.15+.45*(1.-sideLight));
      float hem=st.y-(warmCloth?.036:.018);
      o+=fringe*light*softBox(hem+.005,.0028)*reach*.57;
      o*=1.-.18*softBox(hem-.002,.003)*reach;
    #else
      // The lapel is cut on the bias and rolls into the notch. Keep the
      // satin on the raised facing and the deeper wool behind it matte.
      float x=abs(cutMM.x),y=cutMM.y;
      float front=smoothstep(9.,56.,cutMM.z);
      float fold=x-(42.+17.*smoothstep(1151.,1252.,y)-7.*smoothstep(1280.,1330.,y));
      float facingWidth=43.*smoothstep(1142.,1271.,y);
      float outside=fold-facingWidth;
      float revers=smoothstep(-2.,5.,fold)*(1.-smoothstep(-6.,3.,outside))
                   *smoothstep(1167.,1214.,y)*(1.-smoothstep(1312.,1348.,y))*front;
      float tilt=smoothstep(-.58,.77,ref.x*sign(cutMM.x));
      float sweep=(y-1254.-.59*(x-75.))*.028+.55*ref.y-.43*tilt;
      float satin=softBox(sweep,.72)+.65*softBox(sweep+.33,.18);
      float lapel=softBox(outside+5.,1.32)+.53*softBox(fold-5.,1.9);
      float lip=softBox(outside-2.,4.)*front*smoothstep(1166.,1198.,y)
              *(1.-smoothstep(1296.,1315.,y));
      // The pocket welt, double row of buttons and darts sit on the
      // shell below the lapel. Cast their contact into the same cloth.
      float zone=front*softBox(x-83.,19.);
      float welt=y-1086.-.375*(x-67.);
      float tack=zone*softBox(welt+1.,5.);
      float turned=zone*softBox(welt-11.,3.6);
      float pinch=softBox(abs(y-1132.)-18.,9.)*softBox(x-18.,11.)*front;
      float dart=y-1142.+.42*(x-52.);
      float lift=zone*softBox(dart-7.,6.);
      float fastener=softBox(y-1135.,18.)*front*softBox(x-21.,34.);
      o+=fringe*light*fibre*(revers*(.61*satin+.45*lapel+.26*nap)+.33*fastener);
      o+=fringe*light*(.65*turned+.38*lift);
      o*=1.-.23*lip-.34*tack-.27*pinch-.18*zone*softBox(dart,5.);
    #endif
    o*=1.-.29*trough-.18*shadow;
  `,
  Grosgrain: /* glsl */`
    // The raised cross ribs face the light as the tape bends. Preserve
    // the two fine rows of lighter selvedge paint running along the tape.
    float stack=pow(ndh,7.)*exp(-31.*bias*bias);
    float cord=softBox(ref.y-.42,.22);
    float roll=softBox(ref.y-.32*ref.x+.22,.23);
    float band=lit*(.52*stack+.51*cord+.32*roll)*(1.+.78*thread+.32*relief);
    float rail=smoothstep(.032,.067,pigment.r);
    float front=smoothstep(18.,58.,cutMM.z);
    float y=cutMM.y;
    float x=abs(cutMM.x)-63.5-14.5*smoothstep(1120.,1260.,y)+4.5*smoothstep(1260.,1332.,y);
    float binding=softBox(abs(x)-9.5,.67)*front*(1.-smoothstep(1328.,1347.,y));
    float pin=abs(y-1234.)+abs(x);
    float contact=front*(softBox(y-1140.,9.)+.83*smoothstep(0.,9.,cutMM.x)*softBox(pin,26.));
    o=c*(.62+.25*facing+.15*plane+.11*lit+.19*thread+.12*relief);
    o+=vec3(.138,.148,.184)*(band+.37*glancing+.35*rim+.17*soft+.24*crown);
    o+=vec3(.075,.079,.105)*(.23+.77*lit)*(.45*rail+.68*binding);
    o*=1.-.24*trough-.20*shadow-.26*contact;
  `,
  Silk: /* glsl */`
    // A diffuse return from the twisted fibre is crossed by a brighter
    // transverse band. Keep the broad return coloured even in the shade.
    float sweep=ref.y+.26*ref.x-.41;
    float stripe=softBox(sweep,.25);
    float gloss=pow(ndh,6.)*exp(-18.*bias*bias);
    float flash=softBox(sweep+.105,.076);
    float roll=softBox(sweep+.62,.14)*(.45+.55*gloss);
    float tip=pow(ndh,13.)*exp(-56.*bias*bias);
    float light=(.20+.80*lit)*(.59*stripe+.71*gloss+.17*soft);
    vec3 tint=warmCloth?vec3(.274,.122,.151):vec3(.104,.196,.172);
    o=c*(vec3(.584,.575,.603)+.249*facing+.166*plane+.09*lit+.09*relief);
    o+=tint*(light+.24*crown+.41*glancing);
    o+=(.072*flash+.077*tip+.116*roll)*(.22+.78*lit)*nv*(1.+1.1*thread+.24*relief);
    o+=vec3(.078,.09,.115)*rim;
    o*=1.-.30*trough-.20*shadow;
  `,
  Hardware: /* glsl */`
    vec3 refl=reflect(-v,n);
    // A dark reflected horizon separates gold from pearl, even on
    // the thin links of the chain. Both light strips fade at distance.
    float strip=refl.y-.28*refl.x;
    float stripe=softBox(strip-.51,.125);
    float sky=smoothstep(-.23,.32,refl.y);
    float roll=softBox(strip-.81,.092);
    vec3 metal=c*(.55+.45*sky+.09*lit-.29*softBox(strip+.05,.13));
    metal+=vec3(.34,.226,.11)*roll;
    metal+=vec3(.48,.433,.317)*(.93*stripe+pow(ndh,76.)*lit+.23*edge);
    metal+=vec3(.23,.212,.183)*softBox(strip+.61,.069);
    o=mix(o,metal,.74);
  `,
  Pearl: /* glsl */`
    vec3 refl=reflect(-v,n);
    float nacre=softBox(refl.y+.38*refl.x+.54,.28);
    o=mix(o,c*(.84+.16*lit),.58);
    o+=vec3(.095,.085,.155)*nacre+vec3(.53,.48,.36)*pow(ndh,55.)*lit;
    o+=vec3(.105,.076,.046)*softBox(refl.y-.15*refl.x-.44,.27);
    o+=vec3(.15,.13,.11)*edge;
  `,
  Enamel: /* glsl */`
    vec3 refl=reflect(-v,n);
    float facet=softBox(refl.y+.32*refl.x-.45,.085);
    // Distinguish the tilted face from the cool enamel edging.
    float glaze=softBox(refl.y-.21*refl.x+.18,.159);
    o+=vec3(.236,.268,.299)*(.28*edge+facet*(.35+.65*lit)+pow(ndh,84.)*lit);
    o+=vec3(.074,.123,.177)*glaze*(.34+.66*lit);
  `,
  Embroidery: /* glsl */`
    float yarn=clothYarn(4.1*dot(rest,vec3(.8,.6,.4)));
    o*=1.+.031*yarn+.034*edge;
    float stitch=clothLustre(n,normalize(sun+v),12.,19.);
    o+=vec3(.087,.076,.095)*stitch*lit;
    // Let the tonal blue embroidery pick up the light off the skirt.
    float blue=smoothstep(.084,.20,c.b-c.g)*(1.-smoothstep(.55,.86,c.b));
    o+=vec3(.065,.085,.104)*blue*(.39+.61*lit);
  `
}

export function fabric(m){
  const finish=m.userData.finish
  if (!finish) return
  const marker='  if(mode!=3.){'
  if (!Object.hasOwn(surface,finish) || !m.fragmentShader.includes(marker))
    throw new Error('Unknown studio finish or shader layout: '+finish)
  const textile=['Cotton','Twill','Grosgrain','Silk'].includes(finish)
  const cloth=textile?fabricLight:''
  const map=m.uniforms.pigmentMap.value
  if(textile&&map)map.anisotropy=4
  if(finish==='Twill'&&m.uniforms.occlusionMap){
    m.defines.PRESSED_FOLDS=1
    m.fragmentShader='uniform sampler2D occlusionMap; uniform float occlusionStrength;\n'+m.fragmentShader
  }
  if(finish==='Cotton'&&m.uniforms.occlusionMap){
    m.defines.COTTON_FOLDS=1
    m.vertexShader=`#ifndef USE_UV1
      attribute vec2 uv1;
    #endif
    varying vec2 foldUV;
    `+m.vertexShader.replace('st=uv;', 'st=uv; foldUV=uv1;')
    m.fragmentShader='varying vec2 foldUV; uniform sampler2D occlusionMap;\n'+m.fragmentShader
  }
  // Millimetres on the unposed pattern for the revers and braces only.
  if(finish==='Grosgrain'||(finish==='Twill'&&!m.defines.PRESSED_FOLDS)){
    const cut='varying vec3 cutMM;\n'
    m.vertexShader=cut+m.vertexShader.replace('st=uv;', 'st=uv; cutMM=1000.*position;')
    m.fragmentShader=cut+m.fragmentShader
  }
  const warm='const bool warmCloth='+Boolean(m.userData.claude)+';'
  m.fragmentShader=m.fragmentShader.replace(marker,match=>
    '  if(finishGP>.5 && clay<.5){'+warm+cloth+surface[finish]+'  }\n'+match)
}
