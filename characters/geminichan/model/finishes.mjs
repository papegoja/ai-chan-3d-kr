// One assignment feeds the portable glTF material, Blender and the viewer.
// Roughness is also the fallback when sheen and coat are unavailable.
const surfaces=[
  [/gilt pearl buttons|pearl button$/, 'Pearl', .28, [.065,.057,.046], .32],
  [/enamel|button inlay$/, 'Enamel', .23, null, .40],
  [/grosgrain/, 'Grosgrain', .64, [.029,.027,.046]],
  [/^Braces • sliders|^Loafers \/ gilt/, 'Hardware', .29, null, .12],
  [/^Ribbon •/, 'Silk', .37, [.072,.21,.195]],
  [/Woven stars|embroidery|stitches|yoke seams/, 'Embroidery', .53, [.070,.081,.103]],
  [/^Blouse •|shirt sleeve|turned cuff/, 'Cotton', .79, [.16,.138,.145]],
  [/Pressed twill/, 'Twill', .71, [.036,.049,.111]]
]

export function finishes(glb){
  const used=new Set(glb.extensionsUsed)
  for(const mat of glb.materials){
    if(!mat.extras?.gemini)continue
    const surface=surfaces.find(([pattern])=>pattern.test(mat.name))
    if(!surface)continue
    const [,name,roughness,sheen,coat]=surface
    mat.extras.finish=name
    mat.pbrMetallicRoughness.roughnessFactor=roughness
    mat.extensions??={}
    if(sheen){
      mat.extensions.KHR_materials_sheen={sheenColorFactor:sheen,sheenRoughnessFactor:roughness}
      used.add('KHR_materials_sheen')
    }
    if(coat){
      mat.extensions.KHR_materials_clearcoat={clearcoatFactor:coat,clearcoatRoughnessFactor:.17}
      used.add('KHR_materials_clearcoat')
    }
  }
  glb.extensionsUsed=[...used]
}
