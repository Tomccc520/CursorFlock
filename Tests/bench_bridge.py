"""使用同一份真实图片记录，比较两份源码处理 flock_status 的耗时。"""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
from time import perf_counter_ns
import sys


def load(root, folder):
    """加载指定版本的桥接模块，把任务目录限制在临时文件夹。"""
    spec = spec_from_file_location("bridge", root / "skills/cursorflock/scripts/bridge.py")
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    module.HOME = folder
    return module


def measure(module, job):
    """计入参数校验、打开文件、加锁、读取、解析和返回状态的总耗时。"""
    start = perf_counter_ns()
    state = module.invoke("flock_status", {"task_id": job["task_id"]})
    elapsed = (perf_counter_ns() - start) / 1e6
    assert state["events"] == 1 and state["state"] == "start"
    return elapsed, state


def compare(old, current):
    """交替调用两版代码，排除一次预热，报告中位数与结果一致性。"""
    with TemporaryDirectory() as tmp:
        before, after = (load(root, Path(tmp)) for root in (old, current))
        for image in (False, True):
            args = dict(title="海报", steps=["制作"], open_player=False)
            if image:
                args["image_path"] = str(current / "examples/orange.jpg")
            job = before.invoke("flock_start", args)
            times = {before: [], after: []}
            for i in range(8):
                for module in ([after,before] if i%2 else [before,after]):
                    ms, state = measure(module, job)
                    if i:
                        times[module].append(ms)
                    if module is before and i==0:
                        reference = state
                    assert state == reference
            a,b = (median(times[m]) for m in (before,after))
            print(f"{Path(job['record']).stat().st_size} B  {a:.4f} -> {b:.4f} ms  {a/b:.1f}x")


if __name__ == "__main__":
    compare(Path(sys.argv[1]).resolve(), Path(__file__).resolve().parents[1])
