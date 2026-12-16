"""Build the editable Gemini-chan scene from its animated GLB in Blender 5.2."""
import json
import struct
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

source = Path(sys.argv[-1])
dest = Path.cwd() / 'Gemini-chan.blend'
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
    header = json.dumps(doc, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        path = Path(tmp) / source.name
        size = 20 + len(header) + len(glb) - offset
        path.write_bytes(glb[:8] + struct.pack('<II', size, len(header)) + b'JSON' + header + glb[offset:])
        bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=False, disable_bone_shape=True)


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


import_model()
scene.name = 'Gemini-chan'
rig, = [o for o in scene.objects if o.type == 'ARMATURE']
rig.name = 'Gemini-chan • Rig'
rig.data.name = 'Gemini-chan'
rig.show_in_front = True
rig.data.display_type = 'STICK'
pleats = rig.data.collections.new('Pleats')
for bone in rig.data.bones:
    if bone.name.startswith('Pleat'):
        for group in list(bone.collections):
            group.unassign(bone)
        pleats.assign(bone)
        bone.color.palette = 'THEME04'
meshes = [o for o in scene.objects if o.type == 'MESH']
groups = {}
for label in ('Face', 'Hair', 'Hands', 'Blouse', 'Skirt', 'Tights', 'Loafers'):
    groups[label] = bpy.data.collections.new(label)
    scene.collection.children.link(groups[label])
for obj in meshes:
    restore_paint(obj.data)
    if obj.active_material.get('kind') == 'stocking' and obj.data.shape_keys:
        obj.name = obj.data.name = 'Tights'
    group = obj.get('sourceGroup', '').partition('/')[2].partition('/')[0].title()
    if obj.name.startswith('Smile •'):
        group = 'Face'
    if obj.name.startswith(('Clips •', 'Ribbon • twin')):
        group = 'Hair'
    if obj.name.startswith(('Skirt / ', 'Tights', 'Loafers / ')):
        group = obj.name.split(' / ')[0]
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

# Keep the skirt bones, skeleton and tights correctives in a single action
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
        minimum = -1. if name in correctives else 0.
        key.slider_min = minimum
        if name not in rig:
            default = 0. if name in correctives else key.value
            rig[name] = default
            rig.id_properties_ui(name).update(min=minimum, max=1., default=default)
        driver = key.driver_add('value').driver
        driver.type = 'AVERAGE'
        var = driver.variables.new()
        var.type = 'SINGLE_PROP'
        var.targets[0].id = rig
        var.targets[0].data_path = f'["{name}"]'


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
    'Cotton':     (.51, .77, .12, .17, 0.),
    'Grosgrain':  (.46, .63, .14, .09, 0.),
    'Silk':       (.40, .32, .34, .26, 0.),
    'Twill':      (.46, .69, .14, .14, 0.),
    'Embroidery': (.45, .49, .20, .16, 0.),
    'Pearl':      (.32, .27, .40, .07, .32),
    'Enamel':     (.38, .23, .42, 0., .36),
    'Hardware':   (.23, .28, .50, 0., .15),
}


def cloth_finish(mat):
    return mat.get('finish')


# Pin the grain in bind-space metres. The pieces have different scales and
# many have no UVs. The coordinates follow skinning and pleat motion.
for obj in meshes:
    if cloth_finish(obj.active_material) in ('Cotton', 'Grosgrain', 'Silk'):
        mesh = obj.data
        coords = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get('co', coords)
        mesh.attributes.new('Cloth position', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', coords)


def fabric(mat, p, finish):
    paint, rough, spec, sheen, coat = finishes[finish]
    p.label = finish
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = spec
    p.inputs['Sheen Weight'].default_value = sheen
    p.inputs['Sheen Tint'].default_value = {
        'Twill': (.20, .25, .50, 1.), 'Grosgrain': (.23, .20, .29, 1.),
        'Silk': (.52, .88, 1., 1.)
    }.get(finish, (1., .89, .94, 1.))
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = .17
    if finish not in ('Cotton', 'Grosgrain', 'Silk', 'Twill'):
        return paint

    tree = mat.node_tree
    link = tree.links.new
    x, y = p.location
    if finish == 'Twill':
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
        grain.inputs[1].default_value = (0., 0., 480.) if finish == 'Grosgrain' else (396., -144., 0.)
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
    relief = node(tree, 'Bump', x - 230, y - 465)
    relief.inputs['Strength'].default_value = .52
    relief.inputs['Distance'].default_value = depth
    link(tex.outputs['Fac'], relief.inputs['Height'])
    link(relief.outputs['Normal'], p.inputs['Normal'])
    color = p.inputs['Base Color']
    dye = node(tree, 'MixRGB', x - 225, y - 95)
    dye.blend_type = 'MULTIPLY'
    dye.label = 'Thread contrast'
    dye.inputs[2].default_value = (tint, tint, tint, 1.)
    link(color.links[0].from_socket, dye.inputs[1])
    link(tex.outputs['Fac'], dye.inputs[0])
    link(dye.outputs[0], color)
    return paint

# Retain the GLB material graph and mix the paint with the studio lighting.
for mat in bpy.data.materials:
    tree = mat.node_tree
    for tex in tree.nodes:
        if tex.type == 'TEX_IMAGE' and tex.image:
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
        p.inputs['Sheen Tint'].default_value = (1., .66, .35, 1.)
    color = p.inputs['Base Color']
    contour(mat, color)
    if finish := cloth_finish(mat):
        factor = fabric(mat, p, finish)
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
scene.render.filepath = '//Gemini-chan-preview.png'
scene.world = bpy.data.worlds.new('Daylight')
studio = bpy.data.collections.new('Studio')
scene.collection.children.link(studio)


# Match the floor to the camera background, adding a soft local shoe shadow.
def backdrop(tree):
    uv = node(tree, 'TexCoord', -990, 0)
    split = node(tree, 'SeparateXYZ', -790, 0)
    ramp = node(tree, 'ValToRGB', -590, 0)
    ramp.color_ramp.interpolation = 'EASE'
    ramp.color_ramp.elements[0].color = (.85, .86, .99, 1.)
    ramp.color_ramp.elements[1].color = (.36, .51, .77, 1.)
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
        ('Face', (.16, -2.5, 1.54), 1.5, .45)]:
    camera = bpy.data.cameras.new(name)
    camera.display_size = .1
    camera.type = 'ORTHO'
    camera.sensor_fit = 'VERTICAL'
    camera.ortho_scale = span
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
guide = bpy.data.texts.new('Gemini-chan • 사용 안내')
guide.use_fake_user = True
guide.write("""제미나이쨩  ·  Gemini-chan

뷰포트에 마우스를 놓고 스페이스바로 재생하거나 멈추세요.
초당 60프레임이며 기본 동작은 걷기입니다.

동작 바꾸기
Gemini-chan • Rig를 선택하고 Animation 작업 공간의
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
