// Follow the two painted iris windows in the gaze-adjusted UVs. Leave
// contact shadows, the primary catchlight and lid clipping to clearEye.
const sparkle = /* glsl */`
  {
    vec2 atlas = st * vec2(128.,96.);
    vec2 eye = (atlas-vec2(rest.x>0.?65.725:60.525,39.3))/vec2(38.7,47.1);
    vec2 gem = atlas-vec2(rest.x>0.?62.5:64.1,44.);
    float radius = length(eye);
    float lower = smoothstep(.03,.62,eye.y-.20*eye.x*eye.x);
    float reveal = 1.-smoothstep(.38,.9,eyeClosure());
    float rim = 1.-smoothstep(.77,.96,radius);
    float pearl = smoothstep(.62,.92,min(c.r,c.g));
    float width = max(fwidth(eye.x),fwidth(eye.y));
    float detail = 1.-smoothstep(.038,.12,width);

    // Indigo around the limbus and a narrow, refracting rim within it.
    vec3 glass = c;
    float inner = exp(-square((radius-.846)/.021));
    float band = exp(-square((radius-.728)/.104));
    float ring = exp(-square((radius-.56)/.25));
    glass *= 1.-vec3(.28,.37,.14)*smoothstep(.69,.93,radius);
    glass += vec3(.072,.188,.269)*inner*(.27+.73*lower)*(.45+.55*detail);
    glass += vec3(.023,.025,.072)*ring;
    glass += vec3(.046,.065,.047)*lower*band;

    // Curved fan of light through the lower iris. Fade short fibres and
    // small facets before the camera can alias them.
    float angle = atan(eye.x,max(eye.y,.001));
    float rays = cos(36.*angle+2.4*radius)+.6*cos(57.*angle-4.*radius);
    float ribs = cos(13.*angle-.4+radius);
    float fan = lower*rim*ring;
    glass *= 1.-fan*vec3(.22,.18,.026);
    glass += fan*vec3(.10,.142,.075)*(.17+.30*ribs+.58*rays*detail);
    glass += vec3(.096,.111,.042)*fan*exp(-square((radius-.52-.039*ribs)/.041));
    float crest = exp(-square((radius-.667)/.026))*lower*rim;
    glass += crest*vec3(.21,.19,.092)*(.54+.40*cos(17.*angle+.16))*(.24+.76*detail);

    // A curved corneal reflection slips across the painted detail.
    vec3 sight = normalize(mat3(toHead)*(cameraPosition-P));
    vec2 field = eye - vec2(.30,-.14)*sight.xy;
    float sky = field.y-.15*field.x*field.x-.017*field.x;
    float ribbon = exp(-square((sky-.03)/.039))*smoothstep(.20,.56,abs(field.x));
    float flash = exp(-square((sky-.032)/.013)-square((field.x-.62)/.126));
    glass += vec3(.54,.51,.35)*rim*flash*detail;
    glass += (vec3(.124,.15,.20)+sunset*vec3(.076,.018,-.04))*rim*ribbon;
    vec2 mote = (gem-vec2(-15.,15.))/vec2(1.2,1.9);
    glass += vec3(.58,.39,.11)*exp(-dot(mote,mote))*detail;
    // Cool upper ink, aqua pool, and two sharp glints through the lower half.
    float pool=smoothstep(-.12,.49,eye.y)*rim;
    glass=mix(glass,glass*vec3(.76,.98,.87)+vec3(.057,.025,.01),pool);
    vec2 flake=(vec2(abs(eye.x),eye.y)-vec2(.52,.275))*vec2(8.5,13.);
    glass+=vec3(.62,.68,.48)*(1.-smoothstep(.68,1.24,length(flake)));
    // A hard white reflection remains legible inside the dark pupil.
    float spark=length((gem+vec2(1.6,10.6))/vec2(4.1,4.));
    glass=mix(glass,vec3(1.),1.-smoothstep(.85,1.22,spark));
    c = mix(c,glass,reveal*(1.-pearl));

    // Keep the four-point amber centre legible at portrait distance.
    vec2 point = abs(gem/vec2(3.02,6.48));
    float starEdge = mix(length(point),point.x+point.y,.44);
    float aa = clamp(fwidth(starEdge)*.54,.043,1.);
    float star = 1.-smoothstep(.98-aa,.98+aa,starEdge);
    float glint = 1.-smoothstep(.04,.73,starEdge);
    vec3 amber = mix(vec3(1.,.73,.17),vec3(1.,.96,.65),glint);
    amber += vec3(.02,.12,.38)*exp(-square(point.y/.085)-square(point.x/.68));
    c = mix(c,amber,star*reveal);
  }
`

// Carry a warm filament along the satin crest of the liner. Its mask
// comes from the actual tapered ink geometry and fades at the ends.
const lash = /* glsl */`
  float along = abs(rest.x);
  float crest = exp(-square((along-37.)/13.))*satin*(1.-.65*cover);
  c += vec3(.136,.077,.046)*crest;
  c += vec3(.018,.016,.049)*wing*satin;
`

const sunlight = /* glsl */`
  // Golden side locks receive a warm bounced fill. Keep the directional
  // sheen and painted strokes, including the dark cuts between strands.
  vec3 studio = silkLight(c,n,v,lit,nl,ndh);
  float crown = smoothstep(.48,.77,c.g);
  float soft = .22 + .32*(1.-lit);
  vec3 honey = c*vec3(1.025,.987,.985) + vec3(.042,.012,.016);
  vec3 warmth = mix(vec3(.048,.032,.043),vec3(.043,.005,-.013),crown);
  float ribbon = smoothstep(.07,.48,c.r-c.g);
  o = mix(studio,honey,soft) + warmth*(1.-lit*.55);
  o += ribbon*vec3(.039,.036,.018) + max(studio-c,0.)*.34;
`

// The light cheek strokes fade together at a distance. Their origin is the
// bind-pose face, so they stay beneath the lower lid when the head turns.
const blush = /* glsl */`
  vec2 pad = vec2(ax-151.,s.y-64.+.15*(ax-151.));
  float peach = exp(-square(pad.x/52.)-square(pad.y/32.))*front;
  float hatch = pad.x-0.38*pad.y;
  float strokes = pow(.5+.5*cos(hatch*.69),5.)*(1.-smoothstep(1.7,4.4,fwidth(hatch)*.69));
  float dab = strokes*exp(-square(pad.x/29.)-square(pad.y/11.));
  paper -= peach*(vec3(.001,.066,.044)+vec3(.009,.108,.071)*dab);
`

const patent = /* glsl */`
  // Softbox reflected along the rounded toe and the leather at the heel.
  vec3 room = reflect(-v,n);
  float ray = room.x+.22*room.z+.08*room.y;
  float panel = 1.-smoothstep(.052,.16,abs(ray+.24));
  float edgeLine = 1.-smoothstep(.021,.078,abs(ray-.56));
  float sky = smoothstep(.06,.45,room.y)*(1.-smoothstep(.84,.98,room.y));
  float gleam = sky*(.55*panel+.17*edgeLine)*(.45+.55*lit);
  o += vec3(1.,.98,.94)*gleam + vec3(.19,.175,.166)*pow(ndh,102.)*lit;
`
const silkHose = /* glsl */`
  // Soft reflected light on the front of the knee and a gradient beneath
  // the hem. These track the stocking even on the raised leg.
  float overhang = smoothstep(605.,753.,rest.y);
  float lift = .23*legPose.x + .20*legPhase.y;
  float warmth = (.042*patella+.024*belly+.019*thigh)*facing;
  o += vec3(1.,.67,.53)*warmth + vec3(.009,.007,.003)*lightness;
  o *= 1.-overhang*mix(.18,.06,clamp(lift+lit*.5,0.,1.));
`

export function dressMaterial(m){
  const mode = m.uniforms.mode.value
  if (mode===1) m.fragmentShader=m.fragmentShader
    .replace('float tail=(ax-164.)/65.;',match=>blush+match)
    .replace('float tip=.62*', 'plane *= vec2(.61,.60); float tip=.62*')
  if (mode===8) m.fragmentShader=m.fragmentShader.replace('o=hardSurface(o,n,v,lit,edge);',match=>match+patent)
  if (mode===9) m.fragmentShader=m.fragmentShader.replace('legPose.x*thigh*(1.-back))*facing;', match=>match+silkHose)
  if (mode===3) m.fragmentShader=m.fragmentShader.replace('o=silkLight(c,n,v,lit,nl,ndh);',sunlight)
  if (mode===5 && m.defines?.LASH_GP) {
    m.fragmentShader=m.fragmentShader.replace('satin*(1.-.6*cover);',match=>match+lash)
  }
  if (mode===4 && m.uniforms.pigmentMap.value) {
    // Match the upright oval of the pupil in the painted atlas.
    m.defines.IRIS_PUPIL='vec3(7.05,16.4,.15)'
    // UV span of the iris centre column divided by its new height in metres.
    m.vertexShader=m.vertexShader.replace('float verticalRate=34.4;', 'float verticalRate=22.68;')
    m.fragmentShader=m.fragmentShader.replace('c=vitreous(c);','c=vitreous(c);'+sparkle)
  }
}
