/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const assert=require('node:assert/strict');
const property=require('./generate');
const T=require('../web/timeline'),S=require('../web/swarm'),L=require('../web/layers'),C=require('../web/scroll');
const image='data:image/png;base64,AAAA';

/** 构造带同毫秒事件、阶段跳转、缺失百分比、长等待和多次预览的任务。 */
function history(int,trial){
  const log=T.create(),n=2+int(122),steps=Array.from({length:1+int(24)},(_,i)=>'步骤'+i);
  let t=1+int(800),step=0;
  for(let i=0;i<n;i++){
    const type=i===0?'start':i===n-1?['progress','error','done'][trial%3]:'progress';
    if(i){t+=int(3)?int(30000):0;step=Math.min(steps.length-1,step+int(3));}
    const event={type,t,step,message:'事件'+i,highlight:int(8)===0};
    if(!i)Object.assign(event,{steps,effect:'layers'});
    if(int(4)===0)event.image=image;
    if(i&&int(3)===1)event.progress=100*i/n;
    T.append(log,event);
    assert.equal(log.frames.at(-1).progress,type==='done'?100:event.progress??log.frames.at(-2)?.progress??null);
  }
  return log;
}

property('回放和精华保留首尾、真实状态、阶段索引及快照，任何时间都不提前读取事件',(int,trial)=>{
  const log=history(int,trial),raw=JSON.stringify(log),a=log.frames;
  assert.deepEqual(T.read(log.lines.join('\r\n')).frames,a);
  assert.equal(T.at(log,a[0].t-1),undefined);
  for(const pace of ['real','guide','15','30','60']){
    const {frames:b,duration,stepTimes}=T.reelFor(log,pace);
    assert.equal(b[0].sourceIndex,0);assert.equal(b.at(-1).sourceIndex,a.length-1);
    if(T.isDigest(pace)){
      assert.equal(duration,1000*Number(pace));
      assert.equal(b.length,Math.min(a.length,Math.floor(Number(pace)/1.15)));
      const highlights=a.slice(1,-1).filter(f=>f.highlight).length;
      assert.equal(b.slice(1,-1).filter(f=>f.highlight).length,Math.min(b.length-2,highlights));
    }
    for(let j=0;j<b.length;j++){
      const f=b[j],prev=b[j-1],source=a[f.sourceIndex];
      assert.equal(f.message,source.message);assert.equal(f.progress,source.progress);
      assert.equal(f.terminal,source.terminal);assert.equal(f.type,source.type);
      assert.equal(f.previewAt,f.image?b.find(x=>x.previewIndex===source.previewIndex).t:undefined);
      assert.equal(stepTimes[f.step],b.find(x=>x.step===f.step).t);
      if(!prev)continue;
      assert.ok(f.sourceIndex>prev.sourceIndex&&f.t>=prev.t);
      if(pace==='guide'){
        const min=f.terminal||f.step!==prev.step?1650:0;
        assert.equal(f.t-prev.t,Math.min(3500,Math.max(min,source.t-a[j-1].t)));
      }
    }
    for(const [field,targets] of [['t',[-1,0,int(duration),b[int(b.length)].t,duration]],['sourceIndex',[0,int(a.length),a.length]]])
      for(const x of targets)assert.equal(T.indexAt({frames:b},x,field),b.findLastIndex(f=>f[field]<=x));
  }
  assert.equal(JSON.stringify(log),raw);
});

property('越界、倒退、远程图片、任务串线与终态后追加均不改变已接收记录',(int,i)=>{
  const log=T.create(),t=10+int(500),progress=1+int(99),x=int(100)/100;
  T.append(log,{type:'start',t,steps:['甲','乙'],step:1,progress});
  const agent={x,y:1-x,id:'相同'};
  const invalid=[{step:0},{step:2},{progress:progress-1},{progress:101},{taskId:'串线'+i},
    {type:'start'},{t:t-1},{t:86400001},{focus_y:1+x+.01},{cursor_count:i%2?0:65},
    {effect:'unknown'},{image:'https://example.invalid/'+i},{agents:[agent,agent]},
    {agents:[{...agent,box:[x,0,1-x+.01,.1]}]},{agents:[{...agent,y:-.01}]}];
  const raw=JSON.stringify(log);
  for(const change of invalid){
    assert.throws(()=>T.append(log,{type:'progress',t,...change}));
    assert.equal(JSON.stringify(log),raw);
  }
  T.append(log,{type:i%2?'done':'error',t});
  const closed=JSON.stringify(log);
  for(const type of ['start','progress','done','error'])assert.throws(()=>T.append(log,{type,t}));
  assert.equal(JSON.stringify(log),closed);
});

property('预览由事件标识，文字沿用，真实定位优先，外部修改不会回写选区',(int,i)=>{
  const log=T.create(),t=int(10000),cursor_count=1+i%64;
  const prefix='🍊'.repeat(20+int(19)),box=[.1,.2,.4,.6];
  const agents=[0,1].map(x=>({id:prefix+x,x,y:int(101)/100,box}));
  T.append(log,{type:'start',steps:['甲','乙'],image,effect:'layers',t,agents,cursor_count});
  box[0]=.5;
  assert.equal(log.frames[0].agents[0].box[0],.1);
  assert.equal(T.canBuild(log.frames[0]),false);
  const next=T.append(log,{type:'progress',t,step:1,image:image.replace('AAAA','BBBB')});
  assert.deepEqual(next.agents,[]);assert.equal(next.focusY,undefined);
  assert.equal(T.reelFor(log,'guide').frames.at(-1).previewAt,1650);
  const text=T.append(log,{type:'progress',t:t+int(6000),message:'继续'});
  assert.equal(text.cursorCount,cursor_count);assert.equal(text.previewAt,t);
  assert.equal(T.buildTime(text,text.t),(text.t-t)/6000);
  const focus=T.append(log,{type:'progress',focus_y:int(101)/100});
  assert.equal(T.canBuild(focus),false);
  const error=T.append(log,{type:'error',image});
  assert.equal(error.focusY,undefined);assert.equal(T.canBuild(error),false);
  assert.deepEqual(T.read(log.lines.join('\n')).frames,log.frames);
});

property('真实悬浮空闲或终态立即停帧，重建只在完成前刷新，普通等待有上限',int=>{
  const elapsed=int(20000),frame={agents:[],terminal:false};
  assert.equal(T.animateLive(frame,null,elapsed,true),false);
  assert.equal(T.animateLive(frame,null,elapsed,false),elapsed<10000);
  frame.agents.push({x:0,y:0});
  assert.equal(T.animateLive(frame,null,elapsed,true),elapsed<10000);
  frame.terminal=true;
  assert.equal(T.animateLive(frame,null,0,true),false);
  for(const p of [0,int(100)/100,1])assert.equal(T.animateLive(frame,p,elapsed,true),p<1);
});

property('全部指针数量在不同画幅和纹理下覆盖每个像素一次，调度互斥，跳播轨迹确定',(int,trial)=>{
  const energy=Float32Array.from({length:9216},()=>int(2041));
  const parts=S.divide(2**(int(601)/100-3),energy,[8,12,20,48][trial%4]);
  const count=trial%64+1,mask=new Uint8Array(9216),plan=S.schedule(parts,count);
  for(const [i,lane] of plan.lanes.entries()){
    let end=0;
    for(const job of lane){
      const [x,y,w,h]=job.box.map(v=>Math.round(v*96));
      assert.ok(w>0&&h>0&&x>=0&&y>=0&&x+w<=96&&y+h<=96);
      for(let r=y;r<y+h;r++)for(let c=x;c<x+w;c++)mask[r*96+c]++;
      assert.ok(job.at>=end&&job.span>0);end=job.at+job.span;
      assert.equal(S.point(plan,i,job.at+job.span*.5).job,job);
    }
    const t=int(10001)/10000,p=S.point(plan,i,t);
    S.point(plan,i,1-t);assert.deepEqual(S.point(plan,i,t),p);
    assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));
  }
  assert.ok(mask.every(n=>n===1));
},128);

property('长图分屏连续、镜头有界，图层倒放与正播一致，选框与素材同步',(int,trial)=>{
  const width=1+int(2400),spec=C.layout({width,height:width*(2+trial%50)});
  assert.ok(spec.count>=2&&spec.count<=32&&spec.duration>=12000&&spec.duration<=60000);
  let last=0;
  const areas=[];
  for(let i=0;i<spec.count;i++){
    const b=C.band(spec,i);
    assert.ok(Math.abs(b.start-last)<1e-12&&b.height>0);last=b.end;
    for(let j=0;j<2+int(6);j++)areas.push({screen:i,sprite:{},box:[0,b.start,1,b.height]});
  }
  assert.equal(last,1);
  const jobs=L.schedule(areas,spec),p=int(10001)/10000,f=C.frame(spec,p);
  assert.ok(f.top>=0&&f.top+spec.visible<=1+1e-12);
  assert.ok(C.frame(spec,p+.0001).top>=f.top-1e-12);
  for(const q of [0,spec.count,p*spec.count,jobs[int(jobs.length)].end]){
    const {done,active}=L.state(jobs,q);
    assert.equal(done,jobs.filter(j=>j.end<=q).length);
    assert.deepEqual(active,jobs.filter(j=>j.start<=q&&q<j.end));
    for(const job of active){
      const v={x:0,y:1,w:800,h:600,spec},r=L.rect(job,v,f.top),r2=L.rect(job,v,f.top+.01);
      assert.ok(Math.abs(r[1]-r2[1]-6/spec.visible)<1e-8);
      assert.ok(L.reveal(job,q)>=0&&L.reveal(job,q)<=1);
    }
  }
  assert.deepEqual(C.frame(spec,p),f);
});

property('长前缀相同的不同任务不可串线，省略任务标识时仍能正常接续',int=>{
  const log=T.create(),prefix='产品'.repeat(40+int(150));
  T.append(log,{type:'start',taskId:prefix+'甲'});
  assert.throws(()=>T.append(log,{type:'progress',taskId:prefix+'乙'}));
  assert.equal(T.append(log,{type:'done'}).id,prefix+'甲');
});

property('单图演示时钟、五阶段边界与真实耗时互相独立，大小偏好始终落在有效步长',(int,i)=>{
  const ms=int(30000),p=T.demo(ms),r=T.rebuildDemo(ms);
  for(const [frame,total] of [[p,20000],[r,12000]]){
    assert.equal(frame.step,Math.min(4,Math.floor(5*ms/total)));
    assert.equal(frame.terminal,ms>=total);
  }
  const log=T.create(),t=int(300);
  T.append(log,{type:'start',image,presentation:true,effect:i%2?'rebuild':'layers',t});
  T.append(log,{type:'done',t});
  const reel=T.reelFor(log,T.defaultPace(log));
  assert.equal(reel.frames.at(-1).t,t);
  assert.equal(reel.duration,t+12000);
  const n=int(300)-50,size=S.pointerSize(n);
  assert.ok(size>=50&&size<=150&&size%5===0);
  if(n<50||n>150)assert.equal(size,75);
});

property('同一进度切换透明悬浮和普通视图时底色立即失效，重复绘制复用底图',int=>{
  const vm=require('node:vm'),fs=require('node:fs');
  const code=fs.readFileSync(require.resolve('../web/rebuild.js'),'utf8');
  const Rebuild=vm.runInNewContext(code+'\nRebuild',{Swarm:S});
  let fills=0,clears=0;
  const ctx={clearRect(){clears++;},fillRect(){fills++;},strokeRect(){}};
  const r=new Rebuild({getContext:()=>ctx});
  Object.assign(r,{image:{},plan:{jobs:[]},x:0,y:0,w:int(1000)+1,h:int(1000)+1});
  const t=int(800)/1000,light=!!int(2);
  r.paint(ctx,t,light,false);r.paint(ctx,t,light,false);
  assert.deepEqual([clears,fills],[1,1]);
  r.paint(ctx,t,light,true);
  assert.deepEqual([clears,fills],[2,1]);
  r.paint(ctx,t,light,false);
  assert.deepEqual([clears,fills],[3,2]);
},24);

property('导入混合时间戳时仅补齐缺失间隔，首帧偏移不会重复累加',int=>{
  let t=1+int(50000);
  const events=[{type:'start',t}],expected=[t];
  for(let i=0;i<40;i++){
    const explicit=i>0&&int(2);
    t+=explicit?int(5000):1300;
    events.push(explicit?{type:'progress',t}:{type:'progress'});
    expected.push(t);
  }
  const log=T.read(events.map(e=>JSON.stringify(e)).join('\n'));
  assert.deepEqual(log.frames.map(f=>f.t),expected);
  assert.deepEqual(T.read(log.lines.join('\n')).lines,log.lines);
});

property('同毫秒图层按写入顺序回溯，精华版不能误跳至相邻保留帧',int=>{
  const log=T.create(),layers=[];
  T.append(log,{type:'start',t:0});
  let t=0;
  for(let i=1;i<=130;i++){
    const layer=int(3)>0;
    if(layer)layers.unshift(i);
    const f=T.append(log,{type:'progress',t:t+=int(2),...layer?{layer_name:'素材'+i,image}:{}});
    assert.equal(f.layerIndex,layers[0]);
  }
  const history=[];
  for(let i=log.frames.at(-1).layerIndex;i!=null;i=log.frames[i].previousLayer){
    assert.ok(history.length<layers.length);
    history.push(i);
  }
  assert.deepEqual(history,layers);
  for(const pace of ['real','guide','15','30','60']){
    const reel=T.reelFor(log,pace);
    for(let i=-1;i<=log.frames.length;i++)
      assert.equal(T.sourceFrame(reel,i),reel.frames.find(f=>f.sourceIndex===i));
  }
});

property('短行复用与长行回退均按实际 UTF-8 字节加换行计费，越限拒收不留半帧',int=>{
  const log=T.create();
  for(const length of [1,400,1300,1320,1365,1366,5000,int(2500)]){
    const message=['中','a','🙂','\n','\ud800'][int(5)].repeat(length);
    T.append(log,{type:log.frames.length?'progress':'start',t:0,message});
    assert.equal(log.bytes,Buffer.byteLength(log.lines.join('\n')+'\n'));
  }
  log.bytes=T.maxBytes-1;
  const before=JSON.stringify(log);
  assert.throws(()=>T.append(log,{type:'done',t:1}),/超出/);
  assert.equal(JSON.stringify(log),before);
});
