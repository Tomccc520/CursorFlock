/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const cad=require('../web/dxf');
/** 构造含图层表和实体段的最小 UTF-8 文本图纸。 */
function documentOf(entities,table=[]){
  return [0,'SECTION',2,'TABLES',...table,0,'ENDSEC',0,'SECTION',2,'ENTITIES',...entities,0,'ENDSEC',0,'EOF'].join('\r\n');
}
/** 生成指定起终点的直线记录。 */
function line(name,x,y,a,b){return [0,'LINE',8,name,10,x,20,y,11,a,21,b];}
test('相机样例保留 10 层和 500 个实体，笔尖始终在当前线段上',()=>{
  const im=cad.read(fs.readFileSync(require.resolve('../examples/camera.dxf'),'utf8'));
  assert.deepEqual([im.jobs.length,im.entities,im.skipped],[10,500,0]);
  assert.equal(im.jobs.at(-1).end,1);
  for(const job of im.jobs){
    for(let i=0;i<=100;i++){
      const {x,y,index}=cad.point(job,i/100),{a,b}=job.strokes[index];
      assert.ok(Math.abs((x-a[0])*(b[1]-a[1])-(y-a[1])*(b[0]-a[0]))<1e-6);
      assert.ok(x>=-1e-6&&x<=im.width+1e-6&&y>=-1e-6&&y<=im.height+1e-6);
    }
  }
});
test('负坐标等比翻转，同名图层合并，断开的线段不补线',()=>{
  const j=cad.read(documentOf([...line('A',-10,-10,0,0),...line('a',10,10,20,20)])).jobs;
  assert.equal(j.length,1);assert.equal(j[0].strokes.length,2);
  assert.deepEqual(cad.point(j[0],0),{x:0,y:1800,index:0});
  assert.deepEqual(cad.point(j[0],1),{x:1800,y:0,index:1});
  assert.ok(cad.point(j[0],.501).x>1200);
});
test('关闭、冻结、隐藏和图纸空间均不参与模型边界，跨零度圆弧取短弧',()=>{
  const im=cad.read(documentOf([...line('A',0,0,99,99),...line('B',0,0,20,20),...line('C',0,0,9,9),60,1,
    ...line('D',0,0,8,8),67,1,0,'ARC',8,'E',10,0,20,0,40,2,50,351,51,9],
    [0,'LAYER',2,'a',62,-2,0,'LAYER',2,'B',70,1]));
  assert.equal(im.entities,1);assert.equal(im.jobs[0].strokes.length,6);
  assert.ok(im.width<im.height);
});
test('闭合多段线回到起点，带弧度、图块和文本不冒充直线',()=>{
  const square=[0,'LWPOLYLINE',90,4,70,1,10,0,20,0,10,1,20,0,10,1,20,1,10,0,20,1];
  const im=cad.read(documentOf([...square,...square,42,1,0,'INSERT',0,'TEXT']));
  assert.equal(im.skipped,3);assert.equal(im.jobs[0].strokes.length,4);
  assert.deepEqual(im.jobs[0].strokes.at(-1).b,im.jobs[0].strokes[0].a);
});
test('损坏、空白、二进制和非有限坐标不会启动空白演示',()=>{
  for(const s of ['',documentOf([]),'AutoCAD Binary DXF\0',documentOf(line('x',0,0,NaN,5)),
      documentOf(line('x',0,0,3,4)).slice(0,-3),'X'.repeat(cad.limit+1)])assert.throws(()=>cad.read(s));
});
test('户型示例的 16 层均可播放，尺寸和房间名保留为真实文字',()=>{
  const drawing=cad.read(fs.readFileSync(require.resolve('../examples/apartment.dxf'),'utf8'));
  assert.deepEqual([drawing.jobs.length,drawing.entities,drawing.skipped],[16,1053,0]);
  /** 取出指定图层的文字实体。 */
  const notes=label=>drawing.jobs.find(j=>j.label===label).strokes.map(s=>s.note);
  assert.deepEqual(notes('房间名称').map(n=>n.text),['主卧','次卧','客厅','餐厅','厨房','卫生间','书房','玄关','阳台']);
  assert.ok(notes('尺寸数值').some(n=>n.text==='12400'&&n.angle===0));
  assert.ok(notes('尺寸数值').some(n=>n.text==='8000'&&n.angle===Math.PI/2));
  assert.equal(drawing.jobs.at(-1).end,1);
});
test('竖排文字沿旋转后的基线推进，不支持的镜像文字单独跳过',()=>{
  const label=[0,'TEXT',8,'标注',1,'8000',10,0,20,0,11,100,21,50,40,12,50,90,72,1,73,2];
  const im=cad.read(documentOf([...label,...label,71,2]));
  const a=cad.point(im.jobs[0],0),b=cad.point(im.jobs[0],1);
  assert.equal(im.skipped,1);
  assert.ok(Math.abs(a.x-b.x)<1e-6&&a.y>b.y);
});

require('./generate')('靠边细线选框留在画布内，跨实体定位与逐段查找一致',int=>{
  const w=1+int(3000),h=1+int(3000);
  const lines=[...line('右',w,0,w,h),...line('下',0,0,w,0)];
  for(let i=0;i<30;i++)lines.push(...line('A',int(w),int(h),1+int(w),1+int(h)));
  const im=cad.read(documentOf(lines));
  for(const job of im.jobs){
    const [x,y,bw,bh]=job.box;
    assert.ok(x>=0&&y>=0&&bw>0&&bh>0&&x+bw<=1&&y+bh<=1,JSON.stringify(job.box));
    for(const s of job.strokes){
      for(const [a,b] of [s.a,s.b]){
        assert.ok(a/im.width>=x-1e-12&&a/im.width<=x+bw+1e-12);
        assert.ok(b/im.height>=y-1e-12&&b/im.height<=y+bh+1e-12);
      }
      for(const f of [s.end/job.length,int(10001)/10000]){
        const p=cad.point(job,f);
        assert.equal(p.index,job.strokes.findIndex(z=>z.end>=f*job.length));
        assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));
      }
    }
  }
});
