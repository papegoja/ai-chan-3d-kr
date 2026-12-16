// The same tags drive the Blender and WebGL responses. The sheen and
// clearcoat extensions also work in a standard glTF material renderer.
const classes=[
  [/gilt|brass|watch chain|^Pins|gold tooling/, 'Hardware', .29, null, .16],
  [/ivory flower|ivory petals/, 'Pearl', .33, [.125,.081,.064], .21],
  [/^Ribbon|^Cravat/, 'Silk', .39, [.185,.052,.085]],
  [/embroidered|topstitch/, 'Embroidery', .52, [.107,.076,.047]],
  [/shirt sleeve|turned cuff|^Blouse/, 'Cotton', .79, [.192,.182,.179]],
  [/twill/, 'Twill', .69, [.052,.032,.045]]
]
// Lift the ivory cloth in linear light before applying the yarn dye.
// The original deep seam inks remain at the cut edges. The cooler fill
// is strongest on the broad faces between those creases.
function ivory(rgb){
  for(let i=0;i<rgb.count;i++){
    const r=rgb.getX(i),g=rgb.getY(i),b=rgb.getZ(i)
    const t=Math.max(0,Math.min(1,(r-.40)/.414))
    const lift=t*t*(3-2*t)
    rgb.setXYZ(i,r+.54*lift*(1-r),g+.436*lift*(1-g),b+.418*lift*(1-b))
  }
}

export function finishes({glb,keep,prim,attr}){
  const used=new Set(glb.extensionsUsed)
  for(const n of keep){
    if(n.mesh==null)continue
    const m=glb.materials[prim(n).material]
    if(!m.extras?.claude)continue
    if(n.extras.accessory){
      // Optional props stay hidden even in viewers without layer controls.
      m.alphaMode='MASK'
      m.pbrMetallicRoughness.baseColorFactor[3]=0
    }
    const surface=classes.find(([pattern])=>pattern.test(m.name))
    if(!surface)continue
    const [,name,roughness,sheen,coat]=surface
    if(name==='Cotton')ivory(attr(n,'COLOR_0'))
    m.extras.finish=name
    m.pbrMetallicRoughness.roughnessFactor=roughness
    m.extensions??={}
    if(sheen){
      m.extensions.KHR_materials_sheen={sheenColorFactor:sheen,sheenRoughnessFactor:roughness}
      used.add('KHR_materials_sheen')
    }
    if(coat){
      m.extensions.KHR_materials_clearcoat={clearcoatFactor:coat,clearcoatRoughnessFactor:.18}
      used.add('KHR_materials_clearcoat')
    }
  }
  glb.extensionsUsed=[...used]
}
