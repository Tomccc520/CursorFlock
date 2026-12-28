/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const property=require('./generate');
const LayerPass=require('../web/layers');
const ScrollStory=require('../web/scroll');
const Timeline=require('../web/timeline');
const Swarm=require('../web/swarm');

/** 只替代画布输出，实际使用播放器的规划、显隐与缓存实现。 */
function load(name,type,globals={}){
  const source=fs.readFileSync(require.resolve('../web/'+name+'.js'),'utf8');
  return vm.runInNewContext(source+'\n'+type,{Swarm,LayerPass,ScrollStory,...globals});
}

property('指针分组只查附近选区，结果等于完整搜索，包含平局和提前进场边界',(int,i)=>{
  const pages=2+int(31),count=1+i%64;
  const areas=Array.from({length:1+int(256)},()=>({screen:int(pages),sprite:{}}));
  const jobs=LayerPass.schedule(areas,{count:pages});
  const event=jobs[int(jobs.length)];
  for(const q of [event.start-.17,event.start,event.end,event.end+.17,-.017,int(10000)*pages/10000,pages]){
    const slots=LayerPass.targets(jobs,q,count);
    assert.equal(slots.length,Math.min(8,count,jobs.length));
    for(let k=0;k<slots.length;k++){
      let best,distance=Infinity;
      for(let j=k;j<jobs.length;j+=slots.length){
        const job=jobs[j],gap=Math.max(0,job.start-q,q-job.end);
        if(gap<distance){best=job;distance=gap;}
      }
      assert.equal(slots[k]?.job,distance<=.17?best:undefined);
      if(slots[k])assert.equal(slots[k].distance,distance);
    }
  }
},128);

test('单图顺播只绘制新增的完成区域，回拖、透明切换、末帧和重新开始按顺序恢复',()=>{
  const Rebuild=load('rebuild','Rebuild');
  let surface=[],puts=0;
  const c={clearRect(){surface=[];},fillRect(){},strokeRect(){},drawImage(){surface=['full'];}};
  const r=new Rebuild({getContext:()=>c});
  r.image={};
  r.plan={jobs:Array.from({length:48},(_,id)=>({id,at:id/64,span:(id%3+1)/64,kind:'box'}))};
  r.put=(ctx,job)=>{if(ctx===c){puts++;surface.push(job.id);}};
  for(let i=0;i<54;i++)r.paint({},i/64,false);
  assert.equal(puts,48);
  for(const t of [.36,.55,.24,.78,.83,1,0,.02,.54,.25]){
    for(const transparent of [false,true]){
      r.paint({},t,false,transparent);
      const first=r.plan.jobs.findIndex(j=>t<j.at+j.span);
      const prefix=r.plan.jobs.slice(0,first===-1?48:first).map(j=>j.id);
      assert.deepEqual(surface,t>=.865?['full']:prefix);
    }
  }
});

/** 模拟缩略图的成图顺序，复制画布时保留完整底色和透明叠放顺序。 */
function canvas(){
  const ctx={pixels:[],save(){},restore(){},beginPath(){},rect(){},clip(){},
    fillRect(){this.pixels=[this.fillStyle];},
    drawImage(source){
      if(source.getContext)this.pixels=source.getContext().pixels.slice();
      else this.pixels.push(source.id);
    }};
  return {width:96,height:800,getContext:()=>ctx};
}

property('小地图增量合成与完整合成在换色、倒放和反复显隐后顺序相同',int=>{
  const Renderer=load('scroll-render','ScrollRenderer',{document:{createElement:canvas}});
  const panel={hidden:new Set(),revision:0};
  const r=new Renderer({panel});
  r.thumb=canvas();
  const jobs=LayerPass.schedule(Array.from({length:80},(_,id)=>({
    sprite:{id},box:[.1,.2,.5,.2],screen:int(10)
  })),{count:10});
  let q=0,light=false;
  for(let step=0;step<36;step++){
    q=step%7?Math.min(10,q+.15):int(1001)/100;
    if(step%5===0)light=!light;
    if(step%3===0){
      const id=int(80);
      if(panel.hidden.has(id))panel.hidden.delete(id);else panel.hidden.add(id);
      panel.revision++;
    }
    r.thumbnail(jobs,LayerPass.completed(jobs,q),q,light);
    const expected=[light?'#fff':'#24252c',...jobs.filter(j=>q>j.start&&!panel.hidden.has(j.id)).map(j=>j.sprite.id)];
    assert.deepEqual(r.thumb.getContext().pixels,expected);
  }
},24);

test('同张长图调整密度沿用纹理分区，换图重新采样，纯悬浮无需导航或裁片画布',()=>{
  let reads=0,canvases=0;
  const Renderer=load('scroll-render','ScrollRenderer',{
    Rebuild:{tiles(){reads++;return [{box:[0,0,1,1]}];}},
    document:{createElement(){canvases++;return canvas();}},clamp:(x,a,b)=>Math.min(b,Math.max(a,x))
  });
  const r=new Renderer({w:900,h:640,ratio:1,overlay:'pointers',paper:{c:{clearRect(){}}}});
  const image={width:900,height:4640},spec=ScrollStory.layout(image);
  r.setup(image,spec,64,0);
  const plan=r.layerJobs();
  r.setup(image,spec,8,0);
  assert.equal(r.layerJobs(),plan);
  assert.equal(reads,spec.count);
  r.setup({...image},spec,24,0);
  assert.notEqual(r.layerJobs(),plan);
  assert.equal(reads,2*spec.count);
  assert.equal(canvases,0);
});

property('实时指针静止后休眠，真实选框与辅助指针仍然保留等待动效',(int,i)=>{
  const count=i%64+1,elapsed=680+int(9320);
  const frame={agents:Array.from({length:count},()=>({x:.2,y:.1}))};
  const view={count,boxes:true};
  assert.equal(Timeline.animateLive(frame,null,679,true,view),true);
  assert.equal(Timeline.animateLive(frame,null,elapsed,true,view),false);
  frame.agents[int(count)].box=[0,0,.2,.3];
  assert.equal(Timeline.animateLive(frame,null,elapsed,true,view),true);
  assert.equal(Timeline.animateLive(frame,null,elapsed,true,{...view,boxes:false}),false);
  frame.agents.pop();
  assert.equal(Timeline.animateLive(frame,null,elapsed,false,view),true);
  assert.equal(Timeline.animateLive(frame,null,10000,false,view),false);
});
