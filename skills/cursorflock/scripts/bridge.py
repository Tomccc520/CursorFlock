#!/usr/bin/env python3
"""
@copyright Tomda (https://www.tomda.top)
@copyright UIED技术团队 (https://fsuied.com)
@author UIED技术团队
@createDate 2026-12-28
"""
import sys
import base64
import zipfile
if sys.platform == "win32":
    import msvcrt
else:
    import fcntl
import json
import math
import os
import re
import stat
import subprocess
import time
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[3]
WINDOWS = sys.platform == "win32"
LOCAL = Path(os.environ.get("LOCALAPPDATA",Path.home()/"AppData/Local")) if WINDOWS else Path.home()/"Library/Application Support"
HOME = Path(os.environ.get("CURSORFLOCK_TASK_DIR",LOCAL/"CursorFlock/tasks")).expanduser().absolute()
VERSIONS = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")
LIMIT = 32 * 1024 * 1024
TASK_ID = {"type": "string", "pattern": "^[a-f0-9]{32}$", "description": "flock_start 返回的 task_id"}
MESSAGE = {"type": "string", "minLength": 1, "maxLength": 80, "description": "简短的公开状态或结果，无隐私和密钥"}
UNIT = {"type": "number", "minimum": 0, "maximum": 1}
AGENT = {
    "type": "object", "required": ["id", "label", "x", "y"], "additionalProperties": False,
    "properties": {
        "id": {"type": "string", "minLength": 1, "maxLength": 40},
        "label": {"type": "string", "minLength": 1, "maxLength": 14},
        "x": UNIT, "y": UNIT,
        "box": {"type": "array", "items": UNIT, "minItems": 4, "maxItems": 4, "description": "[左,上,宽,高]"}
    }
}
VISUAL = {
    "focus_y": {**UNIT,"description":"长图镜头纵坐标，顶部 0、底部 1。有真实工作位置时才传。缺省跟随首个真实指针。需要自动分屏重建时只传 image_path 和 effect=rebuild。"},
    "image_path": {"type": "string", "minLength": 1, "maxLength": 2048,
                   "description": "经用户允许展示的本地 PNG、JPEG 或 WebP 绝对路径。图片会写入本地回放，最多 8 MB"},
    "agents": {"type": "array", "maxItems": 64, "items": AGENT,
               "description": "真实定位，最多 64 个。控制动效密度只需 cursor_count，无需编写坐标。坐标基于原图左上角，归一化到 0–1。省略沿用，空数组清除"}
}


def tool(name, description, required, **fields):
    """让 MCP 工具定义与本地参数校验共用同一份结构。"""
    return {"name": name, "description": description, "inputSchema": {
        "type": "object", "properties": fields, "required": required, "additionalProperties": False}}


COUNT={"type":"integer","minimum":1,"maximum":64,
       "description":"画面中的指针总数，默认 24。用户想要密集效果时推荐 40 或 64。仅控制视觉效果。PS 跟随和回放只作为上限，单个元素只显示一个指针。"}
EFFECT={"type":"string","enum":["track","rebuild","layers"],
        "description":"layers 框选元素并逐个显示模拟图层。track 跟随实际定位。rebuild 在每张新预览到达时从空白重建，真实 agents 优先。无图时仅展示状态。"}
OVERLAY={"type":"boolean","default":False,
         "description":"用户明确希望在 PS、Illustrator 等软件上悬浮展示时启用。Windows 和 Mac 端由用户框选范围，不操作目标软件。"}
COLLABORATION={"type":"boolean",
    "description":"协作展示。按真实目标分配带角色标牌的主鼠标，额外小箭头是分散的视觉辅助，不代表多个 AI。PS 回放、PS 与 Illustrator 跟随默认开启，默认 48，想精准跟随传 false。"}
TOOLS = [
    tool("flock_start", "为用户要求展示的工作开启一份本机记录并返回 task_id。在 PS 桌面版边制作边展示时，先激活目标文档，传 photoshop_live=true。仅读取当前层位置，不用截图或坐标，结束必须 flock_finish。其他制作工具可用 track 上报预览。要群鼠重建时选 effect=rebuild 和 cursor_count，后续仅上报真实节点。已有成图单独演示用 flock_rebuild。",
         ["title", "steps"], title={"type": "string", "minLength": 1, "maxLength": 50},
         steps={"type": "array", "minItems": 1, "maxItems": 24, "items": {"type": "string", "minLength": 1, "maxLength": 24}},
         effect=EFFECT, cursor_count=COUNT,
         collaboration=COLLABORATION,
         illustrator_live={"type":"boolean","default":False,"description":"在前台 Illustrator 只读跟随选中对象，请用户框选一次包括灰色区域的完整绘图区。结束时调用 flock_finish。"},
         photoshop_live={"type":"boolean","default":False,"description":"在前台 PS 中只读跟随首个活动文档。仅在用户要求展示时启用，不能与普通悬浮、图片重建或静默记录混用。"},
         overlay=OVERLAY, open_player={"type": "boolean", "default": True, "description":"关闭后只记日志，不打开窗口"}, **VISUAL),
    tool("flock_update", "穿插上报真实里程碑，立即返回。没有实测进度就省略 progress。无需等待动画。",
         ["task_id", "step", "message"], task_id=TASK_ID,
         step={"type": "integer", "minimum": 0, "maximum": 23, "description":"从零开始的阶段序号"},
         message=MESSAGE, progress={"type":"number","minimum":0,"maximum":100},
         cursor_count=COUNT, effect=EFFECT,
         layer_name={"type":"string","minLength":1,"maxLength":100,"description":"已完成的真实图层名。与当前完整画布预览 image_path 一起传，自动按 track 展示，选区可传 agents。"},
         highlight={"type":"boolean","description":"值得在精华回放中优先保留的成果"}, **VISUAL),
    tool("flock_finish", "完成或失败时结束本机记录。保留回放，不结束其他程序。", ["task_id","outcome","message"],
         task_id=TASK_ID, outcome={"type":"string","enum":["done","error"]}, message=MESSAGE, effect=EFFECT, cursor_count=COUNT, **VISUAL),
    tool("flock_status", "以已知 task_id 查看记录的阶段与终态，供中断后继续。不会查询生成服务。", ["task_id"], task_id=TASK_ID),
    tool("flock_open", "按 task_id 在本机打开进行中的任务或回放已结束的任务。", ["task_id"], task_id=TASK_ID, overlay=OVERLAY),
    tool("flock_rebuild", "已有 .ai 直接传本机原件，默认在 Illustrator 副本内按可见对象自动分层回放，需框选一次绘图区。已有分层 PSD 直接传本机 .psd 原件，默认在 Photoshop 独立副本中多鼠标自上而下分批展示，不保存原稿。只有明确要求播放器内部演示时传 photoshop=false。普通成图用 rebuild 分块或 layers 模拟选区。",
         ["image_path"], image_path={**VISUAL["image_path"],"description":"经授权的本机绝对路径。Illustrator .ai 或 RGB 8 位 PSD 最多 32 MB，仅本机打开。PNG、JPEG、WebP 最多 8 MB，写入回放。"}, cursor_count=COUNT,
         effect={**EFFECT,"enum":["rebuild","layers"],"description":"rebuild 逐块重建。layers 在原图框选并生成模拟图层列表，长图会边滚动边框选。"},
         collaboration=COLLABORATION,
         photoshop={"type":"boolean","description":"分层 PSD 默认在 PS 里回放，false 改为播放器内回放。普通图片不支持 true。"},
         overlay=OVERLAY, open_player={"type":"boolean","default":True,"description":"false 时普通图片只保存记录，PSD 与 AI 仅校验文件头"}),
    tool("flock_design", "在本机播放器回放 PPTX 页面对象或 Figma 插件导出的 .flockfig.json。只读近似展示，不控制宿主，不还原编辑历史。",
         ["design_path"],design_path={"type":"string","minLength":1,"maxLength":2048,"description":"已授权的本地 .pptx 或 .flockfig.json 绝对路径，最多 32 MB"},
         cursor_count=COUNT,open_player={"type":"boolean","default":True,"description":"关闭时只检查文件结构，不验证视觉效果"}),
    tool("flock_cad", "只读二维文本 DXF。桌面播放器按可见图层绘制 30 秒。不会操作 CAD 或把 DWG 转换成 DXF。",
         ["dxf_path"],dxf_path={"type":"string","minLength":1,"maxLength":2048,"description":"已授权的本机 UTF-8 文本 DXF 绝对路径"},
         cursor_count=COUNT,open_player={"type":"boolean","default":True,"description":"关闭时仅检查文本格式和实体段标记"}),
    tool("flock_blender", "制作完成后在独立 Blender 进程里追加 .blend 第一场景，按可见对象装配回放，不保存、不录屏。仅处理已获授权的可信本地文件。",
         ["blend_path"],blend_path={"type":"string","minLength":1,"maxLength":2048,"description":"可信本机 .blend 文件绝对路径"},
         duration={"type":"integer","minimum":15,"maximum":60,"enum":[15,30,60],"default":30,"description":"15、30 或 60 秒"},
         cursor_count={**COUNT,"default":34,"description":"主指针和辅助指针的总数上限，默认 34，最多 46"},
         open_player={"type":"boolean","default":True,"description":"false 只检查文件类型和文件头，不启动 Blender"}),
    tool("flock_cut", "剪映或 CapCut 完成后按时间轴回放。只读本机明文草稿或制作工具上报的时间清单。打开预览，用户确认轨道顺序和高度后框选时间轴。不会编辑工程或录屏。",
         ["draft_path"],draft_path={"type":"string","minLength":1,"maxLength":2048,"description":"已授权的本机 draft_info.json、draft_content.json 或 *.flockcut.json 绝对路径，最多 16 MB。"},
         cursor_count=COUNT,open_player={"type":"boolean","default":True,"description":"false 时只校验时间轴，不打开播放器"})
]
SCHEMAS = {item["name"]:item["inputSchema"] for item in TOOLS}


def validate(value, schema, key="arguments"):
    """对照本工具使用的 JSON Schema 子集递归检查输入，拒绝未声明字段。"""
    kind = schema["type"]
    allowed = {"integer":(int,), "number":(int,float), "string":(str,), "boolean":(bool,), "array":(list,), "object":(dict,)}
    if type(value) not in allowed[kind]:
        raise ValueError(key+" 类型不正确")
    if kind == "object":
        fields = schema["properties"]
        if set(value)-set(fields) or set(schema["required"])-set(value):
            raise ValueError(key+" 缺少必填项或包含额外字段")
        for name, item in value.items():
            validate(item, fields[name], name)
    elif kind == "array":
        if not schema.get("minItems",0) <= len(value) <= schema["maxItems"]:
            raise ValueError(key+" 数量超限")
        for item in value:
            validate(item, schema["items"], key)
    elif kind == "string":
        if (not value.strip() or not schema.get("minLength",1)<=len(value)<=schema.get("maxLength",2048)
                or ("pattern" in schema and not re.fullmatch(schema["pattern"],value))
                or ("enum" in schema and value not in schema["enum"])):
            raise ValueError(key+" 字符串无效")
    elif kind in ("number","integer"):
        if not schema["minimum"]<=value<=schema["maximum"] or not math.isfinite(value):
            raise ValueError(key+" 数值越界")


def local_open(path, flags):
    """仅打开本机普通文件。Windows 拒绝网络路径、设备路径和重解析点。"""
    if not WINDOWS:
        return os.open(path,flags|os.O_NOFOLLOW|os.O_NONBLOCK,0o600)
    if len(path.drive)!=2 or path.drive[1]!=":" or ":" in str(path)[2:]:
        raise ValueError("请选择本机盘符内的文件")
    for item in (path,*path.parents):
        try:
            info=item.lstat()
        except FileNotFoundError:
            if item==path and flags & os.O_CREAT:
                continue
            raise
        if info.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise ValueError("不能使用链接或重解析点")
    return os.open(path,flags|os.O_BINARY,0o600)


def lock_record(fp):
    """在记录上限外锁一个字节，不阻挡 Windows 播放器读取正文。关闭文件时解锁。"""
    if WINDOWS:
        fp.seek(LIMIT+1)
        msvcrt.locking(fp.fileno(),msvcrt.LK_LOCK,1)
        fp.seek(0)
    else:
        fcntl.flock(fp.fileno(),fcntl.LOCK_EX)


def encode_image(name):
    """只读取调用方明确指定的普通图片，不接受远程 URL、设备和符号链接。"""
    path = Path(name)
    if not path.is_absolute() or path.suffix.lower() not in (".png",".jpg",".jpeg",".webp"):
        raise ValueError("image_path 需要本机 PNG、JPEG 或 WebP 绝对路径")
    fd = local_open(path,os.O_RDONLY)
    with os.fdopen(fd,"rb") as fp:
        attr = os.fstat(fp.fileno())
        if not stat.S_ISREG(attr.st_mode) or attr.st_size > 8*1024*1024:
            raise ValueError("预览图应为 8 MB 内的普通文件")
        data = fp.read(8*1024*1024+1)
    if len(data)>8*1024*1024:
        raise ValueError("预览图超出上限")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        mime="png"
    elif data.startswith(b"\xff\xd8\xff"):
        mime="jpeg"
    elif data.startswith(b"RIFF") and data[8:12]==b"WEBP":
        mime="webp"
    else:
        raise ValueError("文件头不属于支持的图片格式")
    return "data:image/"+mime+";base64,"+base64.b64encode(data).decode("ascii")


def visuals(args):
    """校验指针 ID 与选区，并在替换图片时清除未更新的旧选区。"""
    data={}
    if "image_path" in args:
        data={"image":encode_image(args["image_path"]), "agents":[]}
    if "agents" in args:
        agents=args["agents"]
        if len({a["id"].strip() for a in agents})!=len(agents):
            raise ValueError("agents 内的 id 不能重复")
        for a in agents:
            if "box" in a:
                x,y,w,h=a["box"]
                if not w or not h or x+w>1.00001 or y+h>1.00001:
                    raise ValueError("选区超出画面")
        data["agents"]=agents
    for key in ("cursor_count","effect","focus_y","collaboration"):
        if key in args:
            data[key]=args[key]
    if "layer_name" in args:
        if "image_path" not in args:
            raise ValueError("上报图层时请同时提供当前完整画布预览 image_path")
        data.update(layer_name=args["layer_name"],effect="track",highlight=True)
    return data


def latest(fp):
    """只倒读最后一条完整事件，跨进程恢复任务时不必加载整份回放。"""
    end=fp.seek(0,os.SEEK_END)
    if not 0 < end <= LIMIT:
        raise ValueError("任务文件尺寸异常")
    # 文件在锁内以无缓冲模式打开，readline 会逐字节读取大图。
    # 从尾部按块查找换行，最后一次性读取整行，避免逐字节系统调用。
    pos=end-1
    while pos:
        start=max(0,pos-65536)
        fp.seek(start)
        block=fp.read(pos-start)
        pos=start
        boundary=block.rfind(b"\n")
        if boundary>=0:
            pos+=boundary+1
            break
    fp.seek(pos)
    line=fp.read(end-pos)
    if len(line)!=end-pos or not line.endswith(b"\n"):
        raise ValueError("记录末行未写完")
    return json.loads(line.decode("utf-8"))


def launch(path, overlay=False, cursors=None, photoshop=False, live=False, illustrator=False, collaboration=False):
    """通过 Launch Services 投递文件，不等任务或播放器结束。"""
    if sys.platform not in ("darwin","win32") or os.environ.get("CURSORFLOCK_NO_OPEN")=="1":
        return "record_only"
    apps=[ROOT/"dist/CursorFlock.app",Path.home()/"Applications/CursorFlock.app",Path("/Applications/CursorFlock.app")]
    if WINDOWS:
        apps=[ROOT/"dist/Windows/CursorFlock.exe",ROOT/"CursorFlock.exe"]
    if os.environ.get("CURSORFLOCK_APP"):
        apps.insert(0,Path(os.environ["CURSORFLOCK_APP"]).expanduser())
    app=next((a for a in apps if (a if WINDOWS else a/"Contents/MacOS/CursorFlock").is_file()),None)
    if not app:
        return "app_missing"
    try:
        # 独立启动悬浮会话，避免已有窗口接走请求或抢占目标软件焦点。
        command=(["/usr/bin/open","-g","-n",str(app),"--args","--overlay","--record",str(path)]
                 if overlay else ["/usr/bin/open","-a",str(app),str(path)])
        if WINDOWS:
            command=[str(app)]+(["--overlay"] if overlay else [])+["--record",str(path)]
        if live:
            command=([str(app)] if WINDOWS else ["/usr/bin/open","-g","-n",str(app),"--args"])
            command+=["--ai-live" if illustrator else "--ps-live","--record",str(path),"--cursors",str(cursors)]
        elif cursors is not None:
            # PSD 只向本机播放器传文件路径，不复制原稿、隐藏图层或元数据到记录。
            option=["--illustrator"] if illustrator else ["--photoshop"] if photoshop else ["--overlay"] if overlay else []
            command=([str(app)] if WINDOWS else ["/usr/bin/open","-n",str(app),"--args"])
            command+=option+["--record",str(path),"--cursors",str(cursors)]
        if collaboration and (live or cursors is not None):
            command.append("--collaboration")
        elif photoshop or live:
            command.append("--precise")
        if cursors is not None and not (live or photoshop or illustrator):
            command.append("--player")
        subprocess.Popen(command,start_new_session=not WINDOWS,
                         stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        return "open_requested"
    except OSError:
        return "open_failed"


def present_illustrator(args):
    """只校验本机文件头，画板内容和可见性由 Illustrator 在副本内处理。"""
    path=Path(args["image_path"])
    if not path.is_absolute():
        raise ValueError("AI 需要本机绝对路径")
    if args.get("overlay") or args.get("photoshop") or not args.get("collaboration",True):
        raise ValueError(".ai 使用 Illustrator 协作回放，请勿指定普通悬浮、PS 回放或关闭协作")
    with os.fdopen(local_open(path,os.O_RDONLY),"rb") as fp:
        attr=os.fstat(fp.fileno())
        if not stat.S_ISREG(attr.st_mode) or not 0<attr.st_size<=32*1024*1024:
            raise ValueError("请选择 32 MB 内的本地 AI 文件")
        if not fp.read(16).startswith((b"%PDF-",b"%!PS-Adobe")):
            raise ValueError("无法识别 .ai 文件头，请在 Illustrator 中打开后点 AI 回放")
    count=args.get("cursor_count",48)
    status=launch(path,cursors=count,illustrator=True,collaboration=True) if args.get("open_player",True) else "not_opened"
    return {"source":str(path),"presentation":True,"effect":"illustrator","cursor_count":count,
            "player":"not_opened" if status=="record_only" else status,"validation":"header_only","requires_calibration":True}


def present_psd(args):
    """只检查文件头和尺寸。图层是否可展示由播放器在本机解析后判断。"""
    path=Path(args["image_path"])
    if not path.is_absolute():
        raise ValueError("PSD 需要本机绝对路径")
    with os.fdopen(local_open(path,os.O_RDONLY),"rb") as fp:
        attr=os.fstat(fp.fileno())
        if not stat.S_ISREG(attr.st_mode) or attr.st_size>32*1024*1024:
            raise ValueError("请选择 32 MB 内的本地 PSD 文件")
        header=fp.read(26)
    if len(header)!=26 or header[:6]!=b"8BPS\x00\x01" or header[22:]!=b"\x00\x08\x00\x03":
        raise ValueError("请提供 RGB 8 位 PSD 文件")
    pixels=int.from_bytes(header[14:18],"big")*int.from_bytes(header[18:22],"big")
    if not 0<pixels<=64000000:
        raise ValueError("PSD 画布尺寸无效或超过 6400 万像素")
    photoshop=args.get("photoshop",not args.get("overlay",False))
    if photoshop and args.get("overlay"):
        raise ValueError("PS 回放已包含悬浮层，请勿同时指定普通悬浮")
    team=args.get("collaboration",photoshop)
    count=args.get("cursor_count",48 if team else (4 if photoshop else 24))
    status=launch(path,args.get("overlay",False),count,photoshop,collaboration=team) if args.get("open_player",True) else "not_opened"
    return {"source":str(path),"presentation":True,"effect":"photoshop" if photoshop else "psd_layers","cursor_count":count,
            "player":"not_opened" if status=="record_only" else status,"validation":"header_only"}


def present_design(args):
    """只检查演示包目录或 Figma 清单头，具体图层和图片由播放器解析。"""
    path=Path(args["design_path"])
    is_ppt=path.suffix.lower()==".pptx"
    if not path.is_absolute() or not (is_ppt or path.name.lower().endswith(".flockfig.json")):
        raise ValueError("请传入本机 PPTX 或 .flockfig.json 的绝对路径")
    with os.fdopen(local_open(path,os.O_RDONLY),"rb") as fp:
        info=os.fstat(fp.fileno())
        if not stat.S_ISREG(info.st_mode) or not 0<info.st_size<=LIMIT:
            raise ValueError("请选择 32 MB 内的本地普通文件")
        if is_ppt:
            try:
                with zipfile.ZipFile(fp) as doc:
                    names=doc.namelist()
                    if len(names)>4096 or "ppt/presentation.xml" not in names or "ppt/_rels/presentation.xml.rels" not in names:
                        raise ValueError("文件不含 PowerPoint 页面关系或条目过多")
            except (zipfile.BadZipFile,NotImplementedError,UnicodeError):
                raise ValueError("请提供未加密的 PPTX") from None
        else:
            try:
                data=json.loads(fp.read(LIMIT+1).decode("utf-8-sig"))
            except (ValueError,RecursionError):
                raise ValueError("无法读取 Figma 对象清单") from None
            if not isinstance(data,dict) or data.get("format")!="cursorflock-figma-v1" or not isinstance(data.get("layers"),list) or not 1<=len(data["layers"])<=256:
                raise ValueError("请用 CursorFlock 插件导出画框")
    count=args.get("cursor_count",34)
    status=launch(path,cursors=count,collaboration=True) if args.get("open_player",True) else "not_opened"
    return dict(effect="pptx_objects" if is_ppt else "figma_layers",duration=30,cursor_count=count,
                validation="structure_only",player="not_opened" if status=="record_only" else status)


def present_cad(args):
    """检查二维图纸的基本格式，具体几何由播放器解码。"""
    path=Path(args["dxf_path"])
    if not path.is_absolute() or path.suffix.lower()!=".dxf":
        raise ValueError("请传入本机文本 DXF 的绝对路径")
    limit=8*1024*1024
    with os.fdopen(local_open(path,os.O_RDONLY),"rb") as fp:
        info=os.fstat(fp.fileno())
        if not stat.S_ISREG(info.st_mode) or not 0<info.st_size<=limit:
            raise ValueError("请选择 8 MB 内的文本 DXF")
        raw=fp.read(limit+1)
    if len(raw)>limit or b"\x00" in raw or not re.search(r"(?m)^[ \t]*2[ \t]*\r?\n[ \t]*ENTITIES[ \t]*\r?$",raw.decode("utf-8-sig")):
        raise ValueError("请选择含 ENTITIES 段的 UTF-8 文本 DXF")
    count=args.get("cursor_count",34)
    status=launch(path,cursors=count,collaboration=True) if args.get("open_player",True) else "not_opened"
    return dict(effect="cad_layers",duration=30,cursor_count=count,validation="section_only",
                player="not_opened" if status=="record_only" else status)


def find_blender():
    """优先使用本机配置的绝对路径，默认从标准安装位置查找 Blender。"""
    custom=os.environ.get("CURSORFLOCK_BLENDER")
    if custom:
        paths=[Path(custom).expanduser()]
    elif WINDOWS:
        base=Path(os.environ.get("ProgramFiles",r"C:\Program Files"))/"Blender Foundation"
        paths=sorted(base.glob("Blender */blender.exe"),reverse=True)
    else:
        paths=[p/"Blender.app/Contents/MacOS/Blender" for p in (Path("/Applications"),Path.home()/"Applications")]
    return next((p for p in paths if p.is_absolute() and p.is_file() and os.access(p,os.X_OK)),None)


def present_blender(args):
    """只在独立窗口追加场景，源路径作为数据传入，禁用工程自动脚本。"""
    path=Path(args["blend_path"])
    if not path.is_absolute() or path.suffix.lower()!=".blend":
        raise ValueError("请选择可信本机 .blend 文件的绝对路径")
    duration=args.get("duration",30)
    if duration not in (15,30,60):
        raise ValueError("请选择 15、30 或 60 秒")
    count=min(46,args.get("cursor_count",34))
    with os.fdopen(local_open(path,os.O_RDONLY),"rb") as fp:
        if not stat.S_ISREG(os.fstat(fp.fileno()).st_mode):
            raise ValueError("请选择本地普通文件")
        header=fp.read(16)
        if len(header)<12 or not header.startswith((b"BLENDER",bytes.fromhex("28b52ffd"),bytes.fromhex("1f8b"))):
            raise ValueError("无法识别 Blender 文件头")
    result=dict(effect="blender_assembly",duration=duration,cursor_count=count,
                player="not_opened",validation="header_only")
    if args.get("open_player",True) and os.environ.get("CURSORFLOCK_NO_OPEN")!="1":
        app=find_blender()
        if app is None:
            raise ValueError("找不到 Blender，请安装桌面版或配置 CURSORFLOCK_BLENDER")
        script=Path(__file__).resolve().with_name("blender_replay.py")
        if not script.is_file():
            raise ValueError("请使用带有 blender_replay.py 的完整 CursorFlock")
        command=[str(app),"--factory-startup","--disable-autoexec","--offline-mode",
                 "--python",str(script),"--",str(path),str(duration),str(count)]
        subprocess.Popen(command,start_new_session=not WINDOWS,stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        result["player"]="open_requested"
    return result


def present_cut(args):
    """只校验时间边界和数量，MCP 返回汇总，不保存素材路径或文本。"""
    path=Path(args["draft_path"])
    if not path.is_absolute() or not (path.name.lower() in ("draft_info.json","draft_content.json") or path.name.lower().endswith(".flockcut.json")):
        raise ValueError("请指定本机明文草稿或 .flockcut.json 的绝对路径")
    limit=16*1024*1024
    with os.fdopen(local_open(path,os.O_RDONLY),"rb") as fp:
        info=os.fstat(fp.fileno())
        if not stat.S_ISREG(info.st_mode) or not 0<info.st_size<=limit:
            raise ValueError("请选择 16 MB 内的本地时间清单")
        try:
            raw=fp.read(limit+1)
            if len(raw)>limit:
                raise ValueError()
            data=json.loads(raw.decode("utf-8-sig"))
        except (ValueError,RecursionError):
            raise ValueError("无法读取草稿，请使用制作工具提供的明文时间清单 .flockcut.json") from None
    tracks=data.get("tracks") if isinstance(data,dict) else None
    if not isinstance(tracks,list):
        raise ValueError("时间清单缺少 tracks")
    lanes=clips=end=0
    for track in tracks:
        if not isinstance(track,dict) or not isinstance(track.get("segments"),list):
            raise ValueError("轨道缺少 segments")
        if not track["segments"]:
            continue
        lanes+=1
        clips+=len(track["segments"])
        if lanes>64 or clips>5000:
            raise ValueError("每次最多 64 轨和 5000 个片段")
        for segment in track["segments"]:
            box=segment.get("target_timerange") if isinstance(segment,dict) else None
            if not isinstance(box,dict):
                raise ValueError("片段缺少 target_timerange")
            start,duration=box.get("start"),box.get("duration")
            if type(start)!=int or type(duration)!=int or start<0 or duration<=0 or start+duration>9007199254740991:
                raise ValueError("时间应是微秒整数，起点非负且时长为正")
            end=max(end,start+duration)
    if not clips:
        raise ValueError("时间轴为空")
    count=args.get("cursor_count",48)
    status=launch(path,cursors=count,collaboration=True) if args.get("open_player",True) else "not_opened"
    return {"effect":"cut_timeline","tracks":lanes,"clips":clips,"end_us":end,"cursor_count":count,
            "requires_calibration":True,"player":"not_opened" if status=="record_only" else status}


def invoke(name,args):
    """以任务 ID 隔离各工作流，并在同一文件锁内完成校验和追加。"""
    if name not in SCHEMAS:
        raise ValueError("未知的 CursorFlock 工具")
    validate(args,SCHEMAS[name])
    if name=="flock_design":
        return present_design(args)
    if name=="flock_cad":
        return present_cad(args)
    if name=="flock_blender":
        return present_blender(args)
    if name=="flock_cut":
        return present_cut(args)
    presentation=name=="flock_rebuild"
    start=name=="flock_start" or presentation
    if presentation and Path(args["image_path"]).suffix.lower()==".ai":
        return present_illustrator(args)
    if presentation and Path(args["image_path"]).suffix.lower()==".psd":
        return present_psd(args)
    if args.get("photoshop"):
        raise ValueError("PS 联动需要真实 .psd 原件，合成图片只能用于普通演示")
    team=args.get("collaboration",args.get("photoshop_live",False) or args.get("illustrator_live",False))
    if team:
        args={**args,"collaboration":True,"cursor_count":args.get("cursor_count",48)}
    if presentation and team:
        args={**args,"effect":"layers"}
    if presentation:
        args={**args,"title":"群鼠重建","steps":["展示原图"],"effect":args.get("effect","rebuild"),"cursor_count":args.get("cursor_count",24)}
    illustrator=args.get("illustrator_live",False)
    if illustrator and args.get("photoshop_live"):
        raise ValueError("同一任务只能跟随一个设计软件")
    live=illustrator or args.get("photoshop_live",False)
    if live:
        if args.get("overlay") or not args.get("open_player",True) or args.get("effect","track")!="track":
            raise ValueError("实时跟随须打开桌面版，不能与普通悬浮或重建模式混用")
        args={**args,"effect":"track","cursor_count":args.get("cursor_count",4)}
    task=uuid4().hex if start else args["task_id"]
    visual=visuals(args)
    path=HOME/(task+".jsonl")
    if start:
        HOME.mkdir(parents=True,mode=0o700,exist_ok=True)
    flags=os.O_RDWR|os.O_APPEND
    if start:
        flags|=os.O_CREAT|os.O_EXCL
    try:
        fd=local_open(path,flags)
    except FileNotFoundError:
        raise ValueError("找不到对应的任务记录") from None
    with os.fdopen(fd,"r+b",buffering=0) as fp:
        attr=os.fstat(fd)
        if not stat.S_ISREG(attr.st_mode) or (not WINDOWS and attr.st_uid!=os.getuid()) or attr.st_nlink!=1:
            raise ValueError("任务记录无效")
        lock_record(fp)
        now=time.time_ns()//1_000_000
        if start:
            event={"type":"start","taskId":task,"steps":args["steps"],"title":args["title"],"backdrop":"status",
                   "t":0,"step":0,"startedAt":now,"stepCount":len(args["steps"]),"seq":1}
        else:
            last=latest(fp)
            if last.get("taskId")!=task:
                raise ValueError("任务 ID 不匹配")
            event=last
        if name in ("flock_update","flock_finish"):
            if last["type"] in ("done","error"):
                raise ValueError("任务已结束，不能继续写入")
            step=args.get("step",last["step"])
            progress=args.get("progress",last.get("progress"))
            if step<last["step"] or step>=last["stepCount"]:
                raise ValueError("阶段序号越界或倒退")
            if progress is not None and progress<last.get("progress",0):
                raise ValueError("进度不能倒退")
            event={k:last[k] for k in ("taskId","stepCount","startedAt")}
            event.update(type=args.get("outcome","progress"),step=step,message=args["message"],
                         t=max(last["t"],now-last["startedAt"]),seq=last["seq"]+1)
            if event["t"]>86_400_000:
                raise ValueError("记录达到 24 小时上限，请分段")
            if progress is not None:
                event["progress"]=progress
            if event["type"]=="done":
                event["progress"]=100
            if args.get("highlight"):
                event["highlight"]=True
        if name not in ("flock_open","flock_status"):
            if presentation:
                event["presentation"]=True
            event.update(visual)
            line=(json.dumps(event,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n").encode()
            if presentation:
                # 只记录创建完成的演示。12 秒动效由本地时钟驱动，不伪造 AI 执行时长。
                event={k:event[k] for k in ("taskId","stepCount","startedAt","step","t")}
                event.update(type="done",seq=2,progress=100,message="图片重建演示 · 原图未修改")
                line+=(json.dumps(event,ensure_ascii=False,separators=(",",":"))+"\n").encode()
            reserve=0 if event["type"] in ("done","error") else 1
            if event["seq"]+reserve>10000 or fp.seek(0,os.SEEK_END)+len(line)+reserve*2048>LIMIT:
                raise ValueError("记录将超出上限，请省略图片或结束本段")
            written=0
            while written<len(line):
                written+=fp.write(line[written:])
    result={"task_id":task,"state":event["type"],"step":event["step"],"progress":event.get("progress"),
            "events":event["seq"],"elapsed_ms":event["t"]}
    if presentation:
        result.update(presentation=True,cursor_count=args["cursor_count"])
    if name in ("flock_start","flock_open","flock_finish","flock_status","flock_rebuild"):
        result["record"]=str(path)
    if live:
        result["illustrator_live" if illustrator else "photoshop_live"]=True
        result["player"]=launch(path,cursors=args["cursor_count"],live=True,illustrator=illustrator,collaboration=team)
    elif name=="flock_open" or (start and args.get("open_player",True)):
        result["player"]=launch(path,args.get("overlay",False))
    return result


def rpc(request,session):
    """实现本地 MCP 所需的初始化、保活、工具枚举和调用。通知没有返回消息。"""
    valid=isinstance(request,dict) and request.get("jsonrpc")=="2.0" and isinstance(request.get("method"),str)
    base={"jsonrpc":"2.0","id":request.get("id") if isinstance(request,dict) else None}
    if not valid:
        return {**base,"error":{"code":-32600,"message":"Invalid Request"}}
    method=request["method"]
    if "id" not in request:
        if method=="notifications/initialized" and session.get("version"):
            session["ready"]=True
        return None
    params=request.get("params",{})
    if not isinstance(params,dict):
        return {**base,"error":{"code":-32602,"message":"Invalid params"}}
    if method=="initialize":
        v=params.get("protocolVersion")
        session["version"]=v if v in VERSIONS else VERSIONS[0]
        result={"protocolVersion":session["version"],"capabilities":{"tools":{"listChanged":False}},
                "serverInfo":{"name":"cursorflock","version":"0.7.0"}}
    elif method=="ping":
        result={}
    elif not session.get("ready"):
        return {**base,"error":{"code":-32002,"message":"Not initialized"}}
    elif method=="tools/list":
        result={"tools":TOOLS}
    elif method=="tools/call":
        if not isinstance(params.get("name"),str) or params["name"] not in SCHEMAS:
            return {**base,"error":{"code":-32602,"message":"Unknown tool"}}
        try:
            payload=invoke(params["name"],params.get("arguments",{}))
            result={"content":[{"type":"text","text":json.dumps(payload,ensure_ascii=False)}]}
        except (ValueError,TypeError,KeyError,OSError) as exc:
            result={"isError":True,"content":[{"type":"text","text":str(exc)[:240]}]}
    else:
        return {**base,"error":{"code":-32601,"message":"Method not found"}}
    return {**base,"result":result}


def serve():
    """在标准输入输出上按行交换 UTF-8 JSON，不监听网络端口。"""
    session={}
    for raw in sys.stdin.buffer:
        try:
            response=rpc(json.loads(raw),session)
        except (ValueError,UnicodeError,RecursionError):
            response={"jsonrpc":"2.0","id":None,"error":{"code":-32700,"message":"Parse error"}}
        if response is not None:
            sys.stdout.buffer.write((json.dumps(response,ensure_ascii=True,allow_nan=False)+"\n").encode())
            sys.stdout.buffer.flush()


if __name__=="__main__":
    if WINDOWS:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    if sys.argv[1:]==["--stdio"]:
        serve()
    elif len(sys.argv)==3:
        try:
            print(json.dumps(invoke(sys.argv[1],json.loads(sys.argv[2])),ensure_ascii=False))
        except (ValueError,KeyError,TypeError,OSError) as error:
            sys.exit(str(error))
    else:
        sys.exit("用法：bridge.py --stdio 或 bridge.py flock_start '{...}'")
