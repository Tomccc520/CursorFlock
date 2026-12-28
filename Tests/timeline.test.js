/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const t=require('../web/timeline.js');
const start={type:'start',title:'真实任务',steps:['读图','处理'],taskId:'1'};
const p={type:'progress',step:1,progress:40,agents:[{x:.2,y:.5,label:'主体',box:[.2,.5,.3,.35]}]};
test('未上报百分比时不自行推进',()=>{
  const log=t.create();t.append(log,start);
  assert.equal(t.at(log,900000).progress,null);
  assert.equal(t.at(log,900000).terminal,false);
});
test('回放只显示已到达事件，终态需要 done',()=>{
  const log=t.create();t.append(log,start,0);t.append(log,p,2500);
  t.append(log,{type:'progress',progress:100},3000);
  t.append(log,{type:'done'},5100);
  assert.equal(t.at(log,2499).progress,null);
  assert.equal(t.at(log,2500).agents[0].label,'主体');
  assert.equal(t.at(log,4050).terminal,false);
  assert.equal(t.at(log,5100).terminal,true);
  const restored=t.read(log.lines.join('\n'));
  assert.deepEqual(restored.frames,log.frames);
});
test('错误时保留最后一次可信进度，终态后禁止追加',()=>{
  const log=t.create();t.append(log,start);t.append(log,p);t.append(log,{type:'error'});
  assert.equal(log.frames.at(-1).progress,40);
  assert.throws(()=>t.append(log,{type:'done'}));
});
test('拒绝无效状态、越界、任务串线和远程资源',()=>{
  const log=t.create();assert.throws(()=>t.append(log,p));t.append(log,start);t.append(log,p);
  for(const event of [{step:0},{step:4},{taskId:'other'},{progress:10},{progress:101},{t:-2},{image:'https://invalid/'},{agents:[{x:1.2,y:0}]},{agents:[{x:0,y:0,box:[.9,.9,.2,.2]}]}]){
    assert.throws(()=>t.append(log,{type:'progress',...event}));
  }
  assert.equal(log.frames.length,2);
});
test('模拟演示五阶段边界',()=>{
  assert.deepEqual([0,4000,8000,12000,16000,20000].map(ms=>t.demo(ms).step),[0,1,2,3,4,4]);
  assert.equal(t.demo(20000).terminal,true);
});

test('讲解节奏延长瞬间完成的各阶段，保留真实日志和原始时钟',()=>{
  const log=t.create();
  t.append(log,{...start,t:0});
  t.append(log,{...p,t:120});
  t.append(log,{type:'done',t:120});
  const original=JSON.stringify(log);
  assert.equal(t.needsGuide(log),true);
  const guided=t.playback(log,true);
  assert.deepEqual(guided.frames.map(f=>f.t),[0,1650,3300]);
  assert.equal(t.at(guided,1700).progress,40);
  assert.equal(t.at(guided,3300).terminal,true);
  assert.equal(t.at(t.playback(log,false),120).terminal,true);
  assert.equal(JSON.stringify(log),original);
});

test('讲解回放压缩长等待，保留同阶段的连续坐标事件',()=>{
  const log=t.create();
  for (const event of [{...start,t:0},{...p,t:50000},{...p,t:50050},{type:'error',t:80000}]) t.append(log,event);
  assert.equal(t.needsGuide(log),true);
  const guided=t.playback(log,true);
  assert.deepEqual(guided.frames.map(f=>f.t),[0,3500,3550,7050]);
  assert.equal(t.at(guided,7050).type,'error');
  assert.equal(t.indexAt(t.create(),0),-1);
  assert.equal(t.at(log,7050).type,'start');
});

test('两小时 6000 个节点压缩为 15、30、60 秒，实测进度和原始时间保持不变',()=>{
  const log=t.create();t.append(log,{...start,t:0});
  for(let i=1;i<5999;i++){
    t.append(log,{type:'progress',t:1200*i,step:i<3120?0:1,
      progress:i/60,highlight:i===2300||i===4725,message:'节点'+i});
  }
  t.append(log,{type:'done',t:7200000});
  assert.equal(t.defaultPace(log),'30');
  for(const seconds of [15,30,60]){
    const cut=t.reelFor(log,String(seconds));
    assert.equal(cut.duration,seconds*1000);
    assert.equal(cut.frames[0].t,0);
    assert.ok(cut.frames.length<=seconds);
    assert.equal(cut.frames.at(-1).type,'done');
    assert.equal(t.at(cut,cut.duration-1).progress,100);
    assert.deepEqual(cut.frames.filter(f=>f.highlight).map(f=>f.sourceIndex),[2300,4725]);
    assert.ok(cut.frames.some(f=>f.sourceIndex===3120));
    cut.frames.forEach((frame,i)=>{
      if(i)assert.ok(frame.t>cut.frames[i-1].t);
      assert.equal(frame.progress,log.frames[frame.sourceIndex].progress);
    });
  }
  assert.equal(t.reelFor(log,'real').frames.at(-1).t,7200000);
  assert.equal(log.frames.length,6000);
});

test('未完成的快照和失败任务不会被精华模式改成成功',()=>{
  const log=t.create();t.append(log,{...start,t:0});
  for(let i=0;i<40;i++)t.append(log,{...p,t:10000*(i+1),highlight:true});
  const cut=t.digest(log,15);
  t.append(log,{type:'error',t:500000});
  assert.equal(cut.frames.at(-1).terminal,false);
  assert.equal(t.digest(log,30).frames.at(-1).type,'error');
  assert.throws(()=>t.digest(log,0));
});
