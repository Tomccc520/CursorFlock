/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const story=require('../web/scroll.js');
const timeline=require('../web/timeline.js');
const spec=story.layout({width:900,height:4640});
const image='data:image/png;base64,AAAA';

test('普通海报保持原视图，长图示例按五屏播放 22 秒',()=>{
  assert.equal(story.layout({width:1080,height:1920}),null);
  assert.equal(story.layout({width:1000,height:2000}).count,2);
  assert.equal(spec.count,5);assert.equal(spec.duration,22000);
  assert.equal(story.layout({width:240,height:30000}).duration,60000);
});

test('每屏只重建新增部分，全部原图覆盖一次，镜头从顶部连续到达图底',()=>{
  for(const ratio of [2,2.5,4.9,6.2,11,32,60]){
    const s=story.layout({width:100,height:100*ratio});
    let end=0,top=0;
    for(let i=0;i<s.count;i++){
      const b=story.band(s,i);
      assert.ok(Math.abs(b.start-end)<1e-9);
      assert.ok(Math.abs(b.inset-(i===0?0:.18))<1e-9);
      assert.ok(b.height>0);
      end=b.end;
      assert.ok(Math.abs(story.frame(s,i/s.count).top-b.top)<1e-9);
    }
    assert.equal(end,1);
    for(let i=0;i<=3000;i++){
      const f=story.frame(s,i/3000);
      assert.ok(f.top>=top-1e-9&&f.top+s.visible<=1.000001);
      assert.ok(f.top-top<.004);
      top=f.top;
    }
    assert.ok(Math.abs(top+s.visible-1)<1e-9);
  }
});

test('暂停、回拖、跳至末尾不依赖上次渲染状态',()=>{
  const scroll=story.frame(spec,.17);
  assert.ok(scroll.travel>0&&scroll.travel<1);
  assert.equal(story.panel(spec,1).terminal,true);
  assert.equal(story.panel(spec,.46).step,2);
  assert.deepEqual(story.frame(spec,.17),scroll);
  assert.equal(story.topFor(spec,0),0);
  assert.equal(story.topFor(spec,1),1-spec.visible);
  assert.ok(Math.abs(story.topFor(spec,.64)+spec.visible/2-.64)<1e-9);
});

test('真实定位与展示进度独立，更新图片后旧焦点清空',()=>{
  const log=timeline.create();
  timeline.append(log,{type:'start',image,steps:['检查'],effect:'rebuild',t:0});
  for(const focus_y of [-1,2,true,null,'0.5',NaN]){
    assert.throws(()=>timeline.append(log,{type:'progress',focus_y}));
  }
  const top=timeline.append(log,{type:'progress',t:50,focus_y:0});
  assert.equal(top.focusY,0);assert.equal(timeline.canBuild(top),false);
  const f=timeline.append(log,{type:'progress',t:100,focus_y:.7,progress:12});
  assert.equal(f.progress,12);assert.equal(f.focusY,.7);
  assert.equal(timeline.append(log,{type:'progress',t:300}).focusY,.7);
  const next=timeline.append(log,{type:'progress',t:400,agents:[{x:.25,y:.8}]});
  assert.equal(next.focusY,undefined);assert.equal(timeline.canBuild(next),false);
  const last=timeline.append(log,{type:'done',t:700,image});
  assert.equal(last.focusY,undefined);assert.ok(timeline.canBuild(last));
  assert.equal(timeline.buildTime(last,9700,Infinity,18000),.5);
  assert.equal(timeline.reelFor(log,'15').duration,15000);
  assert.deepEqual(timeline.read(log.lines.join('\n')).frames,log.frames);
});
