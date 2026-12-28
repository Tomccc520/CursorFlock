"""用真实文件验证 MCP 的读写边界、跨进程互斥和终态不变量。"""
import json
import os
import random
import sys
import tempfile
import unittest
from unittest.mock import patch
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "skills/cursorflock/scripts"))
import bridge


def append(task):
    """模拟各个独立客户端交错写入同一任务，不启动应用。"""
    directory, task_id, i = task
    bridge.HOME = directory
    return bridge.invoke("flock_update", dict(task_id=task_id,step=0,message=f"选区 {i}"))["events"]


class RecordTests(unittest.TestCase):
    """每轮任务独立保存，避免读取或修改用户记录。"""

    def setUp(self):
        """固定种子和目录，便于根据失败信息复现。"""
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(setattr,bridge,"HOME",bridge.HOME)
        bridge.HOME = Path(tmp.name)
        self.rng = random.Random(int(os.environ.get("FLOCK_SEED",20261228)))

    def test_follow_command(self):
        """分别核对两个桌面入口，只传递任务路径，不把跟随请求误发到原稿回放。"""
        for platform in ("darwin","win32"):
            windows=platform=="win32"
            with self.subTest(platform=platform),patch.object(bridge.sys,"platform",platform), \
                    patch.object(bridge,"WINDOWS",windows),patch.object(Path,"is_file",return_value=True), \
                    patch.dict(os.environ,{"CURSORFLOCK_NO_OPEN":"0"}),patch.object(bridge.subprocess,"Popen") as proc:
                record=Path("C:/Test/session.jsonl" if windows else "/tmp/session.jsonl")
                status=bridge.launch(record,cursors=4,live=True)
                command=proc.call_args.args[0]
                self.assertEqual(command[-6:],["--ps-live","--record",str(record),"--cursors","4","--precise"])
                self.assertNotIn("--photoshop",command)
                if not windows:
                    self.assertIn("-g",command)
                self.assertEqual(status,"open_requested")

    def test_psd_route(self):
        """已有分层原件默认进入 PS 协作版，只有指定播放器才留在本地独立回放。"""
        source = str(Path(__file__).resolve().parent / "fixtures/test.psd")
        with patch.object(bridge,"launch",return_value="open_requested") as start:
            for options,team,count,ps in [({},True,48,True),({"photoshop":False},False,24,False),
                                          ({"collaboration":False},False,4,True),({"overlay":True},False,24,False)]:
                result=bridge.invoke("flock_rebuild",dict(image_path=source,**options))
                self.assertEqual(result["effect"],"photoshop" if ps else "psd_layers")
                start.assert_called_with(Path(source),options.get("overlay",False),count,ps,collaboration=team)
            start.reset_mock()
            bridge.invoke("flock_rebuild",dict(image_path=source,open_player=False))
            start.assert_not_called()

    def test_tail(self):
        """最后一行可跨任意分块边界。半行或损坏数据不能回退到上一行。"""
        path = bridge.HOME / "test.jsonl"
        for size in [0,1,65535,65536,65537,131072,1048576]+[self.rng.randrange(250000) for _ in range(45)]:
            event = dict(message="🙂选区\n"+("a"*size)+"分层")
            line = json.dumps(event,ensure_ascii=False).encode()
            with self.subTest(size=size), path.open("w+b",buffering=0) as fp:
                fp.write(b'{"type":"start"}\n'*self.rng.randrange(5)+line)
                with self.assertRaises(ValueError):
                    bridge.latest(fp)
                fp.seek(0,2)
                fp.write(b"\n")
                self.assertEqual(bridge.latest(fp), event)
                fp.write(b'{\n')
                with self.assertRaises(ValueError):
                    bridge.latest(fp)

    def test_clients(self):
        """并发重连后序号连续、任务隔离、错误输入和终态后写入均不污染记录。"""
        jobs = [bridge.invoke("flock_start",dict(title="测试",steps=["生成","检查"],open_player=False))
                for _ in range(6)]
        inputs = [(bridge.HOME,job["task_id"],i) for job in jobs for i in range(self.rng.randrange(3,22))]
        self.rng.shuffle(inputs)
        with ProcessPoolExecutor(3) as pool:
            replies = list(pool.map(append, inputs))
        for i,job in enumerate(jobs):
            self.assertNotIn("player",job)
            task_id = job["task_id"]
            path = Path(job["record"])
            sequence = sorted(r for (_,key,_),r in zip(inputs,replies) if key==task_id)
            self.assertEqual(sequence,list(range(2,len(sequence)+2)))
            bridge.invoke("flock_update",dict(task_id=task_id,message="检查",step=1,progress=95))
            raw = path.read_bytes()
            for bad in [dict(step=0),dict(progress=94),dict(cursor_count=65),dict(focus_y=-1)]:
                with self.assertRaises(ValueError):
                    bridge.invoke("flock_update",{**dict(task_id=task_id,step=1,message="失败"),**bad})
                self.assertEqual(path.read_bytes(),raw)
            end = "done" if i%2 else "error"
            bridge.invoke("flock_finish",dict(task_id=task_id,outcome=end,message="结束"))
            closed = path.read_bytes()
            with self.assertRaises(ValueError):
                bridge.invoke("flock_finish",dict(task_id=task_id,outcome="done",message="重复"))
            self.assertEqual(path.read_bytes(),closed)
            rows = list(map(json.loads,closed.splitlines()))
            self.assertTrue(all(r["taskId"]==task_id and r["seq"]==j for j,r in enumerate(rows,1)))
            self.assertEqual(rows[-1]["type"],end)
            self.assertEqual(rows[-1]["progress"],100 if end=="done" else 95)
            self.assertTrue(all(a["t"]<=b["t"] for a,b in zip(rows,rows[1:])))


if __name__ == "__main__":
    unittest.main()
