"""
@copyright Tomda (https://www.tomda.top)
@copyright UIED技术团队 (https://fsuied.com)
@author UIED技术团队
@createDate 2026-12-28

由 Blender 的独立进程加载。只在内存中追加场景，禁止保存、发送输入或安装插件。
"""
import itertools
import math
import sys
import time
import bpy
import blf
import gpu
from bpy_extras.view3d_utils import location_3d_to_region_2d
from gpu_extras.batch import batch_for_shader
from mathutils import Euler, Vector

COLORS = ((.17,.57,1),(.96,.34,.12),(.04,.69,.56),(.61,.36,.99),(.95,.22,.51),(.12,.68,.86))
WHITE = (1,1,1)
KINDS = {'MESH','CURVE','FONT','SURFACE','META','VOLUME','POINTCLOUD','CURVES','GREASEPENCIL'}


def ease(t):
    """平滑进出选框，进度不会过冲。"""
    t = min(1,max(0,t))
    return t*t*(3-2*t)


def load_scene(path):
    """以追加方式读取第一场景，独立进程保持未命名，原件不会成为保存目标。"""
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        if not src.scenes:
            raise ValueError('文件中没有场景')
        dst.scenes = src.scenes[:1]
    scene = dst.scenes[0]
    if not scene:
        raise ValueError('无法读取场景')
    bpy.context.window.scene = scene
    bpy.context.view_layer.update()
    return scene


def collect():
    """只缓存当前可见几何的世界包围盒。先处理显式顺序，再按包围盒对角线从大到小。"""
    ctx = bpy.context
    graph = ctx.evaluated_depsgraph_get()
    items = []
    for obj in ctx.view_layer.objects:
        if obj.type not in KINDS or not obj.visible_get():
            continue
        model = obj.evaluated_get(graph)
        corners = [model.matrix_world @ Vector(v) for v in model.bound_box]
        if not all(math.isfinite(x) for p in corners for x in p):
            continue
        size = (corners[6]-corners[0]).length
        if size <= 1e-8:
            continue
        rank = obj.get('flock_order')
        rank = rank if type(rank) in (int,float) and math.isfinite(rank) else math.inf
        items.append((rank,-size,obj.name,obj,corners))
        if len(items)>512:
            raise ValueError('每次最多回放 512 个对象，请先按场景拆分')
    if not items:
        raise ValueError('没有可回放的可见几何')
    return [(obj,corners) for _,_,_,obj,corners in sorted(items)]


class Ink:
    """将指针、标签底色和辅助线合并为一批三角形，避免逐个提交绘制。"""
    def __init__(self):
        """每帧只分配顶点表，不创建新着色器。"""
        self.points,self.colors,self.labels = [],[],[]

    def quad(self,a,b,c,d,color,alpha):
        """提交带透明度的四边形。"""
        self.points.extend((a,b,c,a,c,d))
        self.colors.extend([(*color,alpha)]*6)

    def rect(self,x,y,w,h,color,alpha):
        """画二维实心矩形。"""
        self.quad((x,y),(x+w,y),(x+w,y+h),(x,y+h),color,alpha)

    def line(self,a,b,c,d,width,color,alpha):
        """按方向求法向，生成等宽轨迹。"""
        scale=width*.5/max(.001,math.hypot(d-b,c-a))
        u,v=(d-b)*scale,(a-c)*scale
        self.quad((a+u,b+v),(c+u,d+v),(c-u,d-v),(a-u,b-v),color,alpha)

    def arrow(self,x,y,k,color,alpha):
        """保持尖端贴合目标，外缘白描边与播放器一致。"""
        for dx,dy,size,col in [(-2,2,1.23,WHITE),(0,0,1,color)]:
            a,b=x+dx*k,y+dy*k
            q=k*size
            self.quad((a,b),(a+7*q,b-20*q),(a+10*q,b-11*q),(a+19*q,b-8*q),col,alpha)

    def flush(self,shader):
        """结束绘制后还原混合状态，不改变 Blender 的后续渲染。"""
        if not self.points:
            return
        old=gpu.state.blend_get()
        try:
            gpu.state.blend_set('ALPHA')
            batch_for_shader(shader,'TRIS',{'pos':self.points,'color':self.colors}).draw(shader)
            for x,y,label,alpha in self.labels:
                blf.position(0,x,y,0)
                blf.color(0,1,1,1,alpha)
                blf.draw(0,label)
        finally:
            gpu.state.blend_set(old)


def project(region,view,corners):
    """逐帧按实际视口矩阵投影，越界时裁剪，完全离屏时跳过。"""
    pts=[location_3d_to_region_2d(region,view,p) for p in corners]
    if None in pts:
        return None
    xs,ys=zip(*pts)
    l,r=max(1,min(xs)),min(region.width-1,max(xs))
    b,t=max(1,min(ys)),min(region.height-1,max(ys))
    if r-l<2 or t-b<2:
        return None
    return l,b,r-l,t-b


def pose(box,phase,slot):
    """按对象边界选择不同起点，在显现前框选，再沿边复核。"""
    x,y,w,h=box
    u=ease(phase/.66)
    v=ease((phase-.66)/.34)
    return x+w*(1-u+.38*v if slot%2 else u-.38*v),y+h*(u if slot%3 else 1-u)


def decorate(ink,region,leads,clock,budget,k,alpha,bounds):
    """在各个物体周边沿错开的弧线移动，避让主指针和文字。"""
    used=[(x,y) for x,y,*_ in leads]
    if not bounds or not leads:
        return
    l,b,w,h=bounds
    for j in range(min(40,budget-len(leads))):
        angle=j*2.4+clock*(.52+.078*(j%5))*(-1 if j%2 else 1)
        rx=min(w*(.31+.105*(j%5))+region.width*.042,region.width*.41)
        ry=min(h*(.26+.11*((j+2)%5))+region.height*.044,region.height*.43)
        x=l+w*.5+rx*math.cos(angle)
        y=b+h*.5+ry*math.sin(angle*1.18)
        gap=min(x,y,region.width-x,region.height-y,min(math.hypot(x-a,y-b) for a,b in used))
        opacity=alpha*ease((gap/k-25)/29)
        if opacity<.01:
            continue
        used.append((x,y))
        color=COLORS[j%6]
        prior=angle+(.066 if j%2 else -.066)
        ink.line(x,y,l+w*.5+rx*math.cos(prior),b+h*.5+ry*math.sin(prior*1.18),k,color,.5*opacity)
        ink.arrow(x,y,k*.66,color,opacity)


def overlay(player):
    """绘制当前视口的活动对象，标签仅代表演示分工。"""
    ctx=bpy.context
    if ctx.area!=player.area or ctx.window!=player.window or player.stopped:
        return
    r=ctx.region
    k=max(.72,min(2.8,r.width/1170,r.height/665))
    progress=player.progress
    alpha=ease(progress*20)*ease((.96-progress)/.10)
    if not alpha:
        return
    ink=Ink()
    leads=[]
    for idx,phase in player.current:
        obj,corners=player.items[idx]
        box=project(r,ctx.region_data,corners)
        if not box:
            continue
        slot=idx%6
        x,y=pose(box,phase,slot)
        if any(math.hypot(x-a,y-b)<52*k for a,b,*_ in leads):
            continue
        label='文字' if obj.type=='FONT' else ('装配','定位','对齐','细节','轮廓','检查')[slot]
        leads.append((x,y,slot,box,phase,label))
    bounds=project(r,ctx.region_data,player.bounds)
    decorate(ink,r,leads,player.elapsed,player.count,k,alpha,bounds)
    guide=next((v[2] for v in leads if .15<v[4]<.82),-1)
    blf.size(0,round(13*k))
    badges=[]
    for x,y,slot,box,phase,label in leads:
        color=COLORS[slot]
        a=alpha*ease(phase*6)*ease((1-phase)*6)
        if slot==guide:
            pink=(1,.32,.74)
            for j in range(0,max(r.width,r.height),round(10*k)):
                ink.rect(j,y,k*5,k,pink,a*.63)
                ink.rect(x,j,k,k*5,pink,a*.63)
        l,b,w,h=box
        u=l+w if slot%2 else l
        v=b if slot%3 else b+h
        for p,q in [((u,v),(u,y)),((u,y),(x,y)),((x,y),(x,v)),((x,v),(u,v))]:
            ink.line(*p,*q,k*1.3,color,a*.85)
            ink.rect(p[0]-2*k,p[1]-2*k,4*k,4*k,WHITE,a)
        ink.line(x,y,*pose(box,max(0,phase-.045),slot),k*1.8,color,a*.77)
        ink.arrow(x,y,k,color,a)
        name=f'AI {slot+1:02}  {label}'
        bw=blf.dimensions(0,name)[0]+18*k
        bh=25*k
        for dx,dy in [(13*k,-42*k),(-bw-10*k,12*k),(15*k,13*k),(-bw-10*k,-42*k)]:
            left,base=x+dx,y+dy
            if left<0 or base<0 or left+bw>r.width or base+bh>r.height:
                continue
            if any(abs(left-p)<bw+4*k and abs(base-q)<bh+4*k for p,q in badges):
                continue
            badges.append((left,base))
            ink.rect(left,base,bw,bh,color,a)
            ink.labels.append((left+9*k,base+7*k,name,a))
            break
    ink.flush(player.shader)


class Replay:
    """专用预览窗口内的只读装配计划。对象显隐只作用于追加的场景。"""
    def __init__(self,scene,duration,count):
        """缓存投影输入，不把任何回放处理器写入源工程。"""
        ctx=bpy.context
        self.window=ctx.window
        self.scene=scene
        self.area=max((a for a in self.window.screen.areas if a.type=='VIEW_3D'),key=lambda a:a.width)
        self.layer=self.window.view_layer
        self.items=collect()
        self.duration=duration
        self.count=count
        self.shader=gpu.shader.from_builtin('SMOOTH_COLOR')
        self.stopped=True
        self.handle=None
        self.space=self.area.spaces.active
        self.space.overlay.show_overlays=False
        self.space.shading.type='SOLID'
        self.space.shading.color_type='MATERIAL'
        self.space.shading.show_cavity=True
        self.space.shading.cavity_type='WORLD'
        self.space.shading.studio_light='paint.sl'
        self.view=self.space.region_3d
        points=[v for _,corners in self.items for v in corners]
        lo=Vector(map(min,zip(*points)))
        hi=Vector(map(max,zip(*points)))
        self.bounds=[Vector(v) for v in itertools.product(*zip(lo,hi))]
        self.callback=self.tick
        self.view.view_location=(lo+hi)/2
        self.view.view_perspective='ORTHO'
        self.view.view_distance=(hi-lo).length*1.03
        self.rotation=Euler((math.radians(74),0,math.radians(22))).to_quaternion()
        self.view.view_rotation=self.rotation
        self.own_view=True
        self.space.clip_end=max(self.space.clip_end,self.view.view_distance*4)

    def start(self):
        """单实例开播。缓存将隐藏的对象，确保中途停止能完整恢复。"""
        if not self.stopped:
            return
        if bpy.app.timers.is_registered(self.callback):
            bpy.app.timers.unregister(self.callback)
        self.stopped=False
        self.progress=self.elapsed=0
        self.current=[]
        self.hidden=set()
        try:
            for obj,_ in self.items:
                obj.hide_set(True,view_layer=self.layer)
                self.hidden.add(obj)
            self.handle=bpy.types.SpaceView3D.draw_handler_add(overlay,(self,),'WINDOW','POST_PIXEL')
            self.start_time=time.monotonic()
            bpy.app.timers.register(self.callback)
        except Exception:
            self.stop()
            raise

    def stop(self):
        """手动停止、异常或结束时清理所有绘图和显隐状态。"""
        self.stopped=True
        if self.handle is not None:
            bpy.types.SpaceView3D.draw_handler_remove(self.handle,'WINDOW')
            self.handle=None
        for obj in self.hidden:
            try:
                obj.hide_set(False,view_layer=self.layer)
            except (ReferenceError,RuntimeError):
                pass
        self.hidden.clear()
        self.area.tag_redraw()

    def tick(self):
        """按实际时间推进队列，一次显示跨过阈值的所有对象，低帧率也不丢件。"""
        if self.stopped:
            return None
        try:
            if self.window.scene!=self.scene or self.window.view_layer!=self.layer or self.area.type!='VIEW_3D':
                self.stop()
                return None
            self.elapsed=time.monotonic()-self.start_time
            self.progress=q=self.elapsed/self.duration
            if q>=1:
                self.stop()
                return None
            if self.own_view and abs(self.rotation.dot(self.view.view_rotation))<.99999:
                self.own_view=False
            if self.own_view:
                self.rotation=Euler((math.radians(74+4*math.sin(2*math.pi*q)),0,
                                     math.radians(22-41*ease(q/.79)+32*ease((q-.79)/.21)))).to_quaternion()
                self.view.view_rotation=self.rotation
            total=len(self.items)
            width=min(6,self.count,total)
            span=.88*width/(total+width-1)
            step=max(span/width,(.88-span)/max(1,total-1))
            self.current=[]
            for i,(obj,_) in enumerate(self.items):
                phase=(q-i*step)/span
                if phase>=.58 and obj in self.hidden:
                    obj.hide_set(False,view_layer=self.layer)
                    self.hidden.remove(obj)
                if 0<=phase<1:
                    self.current.append((i,phase))
            self.area.tag_redraw()
            return 1/60
        except Exception:
            self.stop()
            raise


class FLOCK_OT_toggle(bpy.types.Operator):
    """停止或再次播放本次独立场景。"""
    bl_idname='flock.toggle'
    bl_label='CursorFlock'
    def execute(self,context):
        """按钮只控制本次预览，不注册全局快捷键。"""
        if player.stopped:
            player.start()
        else:
            player.stop()
        return {'FINISHED'}


def header(self,context):
    """将停止和重播入口放在视口顶栏。"""
    if context.area==player.area and context.scene==player.scene:
        self.layout.operator('flock.toggle',text='CursorFlock',icon='PLAY' if player.stopped else 'PAUSE')


def main():
    """从专用命令行接收工程路径、秒数和总数量。"""
    global player
    path,seconds,count=sys.argv[sys.argv.index('--')+1:]
    if bpy.data.filepath or bpy.app.background or not 1<=int(count)<=64 or int(seconds) not in (15,30,60):
        raise ValueError("请使用独立的 Blender 预览窗口，选择 15、30 或 60 秒")
    bpy.context.preferences.view.show_splash=False
    bpy.context.preferences.edit.use_global_undo=False
    try:
        scene=load_scene(path)
        player=Replay(scene,int(seconds),int(count))
    except Exception as error:
        message=str(error) if isinstance(error,ValueError) else '场景加载失败，请检查 Blender 版本和工程依赖。'
        def explain(menu,context):
            """即使从 MCP 启动时控制台不可见，也让用户知道无法回放的原因。"""
            menu.layout.label(text=message)
        bpy.context.window_manager.popup_menu(explain,title='CursorFlock',icon='ERROR')
        return
    bpy.utils.register_class(FLOCK_OT_toggle)
    bpy.types.VIEW3D_HT_header.prepend(header)
    bpy.app.timers.register(player.start,first_interval=1.4)


if __name__=='__main__':
    main()
