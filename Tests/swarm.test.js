/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const swarm=require('../web/swarm.js');
const timeline=require('../web/timeline.js');
const preview='data:image/png;base64,AAAA';
const start={type:'start',title:'海报',steps:['预览','导出'],effect:'rebuild',cursor_count:40,t:0};
const energy=Float32Array.from({length:96*96},(_,i)=>i%173);

test('长图、宽图与方图的每一块像素都只分配一次',()=>{
  for(const aspect of [.125,.5,1,2,8]){
    const mask=new Uint8Array(96*96);
    for(const job of swarm.divide(aspect,energy)){
      const [x,y,w,h]=job.box.map(n=>Math.round(n*96));
      assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=96&&y+h<=96);
      for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++)mask[row*96+col]++;
    }
    assert.ok(mask.every(n=>n===1));
  }
});
test('1 至 64 个指针无任务冲突，回拖和前进命中相同轨迹',()=>{
  for(const count of [1,2,6,13,24,40,64]){
    const plan=swarm.schedule(swarm.divide(1,energy),count);
    assert.equal(plan.lanes.length,count);
    for(const [i,lane] of plan.lanes.entries()){
      let end=0;
      for(const job of lane){
        assert.ok(job.at>=end&&job.span>0);
        end=job.at+job.span;assert.ok(end<=.865);
        const mid=swarm.point(plan,i,job.at+job.span*.5);
        assert.equal(mid.job,job);
      }
      for(const t of [0,.032,.1,.512,.899,1]){
        const p=swarm.point(plan,i,t);
        assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));
        swarm.point(plan,i,t+.9);
        assert.deepEqual(swarm.point(plan,i,t),p);
      }
    }
  }
});
test('重建只改变可视时间，文字更新不重放旧图，真实定位优先',()=>{
  const log=timeline.create();
  timeline.append(log,start);
  timeline.append(log,{type:'progress',t:4000,image:preview});
  const f=timeline.append(log,{type:'progress',t:7000,message:'仍在制作'});
  assert.equal(timeline.buildTime(f,7000),.5);assert.equal(f.progress,null);
  assert.equal(f.cursorCount,40);
  const actual=timeline.append(log,{type:'progress',t:8100,agents:[{id:'x',x:0,y:1}]});
  assert.equal(timeline.buildTime(actual,8500),null);
  const done=timeline.append(log,{type:'done',t:9000,image:preview});
  assert.deepEqual(done.agents,[]);
  const real=timeline.reelFor(log,'real');
  assert.equal(real.duration,15000);
  assert.equal(timeline.buildTime(real.frames.at(-1),15000),1);
  assert.equal(timeline.reelFor(log,'15').duration,15000);
  assert.equal(timeline.reelFor(log,'guide').frames[1].previewAt,3500);
  assert.equal(done.t,9000);
  assert.equal(log.frames[1].previewAt,4000);
});
test('数量与真实选区分别校验，错误终态立即停止重建',()=>{
  const log=timeline.create();timeline.append(log,{...start,image:preview});
  for(const cursor_count of [0,65,2.3,false,'40'])assert.throws(()=>timeline.append(log,{type:'progress',cursor_count}));
  const agents=Array.from({length:64},(_,i)=>({id:String(i),x:i/64,y:.5}));
  assert.throws(()=>timeline.append(log,{type:'progress',agents:[...agents,{id:'65',x:0,y:0}]}));
  assert.throws(()=>timeline.append(log,{type:'progress',effect:'invalid'}));
  assert.equal(timeline.append(log,{type:'progress',agents,cursor_count:64}).agents.length,64);
  assert.equal(timeline.buildTime(timeline.append(log,{type:'error',agents:[]}),100),null);
});
test('单图演示持续 12 秒，底层记录没有虚构的生成耗时',()=>{
  const log=timeline.create();
  timeline.append(log,{...start,presentation:true,image:preview});
  timeline.append(log,{type:'done',t:0});
  const reel=timeline.reelFor(log,timeline.defaultPace(log));
  assert.equal(reel.duration,12000);
  assert.equal(timeline.buildTime(reel.frames.at(-1),6000,reel.duration),.5);
  assert.equal(reel.frames.at(-1).t,0);
  assert.equal(timeline.rebuildDemo(12000).terminal,true);
});

test('大小默认缩至原来的 75%，有效范围按 5% 步进，异常偏好不影响播放',()=>{
  for(const n of [null,undefined,'',0,49,151,NaN,'bad'])assert.equal(swarm.pointerSize(n),75);
  for(const n of [50,'75',100,125,150])assert.equal(swarm.pointerSize(n),Number(n));
  assert.equal(swarm.pointerSize(82),80);
});
