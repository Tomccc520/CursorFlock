"""演示事件如何驱动鼠标群。该脚本不调用生成模型，不导出 PSD。"""
import argparse
import time
from pathlib import Path
from flock import Task


def main():
    """模拟四个区域的回调，供开发者验证命令触发和回放。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-open", action="store_true")
    parser.add_argument("--fast", action="store_true")
    parser.add_argument("--output")
    args = parser.parse_args()
    image = Path(__file__).with_name("orange.jpg")
    phases = ["分析画面", "定位主体", "检查文字", "分离背景", "汇总选区"]
    job = Task("图片分层 · 接入示例", phases, image=image if image.is_file() else None,
               output=args.output, launch=not args.no_open)
    print("任务记录", job.path, flush=True)
    boxes = [[.31,.24,.41,.58], [.05,.08,.9,.19], [.06,.55,.35,.32], [.66,.31,.29,.38]]
    labels = ["主体", "标题", "前景", "背景"]
    try:
        for n in range(25):
            step = n//5
            agents = []
            for i, (x,y,w,h) in enumerate(boxes):
                u,v = [(0,0),(1,0),(1,1),(0,1)][(n+i)%4]
                point = dict(id=str(i),label=labels[i],x=x+u*w,y=y+v*h)
                if i == [1,0,1,3,2][step] or step == 4:
                    point["box"] = boxes[i]
                agents.append(point)
            job.progress(step, "模拟回调 · "+phases[step], n*4, agents)
            time.sleep(.01 if args.fast else .72)
        job.done("接入示例已结束，未生成 PSD")
    except BaseException:
        job.error("接入示例已中止")
        raise


if __name__ == "__main__":
    main()
