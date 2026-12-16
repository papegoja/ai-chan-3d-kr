// Studio material response in the same display space as the painted ramps.
// All width and height masks use the unposed garment. Normal, key and view
// are evaluated after skinning so a moving highlight never moves the seams.
export const finishGLSL=/* glsl */`
float softBox(float d,float radius){
  // Broaden subpixel catchlights without adding energy at a distance.
  float footprint=min(.45,.56*fwidth(d));
  float w=length(vec2(radius,footprint));
  return exp(-d*d/(w*w))*radius/w;
}

float seamHeight(vec3 dye){
  float enamel=smoothstep(.1,.51,dye.b-dye.r);
  float piping=smoothstep(.013,.061,dye.g);
  return .56*piping+.44*enamel;
}
float stitchLight(vec2 uv){
  // Project a short step toward the key back into the layout of the
  // polar atlas. A mirrored chart must reverse the UV step as well.
  vec3 dx=dFdx(P),dy=dFdy(P);
  vec2 du=dFdx(uv),dv=dFdy(uv);
  vec3 area=cross(dx,dy);
  vec2 along=vec2(dot(cross(sun,dy),area),dot(cross(dx,sun),area))/max(dot(area,area),1e-10);
  float footprint=max(length(dx),length(dy));
  vec2 delta=(du*along.x+dv*along.y)*.54;
  vec2 texels=vec2(textureSize(pigmentMap,0));
  float lod=log2(max(1.,max(length(du*texels),length(dv*texels))));
  float near=seamHeight(textureLod(pigmentMap,uv+delta,lod).rgb);
  float far=seamHeight(textureLod(pigmentMap,uv-delta,lod).rgb);
  return (far-near)*(1.-smoothstep(.72,2.3,footprint));
}

vec3 dressSurface(vec3 painted,vec3 dye,vec3 n,vec3 v,float lit,float nv,float skin,float hosiery){
  vec3 reflection=reflect(-v,n);
  float key=dot(sun,n);
  float facing=smoothstep(-.22,.8,key);
  float grazing=pow(1.-nv,2.);
  float bounce=smoothstep(-.6,.5,n.y+.35*n.x);
  float blue=smoothstep(.07,.48,dye.b-dye.r);
  float nickel=smoothstep(.088,.27,dye.g)*(1.-smoothstep(.035,.102,abs(dye.r-dye.b)));
  float graphite=1.-smoothstep(.076,.132,dye.r);
  float top=smoothstep(844.,907.,rest.y);
  float window=reflection.x+.19*reflection.y+.48-.36*sun.x;
  float band=reflection.y+.15*reflection.x-.49;
  float glint=softBox(band,.083);
  float thread=clothYarn(3.74*(rest.x+.23*rest.z-.46*rest.y))+.54*clothYarn(rest.y*5.65);
  float crest=clothLustre(n,normalize(v+sun),13.,27.);
  float light=softBox(window,.34)*smoothstep(-.31,.64,reflection.z);
  float stitch=0.;
  #ifdef MAP_GP
    stitch=stitchLight((uvMat*vec3(st,1.)).xy);
  #endif
  // A wide, soft reflection on the stretch panels, breaking up into
  // two small catchlights on the spun fibres at grazing incidence.
  float flare=softBox(reflection.y-.37+.11*reflection.x,.21);
  float satin=softBox(reflection.x+.31*reflection.y-.41,.42)*smoothstep(-.2,.52,reflection.z);
  float sheen=(.062*crest+.053*light+.041*satin+.015*glint+.020*flare)*(.31+.69*lit);
  // Lower panels stay matte where the knit gathers into the belt.
  sheen*=.57+.43*smoothstep(914.,1004.,rest.y);
  vec3 cloth=painted*(.75+.115*facing+.079*bounce+.027*thread);
  cloth+=vec3(.87,.91,1.)*(sheen*(.42+.58*top)+grazing*.067*bounce);
  cloth+=vec3(.078,.074,.086)*stitch*(.42+.58*lit);
  vec3 result=mix(painted,cloth,graphite);
  // Body includes warm gauze as well as stockings. Reserve the long
  // lengthwise highlight for the legs below the hip.
  float leg=hosiery*(1.-smoothstep(672.,730.,rest.y));
  float silk=pow(max(0.,dot(n,normalize(v+.28*sun))),24.);
  float veil=pow(nv,3.3);
  vec3 stocking=painted*(.666+.334*veil+.067*bounce);
  stocking+=vec3(.073,.064,.073)*silk*(.32+.68*facing)+vec3(.026,.022,.032)*grazing;
  result=mix(result,stocking,leg);
  // The pocket stencil and belt badge share the body texture with the
  // raised threads. Use pigment, never the brightness after shadow.
  vec3 lacquer=painted*vec3(.86,1.032,1.04)+vec3(.14,.26,.16)*(.22+.52*light+.47*glint+.36*stitch);
  result=mix(result,lacquer,blue);
  float sky=softBox(reflection.y+.33*reflection.x-.22,.28);
  vec3 metal=painted*vec3(.85,.89,.94)*(.71+.44*sky+.22*facing);
  metal+=vec3(.47,.49,.53)*(.55*glint+.35*light+.53*stitch+.25*grazing);
  result=mix(result,metal,nickel);
  // Warm the transition into shade, with a cooler return on the
  // opposite edge. Preserve the painted clavicle and scapular relief.
  float turn=softBox(key-.02,.42);
  vec3 porcelain=painted-vec3(.004,.044,.037)*turn;
  porcelain+=vec3(.016,.029,.051)*grazing*bounce;
  porcelain+=vec3(.028,.019,.014)*crest*lit;
  // Preserve colour in the lit shoulders when the grazing and key
  // highlights meet on a single plane.
  vec3 peak=max(vec3(0.),porcelain-vec3(.97,.879,.87));
  porcelain-=peak*peak/(.127+peak);
  return mix(result,porcelain,skin);
}

vec3 hardSurface(vec3 base,vec3 n,vec3 v,float lit,float edge){
  vec3 r=reflect(-v,n);
  float strip=r.y+.38*r.x-.54;
  float tall=r.x-.24*r.y+.62;
  float upper=softBox(strip,.108);
  float room=softBox(tall,.29);
  float pin=softBox(tall-.12,.044);
  float height=smoothstep(-.55,.73,r.y);
  float direct=.37+.63*lit;
  if(mode==7.){
    vec3 alloy=base*vec3(.855,.893,.957)*(.76+.31*height+.17*room);
    alloy+=vec3(.39,.40,.395)*(upper+.62*pin+.22*room)*direct;
    return alloy+vec3(.048,.088,.135)*(1.-height);
  }
  if(mode==6.){
    vec3 inset=base*vec3(.85,1.,1.02);
    inset+=vec3(.073,.112,.061)*(.23+.92*room+upper+.72*pin)*direct;
    return inset;
  }
  // Supple leather, pearl boot panels and the matte rubber tread.
  float light=smoothstep(.3,.71,base.r);
  if(mode==17.){
    float heel=smoothstep(-4.,53.,P.y);
    return base*(.74+.17*heel+.085*height)+vec3(.025,.028,.042)*room*heel;
  }
  vec3 hide=base*mix(vec3(.80,.82,.88),vec3(.97,.98,1.),light);
  hide+=vec3(.092,.106,.137)*(.87*room+.62*upper+.35*pin)*direct;
  hide+=vec3(.044,.038,.03)*edge;
  return hide;
}
`
