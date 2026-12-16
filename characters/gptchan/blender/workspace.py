"""Prepare GP-chan's Blender workspace and embedded Korean guide."""
from pathlib import Path
import bpy

TITLE = 'GP-chan • 사용 안내'
HELP = {
    'Jacket':'재킷과 소매를 표시합니다. 끄면 홀터넥 차림에 맞는 손목 장식이 나타납니다.',
    'RedShadow':'붉은색 아이섀도를 적용합니다. 끄면 푸른색으로 돌아옵니다.',
    'LockLight':'은빛 머리카락의 결, 안쪽 푸른 머리카락의 반사광을 조절합니다.',
    'FaceLight':'볼과 눈꺼풀에 닿는 부드러운 빛을 조절합니다.',
    'EyeLight':'홍채의 푸른빛과 반사광, 눈꺼풀 아래의 그림자를 조절합니다.',
    'JacketBounce':'재킷을 입었을 때 턱과 볼에 반사되는 빛을 조절합니다.',
    'Blink':'두 눈을 함께 감습니다.',
    'BrowLiftLeft':'왼쪽 눈썹을 올립니다.',
    'BrowLiftRight':'오른쪽 눈썹을 올립니다.',
    'BrowKnit':'눈썹을 안쪽으로 모읍니다.',
    'WinkLeft':'왼쪽 눈을 감습니다.',
    'WinkRight':'오른쪽 눈을 감습니다.',
    'LipPress':'입술을 다물고 입꼬리를 내립니다.',
    'Squint':'아래 눈꺼풀과 볼을 올려 눈을 가늘게 뜹니다.',
    'HalfSmile':'왼쪽 입꼬리와 볼을 올립니다.',
    'HalfSmileRight':'오른쪽 입꼬리와 볼을 올립니다.',
    'RoundLips':'살짝 벌린 입을 둥글게 오므립니다.',
    'PartLips':'턱을 내리고 입술을 벌립니다.',
    'Smile':'양쪽 입꼬리를 올립니다.',
}

def prepare_workspace(scene,rig):
    # Blender writes the whole fixed-size buffer, including bytes beyond
    # the new string terminator. Clear any previous user-specific tail.
    scene.name = '_' * 62
    scene.name = 'GP-chan'
    scene['design'] = 'GP-chan'
    scene.render.filepath = '//GP-chan-preview.png'
    for key,description in HELP.items():
        rig.id_properties_ui(key).update(description=description)
    guide = bpy.data.texts.get(TITLE) or bpy.data.texts.new(TITLE)
    guide.from_string(Path(__file__).with_name('guide.txt').read_text(encoding='utf-8'))
    guide.cursor_set(0)
    guide.use_fake_user = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type=='TEXT_EDITOR':
                    space.text = guide
                    space.show_word_wrap = True
                    space.show_line_numbers = False
                    space.top = 0
                if space.type=='FILE_BROWSER' and space.params:
                    # A startup workspace may carry the author's home directory.
                    space.params.directory = b'//' + b' ' * 1018
                    space.params.directory = b'//'
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        for node in mat.node_tree.nodes:
            if node.type=='TEX_IMAGE' and node.image:
                node.image.name = mat.name + ' • Texture'
    bpy.ops.file.pack_all()
