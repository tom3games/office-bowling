# 写実の会社員を1体作って GLB に書き出す
# BLENDER_USER_RESOURCES=<_assets>/_tools/blender-mpfb blender -b -P make_human.py -- 出力.glb 肌 髪 服 靴 体重 年齢 筋肉 減らす割合
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
out, skin, hair, cloth, shoe = a[:5]
weight, age, muscle, ratio = [float(x) for x in a[5:9]]
H = os.path.expanduser('~/Desktop/claudecode/_assets/makehuman')
bpy.ops.preferences.addon_enable(module='bl_ext.blender_org.mpfb')
from bl_ext.blender_org.mpfb.services.humanservice import HumanService as S
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
m = dict(gender=1.0, age=age, muscle=muscle, weight=weight, proportions=.5, height=.42, cupsize=.5, firmness=.5,
         race=dict(asian=1.0, caucasian=0.0, african=0.0))
h = S.create_human(macro_detail_dict=m, scale=0.1)
rig = S.add_builtin_rig(h, 'game_engine')
S.set_character_skin(f'{H}/skins/{skin}/{skin}.mhmat', h, skin_type='GAMEENGINE')
assets = [('Eyes', 'eyes/low-poly/low-poly'), ('Eyebrows', 'eyebrows/eyebrow001/eyebrow001')]
if hair != 'none':
    assets.append(('Hair', f'hair/{hair}/{hair}'))
assets += [('Clothes', f'clothes/{cloth}/{cloth}'), ('Clothes', f'clothes/{shoe}/{shoe}')]
for t, n in assets:
    try:
        S.add_mhclo_asset(f'{H}/{n}.mhclo', h, asset_type=t, subdiv_levels=0, material_type='GAMEENGINE')
    except Exception as e:
        print('MP fail', n, repr(e)[:200])

for o in list(bpy.data.objects):
    if o.type != 'MESH':
        continue
    bpy.context.view_layer.objects.active = o
    if o.data.shape_keys:
        o.shape_key_add(name='mix', from_mix=True)
        kb = o.data.shape_keys.key_blocks
        while len(kb) > 1:
            o.shape_key_remove(kb[0])
        o.shape_key_remove(kb[0])
    for md in list(o.modifiers):
        if md.type == 'ARMATURE':
            continue
        try:
            bpy.ops.object.modifier_apply(modifier=md.name)
        except Exception as e:
            print('MP apply fail', o.name, md.name, repr(e)[:120])
    if ratio < 0.999 and len(o.data.polygons) > 600:
        d = o.modifiers.new('dec', 'DECIMATE')
        d.ratio = ratio
        while o.modifiers.find('dec') > 0:
            bpy.ops.object.modifier_move_up(modifier='dec')
        bpy.ops.object.modifier_apply(modifier='dec')
    print('MP', o.name, len(o.data.polygons), [x.name for x in o.data.materials])

for img in bpy.data.images:
    if img.size[0] > 512:
        img.scale(512, 512)
print('MP rig', rig.name, [b.name for b in rig.data.bones])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=False, export_morph=False,
                          export_image_format='WEBP', export_skins=True, use_selection=False)
print('MP done', out)
