/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const old=require(resolve(process.argv[2],'web/timeline.js')),current=require('../web/timeline.js');
const steps=Array.from({length:24},(_,i)=>'步骤'+i);
const events=Array.from({length:10000},(_,i)=>JSON.stringify({
  type:i===0?'start':i===9999?'done':'progress',t:i*600,steps:i?undefined:steps,step:Math.floor(i*24/10000)
})).join('\n');

/** 比较一步完整工作，包括读取、编排、阶段切换时定位按钮及进度跳转。 */
function play(T){
  const log=T.read(events),reel=T.reelFor(log,'guide');
  let sum=0;
  for(let j=0;j<steps.length;j++){
    for(let i=0;i<steps.length;i++)sum+=reel.stepTimes?reel.stepTimes[i]:reel.frames.find(f=>f.step===i).t;
    const target=(j+1)*390;
    let index=0;
    if(reel.stepTimes)index=T.indexAt(reel,target,'sourceIndex');
    else while(index+1<reel.frames.length&&reel.frames[index+1].sourceIndex<=target)index++;
    sum+=reel.frames[index].t;
  }
  return sum;
}

/** 交替测量并检查工作结果，排除最初两轮预热。 */
const times=new Map([[old,[]],[current,[]]]),reference=play(old);
for(let n=0;n<11;n++)for(const T of n%2?[old,current]:[current,old]){
  const start=performance.now(),answer=play(T),elapsed=performance.now()-start;
  assert.equal(answer,reference);
  if(n>=2)times.get(T).push(elapsed);
}
const [a,b]=[...times.values()].map(v=>v.sort((x,y)=>x-y)[4]);
console.log('10000 events, 24 steps:',a.toFixed(2),'->',b.toFixed(2),'ms',(a/b).toFixed(2)+'x');
