#!/usr/bin/env python3
"""
@copyright Tomda (https://www.tomda.top)
@copyright UIED技术团队 (https://fsuied.com)
@author UIED技术团队
@createDate 2026-12-28
"""
import json
from pathlib import Path
import sys
from flock import picture


def example_events():
    """直接构造一份标明模拟的 20 分钟样例，演示密集回调和长等待，不运行模型。"""
    steps=["检查构图","定位主体","识别标题","整理背景","检查图层"]
    yield {"type":"start","title":"海报分层 · 长任务示例","steps":steps,"t":0,"image":picture(Path(__file__).with_name("orange.jpg")),
           "message":"演示记录，所有节点均为模拟数据"}
    roles=[("商品",.31,.24,.41,.58),("文案",.05,.08,.9,.19),("前景",.06,.55,.35,.32),("背景",.66,.31,.29,.38)]
    for n in range(1,121):
        step=(n-1)//24
        agents=[]
        for i,(name,x,y,w,h) in enumerate(roles):
            side=((n-1)/7+i)%4
            u,v=[(0,0),(1,0),(1,1),(0,1)][int(side)]
            du,dv=[(1,0),(0,1),(-1,0),(0,-1)][int(side)]
            a={"id":str(i),"label":name,"x":x+w*(u+du*(side%1)),"y":y+h*(v+dv*(side%1))}
            if i==[2,0,1,3,0][step] or step==4:
                a["box"]=[x,y,w,h]
            agents.append(a)
        key=n%24==0
        yield {"type":"progress","step":step,"t":n*9900,"progress":round(99*n/120,1),"agents":agents,
               "highlight":key,"message":"模拟 · "+steps[step]+("阶段完成" if key else "进行中")}
    yield {"type":"done","message":"模拟完成，未生成 PSD","t":1200000}


if __name__=="__main__":
    with Path(sys.argv[1] if len(sys.argv)>1 else "long-task.jsonl").open("x",encoding="utf-8") as file:
        for event in example_events():
            file.write(json.dumps(event,ensure_ascii=False,separators=(",",":"))+"\n")
