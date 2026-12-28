/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const property=require('./generate'),Cut=require('../web/cut');
const fixture=require('../examples/editor.flockcut.json');
/** 构造与本机草稿一致的微秒时间，不依赖用户工程。 */
function part(start,duration){return {target_timerange:{start,duration}};}
/** 在有无多余媒体字段的情况下运行相同的真实解析函数。 */
function load(tracks){return Cut.parse(JSON.stringify({tracks}));}
test('时间轴提取忽略姓名、路径、文字和源片段裁剪点，保留空隙及目标时间',()=>{
  const item={...part(200,500),source_timerange:{start:0,duration:5000},name:'private'};
  const draft=load([{type:'video',name:'private',segments:[item,part(0,100)]},{type:'audio',segments:[]}]);
  assert.equal(draft.count,2);
  assert.equal(draft.end,700);
  assert.equal(draft.rows.length,1);
  assert.ok(!JSON.stringify(draft).includes('private'));
  assert.deepEqual(Cut.plan(draft)[0].clips.map(c=>[c.x,c.right]),[[0,1/7],[2/7,1]]);
});
test('通过轨道顺序、高度与可见性进行独立校准，隐藏最长轨也保持原片时基',()=>{
  const draft=load([{type:'video',segments:[part(0,20)]},{type:'text',segments:[part(0,10)]},{type:'audio',segments:[part(0,12)]}]);
  assert.deepEqual(draft.rows.map(r=>r.kind),['文字','视频','音频']);
  draft.rows.reverse();draft.rows[1].enabled=false;draft.rows[0].weight=3;
  const rows=Cut.plan(draft);
  assert.deepEqual(rows.map(r=>[r.y,r.h,r.clips[0].right]),[[0,.75,.6],[.75,.25,.5]]);
  draft.rows.forEach(r=>r.enabled=false);
  assert.deepEqual(Cut.plan(draft),[]);
});
property('重排后每个主指针都落在真实轨道的某个片段内，回放结束不残留指针',int=>{
  const src=load(Array.from({length:1+int(16)},()=>({type:'text',segments:Array.from({length:1+int(22)},(_,i)=>part(i*100,1+int(99)))})));
  src.rows.forEach(r=>{r.weight=1+int(4);});
  const w=100+int(3000),h=24+int(900),rows=Cut.plan(src);
  for(const q of [0,.03,.12,.36,.66,.82,.94,1]){
    const actors=Cut.frame(rows,q,w,h,15000);
    assert.ok(actors.length<=8);
    if(q===1||q===0)assert.equal(actors.length,0);
    for(const a of actors){
      const row=rows.find(r=>r.index===a.id);
      assert.ok(a.y>=row.y*h&&a.y<=(row.y+row.h)*h);
      assert.ok(row.clips.some(c=>a.x>=c.x*w-1e-7&&a.x<=c.right*w+1e-7));
      assert.ok(a.previous[0]<=a.x&&a.f>=0&&a.f<=1);
    }
  }
});
test('无效轨道、空草稿、不可读内容及超限对象在显示前拒绝',()=>{
  for(const text of ['','{}','不可读','{"tracks":[]}','{"tracks":[null]}'])assert.throws(()=>Cut.parse(text));
  for(const item of [null,{},part(-1,1),part(0,0),part(1,true),part(1.8,12),part(Number.MAX_SAFE_INTEGER,1)])
    assert.throws(()=>load([{type:'video',segments:[item]}]));
  assert.throws(()=>load([{segments:Array(5001).fill(part(1,1))}]));
  assert.throws(()=>load(Array(65).fill({segments:[part(0,1)]})));
});
test('示例有五轨，进度归零只遮片段，完整回放后清空悬浮层',()=>{
  const draft=Cut.parse('\uFEFF'+JSON.stringify(fixture));
  assert.deepEqual([draft.count,draft.end,draft.rows.length],[21,24000000,5]);
  let clears=0,blocks=0;
  const p={w:800,h:300,c:{clearRect(){clears++;},fillRect(){blocks++;}}};
  Cut.paint(p,Cut.plan(draft),0,15000,{},'reveal');
  assert.equal(blocks,21);
  Cut.paint(p,Cut.plan(draft),0,15000,{},'pointers');
  Cut.paint(p,Cut.plan(draft),1,15000,{},'reveal');
  assert.equal(clears,3);assert.equal(blocks,21);
});
