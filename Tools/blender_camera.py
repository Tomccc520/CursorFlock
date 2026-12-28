"""
@copyright Tomda (https://www.tomda.top)
@copyright UIED技术团队 (https://fsuied.com)
@author UIED技术团队
@createDate 2026-12-28
"""
import bpy
import math
import sys
from pathlib import Path

# 仅限独立后台进程生成示例，避免清空用户正在编辑的场景。
if not bpy.app.background or bpy.data.filepath or '--' not in sys.argv:
    raise RuntimeError('请在空白后台实例中指定新文件路径')
dest = Path(sys.argv[sys.argv.index('--') + 1]).absolute()
if dest.exists() or dest.suffix != '.blend':
    raise ValueError('请指定不存在的 .blend 示例路径')
bpy.ops.wm.read_factory_settings(use_empty=True)
cream='fff4d8'
foam='8cddcc'
teal='139b98'
night='172433'
graphite='334659'
blue='4774cf'
orange='ff5526'
gold='ffba29'
silver='ced9d6'
mats={}

def finish(name, color, bevel=0):
    """给可独立编辑的零件记录装配顺序，复用具有相同色值的材质。"""
    obj=bpy.context.object
    obj.name=name
    obj['flock_order']=len(bpy.context.scene.objects)
    if color not in mats:
        mat=bpy.data.materials.new(color)
        rgb=tuple((v/255)**2.2 for v in bytes.fromhex(color))+(1,)
        mat.diffuse_color=rgb
        mat.use_nodes=True
        mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=rgb
        mats[color]=mat
    obj.data.materials.append(mats[color])
    if bevel:
        mod=obj.modifiers.new('Edge','BEVEL')
        mod.width=bevel
        mod.segments=6
        mod.harden_normals=True
        obj.modifiers.new('Normals','WEIGHTED_NORMAL')
    return obj

def box(name,x,y,z,w,d,h,color,edge=.04):
    """用倒角实体构建外壳、拨片和装饰件。"""
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    obj=bpy.context.object
    obj.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(name,color,min(edge,.48*min(w,d,h)))

def disc(name,x,y,z,r,d,color,up=False,edge=.025):
    """分别沿镜头轴线和机顶法线放置旋转体。"""
    bpy.ops.mesh.primitive_cylinder_add(vertices=80,radius=r,depth=d,location=(x,y,z),
        rotation=(0 if up else math.pi/2,0,0))
    return finish(name,color,min(edge,d*.42))

def ring(x,y,z,r,b,color):
    """用环面构造镜头密封圈和对焦刻线。"""
    bpy.ops.mesh.primitive_torus_add(major_segments=96,minor_segments=16,major_radius=r,minor_radius=b,
        location=(x,y,z),rotation=(math.pi/2,0,0))
    obj=finish('Lens rim',color)
    for poly in obj.data.polygons:
        poly.use_smooth=True

def text(label,x,y,z,size,color):
    """标签保留为可编辑的曲线文字。"""
    bpy.ops.object.text_add(location=(x,y,z),rotation=(math.pi/2,0,0))
    obj=finish(label,color)
    obj.data.body=label
    obj.data.size=size
    obj.data.extrude=.008
    obj.data.bevel_depth=.002
    obj.data.align_y='CENTER'

box('Shell',0,0,0,5.4,1.68,3.5,cream,.38)
box('Base',0,0,-1.62,5.24,1.67,.38,graphite,.16)
box('Grip',0,0,-.48,5.49,1.74,2.22,teal,.24)
box('Top shell',0,0,1.15,5.47,1.72,1.19,cream,.28)
box('Seam',0,-.843,.585,5.1,.05,.065,night)
for i in range(5):
    box('Grip ridge',-2.35+i*.135,-.88,-.49,.065,.064,1.55,foam,.03)
for side in (-1,1):
    box('Strap lug',side*2.75,0,.77,.29,.44,.22,silver,.08)
disc('Shutter base',-1.88,0,1.79,.46,.16,night,True)
disc('Shutter',-1.88,0,1.94,.345,.18,orange,True,.065)
disc('Dial base',1.83,0,1.8,.51,.16,graphite,True)
disc('Dial',1.83,0,1.98,.445,.22,silver,True)
disc('Dial inlay',1.83,0,2.1,.32,.044,night,True)
box('Dial mark',1.83,-.24,2.13,.055,.15,.02,cream)
box('Hot shoe',0,.05,1.80,1.15,.78,.18,graphite)
for x in [-.43,.43]:
    box('Rail',x,0,1.90,.22,.76,.075,silver)
box('Finder',1.78,-.85,1.15,1.26,.18,.76,night,.12)
box('Finder inner',1.78,-.955,1.15,1.04,.07,.565,graphite)
box('Glass',1.78,-1.01,1.15,.78,.07,.43,night)
box('Reflection',1.58,-1.06,1.23,.24,.045,.09,foam)
disc('Sensor',.784,-.887,1.14,.205,.15,graphite)
disc('Sensor glass',.784,-.98,1.14,.132,.07,blue)
disc('Status',.327,-.90,1.15,.087,.1,orange)
x=.23
z=-.34
for r,y,d,col in [(1.39,-.92,.24,night),(1.30,-1.07,.14,silver),(1.22,-1.24,.26,graphite),
                   (1.12,-1.465,.2,night),(1.08,-1.603,.10,graphite),(.88,-1.679,.13,night),(.73,-1.774,.085,blue),(.665,-1.835,.065,night)]:
    disc('Lens',x,y,z,r,d,col)
ring(x,-1.38,z,1.163,.046,orange)
ring(x,-1.663,z,.972,.024,silver)
ring(x,-1.793,z,.79,.036,teal)
ring(x,-1.881,z,.512,.048,graphite)
disc('Optic',x,-1.91,z,.37,.075,'24376b')
disc('Optic core',x,-1.978,z,.285,.074,night)
disc('Highlight',x-.242,-2.025,z+.246,.128,.025,cream)
disc('Glint',x-.043,-2.03,z+.38,.052,.02,foam)
for i,col in enumerate([orange,gold,cream,foam]):
    box('Stripe',2.02,-.888,.18-i*.165,1.13,.055,.154,col,.022)
disc('Release',-1.44,-.97,.20,.206,.18,night)
disc('Release cap',-1.44,-1.092,.20,.159,.092,orange)
text('FLOCK',-2.23,-.89,1.25,.51,night)
text('STUDIO   /   35 MM',-2.21,-.896,.865,.16,graphite)
text('01',1.91,-.902,-.85,.52,cream)
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        a.spaces.active.shading.color_type='MATERIAL'
bpy.ops.object.select_all(action='DESELECT')
print('Objects:',len(bpy.context.scene.objects))
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=False)
