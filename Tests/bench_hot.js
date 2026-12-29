/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-29
 */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{resolve}=require('node:path');
const base=resolve(process.argv[2],'web');
const old=require(resolve(base,'cut.js')),Cut=require('../web/cut'),T=require('../web/timeline');
assert.match(fs.readFileSync(resolve(base,'app.js'),'utf8'),/reel\.frames\.find\(frame=>frame\.sourceIndex===index\)/);

/** 相同查询交替测量，跳过两轮预热，比较每轮返回值校验和。单位为每次调用的微秒。 */
function bench(label,steps,before,after){
  const samples=[[],[]];
  for(let i=0;i<11;i++){
    const sums=[];
    for(const k of i%2?[0,1]:[1,0]){
      const run=k?after:before;
      let sum=0;
      const start=performance.now();
      for(let j=0;j<steps;j++)sum+=run(j);
      const cost=(performance.now()-start)*1000/steps;
      if(i>=2)samples[k].push(cost);
      sums.push(sum);
    }
    assert.equal(sums[0],sums[1]);
  }
  const [a,b]=samples.map(v=>v.sort((x,y)=>x-y)[4]);
  console.log(label,a.toFixed(3),'->',b.toFixed(3),'µs',(a/b).toFixed(2)+'x');
}

/** v0.7.0 的图层按钮定位方式，从旧版 app.js 确认基准未漂移。 */
function scan(reel,index){return reel.frames.find(frame=>frame.sourceIndex===index);}
/** 按真实链表回溯最近 24 条图层，省略 DOM 操作。 */
function buttons(log,reel,lookup,j){
  let sum=0,index=log.frames[log.frames.length-1-j%32].layerIndex;
  for(let i=0;i<24&&index!=null;i++){
    sum+=lookup(reel,index)?.t??-1;
    index=log.frames[index].previousLayer;
  }
  return sum;
}
for(const size of [100,10000]){
  const log=T.create();
  for(let i=0;i<size;i++)T.append(log,{type:i?'progress':'start',t:i*100,
    ...i&&i%(size===100?2:80)===0?{layer_name:'图层'+i,image:'data:image/png;base64,AAAA'}:{}});
  for(const pace of ['guide','30']){
    const reel=T.reelFor(log,pace);
    bench(size+' 条事件 / 24 个按钮 / '+pace,size===10000&&pace==='guide'?128:4096,
      j=>buttons(log,reel,scan,j),j=>buttons(log,reel,T.sourceFrame,j));
  }
}
for(const [n,tracks] of [[20,4],[5000,5],[5000,1]]){
  const data=JSON.stringify({tracks:Array.from({length:tracks},()=>({type:'video',
    segments:Array.from({length:n/tracks},(_,i)=>({target_timerange:{start:i*100,duration:100}}))}))});
  const rows=Cut.plan(Cut.parse(data)),baseline=old.plan(old.parse(data));
  assert.deepEqual(baseline,rows.map(row=>({...row,clips:row.clips.map(({end,...clip})=>clip)})));
  /** 走过一整段 30 秒、60 帧每秒的回放，累积所有指针位置，排除绘图和等待。 */
  function actors(engine,j){
    return engine.frame(engine===old?baseline:rows,(j%1800)/1800,1920,1080,30000).reduce((sum,a)=>sum+a.x+a.y,0);
  }
  bench(n+' 个片段 / '+tracks+' 轨',n===20?18000:1800,j=>actors(old,j),j=>actors(Cut,j));
}
