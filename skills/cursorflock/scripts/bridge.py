#!/usr/bin/env python3
"""
@copyright Tomda (https://www.tomda.top)
@copyright UIED技术团队 (https://fsuied.com)
@author UIED技术团队
@createDate 2026-12-28
"""
import sys
import base64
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
       "description":"画面中的指针总数，默认 24。用户想要密集效果时推荐 40 或 64。只改变视觉表现，不代表真实 AI 数量。"}
EFFECT={"type":"string","enum":["track","rebuild","layers"],
        "description":"layers 框选元素并逐个显示模拟图层。track 跟随实际定位。rebuild 在每张新预览到达时从空白重建，真实 agents 优先。无图时仅展示状态。"}
OVERLAY={"type":"boolean","default":False,
         "description":"用户明确希望在 PS、Illustrator 等软件上悬浮展示时启用。Windows 和 Mac 端由用户框选范围，不操作目标软件。"}
TOOLS = [
    tool("flock_start", "为用户要求展示的工作开启一份本机记录并返回 task_id。要群鼠重建时选 effect=rebuild 和 cursor_count，后续仅上报真实节点。已有成图单独演示用 flock_rebuild。",
         ["title", "steps"], title={"type": "string", "minLength": 1, "maxLength": 50},
         steps={"type": "array", "minItems": 1, "maxItems": 24, "items": {"type": "string", "minLength": 1, "maxLength": 24}},
         effect=EFFECT, cursor_count=COUNT,
         overlay=OVERLAY, open_player={"type": "boolean", "default": True, "description":"关闭后只记日志，不打开窗口"}, **VISUAL),
    tool("flock_update", "穿插上报真实里程碑，立即返回。没有实测进度就省略 progress。无需等待动画。",
         ["task_id", "step", "message"], task_id=TASK_ID,
         step={"type": "integer", "minimum": 0, "maximum": 23, "description":"从零开始的阶段序号"},
         message=MESSAGE, progress={"type":"number","minimum":0,"maximum":100},
         cursor_count=COUNT, effect=EFFECT,
         highlight={"type":"boolean","description":"值得在精华回放中优先保留的成果"}, **VISUAL),
    tool("flock_finish", "完成或失败时结束本机记录。保留回放，不结束其他程序。", ["task_id","outcome","message"],
         task_id=TASK_ID, outcome={"type":"string","enum":["done","error"]}, message=MESSAGE, effect=EFFECT, cursor_count=COUNT, **VISUAL),
    tool("flock_status", "以已知 task_id 查看记录的阶段与终态，供中断后继续。不会查询生成服务。", ["task_id"], task_id=TASK_ID),
    tool("flock_open", "按 task_id 在本机打开进行中的任务或回放已结束的任务。", ["task_id"], task_id=TASK_ID, overlay=OVERLAY),
    tool("flock_rebuild", "用户发图要演示时直接使用可读取的本机图片。边框选边生成图层用 effect=layers，PS 悬浮加 overlay=true。单次播放并返回回放路径。默认 24 个指针。长图自动分屏向下滚动，分工与收尾都由播放器完成。无需 start/update/finish，不会生成或修改原图。",
         ["image_path"], image_path=VISUAL["image_path"], cursor_count=COUNT,
         effect={**EFFECT,"enum":["rebuild","layers"],"description":"rebuild 逐块重建。layers 在原图框选并生成模拟图层列表，长图会边滚动边框选。"},
         overlay=OVERLAY, open_player={"type":"boolean","default":True,"description":"false 时只保存演示记录"})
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
    for key in ("cursor_count","effect","focus_y"):
        if key in args:
            data[key]=args[key]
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


def launch(path, overlay=False):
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
        subprocess.Popen(command,start_new_session=not WINDOWS,
                         stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        return "open_requested"
    except OSError:
        return "open_failed"


def invoke(name,args):
    """以任务 ID 隔离各工作流，并在同一文件锁内完成校验和追加。"""
    if name not in SCHEMAS:
        raise ValueError("未知的 CursorFlock 工具")
    validate(args,SCHEMAS[name])
    presentation=name=="flock_rebuild"
    start=name=="flock_start" or presentation
    if presentation:
        args={**args,"title":"群鼠重建","steps":["展示原图"],"effect":args.get("effect","rebuild"),"cursor_count":args.get("cursor_count",24)}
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
    if name=="flock_open" or (start and args.get("open_player",True)):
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
                "serverInfo":{"name":"cursorflock","version":"0.3.0"}}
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
