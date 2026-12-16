"""Import GP-chan.glb, build an editable Blender rig and verify the saved file."""
from pathlib import Path
import json
import struct
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from workspace import prepare_workspace, HELP

source = Path(sys.argv[-1])
dest = Path.cwd()/'GP-chan.blend'
stills = json.load(sys.stdin)
data = source.read_bytes()
json_length = int.from_bytes(data[12:16], 'little')
doc = json.loads(data[20:20+json_length])
skin = doc['skins'][0]
joints = {doc['nodes'][i]['name'] for i in skin['joints']}
assert len(joints) == len(skin['joints']) and {'Root','Hips','Head','LeftFoot','RightFoot'} <= joints
cycles = {'Walk':60,'Run':40,'Idle':180,'Stroll':72,'Sprint':30}
clips = {a['name']:a for a in doc.get('animations',[])}
assert clips.keys() == cycles.keys(), 'Rebuild GP-chan.glb with npm run model before importing.'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
# glTF seconds become native frames at import. Preserve subframe samples.
scene = bpy.context.scene
scene.render.fps = 60
scene.render.fps_base = 1.
scene.frame_start = 0
scene.sync_mode = 'FRAME_DROP'
# Feed body corrective weights through the rig actions. Changing one action
# switches all bones and correctives together, without a second Action Editor.
detached = json.loads(data[20:20+json_length])
# Several garment panels share names. Remember their glTF node IDs
# through Blender's name deduplication for the post-save skin test.
for i,node in enumerate(detached['nodes']):
    if node.get('extras',{}).get('wardrobe')=='jacket':
        node['extras']['garmentNode'] = i
outfit_counts = {k:sum(node.get('extras',{}).get('wardrobe')==k for node in detached['nodes'])
          for k in ('jacket','halter')}
assert all(outfit_counts.values()), 'Both jacket and halter accessories are required.'
for clip in detached['animations']:
    clip['channels'] = [c for c in clip['channels'] if c['target']['path']!='weights']
header = json.dumps(detached,separators=(',',':'),ensure_ascii=False).encode()
header += b' '*(-len(header)%4)
with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
    path = Path(temp)/source.name
    binary = data[20+json_length:]
    path.write_bytes(data[:8]+struct.pack('<II',20+len(header)+len(binary),len(header))+b'JSON'+header+binary)
    bpy.ops.import_scene.gltf(filepath=str(path),merge_vertices=False,disable_bone_shape=True)
del binary, header, detached
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
scene.render.use_persistent_data = False
scene.render.resolution_x, scene.render.resolution_y = 1200, 1800
scene.render.image_settings.file_format = 'PNG'

rig, = [o for o in scene.objects if o.type == 'ARMATURE']
rig.name = 'GP-chan • Rig'
rig.show_in_front = True
rig.data.display_type = 'STICK'
rig.data.pose_position = 'POSE'

body_id, = [i for i,node in enumerate(doc['nodes']) if node['name']=='Body']
body_mesh = doc['meshes'][doc['nodes'][body_id]['mesh']]
muscles = {key:'자세에 따라 몸의 형태를 보정합니다.' for key in body_mesh['extras']['targetNames']}

def neutral():
    # Clearing the action alone leaves the last evaluated pose on the bones.
    rig.animation_data.action = None
    for key in muscles:
        rig[key] = 0.
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()

def play(name):
    action = bpy.data.actions[name]
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    # Keep the closing key in the clip but skip its duplicate in the timeline.
    scene.frame_end = cycles[name]-1
    scene.frame_set(0)

assert all(track.mute for track in rig.animation_data.nla_tracks)
neutral()
for name, end in cycles.items():
    action = bpy.data.actions[name]
    assert len(action.slots) == 1
    action.slots[0].name_display = rig.name
    action.use_fake_user = True
    action.use_frame_range = True
    action.frame_start, action.frame_end = 0., float(end)
    action.use_cyclic = True
    # Pose markers travel with their action when the user switches clips.
    if name!='Idle':
        support = clips[name]['extras']['stanceFraction']
        for side,offset in [('Left',0),('Right',end//2)]:
            action.pose_markers.new(side+' contact').frame = offset
            action.pose_markers.new(side+' toe off').frame = (offset+round(support*end))%end

for b in rig.data.bones:
    b.color.palette = 'THEME04' if b.name.startswith('Left') else 'THEME03' if b.name.startswith('Right') else 'THEME06'
controls = {key:tip for key,tip in HELP.items()
            if key not in ('Jacket','RedShadow','LockLight','JacketBounce','EyeLight','FaceLight')}
controls.update(muscles)
for key,tip in controls.items():
    rig[key] = 0.0
    rig.id_properties_ui(key).update(min=-1. if key in muscles else 0., max=1., default=0., description=tip)
bindings = {k:[] for k in controls}

def collection(label):
    c = bpy.data.collections.new(label)
    scene.collection.children.link(c)
    return c

def move(o,c):
    for old in list(o.users_collection):
        old.objects.unlink(o)
    c.objects.link(o)

move(rig,collection('00 • Armature and expression controls'))
categories = ['face','hair','torso','body','arms','boots','legs','jacket','sleeves','halter cuffs']
rig['Jacket'] = True
rig.id_properties_ui('Jacket').update(default=True)
groups = {k:collection(f'{i:02} • {k.title()}') for i,k in enumerate(categories,1)}
studio = collection(f'{len(categories)+1:02} • Cameras and lighting')

def wardrobe_driver(o):
    # Simple expressions work even with Blender's script execution disabled.
    for key in ('hide_viewport','hide_render'):
        driver = o.driver_add(key).driver
        var = driver.variables.new()
        var.name = 'jacket'
        var.type = 'SINGLE_PROP'
        var.targets[0].id = rig
        var.targets[0].data_path = '["Jacket"]'
        driver.expression = '1-jacket' if o['wardrobe']=='jacket' else 'jacket'

def samples(i):
    a = doc['accessors'][i]
    width = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
    types = {5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}
    def read_view(meta,count,kind,columns):
        view = doc['bufferViews'][meta['bufferView']]
        dtype = np.dtype(types[kind])
        return np.ndarray((count,columns), dtype=dtype, buffer=data,
                          offset=json_length+28+view.get('byteOffset',0)+meta.get('byteOffset',0),
                          strides=(view.get('byteStride',dtype.itemsize*columns),dtype.itemsize))
    arr = (read_view(a,a['count'],a['componentType'],width) if 'bufferView' in a else
           np.zeros((a['count'],width),dtype=types[a['componentType']]))
    if 'sparse' in a:
        sp = a['sparse']
        ids = read_view(sp['indices'],sp['count'],sp['indices']['componentType'],1)[:,0]
        arr = arr.copy()
        arr[ids] = read_view(sp['values'],sp['count'],a['componentType'],width)
    return arr

def body_tracks(clip):
    tracks = {}
    for channel in clip['channels']:
        target = channel['target']
        if target['path']!='weights':
            continue
        node = doc['nodes'][target['node']]
        assert target['node']==body_id
        keys = doc['meshes'][node['mesh']]['extras']['targetNames']
        sampler = clip['samplers'][channel['sampler']]
        assert sampler.get('interpolation','LINEAR')=='LINEAR'
        frames = samples(sampler['input'])[:,0]*60
        values = samples(sampler['output']).reshape(len(frames),len(keys))
        for key,column in zip(keys,values.T):
            assert key not in tracks and column.min()>=-1.000001 and column.max()<=1.000001,(key,column.min(),column.max())
            if key.startswith('Fit'):
                assert not column.any(),key
            tracks[key] = (frames,column)
    assert tracks.keys()==muscles.keys(),tracks.keys()
    return tracks

# Keep the exact time samples, including fractional frames and closure.
for name,clip in clips.items():
    action = bpy.data.actions[name]
    bag = action.layers[0].strips[0].channelbags[0]
    for key,(frames,weights) in body_tracks(clip).items():
        curve = bag.fcurves.new(data_path='["'+key+'"]')
        points = curve.keyframe_points
        points.add(len(frames))
        points.foreach_set('co',np.column_stack((frames,weights)).ravel())
        for k in points:
            k.interpolation='LINEAR'
        curve.update()

# Static poses carry matching bone transforms and exactly one active fit
# corrective. Convert glTF local angles into each imported bone's axes.
assert set(stills)=={'FitStanding','FitSeated','FitRunning'}
assert set(stills).issubset(muscles)
up = Matrix.Rotation(np.pi/2,4,'X')
for name, transforms in stills.items():
    neutral()
    assert set(transforms)==joints
    for b in rig.pose.bones:
        x,y,z,w = transforms[b.name]['local']
        axes = (b.bone.matrix_local.to_3x3().transposed() @ up.to_3x3()).to_quaternion()
        b.rotation_mode = 'QUATERNION'
        b.rotation_quaternion = axes @ Quaternion((w,x,y,z)) @ axes.inverted()
        b.keyframe_insert(data_path='rotation_quaternion',frame=0,group=b.name)
        # Clear the walking root offsets when switching to a still action.
        if b.name in ('Root','Hips'):
            b.keyframe_insert(data_path='location',frame=0,group=b.name)
    for key in muscles:
        rig[key] = float(key==name)
        rig.keyframe_insert(data_path='["'+key+'"]',frame=0,group='Body')
    action = rig.animation_data.action
    action.name = name
    action.use_fake_user = True
    action.use_frame_range = True
    action.frame_start, action.frame_end = 0., 1.
neutral()

def coords(mesh):
    p = np.empty((len(mesh.vertices),3),np.float32)
    mesh.vertices.foreach_get('co',p.ravel())
    return p

def smooth(a,b,value):
    t = np.clip((value-a)/(b-a),0.,1.)
    return t*t*(3.-2.*t)

# Build the optional red powder in linear space, preserving the source
# colours and point order under all expression shapes. Positions are in mm.
def red_powder(name,position,paint):
    x,y,z = position.astype(np.float64).T * 1000.
    x = abs(x)
    arc = 1504.5 - 3.8*smooth(42,68,x) - .006*(x-43)**2
    face = smooth(47,66,z)*smooth(14,27,x)*smooth(73,57,x)
    mask = face*(.54*np.exp(-((y-arc)/6.5)**2 - ((x-46)/25)**2) +
                 .20*np.exp(-((y-1492)/9)**2 - ((x-58)/10)**2))
    color = paint.copy()
    if name.startswith('Lid'):
        # Fade the 100×8 lid ribbon into the adjacent skin.
        row,col = np.divmod(np.arange(len(x)),100)
        u,v = col/99,row/7
        feather = smooth(.02,.62,v)*smooth(0,.18,u)*smooth(.78,.56,u)
        mask += (1-mask)*.43*feather
        color[:] = [.946,.604,.535]
    weight = np.where(mask>.001,mask,0.)[:,None]
    color[:] = color + (np.array([.866,.145,.121])-color)*weight
    return color

red_parts = {}
rig['RedShadow'] = False
rig.id_properties_ui('RedShadow').update(default=False)
red_materials = set()
red_layer = 'Eyes • red powder'

# Restore the linear colour precision on the face after Blender's byte import.
portrait = {o['name']:doc['meshes'][o['mesh']]['primitives'][0]['attributes']
            for o in doc['nodes'] if 'mesh' in o and o['extras']['sourceGroup'].split('/')[1] in ('face','body')}
bpy.context.view_layer.update()
meshes = [o for o in scene.objects if o.type=='MESH']
assert len(meshes) == len(doc['meshes']),(len(meshes),len(doc['meshes']))
for o in meshes:
    branch = o['sourceGroup'].split('/')[1]
    if o.get('wardrobe') in outfit_counts:
        wardrobe_driver(o)
        branch = ('halter cuffs' if o['wardrobe']=='halter' else
                  'sleeves' if o.active_material.name.startswith('Sleeve') else 'jacket')
    move(o,groups[branch])
    if branch in ('face','body'):
        attrs = portrait[o.name]
        xyz = samples(attrs['POSITION'])[:,[0,2,1]]
        xyz[:,1] *= -1
        assert np.allclose(coords(o.data),xyz,atol=1e-6),o.name
        if 'COLOR_0' in attrs:
            layers = o.data.color_attributes
            name = layers[0].name
            layers.remove(layers[0])
            layer = layers.new(name=name,type='FLOAT_COLOR',domain='POINT')
            values = np.ones((len(xyz),4),np.float32)
            values[:,:3] = samples(attrs['COLOR_0'])
            layer.data.foreach_set('color',values.ravel())
            if o.name in ('Head shell','Lid • vermilion.L','Lid • vermilion.R'):
                red = red_powder(o.name,samples(attrs['POSITION']),values[:,:3])
                assert np.max(abs(red-values[:,:3]))>.01
                red_parts[o.name] = red
                values[:,:3] = red
                first = layer.name
                alternate = layers.new(name=red_layer,type='FLOAT_COLOR',domain='POINT')
                alternate.data.foreach_set('color',values.ravel())
                red_materials.add(o.active_material.name)
                layer = layers[first]
            layers.active_color = layer
            layers.render_color_index = 0
        if branch=='face' and o.name != 'Head shell':
            o.visible_shadow = False
            o.visible_diffuse = False
    if o.data.shape_keys:
        for block in o.data.shape_keys.key_blocks[1:]:
            key = block.name
            # The boot stance keys are independent of facial expressions.
            # Leave them dormant unless the artist edits the boots manually.
            if key in ('StepLeft','StepRight'):
                continue
            if key in muscles:
                block.slider_min = -1.
                block.slider_max = 1.
            d = block.driver_add('value').driver
            d.type = 'AVERAGE'
            v = d.variables.new()
            v.name = key.lower()
            v.type = 'SINGLE_PROP'
            v.targets[0].id = rig
            v.targets[0].data_path = '["'+key+'"]'
            bindings[key].append(o.name)
assert all(bindings.values()), [k for k,v in bindings.items() if not v]

# Jacket panels have no UVs. Read metre-scale coordinates in the bind pose
# so the textile grain deforms with its panel and crosses seams continuously.
grain_finishes = ('Ripstop','Webbing','Leather','Rib knit')

def finish_for(mat):
    name = mat.name.split('.')[0]
    kind = mat.get('kind')
    if name in ('Sleeve • pearl nylon','Parka / milk ripstop'):
        return 'Ripstop'
    if name=='Parka / webbing' and any(n.type=='VERTEX_COLOR' for n in mat.node_tree.nodes):
        return 'Rib knit'
    if name in ('Parka / webbing','Bound webbing','Ballistic nylon','Parka / woven detail'):
        return 'Webbing'
    if name.startswith(('Hair','Barrette')):
        return None
    if name in ('Boot / rubber','Boot / castellations','Parka / gasket'):
        return 'Rubber'
    return {'leather':'Leather','cloth':'Thread','metal':'Nickel','blue':'Enamel'}.get(kind)

for obj in meshes:
    if finish_for(obj.active_material) in grain_finishes:
        attr = obj.data.attributes.new('Cloth position','FLOAT_VECTOR','POINT')
        attr.data.foreach_set('vector',coords(obj.data).ravel())

def garment_finish(mat,bsdf,finish):
    # Paint fraction, roughness, specular level, clear coat, sheen.
    paint,rough,spec,coat,sheen = {
        'Ripstop': (.31,.44,.27,.08,.19),
        'Rib knit':(.34,.72,.12,0.,.08),
        'Webbing': (.33,.67,.16,0.,.11),
        'Thread':  (.43,.63,.18,0.,.06),
        'Leather': (.33,.36,.25,.14,0.),
        'Rubber':  (.45,.78,.10,0.,0.),
        'Nickel':  (.18,.23,.50,.12,0.),
        'Enamel':  (.58,.28,.31,.44,0.),
    }[finish]
    p = bsdf.inputs
    bsdf.label = finish
    p['Roughness'].default_value = rough
    p['Specular IOR Level'].default_value = spec
    p['Coat Weight'].default_value = coat
    p['Coat Roughness'].default_value = .23
    p['Sheen Weight'].default_value = sheen
    p['Sheen Tint'].default_value = (.76,.81,1.,1.)
    p['Sheen Roughness'].default_value = .36
    if finish=='Nickel':
        p['Metallic'].default_value = .84
    tree = mat.node_tree
    def node(kind,x,y,label):
        n = tree.nodes.new('ShaderNode'+kind)
        n.location = bsdf.location + Vector((x,y))
        n.label = label
        return n
    link = tree.links.new
    def tint(factor,colour,op):
        c = p['Base Color']
        mix = node('MixRGB',-245,80,'Surface tint')
        mix.blend_type = op
        if c.is_linked:
            link(c.links[0].from_socket,mix.inputs[1])
        else:
            mix.inputs[1].default_value = c.default_value
        link(factor,mix.inputs[0])
        mix.inputs[2].default_value = (*colour,1.)
        link(mix.outputs[0],c)

    if finish in ('Nickel','Enamel'):
        # Keep a thin cool edge on the buckles and anodised blue trim.
        angle = node('LayerWeight',-515,-200,'Glancing light')
        angle.inputs['Blend'].default_value = .25
        tint(angle.outputs['Facing'],(.37,.46,.64) if finish=='Nickel' else (.085,.21,.36),'ADD')
    if finish in grain_finishes:
        attr = node('Attribute',-1640,-350,'Metres at rest')
        attr.attribute_name = 'Cloth position'
        pos = attr.outputs['Vector']
        def math(op,x,y,a,b,label):
            n = node('Math',x,y,label)
            n.operation = op
            link(a,n.inputs[0])
            if isinstance(b,(float,int)):
                n.inputs[1].default_value = b
            else:
                link(b,n.inputs[1])
            return n.outputs[0]
        if finish=='Ripstop':
            # Cross the vertical warp with a bias in plan so that the
            # reinforcement lines wrap around the sleeve in side views too.
            bias = node('VectorMath',-1420,-320,'Warp direction')
            bias.operation = 'DOT_PRODUCT'
            link(pos,bias.inputs[0])
            bias.inputs[1].default_value = (.81,.586,0)
            def thread(channel,direction,y):
                w = node('TexWave',-1170,y,direction)
                w.bands_direction = 'Z'
                w.inputs['Scale'].default_value = 79.
                w.inputs['Distortion'].default_value = .85
                w.inputs['Detail Scale'].default_value = .27
                link(channel,w.inputs['Vector'])
                return w.outputs['Fac']
            weave = math('MAXIMUM',-920,-340,thread(pos,'Weft',-320),
                         thread(bias.outputs['Value'],'Warp',-775),'Crossing')
            height = math('POWER',-675,-340,weave,6,'Reinforcement')
            tint(height,(.961,.966,.988),'MULTIPLY')
            depth = .000085
        elif finish=='Webbing':
            weave = node('TexWave',-760,-360,'Woven bands')
            weave.bands_direction = 'Z'
            weave.inputs['Scale'].default_value = 106.
            link(pos,weave.inputs['Vector'])
            height = weave.outputs['Fac']
            tint(height,(.86,.86,.89),'MULTIPLY')
            depth = .00011
        elif finish=='Rib knit':
            # An integer number of ribs closes across the hem centre seam.
            xyz = node('SeparateXYZ',-1380,-335,'Around the waist')
            link(pos,xyz.inputs[0])
            angle = math('ARCTAN2',-1150,-340,xyz.outputs['Y'],xyz.outputs['X'],'Azimuth')
            count = math('MULTIPLY',-930,-340,angle,156,'Rib count')
            height = math('SINE',-700,-340,count,0,'Knit')
            tint(height,(.64,.66,.72),'MULTIPLY')
            depth = .00023
        else:
            grain = node('TexNoise',-730,-360,'Leather grain')
            link(pos,grain.inputs['Vector'])
            grain.inputs['Scale'].default_value = 480.
            grain.inputs['Detail'].default_value = 1.6
            height = grain.outputs['Fac']
            depth = .00017
        bump = node('Bump',-265,-375,'Thread relief' if finish!='Leather' else 'Grain relief')
        bump.inputs['Distance'].default_value = depth
        bump.inputs['Strength'].default_value = .55
        link(height,bump.inputs['Height'])
        link(bump.outputs['Normal'],p['Normal'])
    return paint

# A small signed light contribution follows the animated material points.
# Keep it separate from the original paint, makeup and expression targets.
def jacket_reflection(mesh):
    x,y,z = (coords(mesh).T*1000.)
    # A broader return at the folds flanking the jaw, a smaller one on
    # the chin. Let it fall away before the mouth and the back of the neck.
    # Follow the lower contour so the reflection stays joined at the jaw.
    jaw = z-1410.-.49*abs(x)
    light = np.exp(-((jaw-6.)/20.)**2)*smooth(-6.,-55.,y)*smooth(1470.,1444.,z)
    light *= 1.-np.exp(-(x/16.)**2-((z-1437.)/12.)**2)
    return light[:,None]*(.029,.052,.071)

def lock_reflection(mesh):
    pos = coords(mesh)*1000.
    x,y,z = pos.T
    indices = np.empty(len(mesh.loops),np.int32)
    mesh.loops.foreach_get('vertex_index',indices)
    # The original texture coordinates trace the sweep of each lock.
    # Scatter the per-corner vectors into a smooth field on the vertices.
    def points(layer,channel,width):
        values = np.empty((len(layer),width),np.float32)
        layer.foreach_get(channel,values.ravel())
        if len(layer)==len(pos):
            return values
        sums = np.zeros((len(pos),width),np.float32)
        np.add.at(sums,indices,values)
        return sums/np.bincount(indices,minlength=len(pos)).clip(1)[:,None]
    u,v = points(mesh.uv_layers.active.uv,'vector',2).T
    colours = points(mesh.color_attributes[0].data,'color',4)
    n = points(mesh.corner_normals,'vector',3)
    outward = pos - (0.,0.,1534.)
    outward[:,2] = np.maximum(outward[:,2],0.)
    facing = (n*outward).sum(axis=1)/np.linalg.norm(outward,axis=1).clip(1)
    # Vary the turn slightly across locks and soften the effect as it
    # reaches the crown, the ends and the existing painted highlights.
    h = 1655.-z
    drift = np.sin(.048*x-.035*y+1.6*v)
    wave = np.cos(12.*np.pi*u+.86*drift+1.1*v)
    strand = np.cos(18.*np.pi*u+1.4*drift+.75*v)
    fold = 1.-smooth(.18,.90,facing)
    white = smooth(.12,.57,colours[:,0])
    keep = 1.-smooth(.75,.96,colours[:,1])
    cover = smooth(12.,72.,h)*smooth(.02,.31,v)
    ribbon = np.exp(-((h-168.-8.*drift-12.*n[:,2])/21.)**2)
    ribbon *= smooth(60.,115.,y+136.)*smooth(.05,.93,facing)
    trough = np.exp(-((h-125.-6.*drift)/31.)**2)
    tone = .115*ribbon-.070*trough-.146*fold+.056*wave+.020*strand
    tint = tone[:,None]*(1.,1.,.72)
    tint += smooth(140.,240.,h)[:,None]*(-.040,-.026,.029)
    lining = np.exp(-((h-212.)/36.)**2)*(.48+.30*wave+.22*(1.-fold))
    delta = white[:,None]*tint + ((1.-white)*lining)[:,None]*(.014,.029,.057)
    return delta*(cover*keep)[:,None]

def iris_light(mesh):
    # The two painted irises have slightly different UV offsets. Keep
    # the highlight on the existing reflection and the pupil clear.
    uv = np.empty((len(mesh.loops),2),np.float32)
    mesh.uv_layers.active.uv.foreach_get('vector',uv.ravel())
    indices = np.empty(len(mesh.loops),np.int32)
    mesh.loops.foreach_get('vertex_index',indices)
    points = np.empty((len(mesh.vertices),2),np.float32)
    points[indices] = uv
    u,v = points.T
    left = mesh.materials[0].name.endswith('L')
    dx = (u-(.489 if left else .499))/.263
    dy = ((1.-v)-.443)/.421
    r = np.hypot(dx,dy)
    light = np.exp(-((r-.67)/.236)**2)*smooth(.08,.55,dy)
    lower = light[:,None]*(.005,.107,.078)
    glint = ((u-(.402 if left else .409))/.024)**2+((v-(.598 if left else .592))/.027)**2
    flash = (np.exp(-.9*glint)+.085*np.exp(-.16*glint))[:,None]*(.56,.65,.82)
    under_lid = smooth(-.12,-.48,dy)*(1.-smooth(.69,1.,r))
    return lower+flash-under_lid[:,None]*(.002,.005,.021)

def white_light(mesh):
    # Detect the return to the inner corner on each new curved row,
    # starting at the lash root. The gradient follows the blink.
    x = coords(mesh)[:,0]
    rows = np.cumsum(np.abs(np.diff(x,prepend=x[0]))>.5*np.ptp(x))
    rows = rows/max(1,rows[-1])
    contact = np.exp(-(rows/.144)**2)
    light = np.exp(-((rows-.42)/.25)**2)
    return light[:,None]*(.065,.074,.043)-contact[:,None]*(.17,.16,.10)

def lash_light(mesh):
    pigment = np.empty((len(mesh.vertices),4),np.float32)
    mesh.color_attributes[0].data.foreach_get('color',pigment.ravel())
    # Preserve the high blue crease. Reinforce the contacts on the
    # curved edge immediately above the sclera.
    strength = 1.-smooth(.05,.20,pigment[:,2])
    return -pigment[:,:3]*strength[:,None]*(.24,.29,.29)

def face_light(mesh):
    x,y,z = coords(mesh).T*1000.
    face = smooth(-18.,-78.,y)*smooth(1545.,1509.,z)*smooth(1415.,1446.,z)
    arch = np.exp(-((abs(x)-33.)/26.)**2-((z-1472.)/21.)**2)
    mouth = np.exp(-(x/19.)**2-((z-1439.)/10.)**2)
    # Carry the same fill onto overlapping lid ribbons. A gentle
    # falloff over the eye socket leaves the original makeup distinct.
    orbit = np.exp(-((z-1496.)/11.)**2)*smooth(10.,29.,abs(x))
    lift = face*(.55+.64*arch)*(1.-mouth)*(1.-.83*orbit)
    return lift[:,None]*(.021,.052,.054)

eye_lights = {'Iris • aurora':iris_light,'Sclera':white_light,'Liner • arch':lash_light}

reflected = {}
lighting = {'LockLight':1., 'FaceLight':1., 'EyeLight':1., 'JacketBounce':.4}
for key,amount in lighting.items():
    rig[key] = amount
    rig.id_properties_ui(key).update(default=amount,min=0.,max=1.)

def attach_light(obj,key,light):
    delta = np.asarray(light(obj.data),dtype=np.float32)
    attr = obj.data.attributes.new(key,'FLOAT_VECTOR','POINT')
    attr.data.foreach_set('vector',delta.ravel())
    reflected.setdefault(obj.active_material,{})[key] = light

for o in meshes:
    mat = o.active_material
    part = o.name.split('.')[0]
    if mat.get('kind')=='hair' and not mat.name.startswith('Hair • silk glaze'):
        attach_light(o,'LockLight',lock_reflection)
    if part in eye_lights:
        attach_light(o,'EyeLight',eye_lights[part])
    if o.name=='Head shell':
        attach_light(o,'JacketBounce',jacket_reflection)
    if part in ('Head shell','Lid • lower rim','Lid • vermilion','Crease'):
        attach_light(o,'FaceLight',face_light)

def add_portrait_light(mat,p,key,index):
    tree = mat.node_tree
    colour = p.inputs['Base Color']
    source_colour = colour.links[0].from_socket
    field = tree.nodes.new('ShaderNodeAttribute')
    field.attribute_name = key
    field.label = 'Reflected light'
    field.location = p.location + Vector((-545,-275-360*index))
    add = tree.nodes.new('ShaderNodeMixRGB')
    add.blend_type = 'ADD'
    add.name = key
    add.label = {'LockLight':'Silver locks','JacketBounce':'White parka',
                 'FaceLight':'Soft fill','EyeLight':'Iris and lash contact'}[key]
    add.location = p.location + Vector((-247,-154-360*index))
    tree.links.new(source_colour,add.inputs[1])
    tree.links.new(field.outputs['Vector'],add.inputs[2])
    tree.links.new(add.outputs[0],colour)
    d = add.inputs[0].driver_add('default_value').driver
    d.type = 'SCRIPTED'
    for prop in ([key,'Jacket'] if key=='JacketBounce' else [key]):
        variable = d.variables.new()
        variable.name = prop.lower()
        variable.type = 'SINGLE_PROP'
        variable.targets[0].id = rig
        variable.targets[0].data_path = '["'+prop+'"]'
    d.expression = 'jacketbounce * jacket' if key=='JacketBounce' else key.lower()

portrait_mats = {m.name:tuple(keys) for m,keys in reflected.items()}

# Keep the entire glTF tint × vertex colour × texture graph. Blend the paint
# back over the lit surface to preserve the illustration's local contrast.
for mat in {o.active_material for o in meshes}:
    kind = mat.get('kind')
    tree = mat.node_tree
    p = next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    dst = next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
    c = p.inputs['Base Color']
    finish = finish_for(mat)
    if finish:
        strength = garment_finish(mat,p,finish)
    if mat.name in red_materials:
        blue = c.links[0].from_socket
        alternate = tree.nodes.new('ShaderNodeVertexColor')
        alternate.layer_name = red_layer
        alternate.location = p.location + Vector((-660,375))
        mix = tree.nodes.new('ShaderNodeMixRGB')
        mix.name = 'RedShadow'
        mix.label = 'Eyes • blue or red'
        mix.location = p.location + Vector((-285,325))
        tree.links.new(blue,mix.inputs[1])
        tree.links.new(alternate.outputs[0],mix.inputs[2])
        tree.links.new(mix.outputs[0],c)
        driver = mix.inputs[0].driver_add('default_value').driver
        driver.type = 'AVERAGE'
        v = driver.variables.new()
        v.type = 'SINGLE_PROP'
        v.targets[0].id = rig
        v.targets[0].data_path = '["RedShadow"]'
    for index,key in enumerate(reflected.get(mat,())):
        add_portrait_light(mat,p,key,index)
    paint = tree.nodes.new('ShaderNodeEmission')
    paint.label = 'Original paint'
    paint.location = p.location + Vector((0,235))
    if c.is_linked:
        tree.links.new(c.links[0].from_socket,paint.inputs[0])
    else:
        paint.inputs[0].default_value = c.default_value
    if not finish:
        p.inputs['Specular IOR Level'].default_value = {
            'metal':.44,'blue':.22,'leather':.14,'cloth':.09,'hair':.08}.get(kind,.03)
        if kind=='hair':
            p.inputs['Sheen Tint'].default_value = (1.,.77,.64,1.)
            p.inputs['Sheen Weight'].default_value = .17
            p.inputs['Sheen Roughness'].default_value = .31
        elif kind=='blue':
            p.inputs['Coat Weight'].default_value = .38
            p.inputs['Coat Roughness'].default_value = .20
        elif kind=='metal' and not mat.name.startswith('Barrette'):
            p.inputs['Metallic'].default_value = .79
            p.inputs['Roughness'].default_value = .28
        strength = {'face':.94,'eye':1.,'ink':1.,'unlit':1.,'hair':.57,'skin':.73,
                    'stocking':.59,'metal':.29,'leather':.42,'blue':.71}.get(kind,.45)
    if strength==1.:
        tree.links.new(paint.outputs[0],dst.inputs[0])
    else:
        mix = tree.nodes.new('ShaderNodeMixShader')
        mix.location = p.location + Vector((325,125))
        mix.inputs[0].default_value = strength
        mix.label = 'Paint retention'
        dst.location = mix.location + Vector((250,0))
        tree.links.new(p.outputs[0],mix.inputs[1])
        tree.links.new(paint.outputs[0],mix.inputs[2])
        tree.links.new(mix.outputs[0],dst.inputs[0])
    if hasattr(mat.cycles,'emission_sampling'):
        mat.cycles.emission_sampling='NONE'

# Separate the visible sky from the bounce light. The contact surface uses
# the same screen-space colour so there is no horizon across the character.
def sky(tree):
    window = tree.nodes.new('ShaderNodeTexCoord')
    split = tree.nodes.new('ShaderNodeSeparateXYZ')
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    window.location,split.location,ramp.location = (-1230,-90),(-1010,-90),(-790,-90)
    ramp.color_ramp.interpolation = 'EASE'
    ramp.color_ramp.elements[0].color = (.81,.71,.79,1.)
    ramp.color_ramp.elements[1].color = (.18,.25,.48,1.)
    tree.links.new(window.outputs['Window'],split.inputs[0])
    tree.links.new(split.outputs['Y'],ramp.inputs[0])
    return ramp.outputs[0]

world = scene.world = bpy.data.worlds.new('Porcelain')
tree = world.node_tree
path = tree.nodes.new('ShaderNodeLightPath')
path.location = (-790,360)
background = tree.nodes.new('ShaderNodeMixRGB')
background.location = (-430,250)
background.inputs[1].default_value = (.39,.41,.56,1.)
tree.links.new(path.outputs['Is Camera Ray'],background.inputs[0])
tree.links.new(sky(tree),background.inputs[2])
tree.links.new(background.outputs[0],tree.nodes['Background'].inputs[0])

# A camera-only contact shadow follows the deformed soles and toe roll.
ground = bpy.data.curves.new('Contact shadow','CURVE')
ground.dimensions = '2D'
ground.fill_mode = 'BOTH'
edge = ground.splines.new('POLY')
edge.points.add(3)
for p,(x,y) in zip(edge.points,[(-2,-2),(2,-2),(2,2),(-2,2)]):
    p.co = (x,y,0,1)
edge.use_cyclic_u = True
shadow = bpy.data.objects.new(ground.name,ground)
studio.objects.link(shadow)
shadow.location.z = -.001
shadow.visible_shadow = shadow.visible_glossy = shadow.visible_diffuse = False
shadow.hide_select = True
mat = bpy.data.materials.new('Boot contact')
ground.materials.append(mat)
mat.cycles.emission_sampling = 'NONE'
tree = mat.node_tree
tree.nodes.clear()
occlusion = tree.nodes.new('ShaderNodeAmbientOcclusion')
occlusion.location = (-745,325)
occlusion.samples = 24
occlusion.inputs['Distance'].default_value = .32
tint = tree.nodes.new('ShaderNodeMixRGB')
tint.location = (-395,85)
tint.inputs[1].default_value = (.15,.15,.27,1.)
tree.links.new(occlusion.outputs['AO'],tint.inputs[0])
tree.links.new(sky(tree),tint.inputs[2])
paint = tree.nodes.new('ShaderNodeEmission')
paint.location = (-140,85)
out = tree.nodes.new('ShaderNodeOutputMaterial')
out.location = (95,85)
tree.links.new(tint.outputs[0],paint.inputs[0])
tree.links.new(paint.outputs[0],out.inputs['Surface'])

def aim(d,loc,z):
    obj = bpy.data.objects.new(d.name,d)
    studio.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector((0,0,z))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return obj

for name,loc,energy,tint,size in [
        ('Soft daylight',(-1.85,-2.55,3.2),76,(1.,.91,.95),2.9),
        ('Cool edge',(1.5,1.,2.4),22,(.53,.72,1.),1.5),
        ('Rose edge',(-1.3,.9,2.2),18,(1.,.59,.41),1.1)]:
    light = bpy.data.lights.new(name,'AREA')
    light.color,light.energy,light.size = tint,energy,size
    light.shape = 'DISK'
    aim(light,loc,1.05)
camera_views = [
    ('Standing',(1.3,-5.,1.09),.815,1.87),
    ('Walk',(3.5,-3.57,.98),.806,1.86),
    ('Run',(4.455,-2.27,1.04),.795,1.83),
    ('Profile',(5.,0.,.81),.81,1.90),
    ('Front',(0.,-5.,.81),.81,1.90),
    ('Rear',(0.,5.,.81),.81,1.90),
    ('Boots',(4.,-.034,.31),.31,.732),
    ('Portrait',(.84,-2.,1.53),1.45,.49),
    ('Jacket front',(0.,-5.,1.115),1.115,1.02),
    ('Jacket profile',(5.,0.,1.115),1.115,1.02),
    ('Jacket rear',(0.,5.,1.115),1.115,1.02)]
for title,loc,z,span in camera_views:
    camera = bpy.data.cameras.new(title)
    camera.sensor_fit = 'VERTICAL'
    camera.display_size = .11
    camera.lens = camera.sensor_height*(Vector(loc)-Vector((0,0,z))).length/span
    if title in ('Front','Profile','Rear','Boots') or title.startswith('Jacket '):
        camera.type = 'ORTHO'
        camera.ortho_scale = span
    obj = aim(camera,loc,z)
    if title in ('Boots','Portrait'):
        # Keep a fixed horizon and a constant focal length. The boot
        # inspection camera follows only fore/aft movement to reveal lift.
        follow = obj.constraints.new('COPY_LOCATION')
        follow.target = rig
        follow.subtarget = 'LeftFoot' if title=='Boots' else 'Head'
        follow.use_offset = True
        if title=='Boots':
            follow.use_x = follow.use_z = False
        else:
            obj.location -= rig.data.bones['Head'].head_local
    if title=='Walk':
        scene.camera = obj

bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
for screen in bpy.data.screens:
    views = [a for a in screen.areas if a.type=='VIEW_3D']
    profile = min(views,key=lambda a:a.x) if screen.name=='Animation' and len(views)>1 else None
    for area in screen.areas:
        space = area.spaces.active
        if screen.name=='Animation' and area.ui_type=='DOPESHEET':
            space.mode = 'ACTION'
            space.show_markers = space.show_pose_markers = True
        if area.type=='PROPERTIES' and screen.name=='Layout':
            space.context = 'OBJECT'
        if area.type=='VIEW_3D':
            if area == profile:
                space.use_local_camera = True
                space.camera = bpy.data.objects['Profile']
            space.overlay.show_overlays = False
            space.shading.type = 'MATERIAL'
            space.shading.use_scene_world = True
            space.shading.use_scene_lights = True
            space.region_3d.view_perspective = 'CAMERA'
            space.region_3d.view_camera_zoom = 14
            space.region_3d.view_location = (0,0,.83)
            space.region_3d.view_distance = 2.3
play('Walk')
prepare_workspace(scene,rig)
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True,relative_remap=False)

# Test the saved file, then discard the temporary pose without resaving.
bpy.ops.wm.open_mainfile(filepath=str(dest),load_ui=True,use_scripts=False)
scene = bpy.context.scene
rig = bpy.context.view_layer.objects.active
assert rig.type=='ARMATURE' and set(rig.pose.bones.keys())==joints
assert all(rig[k]==0 for k in controls if k not in muscles)
assert not bpy.data.libraries and not bpy.utils.blend_paths()
assert all(i.packed_file for i in bpy.data.images if i.source=='FILE')
assert all(bpy.data.objects[k].data.color_attributes[0].data_type=='FLOAT_COLOR' for k in ['Head shell','Body'])
meshes = [o for o in scene.objects if o.type=='MESH']
# Check the saved cloth coordinates before testing the animated rig.
for obj in meshes:
    finish = finish_for(obj.active_material)
    if not finish:
        continue
    tree = obj.active_material.node_tree
    bsdf = next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    assert bsdf.label==finish
    if finish in grain_finishes:
        assert bsdf.inputs['Normal'].is_linked
        saved = np.empty((len(obj.data.vertices),3),np.float32)
        obj.data.attributes['Cloth position'].data.foreach_get('vector',saved.ravel())
        assert np.array_equal(saved,coords(obj.data)),obj.name
assert scene.render.fps == 60 and scene.render.fps_base == 1
assert (scene.frame_start, scene.frame_end, scene.frame_current) == (0,cycles['Walk']-1,0)
assert rig.animation_data.action == bpy.data.actions['Walk']
assert rig.animation_data.action_slot == rig.animation_data.action.slots[0]
assert all(track.mute for track in rig.animation_data.nla_tracks)
assert scene.camera == bpy.data.objects['Walk']
assert bpy.data.objects['Boots'].constraints[0].subtarget == 'LeftFoot'
assert bpy.data.objects['Portrait'].constraints[0].subtarget == 'Head'
garments = [o for o in meshes if o.get('wardrobe')=='jacket']
cuffs = [o for o in meshes if o.get('wardrobe')=='halter']
assert (len(garments),len(cuffs)) == (outfit_counts['jacket'],outfit_counts['halter'])

# Verify the saved controls including intermediate values, the outfit
# switch and the saved defaults used in the portrait renders.
saved_lights = set()
for o in meshes:
    for prop in portrait_mats.get(o.active_material.name,()):
        delta = np.empty_like(coords(o.data))
        o.data.attributes[prop].data.foreach_get('vector',delta.ravel())
        assert np.isfinite(delta).all() and np.max(abs(delta))>0.
        if prop=='JacketBounce':
            assert not np.any(delta[coords(o.data)[:,2]>=1.47])
        saved_lights.add(prop)

def check_portrait():
    for name,properties in portrait_mats.items():
        for prop in properties:
            add = bpy.data.materials[name].node_tree.nodes[prop]
            expected = 0. if prop=='JacketBounce' and not rig['Jacket'] else rig[prop]
            assert abs(add.inputs[0].default_value-expected)<1.e-6,(name,prop,expected)
            assert add.inputs[2].is_linked and add.outputs[0].is_linked

assert saved_lights==set(lighting)
assert all(abs(rig[k]-value)<1.e-6 for k,value in lighting.items())
check_portrait()
for amount in (0.,.62,1.,None):
    for prop,default in lighting.items():
        rig[prop] = default if amount is None else amount
    rig.update_tag()
    bpy.context.view_layer.update()
    check_portrait()

def check_outfit(wear):
    check_portrait()
    assert bool(rig['Jacket']) == wear
    for o in garments+cuffs:
        show = wear == (o['wardrobe']=='jacket')
        assert o.visible_get()==show and o.hide_render!=show and o.hide_viewport!=show,(o.name,show)
        assert all(curve.driver.is_valid for curve in o.animation_data.drivers),o.name

def set_outfit(wear):
    rig['Jacket'] = wear
    rig.update_tag()
    bpy.context.view_layer.update()
    check_outfit(wear)

check_outfit(True)
set_outfit(False)
set_outfit(True)
graph = bpy.context.evaluated_depsgraph_get()
assert len(red_parts)==3
assert not rig['RedShadow']
for name,red in red_parts.items():
    layer = bpy.data.objects[name].data.color_attributes[red_layer]
    values = np.empty((len(layer.data),4),np.float32)
    layer.data.foreach_get('color',values.ravel())
    assert np.array_equal(values[:,:3],red)
for use_red in (True,False):
    rig['RedShadow'] = use_red
    rig.update_tag()
    bpy.context.view_layer.update()
    for name in red_materials:
        tree = bpy.data.materials[name].node_tree
        assert tree.nodes['RedShadow'].inputs[0].default_value == float(use_red),name

# Compare complete deformed vertices after the signed shape deltas and
# weighted bone matrices have both been applied, in Blender's Z-up frame.
prim = body_mesh['primitives'][0]
# Compare each reopened map with the packed bytes. Blender stores UVs per
# loop and measures V from the bottom, while glTF starts at the top.
def check_texture(obj,p):
    material = doc['materials'][p['material']]['pbrMetallicRoughness']
    image_slot = doc['textures'][material['baseColorTexture']['index']]['source']
    image_view = doc['bufferViews'][doc['images'][image_slot]['bufferView']]
    start = json_length+28+image_view.get('byteOffset',0)
    png = data[start:start+image_view['byteLength']]
    images = [node.image for node in obj.active_material.node_tree.nodes
              if node.type=='TEX_IMAGE' and node.outputs['Color'].is_linked]
    assert len(images)==1 and images[0].packed_file and images[0].packed_file.data==png,obj.name
    uv = samples(p['attributes']['TEXCOORD_0']).copy()
    uv[:,1] = 1-uv[:,1]
    loop_indices = np.empty(len(obj.data.loops),np.int32)
    loop_uv = np.empty((len(loop_indices),2),np.float32)
    obj.data.loops.foreach_get('vertex_index',loop_indices)
    obj.data.uv_layers.active.uv.foreach_get('vector',loop_uv.ravel())
    uv_error = float(np.abs(loop_uv-uv[loop_indices]).max())
    assert uv_error<1e-6,(obj.name,uv_error)

body_obj = bpy.data.objects['Body']
check_texture(body_obj,prim)
iris_maps = set()
for node in doc['nodes']:
    if node.get('name') in ('Iris • aurora.L','Iris • aurora.R'):
        iris_primitive = doc['meshes'][node['mesh']]['primitives'][0]
        iris_maps.add(node['name'])
        check_texture(bpy.data.objects[node['name']],iris_primitive)
assert len(iris_maps)==2
base_xyz = samples(prim['attributes']['POSITION'])
joint_ids = samples(prim['attributes']['JOINTS_0'])
joint_weights = samples(prim['attributes']['WEIGHTS_0'])
deltas = np.stack([samples(target['POSITION']) for target in prim['targets']])
inverse = samples(skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)

def body_error(world,weights):
    palette = np.stack([world[i] for i in skin['joints']]) @ inverse
    rest = base_xyz + np.einsum('i,ijk->jk',weights,deltas)
    return skin_error(body_obj,palette,rest,joint_ids,joint_weights)

def skin_error(obj,palette,rest,joint_ids,joint_weights):
    expected = np.zeros_like(rest)
    for j in range(4):
        v = joint_weights[:,j]
        if not np.any(v):
            continue
        m = palette[joint_ids[:,j]]
        expected += v[:,None] * (np.einsum('ijk,ik->ij',m[:,:3,:3],rest)+m[:,:3,3])
    obj = obj.evaluated_get(graph)
    transform = np.asarray(obj.matrix_world)
    observed = coords(obj.data) @ transform[:3,:3].T + transform[:3,3]
    return float(np.linalg.norm(observed-expected,axis=1).max())

# Compare every panel, sleeve, buckle and tether vertex with the GLB
# after reopening. Handle both normalized integer and float skin weights.
panels = []
for o in garments:
    node = doc['nodes'][o['garmentNode']]
    assert node['extras']['wardrobe']=='jacket'
    p = doc['meshes'][node['mesh']]['primitives'][0]
    a = p['attributes']
    assert not p.get('targets')
    w = samples(a['WEIGHTS_0'])
    if doc['accessors'][a['WEIGHTS_0']].get('normalized'):
        w = w.astype(np.float32) / np.iinfo(w.dtype).max
    panels.append((o,samples(a['POSITION']),samples(a['JOINTS_0']),w))

def jacket_error(world):
    if not panels:
        return 0.
    palette = np.stack([world[i] for i in skin['joints']]) @ inverse
    return max(skin_error(o,palette,rest,j,w) for o,rest,j,w in panels)

# Compare the reopened poses to the glTF joint hierarchy, independently of
# Blender's bone roll, including subframes and the loop endpoint.
def check_action(name, end):
    clip = clips[name]
    action = rig.animation_data.action
    curves = action.layers[0].strips[0].channelbags[0].fcurves
    assert np.allclose(action.curve_frame_range, [0,end])
    assert action.use_fake_user and action.use_cyclic
    tracks = body_tracks(clip)
    channels = {}
    count = doc['accessors'][clip['samplers'][0]['input']]['count']
    frames = np.linspace(0,end,count)
    for channel in clip['channels']:
        sampler = clip['samplers'][channel['sampler']]
        target = channel['target']
        times = samples(sampler['input'])[:,0]
        assert sampler.get('interpolation','LINEAR')=='LINEAR'
        if target['path']!='weights':
            assert np.allclose(60*times,frames)
            channels[target['node'],target['path']] = samples(sampler['output'])
    assert len(curves)==sum(v.shape[1] for v in channels.values())+len(tracks)
    for curve in curves:
        keys = curve.keyframe_points
        assert all(k.interpolation=='LINEAR' for k in keys)
        key=curve.data_path[2:-2] if curve.data_path.startswith('["') else None
        grid=tracks[key][0] if key in tracks else frames
        assert np.allclose([k.co.x for k in keys],grid)
        if key in tracks:
            assert np.allclose([k.co.y for k in keys],tracks[key][1])
    probes = [o for o in meshes if o.name=='Head shell' or o.name.startswith('Boot / rubber')]
    peak, rotation, motion = 0., 0., 0.
    basis = Matrix.Rotation(np.pi/2,4,'X')
    # The rig builder emits translation-only bind transforms. Remove the
    # Blender edit-bone orientation before comparing all three rotated axes.
    bind = {b.name:b.matrix_local.to_3x3().transposed() @ basis.to_3x3() for b in rig.data.bones}
    world = {}
    tests = set(np.rint(np.linspace(0,count-1,13)).astype(int))
    body_peak = jacket_peak = 0.
    def visit(i,parent):
        nonlocal peak, rotation
        node = doc['nodes'][i]
        pos = channels[i,'translation'][t] if (i,'translation') in channels else node['translation']
        rot = channels[i,'rotation'][t] if (i,'rotation') in channels else (0,0,0,1)
        mat = parent @ Matrix.LocRotScale(Vector(pos),Quaternion((rot[3],*rot[:3])),None)
        if t in tests:
            world[i] = np.asarray(mat,dtype=np.float32)
        bone = rig.pose.bones[node['name']]
        peak = max(peak,(bone.head-mat.translation).length)
        axes = bone.matrix.to_3x3() @ bind[bone.name] - mat.to_3x3()
        rotation = max(rotation,*(axis.length for axis in axes.col))
        for child in node.get('children',[]):
            visit(child,mat)
    assert all(len(bindings[k])==1 for k in muscles)
    shapes = {k:bpy.data.objects[bindings[k][0]].data.shape_keys for k in muscles}
    for t,frame in enumerate(frames):
        scene.frame_set(int(frame),subframe=frame%1)
        visit(skin['skeleton'],basis)
        shape_weights = []
        for key,(grid,expected) in tracks.items():
            block = shapes[key].evaluated_get(graph).key_blocks[key]
            value = float(np.interp(frame,grid,expected))
            shape_weights.append(value)
            assert abs(value-rig[key])<1e-5,(name,frame,key,value,rig[key])
            # Blender snaps driven values near zero and both signed endpoints.
            tolerance = 1e-4 if block.value==round(value) else 1e-5
            assert abs(value-block.value)<tolerance,(name,frame,key,value,block.value)
        if t in tests:
            current = body_error(world,np.asarray(shape_weights,dtype=np.float32))
            assert current<5e-5,(name,frame,current)
            body_peak = max(body_peak,current)
            jacket_peak = max(jacket_peak,jacket_error(world))
            assert jacket_peak<5e-5,(name,frame,jacket_peak)
        xyz = np.vstack([coords(o.evaluated_get(graph).data) for o in probes])
        if t==0:
            start = xyz
        shift = float(np.linalg.norm(xyz-start,axis=1).max())
        motion = max(motion,shift)
    assert peak<5e-6 and rotation<1e-5 and shift<5e-6 and motion>1e-4,(name,peak,rotation,shift,motion)
    markers = {m.name:m.frame for m in action.pose_markers}
    if name!='Idle':
        assert len(markers)==4 and markers['Left contact']==0 and markers['Right contact']==end//2
    return max(body_peak,jacket_peak)

playback = {}
for name,end in cycles.items():
    if name!='Walk':
        neutral()
        play(name)
    playback[name] = check_action(name,end)
# Reopen and switch directly from the final locomotion clip to each
# full-body still. Compare every joint and every skinned body vertex.
still_report = {}
for name, transforms in stills.items():
    action = bpy.data.actions[name]
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    scene.frame_set(0)
    world = {i:up @ Matrix(np.asarray(transforms[doc['nodes'][i]['name']]['world']).reshape(4,4).T.tolist())
             for i in skin['joints']}
    offsets = []
    for i, mat in world.items():
        b = rig.pose.bones[doc['nodes'][i]['name']]
        offsets.append((b.head-mat.translation).length)
    actual = bpy.data.objects['Body'].data.shape_keys.evaluated_get(graph)
    values = np.array([float(k==name) for k in muscles],dtype=np.float32)
    assert np.allclose([actual.key_blocks[k].value for k in muscles],values)
    delta = body_error(world,values)
    assert max(offsets)<5e-6 and delta<5e-5,(name,max(offsets),delta)
    error = jacket_error(world)
    assert error<5e-5,(name,error)
    still_report[name] = max(delta,error)
neutral()
peak = 0.
for o in meshes:
    mods = [m for m in o.modifiers if m.type=='ARMATURE' and m.object==rig]
    assert len(mods)==1 and mods[0].show_viewport and mods[0].show_render,o.name
    base_positions = coords(o.data)
    if o.hide_viewport:
        continue
    deformed = coords(o.evaluated_get(graph).data)
    peak = max(peak,float(np.linalg.norm(base_positions-deformed,axis=1).max()))
set_outfit(False)
for o in cuffs:
    diff = coords(o.data)-coords(o.evaluated_get(graph).data)
    peak = max(peak,float(np.linalg.norm(diff,axis=1).max()))
set_outfit(True)
assert peak<2e-6,peak
for key,names in bindings.items():
    goal=-.75 if key in muscles else 1.
    rig[key]=goal
    rig.update_tag()
    bpy.context.view_layer.update()
    for name in names:
        blocks = bpy.data.objects[name].data.shape_keys.evaluated_get(graph).key_blocks
        assert abs(blocks[key].value-goal)<1e-6,(key,name)
    rig[key]=0.
    rig.update_tag()
bpy.context.view_layer.update()
bone = rig.pose.bones['Head']
bone.rotation_mode='XYZ'
bone.rotation_euler.z=.18
bpy.context.view_layer.update()
head = bpy.data.objects['Head shell']
delta = float(np.linalg.norm(coords(head.data)-coords(head.evaluated_get(graph).data),axis=1).max())
assert delta>.005,delta
bone.rotation_euler.z=0.
bone.rotation_mode='QUATERNION'
bpy.context.view_layer.update()
assert np.max(np.abs(coords(head.data)-coords(head.evaluated_get(graph).data)))<2e-6

error = max(*playback.values(), *still_report.values())
print(f'Verified {dest} • {len(joints)} bones, {len(muscles)} correctives, '
      f'{len(clips)} loops, {len(stills)} poses, maximum skin error {error:.3g} m')
