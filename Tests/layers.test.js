/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const layers=require('../web/layers.js');
const story=require('../web/scroll.js');
const timeline=require('../web/timeline.js');
const spec=story.layout({width:900,height:4640});
const vm=require('node:vm');
const fs=require('node:fs');
/** 不依赖浏览器绘图驱动，调用真实示例的图层编排并检查素材边界和时序。 */
function example(){
  const paint=new Proxy({},{get:()=>()=>{}});
  const document={createElement:()=>({getContext:()=>paint})};
  const poster={width:1200,height:1280,parts:Array.from({length:17},()=>({
    image:{width:300,height:320},box:[.25,.25,.25,.25]
  }))};
  const script=fs.readFileSync(require.resolve('../web/poster.js'),'utf8');
  return vm.runInNewContext(script+'\nmakeLongPoster(poster)',{document,poster});
}
const sheet=example();
const jobs=layers.schedule(sheet.elements,spec);

test('内置详情五屏 37 个选区按松开时刻入列，倒放不保留未来选区',()=>{
  assert.equal(jobs.length,37);
  assert.equal(layers.state(jobs,5).done,37);
  for(const j of jobs){
    const [x,y,w,h]=j.box;
    assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=1&&y+h<=1);
    assert.equal(layers.state(jobs,j.end-1e-6).done,j.id);
    assert.equal(layers.state(jobs,j.end).done,j.id+1);
  }
  assert.equal(layers.state(jobs,0).done,0);
});
test('四次跨屏都有两组同时框选，滚动偏移与原图保持一致',()=>{
  for(let page=0;page<4;page++){
    const q=page+.86,view={x:40,y:50,w:500,h:610,spec};
    const f=story.frame(spec,q/spec.count);
    assert.ok(f.travel>0&&f.travel<1);
    const {active}=layers.state(jobs,q);
    assert.deepEqual(active.map(a=>a.index),[page,page+1]);
    for(const job of active){
      const r=layers.rect(job,view,f.top);
      assert.ok(r[1]<view.y+view.h&&r[1]+r[3]>view.y);
      const shifted=layers.rect(job,view,f.top+.01);
      assert.ok(Math.abs(r[1]-shifted[1]-.01*view.h/spec.visible)<1e-7);
    }
    const end=story.frame(spec,(page+1-1e-7)/spec.count);
    const next=story.frame(spec,(page+1)/spec.count);
    assert.ok(Math.abs(end.nextTime-next.t)<1e-6);
  }
});
test('单张成图分层与真实坐标优先规则兼容',()=>{
  const log=timeline.create();
  const f=timeline.append(log,{type:'start',image:'data:image/png;base64,AAAA',effect:'layers',presentation:true,t:0});
  assert.ok(timeline.canBuild(f)&&f.presentation);
  const real=timeline.append(log,{type:'progress',agents:[{x:.3,y:.49,box:[.1,.32,.4,.23]}],t:40});
  assert.ok(!timeline.canBuild(real));
  assert.equal(real.progress,null);
  assert.equal(layers.schedule([['图像选区',0,0,1,1]],{count:1,visible:1,step:1}).length,1);
});

test('首帧不露成图，框选到一半只长出对应宽高，末帧完整显示所有独立素材',()=>{
  assert.equal(new Set(jobs.map(j=>j.sprite)).size,jobs.length);
  for(const job of jobs){
    assert.equal(layers.reveal(job,0),0);
    assert.equal(layers.reveal(job,job.start),0);
    assert.ok(Math.abs(layers.reveal(job,(job.start+job.end)/2)-.5)<1e-8);
    assert.equal(layers.reveal(job,job.end),1);
    assert.equal(layers.reveal(job,5),1);
  }
});
