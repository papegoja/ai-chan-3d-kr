// The glTF finish tags are also used by the editable Blender materials.
// Work in the same colour space as the studio ramps. Yarn stays in the
// cutting pattern, while the reflected lights follow the posed normals.
const surface = {
  Cotton: /* glsl */`
    // A fine plain weave disappears before it can shimmer in a full shot.
    // Fade projected warp on the oblique edges of a rolled sleeve.
    float phase=dot(rest,vec3(3.43,.28,1.79));
    float warp=clothYarn(phase)*smoothstep(.10,.39,fwidth(phase));
    float weft=clothYarn(dot(rest,vec3(-.23,3.86,-.16)));
    float yarn=.007*(warp+weft)+.005*warp*weft;
    float roll=clothLustre(n,normalize(sun+v),11.,6.);
    float veil=.56*shade+.30*(1.-smoothstep(-.34,.77,nl))+.14*cool;
    vec3 paper=c*vec3(.994,.988,.99);
    paper*=1.-vec3(.192,.237,.158)*veil;
    paper+=vec3(.029,.024,.018)*lit*roll+vec3(.070,.075,.093)*rim;
    paper+=vec3(.048,.028,.037)*edge+yarn;
    o=mix(o,paper,.82);
  `,
  Twill: /* glsl */`
    // One turn around the pressed panels contains whole repeats. The
    // diagonal threads line up across the back and follow the lifted hem.
    float yarn=clothYarn(6.2831853*(396.*st.x-144.*st.y));
    float glint=clothLustre(n,normalize(sun+v),16.,24.)*lit;
    float face=.32+.68*smoothstep(-.25,.83,nl);
    float sheen=.54*glint+.18*face+.25*edge;
    o=o*(.95+.038*face+.034*yarn);
    o+=vec3(.058,.081,.146)*sheen;
    o+=vec3(.017,.017,.029)*rim;
  `,
  Grosgrain: /* glsl */`
    float rib=clothYarn(4.27*rest.y);
    float gleam=clothLustre(n,normalize(sun+v),14.,19.);
    o*=vec3(.94,.96,1.)+.065*rib;
    o+=vec3(.046,.041,.060)*(.74*gleam*lit+edge+.22*rim);
  `,
  Silk: /* glsl */`
    vec3 refl=reflect(-v,n);
    float stripe=softBox(refl.y+.21*refl.x-.43,.18);
    float gloss=clothLustre(n,normalize(sun+v),24.,16.);
    float light=(.36+.64*lit)*(.58*stripe+.42*gloss);
    o*=vec3(.88,.96,.93)-vec3(.18,.09,.05)*shade;
    o+=vec3(.11,.197,.196)*light+vec3(.026,.096,.108)*edge;
    o+=vec3(.013,.025,.022)*clothYarn(5.26*rest.y)*light;
  `,
  Hardware: /* glsl */`
    vec3 refl=reflect(-v,n);
    float stripe=softBox(refl.y-.28*refl.x-.51,.125);
    float sky=smoothstep(-.41,.54,refl.y);
    o=mix(o,c*(.53+.44*sky),.32);
    o+=vec3(.37,.35,.30)*(.80*stripe+pow(ndh,86.)*lit+.16*edge);
  `,
  Pearl: /* glsl */`
    vec3 refl=reflect(-v,n);
    float nacre=softBox(refl.y+.38*refl.x+.54,.28);
    o=mix(o,c*(.84+.16*lit),.58);
    o+=vec3(.093,.071,.14)*nacre+vec3(.46,.43,.34)*pow(ndh,60.)*lit;
    o+=vec3(.15,.13,.11)*edge;
  `,
  Enamel: /* glsl */`
    vec3 refl=reflect(-v,n);
    float facet=softBox(refl.y+.32*refl.x-.45,.085);
    o+=vec3(.212,.234,.253)*(.22*edge+facet*(.40+.6*lit)+pow(ndh,96.)*lit);
  `,
  Embroidery: /* glsl */`
    float yarn=clothYarn(4.1*dot(rest,vec3(.8,.6,.4)));
    o*=1.+.036*yarn;
    o+=vec3(.060,.053,.069)*clothLustre(n,normalize(sun+v),19.,24.)*lit;
  `
}

export function fabric(m){
  const finish=m.userData.finish
  if (!finish) return
  const marker='  if(mode!=3.){'
  if (!Object.hasOwn(surface,finish) || !m.fragmentShader.includes(marker))
    throw new Error('Unknown studio finish or shader layout: '+finish)
  m.fragmentShader=m.fragmentShader.replace(marker,match=>
    '  if(finishGP>.5 && clay<.5){'+surface[finish]+'  }\n'+match)
}
