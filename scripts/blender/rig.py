"""Build an editable character scene from an animated GLB in Blender 5.2."""
import json
import struct
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

settings = json.loads(sys.argv[-2])
source = Path(sys.argv[-1])
title = source.stem
dest = Path.cwd() / (title + '.blend')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.render.fps = 60
scene.frame_start = 0
scene.sync_mode = 'FRAME_DROP'


def import_model():
    # Blender imports COLOR_0 as 8-bit sRGB. Alias its accessor as a float
    # attribute so the importer remaps the original pigment with the vertices.
    glb = source.read_bytes()
    offset = 20 + int.from_bytes(glb[12:16], 'little')
    doc = json.loads(glb[20:offset])
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            attrs = primitive['attributes']
            if 'COLOR_0' in attrs:
                attrs['_PAINT'] = attrs['COLOR_0']
    # The public GLB masks optional props for viewers without a wardrobe UI.
    # This import copy uses object visibility, so expose the authored pigment.
    for item in doc['nodes']:
        if not item.get('extras', {}).get('accessory') or 'mesh' not in item:
            continue
        for part in doc['meshes'][item['mesh']]['primitives']:
            mat = doc['materials'][part['material']]
            rgba = mat.get('pbrMetallicRoughness', {}).get('baseColorFactor')
            if mat.get('alphaMode') == 'MASK' and rgba and rgba[3] == 0:
                rgba[3] = 1.
                mat.pop('alphaMode')
                mat.pop('alphaCutoff', None)
    header = json.dumps(doc, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        path = Path(tmp) / source.name
        size = 20 + len(header) + len(glb) - offset
        path.write_bytes(glb[:8] + struct.pack('<II', size, len(header)) + b'JSON' + header + glb[offset:])
        bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=False, disable_bone_shape=True)
    return len(doc['skins'][0]['joints'])


def restore_paint(mesh):
    pigment = mesh.attributes.get('_PAINT')
    if not pigment:
        return
    rgba = np.ones((len(mesh.vertices), 4), np.float32)
    if pigment.data_type == 'FLOAT_VECTOR':
        rgb = np.empty((len(mesh.vertices), 3), np.float32)
        pigment.data.foreach_get('vector', rgb.ravel())
        rgba[:, :3] = rgb
    else:
        pigment.data.foreach_get('color', rgba.ravel())
    mesh.attributes.remove(pigment)
    layers = mesh.color_attributes
    name = layers[0].name
    layers.remove(layers[0])
    layer = layers.new(name, 'FLOAT_COLOR', 'POINT')
    layer.data.foreach_set('color', rgba.ravel())
    layers.active_color = layer
    layers.render_color_index = 0


joint_count = import_model()
scene.name = title
rig, = [o for o in scene.objects if o.type == 'ARMATURE']
rig.name = title + ' • Rig'
rig.data.name = title
rig.show_in_front = True
rig.data.display_type = 'STICK'
for prefix, label, palette in [('Pleat', 'Pleats', 'THEME04'), ('Hair', 'Hair', 'THEME03')]:
    bones = [b for b in rig.data.bones if b.name.startswith(prefix)]
    if bones:
        collection = rig.data.collections.new(label)
        for bone in bones:
            for group in list(bone.collections):
                group.unassign(bone)
            collection.assign(bone)
            bone.color.palette = palette


def link_property(owner, path, prop, invert=False):
    driver = owner.driver_add(path).driver
    var = driver.variables.new()
    var.name = 'control'
    var.type = 'SINGLE_PROP'
    var.targets[0].id = rig
    var.targets[0].data_path = f'["{prop}"]'
    if invert:
        # Simple expressions also work in portable files with scripts disabled.
        driver.type = 'SCRIPTED'
        driver.expression = '1 - control'
    else:
        driver.type = 'AVERAGE'


meshes = [o for o in scene.objects if o.type == 'MESH']
accessories = sorted({o['accessory'].title() for o in meshes if o.get('accessory')})
groups = {}
garments = ['Blouse', 'Skirt', 'Tights', 'Loafers']
if any(obj.name.startswith('Vest •') for obj in meshes):
    garments.append('Vest')
for label in ('Face', 'Hair', 'Hands', *garments, *accessories):
    groups[label] = bpy.data.collections.new(label)
    scene.collection.children.link(groups[label])
for label in accessories:
    rig[label] = False
    rig.id_properties_ui(label).update(default=False)

# The BookGrip keys were sculpted in the bind pose. Limit only local finger
# rotation while holding the book, preserving hand motion and the source keys.
if 'Book' in accessories:
    digits = ('LeftThumb', 'LeftIndex', 'LeftMiddle', 'LeftRing', 'LeftLittle')
    for bone in rig.pose.bones:
        if bone.name.startswith(digits):
            hold = bone.constraints.new('LIMIT_ROTATION')
            hold.name = 'Book grip'
            hold.owner_space = 'LOCAL'
            hold.use_limit_x = hold.use_limit_y = hold.use_limit_z = True
            link_property(hold, 'influence', 'Book')

for obj in meshes:
    restore_paint(obj.data)
    if obj.active_material.get('kind') == 'stocking' and obj.data.shape_keys:
        obj.name = obj.data.name = 'Tights'
    group = obj.get('sourceGroup', '').partition('/')[2].partition('/')[0].title()
    if obj.name.startswith('Smile •'):
        group = 'Face'
    if obj.name.startswith(('Clips •', 'Ribbon • twin', 'Ribbon • aubergine', 'Flower •', 'Pins •')):
        group = 'Hair'
    if obj.name.startswith('Vest •'):
        group = 'Vest'
    if obj.name.startswith(('Skirt / ', 'Tights', 'Loafers / ')):
        group = obj.name.split(' / ')[0]
    if obj.get('accessory'):
        group = obj['accessory'].title()
        for path in ('hide_viewport', 'hide_render'):
            link_property(obj, path, group, invert=True)
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    groups.get(group, groups['Blouse']).objects.link(obj)
    if obj.active_material.get('kind') in ('eye', 'ink', 'unlit'):
        obj.visible_shadow = False
        obj.visible_diffuse = False
    if obj.data.shape_keys:
        obj.data.shape_keys.animation_data_clear()
# The importer leaves an empty placeholder for skinned nodes with weight tracks.
for obj in list(scene.objects):
    if obj.type == 'EMPTY' and not obj.children and not obj.animation_data:
        bpy.data.objects.remove(obj, do_unlink=True)

# Keep the bones, tights and sleeve correctives in a single action
# slot. Copy native curves intact, including the subframes of short clips.
correctives = set()
ends = {}
for action in bpy.data.actions:
    strip = action.layers[0].strips[0]
    main, = [bag for bag in strip.channelbags if bag.slot.target_id_type == 'OBJECT']
    for slot in list(action.slots):
        if slot.target_id_type != 'KEY':
            continue
        for curve in strip.channelbag(slot).fcurves:
            path = curve.data_path.removeprefix('key_blocks').removesuffix('.value')
            key = json.loads(path)[0]
            correctives.add(key)
            if not main.fcurves.find(path, index=0):
                main.fcurves.new_from_fcurve(curve).data_path = path
        action.slots.remove(slot)
    action.slots[0].name_display = rig.name
    action.use_fake_user = True
    action.use_cyclic = True
    end = round(action.curve_frame_range[1])
    ends[action.name] = end - 1
    action.use_frame_range = True
    action.frame_start, action.frame_end = 0., end

for obj in meshes:
    shapes = obj.data.shape_keys
    if not shapes:
        continue
    for key in shapes.key_blocks[1:]:
        name = key.name
        minimum = -1. if name in correctives and not name.startswith('SleeveFold') else 0.
        key.slider_min = minimum
        if name == 'BookGrip' and 'Book' in accessories:
            link_property(key, 'value', 'Book')
            continue
        if name not in rig:
            default = 0. if name in correctives else key.value
            rig[name] = default
            rig.id_properties_ui(name).update(min=minimum, max=1., default=default)
        link_property(key, 'value', name)


def play(name):
    action = bpy.data.actions[name]
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    scene.frame_end = ends[name]
    scene.frame_set(0)


def node(tree, kind, x, y):
    item = tree.nodes.new('ShaderNode' + kind)
    item.location = (x, y)
    return item


def contour(mat, color):
    # Taper into a violet contour at grazing angles, following the surface
    # normals even when the sleeve or ponytail moves across the background.
    kind = mat.get('kind')
    if kind not in ('hair', 'stocking', 'skin', 'fabric', 'leather'):
        return
    tree = mat.node_tree
    pos = color.node.location
    angle = node(tree, 'LayerWeight', pos.x - 500, pos.y + 470)
    angle.inputs['Blend'].default_value = .21
    rim = node(tree, 'MixRGB', pos.x - 235, pos.y + 400)
    rim.blend_type = 'MULTIPLY'
    rim.label = 'Contour'
    tree.links.new(angle.outputs['Facing'], rim.inputs[0])
    if color.is_linked:
        tree.links.new(color.links[0].from_socket, rim.inputs[1])
    else:
        rim.inputs[1].default_value = color.default_value
    rim.inputs[2].default_value = (.43, .34, .54, 1.)
    tree.links.new(rim.outputs[0], color)


# Keep the GLB's palette and metallic masks. Shading and relief distinguish
# the finishes in close-ups without introducing any external texture files.
#                  paint, roughness, specular, sheen, coat
finishes = {
    'Cotton':     (.48, .75, .16, .16, 0.),
    'Grosgrain':  (.41, .57, .18, .11, 0.),
    'Silk':       (.38, .34, .37, .22, 0.),
    'Twill':      (.43, .67, .18, .13, 0.),
    'Embroidery': (.45, .49, .20, .16, 0.),
    'Pearl':      (.32, .27, .40, .07, .32),
    'Enamel':     (.38, .23, .42, 0., .36),
    'Hardware':   (.23, .28, .50, 0., .15),
}


# Coarser surface variation in repeats per 40 mm tile. Optical roughness
# changes gently along the yarn, with a wider range for satin reflections.
#                grain scale       variation  anisotropy  sheen blur  depth (m)
cloth = {
    'Cotton':    ((6., 4., 5.),      .045,     .04,        .85,       .00017),
    'Grosgrain': ((1.7, 10., 10.),   .062,     .27,        .72,       .00033),
    'Silk':      ((15., 1.25, 1.25), .079,     .49,        .50,       .00014),
    'Twill':     ((4., 6., 6.),      .044,     .14,        .79,       .00024),
}


def color_map(mat):
    return next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE'
                 and n.image and n.image.colorspace_settings.name == 'sRGB'), None)


# Keep older, untextured GLBs editable. The original skirt already had a
# continuous wrap UV. On other old pieces, pin procedural detail to the skin.
uv_twill = set()
for obj in meshes:
    mat = obj.active_material
    finish = mat.get('finish')
    if finish not in cloth or color_map(mat):
        continue
    if finish == 'Twill' and obj.data.uv_layers:
        uv_twill.add(mat)
    else:
        mesh = obj.data
        coords = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get('co', coords)
        mesh.attributes.new('Cloth position', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', coords)


sheen_tints = {
    'Hair': (1., .66, .35, 1.), 'Silk': (.52, .88, 1., 1.),
    'Twill': (.20, .25, .50, 1.), 'Grosgrain': (.23, .20, .29, 1.),
    **settings.get('sheen', {})
}


def fabric(mat, p, finish):
    paint, rough, spec, sheen, coat = finishes[finish]
    p.label = finish
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = spec
    p.inputs['Sheen Weight'].default_value = sheen
    p.inputs['Sheen Tint'].default_value = sheen_tints.get(finish, (1., .89, .94, 1.))
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = .17
    if finish in cloth:
        textile(mat, p, finish, rough)
    return paint


def textile(mat, p, finish, rough):
    tree = mat.node_tree
    link = tree.links.new
    x, y = p.location
    gain, variation, anisotropy, blur, depth = cloth[finish]
    p.inputs['Sheen Roughness'].default_value = blur
    image = color_map(mat)
    if image:
        # Use the same image and mapping for dye, relief and grain direction.
        # Skirt and bow coordinates are scaled on import by KHR_texture_transform.
        image.label = finish + ' weave'
        uv = image.inputs['Vector']
        if not uv.is_linked:
            coord = node(tree, 'TexCoord', image.location.x - 245, image.location.y)
            link(coord.outputs['UV'], uv)
        mapping = uv.links[0].from_socket
        height = image.outputs['Color']
        # Soften contrast on pale cotton without flattening the bump or
        # altering the garment's vertex paint and contour.
        dye = node(tree, 'MixRGB', image.location.x + 290, image.location.y)
        dye.label = 'Thread contrast'
        dye.inputs[0].default_value = {'Cotton': .63, 'Twill': .82}.get(finish, 1.)
        dye.inputs[1].default_value = (1., 1., 1., 1.)
        for dest in [edge.to_socket for edge in height.links]:
            link(dye.outputs[0], dest)
        link(height, dye.inputs[2])
        p.inputs['Anisotropic'].default_value = anisotropy
        tangent = node(tree, 'Tangent', x - 235, y - 770)
        tangent.direction_type = 'UV_MAP'
        tangent.label = 'Yarn direction'
        link(tangent.outputs['Tangent'], p.inputs['Tangent'])
    else:
        mapping, height, depth = fallback_weave(mat, p, finish)
        units = (28., 9., 1.) if mat in uv_twill else (25., 25., 25.)
        gain = tuple(g * u for g, u in zip(gain, units))

    relief = node(tree, 'Bump', x - 235, y - 450)
    relief.label = 'Thread relief'
    relief.inputs['Strength'].default_value = .43
    relief.inputs['Distance'].default_value = depth
    link(height, relief.inputs['Height'])
    link(relief.outputs['Normal'], p.inputs['Normal'])

    stretch = node(tree, 'VectorMath', x - 995, y - 1000)
    stretch.operation = 'MULTIPLY'
    stretch.label = finish + ' grain'
    stretch.inputs[1].default_value = gain
    link(mapping, stretch.inputs[0])
    nap = node(tree, 'TexNoise', x - 745, y - 1000)
    nap.label = 'Nap'
    nap.inputs['Scale'].default_value = 1.
    nap.inputs['Detail'].default_value = 1.5
    link(stretch.outputs['Vector'], nap.inputs['Vector'])
    gloss = node(tree, 'MapRange', x - 490, y - 1000)
    gloss.label = finish + ' roughness'
    gloss.inputs['From Min'].default_value = .20
    gloss.inputs['From Max'].default_value = .80
    gloss.inputs['To Min'].default_value = rough - variation
    gloss.inputs['To Max'].default_value = rough + variation
    link(nap.outputs['Fac'], gloss.inputs['Value'])
    link(gloss.outputs['Result'], p.inputs['Roughness'])


def fallback_weave(mat, p, finish):
    tree = mat.node_tree
    link = tree.links.new
    x, y = p.location
    if mat in uv_twill:
        # Use the skirt's wrap UV so the bias follows every fold.
        coord = node(tree, 'TexCoord', x - 1180, y - 450)
        mapping = coord.outputs['UV']
    else:
        coord = node(tree, 'Attribute', x - 1180, y - 450)
        coord.attribute_name = 'Cloth position'
        mapping = coord.outputs['Vector']
    grain = node(tree, 'VectorMath', x - 950, y - 450)
    link(mapping, grain.inputs[0])
    if finish in ('Grosgrain', 'Twill'):
        # Transverse grosgrain ribs and the skirt's diagonal twill wale.
        grain.operation = 'DOT_PRODUCT'
        if finish == 'Grosgrain':
            grain.inputs[1].default_value = (0., 0., 480.)
        elif mat in uv_twill:
            grain.inputs[1].default_value = (396., -144., 0.)
        else:
            grain.inputs[1].default_value = (340., 200., 385.)
        tex = node(tree, 'TexWave', x - 725, y - 450)
        tex.bands_direction = 'X'
        tex.inputs['Scale'].default_value = np.pi / 10  # cycles, not radians
        link(grain.outputs['Value'], tex.inputs['Vector'])
        tint, depth = (.79, .00011) if finish == 'Grosgrain' else (.88, .000065)
    else:
        grain.operation = 'MULTIPLY'
        grain.inputs[1].default_value = (1., 1., 1.) if finish == 'Cotton' else (1., .8, .09)
        tex = node(tree, 'TexNoise', x - 725, y - 450)
        tex.inputs['Scale'].default_value = 780.
        tex.inputs['Detail'].default_value = 1.5
        link(grain.outputs['Vector'], tex.inputs['Vector'])
        tint, depth = (.94, .00009) if finish == 'Cotton' else (.96, .00005)
    tex.label = finish + ' grain'
    color = p.inputs['Base Color']
    dye = node(tree, 'MixRGB', x - 225, y - 95)
    dye.blend_type = 'MULTIPLY'
    dye.label = 'Thread contrast'
    dye.inputs[2].default_value = (tint, tint, tint, 1.)
    link(color.links[0].from_socket, dye.inputs[1])
    link(tex.outputs['Fac'], dye.inputs[0])
    link(dye.outputs[0], color)
    return mapping, tex.outputs['Fac'], depth


def fold_shadows(mat, color):
    # The glTF Occlusion input already contains the map strength and
    # coordinates (shirt and sleeve UV1, skirt UV0). Reuse it for light and paint.
    if mat.get('finish') not in ('Cotton', 'Twill'):
        return
    tree = mat.node_tree
    occlusion = next((n.inputs['Occlusion'] for n in tree.nodes
                      if n.type == 'GROUP' and 'Occlusion' in n.inputs), None)
    if not occlusion or not occlusion.is_linked:
        return
    # Leave room for the bump node beside the channel separator.
    occlusion.links[0].from_node.location.x -= 30
    shadow = node(tree, 'MixRGB', color.node.location.x - 185, color.node.location.y + 60)
    shadow.name = shadow.label = 'Fold shadows'
    shadow.blend_type = 'MULTIPLY'
    shadow.inputs[0].default_value = 1.
    tree.links.new(color.links[0].from_socket, shadow.inputs[1])
    tree.links.new(occlusion.links[0].from_socket, shadow.inputs[2])
    tree.links.new(shadow.outputs[0], color)


# Retain the GLB material graph and mix the paint with the studio lighting.
for mat in bpy.data.materials:
    tree = mat.node_tree
    for tex in tree.nodes:
        if tex.type == 'TEX_IMAGE' and tex.image and mat.get('finish') not in cloth:
            tex.image.name = mat.name + ' • Color'
    p = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not p:
        continue
    kind = mat.get('kind')
    factor = {'eye': 1., 'ink': 1., 'unlit': 1., 'face': .93, 'skin': .76,
              'hair': .57, 'metal': .26, 'leather': .38}.get(kind, .52)
    p.inputs['Specular IOR Level'].default_value = {'leather': .48, 'metal': .5, 'hair': .16}.get(kind, .06)
    if kind == 'leather':
        p.inputs['Coat Weight'].default_value = .3
        p.inputs['Coat Roughness'].default_value = .17
    if kind == 'hair':
        p.inputs['Sheen Weight'].default_value = .16
        p.inputs['Sheen Tint'].default_value = sheen_tints['Hair']
    color = p.inputs['Base Color']
    contour(mat, color)
    if finish := mat.get('finish'):
        factor = fabric(mat, p, finish)
    fold_shadows(mat, color)
    paint = node(tree, 'Emission', p.location.x, p.location.y + 230)
    if color.is_linked:
        tree.links.new(color.links[0].from_socket, paint.inputs[0])
    else:
        paint.inputs[0].default_value = color.default_value
    mix = node(tree, 'MixShader', p.location.x + 320, p.location.y + 100)
    mix.inputs[0].default_value = factor
    mix.label = 'Paint retention'
    tree.links.new(p.outputs[0], mix.inputs[1])
    tree.links.new(paint.outputs[0], mix.inputs[2])
    output = next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL')
    output.location = mix.location + Vector((240, 0))
    tree.links.new(mix.outputs[0], output.inputs[0])
    mat.cycles.emission_sampling = 'NONE'

play('Walk')
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'Standard'
scene.unit_settings.system = 'METRIC'
scene.render.resolution_x, scene.render.resolution_y = 1200, 1800
scene.render.filepath = f'//{title}-preview.png'
scene.world = bpy.data.worlds.new('Daylight')
studio = bpy.data.collections.new('Studio')
scene.collection.children.link(studio)


# Match the floor to the camera background, adding a soft local shoe shadow.
def backdrop(tree):
    uv = node(tree, 'TexCoord', -990, 0)
    split = node(tree, 'SeparateXYZ', -790, 0)
    ramp = node(tree, 'ValToRGB', -590, 0)
    ramp.color_ramp.interpolation = 'EASE'
    colors = settings.get('backdrop', [(.85, .86, .99, 1.), (.36, .51, .77, 1.)])
    for stop, color in zip(ramp.color_ramp.elements, colors):
        stop.color = color
    tree.links.new(uv.outputs['Window'], split.inputs[0])
    tree.links.new(split.outputs['Y'], ramp.inputs[0])
    return ramp.outputs[0]


sky = scene.world.node_tree
sky_mix = node(sky, 'MixRGB', -280, 300)
sky_mix.inputs[1].default_value = (.39, .40, .49, 1.)
sky.links.new(node(sky, 'LightPath', -575, 380).outputs['Is Camera Ray'], sky_mix.inputs[0])
sky.links.new(backdrop(sky), sky_mix.inputs[2])
sky.links.new(sky_mix.outputs[0], sky.nodes['Background'].inputs['Color'])
floor = bpy.data.meshes.new('Contact shadow')
floor.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
ground = bpy.data.objects.new(floor.name, floor)
studio.objects.link(ground)
ground.visible_diffuse = ground.visible_glossy = ground.visible_shadow = False
shadow = bpy.data.materials.new(floor.name)
floor.materials.append(shadow)
tree = shadow.node_tree
tree.nodes.clear()
occlusion = node(tree, 'AmbientOcclusion', -270, 0)
occlusion.samples = 16
occlusion.inputs['Distance'].default_value = .13
tree.links.new(backdrop(tree), occlusion.inputs['Color'])
emission = node(tree, 'Emission', -30, 0)
tree.links.new(occlusion.outputs['Color'], emission.inputs[0])
tree.links.new(emission.outputs[0], node(tree, 'OutputMaterial', 180, 0).inputs[0])
shadow.cycles.emission_sampling = 'NONE'


def aimed(data, pos, height):
    obj = bpy.data.objects.new(data.name, data)
    studio.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (Vector((0, 0, height)) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    return obj


for name, pos, energy, tint, width in [
        ('Daybreak', (-1.8, -2.4, 3.1), 70, (1., .91, .86), 2.5),
        ('Sky', (1.6, .9, 2.3), 27, (.6, .79, 1.), 1.6),
        ('Apricot', (-1.2, 1.1, 2.), 15, (1., .5, .3), 1.2)]:
    light = bpy.data.lights.new(name, 'AREA')
    light.energy, light.color, light.size = energy, tint, width
    light.shape = 'DISK'
    aimed(light, pos, 1.05)

for name, pos, height, span in [
        ('Walk', (2.2, -5., 1.03), .81, 1.87),
        ('Front', (0., -5., .81), .81, 1.98),
        ('Profile', (5., 0., .81), .81, 1.98),
        ('Rear', (0., 5., .81), .81, 1.98),
        ('Portrait', (.41, -2.5, 1.47), 1.425, .89),
        ('Face', (.16, -2.5, 1.54), 1.5, settings.get('faceSpan', .45))]:
    camera = bpy.data.cameras.new(name)
    camera.display_size = .1
    camera.type = 'ORTHO'
    camera.sensor_fit = 'VERTICAL'
    camera.ortho_scale = span
    if name == 'Face':
        camera.shift_x, camera.shift_y = settings.get('faceShift', (0., 0.))
    view = aimed(camera, pos, height)
    if name in ('Portrait', 'Face'):
        follow = view.constraints.new('COPY_LOCATION')
        follow.target, follow.subtarget = rig, 'Head'
        follow.use_offset = True
        view.location -= rig.data.bones['Head'].head_local
scene.camera = bpy.data.objects['Walk']

bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
notes = ''
if 'Hair' in rig.data.collections:
    notes += '뒷머리의 움직임은 Hair 컬렉션의 뼈로 조절합니다.\n'
if accessories:
    notes += '\n소품\n'
    if 'Glasses' in accessories:
        notes += 'Glasses를 켜면 안경을 씁니다.\n'
    if 'Book' in accessories:
        notes += 'Book을 켜면 왼손에 책을 듭니다.\n'
    notes += '소품 설정은 뷰포트와 렌더링에 함께 적용됩니다.\n'
guide = bpy.data.texts.new(title + ' • 사용 안내')
guide.use_fake_user = True
guide.write(f"""{settings["name"]}  ·  {title}

뷰포트에 마우스를 놓고 스페이스바로 재생하거나 멈추세요.
초당 60프레임이며 기본 동작은 걷기입니다.

동작 바꾸기
{title} • Rig를 선택하고 Animation 작업 공간의
액션 편집기에서 동작을 바꿀 수 있습니다. 첫 프레임을 0으로 두고
끝 프레임은 아래 표에 맞추세요. 마지막 키는 첫 자세를 반복합니다.

""" + ''.join(f'    {name:<10}   0–{end}\n' for name, end in sorted(ends.items())) + f"""
표정과 자세
리그의 오브젝트 속성에서 사용자 정의 속성을 펼쳐 표정을 조절하세요.
Smile의 기본값은 {rig["Smile"]:.2f}입니다. 무표정으로 바꾸려면 0으로 내리세요.
한쪽 입꼬리를 올리려면 HalfSmile이나 HalfSmileRight를 조절하세요.
눈을 깜박일 때는 Blink, 윙크할 때는 WinkLeft나 WinkRight를 사용하세요.
같은 눈의 Blink와 Wink 값의 합은 1 이하로 맞추세요.

치마의 움직임은 Pleats 컬렉션의 뼈에 기록되어 있습니다.
동작을 편집할 때는 몸의 형태를 보정하는 키와 뼈의 키를 함께 옮기세요.
{notes}
렌더링
장면 속성의 카메라 메뉴에서 구도를 고르세요.
Walk는 전신을 보여 줍니다. Portrait와 Face는 머리의 움직임을 따라가며
각각 상반신과 얼굴을 보여 줍니다.
Front, Profile, Rear에서 정면, 측면, 뒷면을 확인할 수 있습니다.
F12로 현재 프레임을 렌더링합니다.
""")
guide.cursor_set(0)
for screen in bpy.data.screens:
    views = [area for area in screen.areas if area.type == 'VIEW_3D']
    profile = min(views, key=lambda a: a.x) if screen.name == 'Animation' and len(views) > 1 else None
    for area in screen.areas:
        if screen.name == 'Layout' and area.type == 'PROPERTIES':
            area.spaces.active.context = 'OBJECT'
        if screen.name == 'Animation' and area.ui_type == 'DOPESHEET':
            area.spaces.active.mode = 'ACTION'
        for space in area.spaces:
            if space.type == 'TEXT_EDITOR':
                space.text = guide
                space.show_word_wrap = True
                space.show_line_numbers = False
            if space.type == 'FILE_BROWSER' and space.params:
                # Clear stale user paths from Blender's fixed-size buffers.
                space.params.directory = b'//' + b' ' * 1018
                space.params.directory = b'//'
            if space.type == 'VIEW_3D':
                if area == profile:
                    space.use_local_camera = True
                    space.camera = bpy.data.objects['Profile']
                space.overlay.show_overlays = False
                space.shading.type = 'MATERIAL'
                space.shading.use_scene_world = True
                space.shading.use_scene_lights = True
                space.region_3d.view_perspective = 'CAMERA'
                space.region_3d.view_camera_zoom = 13
                space.region_3d.view_location = (0, 0, .81)
                space.region_3d.view_distance = 2.35

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(dest), compress=True, relative_remap=False)
bpy.ops.wm.open_mainfile(filepath=str(dest), use_scripts=False)
scene = bpy.context.scene
rig = bpy.context.view_layer.objects.active
assert rig.type == 'ARMATURE' and rig.animation_data.action.name == 'Walk'
assert not bpy.utils.blend_paths() and not bpy.data.libraries
assert set(ends) == {'Idle', 'Walk', 'Run', 'Stroll', 'Sprint'}
assert len(rig.data.bones) == joint_count
assert rig.data.collections['Pleats'].bones
for label in accessories:
    props = bpy.data.collections[label].objects
    assert props and not rig[label]
    for obj in props:
        assert obj.hide_render and obj.hide_viewport
        nodes = obj.active_material.node_tree.nodes
        alpha = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED').inputs['Alpha']
        assert not alpha.is_linked and alpha.default_value == 1.
    for shown in (True, False):
        rig[label] = shown
        rig.update_tag()
        bpy.context.view_layer.update()
        assert all(obj.hide_render == obj.hide_viewport == (not shown) for obj in props)
        if label == 'Book':
            grips = [s.key_blocks['BookGrip'] for s in bpy.data.shape_keys if 'BookGrip' in s.key_blocks]
            locks = [c for b in rig.pose.bones for c in b.constraints if c.name == 'Book grip']
            assert grips and all(g.value == float(shown) for g in grips)
            assert len(locks) == 15 and all(c.influence == float(shown) for c in locks)
for name, end in ends.items():
    play(name)
    first = rig.pose.bones['LeftFoot'].head.copy()
    scene.frame_set(end // 2)
    for shape in bpy.data.shape_keys:
        for curve in shape.animation_data.drivers:
            assert curve.driver.is_valid
    scene.frame_set(end + 1)
    assert (first - rig.pose.bones['LeftFoot'].head).length < .0001, name
print(f'Verified {dest} • {len(rig.pose.bones)} bones, {len(ends)} actions, {len(correctives)} correctives')
