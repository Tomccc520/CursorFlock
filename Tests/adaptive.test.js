/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const property=require('./generate');
const Adaptive=require('../web/adaptive');

/** 时间模拟与实际机器负载无关，返回这段时间内准许绘制的次数。 */
function run(control,start,duration,interval,cost=2){
  let paints=0;
  for(let i=1;i<=Math.round(duration/interval);i++){
    if(!control.begin(start+i*interval))continue;
    control.record(cost);paints++;
  }
  return paints;
}

test('两次持续变慢才降档，恢复逐级进行且不受主动限帧干扰',()=>{
  const a=new Adaptive();
  a.begin(0);
  const levels=[];
  for(let s=0;s<12;s++){
    run(a,s*1000,1000,s<4?50:10);
    levels.push(a.level);
  }
  assert.deepEqual(levels,[0,1,1,2,2,2,2,1,1,1,1,0]);
});
test('绘制成本和刷新间隔独立触发，短尖峰、暂停和切后台不会积累降档',()=>{
  const a=new Adaptive();
  a.begin(0);
  for(let t=0;t<10000;t+=1000){
    run(a,t,1000,10,t%2000?2:24);
    assert.equal(a.level,0);
  }
  for(let t=10000;t<18000;t+=2000){
    run(a,t,1000,10,28);
    a.begin(t+2000);
    assert.equal(a.level,0);
  }
  a.rest();a.begin(20000);
  run(a,20000,4000,10,24);
  assert.equal(a.level,2);
  assert.equal(a.begin(24001),false);
  assert.equal(a.begin(24002,true),true);
  a.setEnabled(false);
  assert.equal(a.level,0);
  assert.equal(run(a,24002,4000,10,45),400);
  a.setEnabled(true);
  assert.equal(a.level,0);
});
test('不同显示刷新率下目标帧率稳定，低帧率时不会补绘过期帧',()=>{
  for(const hz of [30,50,60,75,90,120,144]){
    for(const level of [1,2]){
      const a=new Adaptive();
      a.level=level;
      const n=run(a,0,3000,1000/hz);
      assert.ok(Math.abs(n-(level===1?90:60))<=1,hz+' Hz 下画帧数 '+n);
    }
  }
});
property('性能调节保留真实锚点和用户设置，新图和任务继续沿用初始分工数量',(int,i)=>{
  const a=new Adaptive(),config=Object.freeze({count:i%64+1,pointerSize:50+5*int(21),trails:!!int(2),boxes:true,labels:true});
  const real=int(65);
  for(const level of [0,1,2]){
    a.level=level;
    const view=a.settings(config,real);
    assert.equal(view.count,config.count);
    assert.equal(view.pointerSize,config.pointerSize);
    assert.equal(view.trails,level===0&&config.trails);
    assert.ok(view.boxes&&view.labels);
    const n=view.visible??view.count;
    assert.equal(n,Math.min(config.count,Math.max(real,[64,32,16][level])));
  }
  a.setEnabled(false);
  assert.equal(a.settings(config,real),config);
},256);

test('暂停时多次拖动或调整大小不被计入负载，恢复后重新开始观察',()=>{
  const a=new Adaptive();
  for(let now=0;now<10000;now+=200){
    assert.ok(a.begin(now,true));a.record(48);a.rest();
    assert.equal(a.level,0);
  }
  a.begin(10000);
  run(a,10000,1900,50);
  assert.equal(a.level,0);
  run(a,11900,100,50);
  assert.equal(a.level,1);
});
