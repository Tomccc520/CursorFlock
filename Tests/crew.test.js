/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const property=require('./generate'),Crew=require('../web/crew'),Pass=require('../web/photoshop');
const script=new vm.Script(fs.readFileSync(require.resolve('../Resources/Illustrator.jsx'),'utf8'));
/** 用只读文档模拟 Illustrator 左上角在正 Y 轴的可视区域。 */
function query(selection,token='watch:0',rotateAngle=0){
  const doc=Object.freeze({name:'测试.ai',activeView:{bounds:[-80,900,920,-100],rotateAngle},selection});
  return script.runInNewContext({arguments:[token],app:{activeDocument:doc,documents:[doc]}}).split('|');
}
/** 将六个对象排成互不重叠的两行，包含需要安全转义的名称。 */
function shapes(){
  return Array.from({length:6},(_,i)=>{
    const x=i%3*300,y=800-Math.floor(i/3)*400;
    return Object.freeze({typename:'PathItem',name:i===1?'文字:#|':'布局',uuid:'id'+i,visibleBounds:[x,y,x+190,y-180]});
  });
}
test('六个独立选区只在协作模式同时出现，未变化不重播，空闲后清空',()=>{
  const [id,label,region]=query(shapes());
  assert.match(region,/^0.08,0.1,/);
  assert.equal(query(shapes(),'watch:'+id)[2],region);
  for(const collaboration of [false,true]){
    const live=new Pass.Follow(32);
    live.collaboration=collaboration;
    assert.ok(live.observe(decodeURIComponent(label),region,0));
    assert.equal(live.tasks[1].label,'文字:#|');
    assert.equal(live.observe(decodeURIComponent(label),region,950),false);
    const tips=live.points({w:1200,h:800},1000,{collaboration});
    assert.equal(tips.length,collaboration?6:4);
    for(const a of tips){
      const [x,y,w,h]=a.target;
      assert.ok(a.x>=x&&a.x<=x+w&&a.y>=y&&a.y<=y+h);
    }
    assert.equal(live.draw({w:1200,h:800,draw:({frame})=>assert.deepEqual(frame.agents,[])},1800,{collaboration}),false);
  }
});
test('切换文档、取消选择和旋转视图时拒用旧位置，隐藏和离屏元素不定位',()=>{
  const a=shapes()[0];
  assert.equal(query([a],'watch:1')[0],'wait');
  assert.equal(query([a],'watch:0',12)[0],'error');
  assert.equal(query([a],'replay')[0],'error');
  const live=new Pass.Follow(24);
  live.observe('布局',query([a])[2],20);
  assert.equal(live.tasks.length,1);
  live.observe('布局','.1,.1,.2,.2;177;changed;PathItem',50);
  assert.deepEqual(live.tasks.map(t=>t.id),[177]);
  live.observe('',query([{...a,hidden:true},{...a,visibleBounds:[950,800,980,720]}])[2],80);
  assert.deepEqual(live.tasks,[]);
});
property('工作区和目标大小随机变化时小箭头留在画面内，始终避开目标',int=>{
  const w=80+int(2400),h=80+int(1600),n=1+int(34),t=int(60000);
  const x=int(w),y=int(h),r=int(w-x),s=int(h-y);
  const points=Crew.helpers(w,h,n,t,[[x,y,r,s]]);
  assert.ok(points.length<=n);
  for(const a of points){
    assert.ok(a.x>=0&&a.y>=0&&a.x<=w&&a.y<=h);
    assert.ok(Math.max(x-a.x,a.x-x-r,y-a.y,a.y-y-s)>14);
  }
});
property('同框只留一个主指针，时间轴反向跳转保持定位',int=>{
  const live=new Pass.Follow(64);
  live.collaboration=true;
  live.observe('文字','.1,.1,.3,.2;1;view#2:0.1,0.1,0.3,0.2:布局',0);
  assert.equal(live.points({w:1500,h:900},int(1800),{collaboration:true}).length,1);
  const p=int(1001)/1000;
  assert.ok(Math.abs(Crew.timeline(Crew.seek(p))-p)<1e-9);
});

property('透明工作区内每个辅助指针持续移动，没有同时静止的折返点',int=>{
  const t=int(150000),w=900+int(1600),h=600+int(900),n=12+int(23);
  const a=Crew.helpers(w,h,n,t,[]),b=Crew.helpers(w,h,n,t+200,[]);
  assert.equal(a.length,n);
  for(let i=0;i<n;i++)assert.ok(Math.hypot(a[i].x-b[i].x,a[i].y-b[i].y)>4);
});

test('PS 同排三层共同框选，等待慢响应仍在各自目标内移动，只向宿主确认一次',()=>{
  const pass=new Pass('标题','0,0,.25,.24;9,3;商品:.33,0,.25,.3;装饰:.66,0,.32,.29;说明:0,.5,.5,.1',32);
  let calls=0,agents;
  const host={w:1280,h:800,draw:v=>{agents=v.frame.agents;}};
  /** 推进到指定时间，单次回放不能重发 PS 请求。 */
  function at(now){
    pass.draw(host,now,{collaboration:true},()=>calls++);
    return agents;
  }
  at(0);at(275);assert.equal(calls,0);
  const selected=at(510);
  assert.equal(selected.filter(x=>x.phase===1).length,3);
  const waited=at(3850);
  for(const [i,a] of waited.entries()){
    const [x,y,w,h]=a.target;
    assert.ok(a.x>=x&&a.y>=y&&a.x<=x+w&&a.y<=y+h);
    assert.ok(a.x!==selected[i].x||a.y!==selected[i].y);
  }
  assert.equal(calls,1);
});

test('重点图层适当停留，PS 原生回放遵循倍速，等待期间只提交一次',()=>{
  /** 以 10 毫秒时间片模拟 PS 宿主响应前的等待。 */
  function when(label,speed){
    const p=new Pass(label,'0,0,.2,.1;1,1',32);
    const commits=[];
    for(let t=0;t<3000;t+=10)p.draw({w:1080,h:760,draw:()=>{}},t,{collaboration:true,speed},()=>commits.push(t));
    assert.equal(commits.length,1);
    return commits[0];
  }
  assert.ok(when('背景',1)<when('主标题',1));
  assert.ok(when('商品',2)<when('商品',1));
  assert.ok(when('商品',1)<when('商品',.5));
  assert.ok(when('商品',1)<460);
});

test('Illustrator 多选和 PS 预选都能分配八个独立主鼠标，超过八个不再堆叠',()=>{
  const items=Array.from({length:10},(_,i)=>{
    const x=i%5*180,y=800-Math.floor(i/5)*400;
    return {name:'图片',uuid:'item'+i,typename:'PathItem',visibleBounds:[x,y,x+110,y-180]};
  });
  const [,label,region]=query(items);
  const live=new Pass.Follow(48);
  live.collaboration=true;
  live.observe(decodeURIComponent(label),region,0);
  const raw=live.tasks.map(a=>a.box.join(','));
  const replay=new Pass('图片',[raw[0],'0,3',...raw.slice(1).map(a=>'图片:'+a)].join(';'),48);
  for(const pass of [live,replay]){
    assert.equal(pass.tasks.length,8);
    const points=pass.points({w:1500,h:900},575,{collaboration:true});
    assert.equal(points.length,8);
    assert.equal(new Set(points.map(a=>a.slot)).size,8);
    assert.ok(points.every(a=>[a.x,a.y,...a.box].every(Number.isFinite)));
  }
});
property('五种操作的指针始终落在真实目标内，动画结束后框体与原图一致',int=>{
  const f=int(1001)/1000,box=[int(45)/100,int(45)/100,.5,.4];
  const [x,y,w,h]=box;
  for(const role of ['置入','拖动','缩放','文字','对齐']){
    const pos=Crew.pose(role,box,f,1800,1080);
    assert.ok(pos.x>=x&&pos.x<=x+w&&pos.y>=y&&pos.y<=y+h);
    assert.deepEqual(Crew.pose(role,box,1,1800,1080).box,box);
    if(role==='拖动')assert.deepEqual(pos.box.slice(2),box.slice(2));
    if(role==='缩放')assert.ok(Math.abs(pos.box[0]+pos.box[2]/2-x-w/2)<1e-8);
    if(role==='文字')assert.equal(pos.box[3],h);
  }
});
test('全屏主视觉占据中间时使用两侧空区，退场错开且不残留',()=>{
  const w=1875,h=1132,area=[510,0,855,h],n=Crew.maxHelpers;
  for(let t=0;t<15000;t+=100){
    const list=Crew.helpers(w,h,n,t,[area]);
    assert.ok(list.length>=20&&list.length<=40);
    assert.ok(list.every(q=>q.x<510||q.x>1365));
  }
  const points=Array.from({length:48},(_,id)=>({id,x:w/2,y:h/2,alpha:1}));
  const halfway=points.map(p=>Crew.departing(p,.24,w,h));
  assert.ok(halfway.some(a=>a.x===w/2)&&halfway.some(a=>a.x>w/2));
  assert.ok(points.every(p=>Crew.departing(p,1,w,h).alpha===0));
  const p={w,h,c:{clearRect(){}},lastCrew:points};
  assert.equal(Crew.leave(p,1),false);
  assert.equal(p.lastCrew,null);
});

test('PS 只为已匹配的当前批次绘制预览，回传后按新视口恢复前景遮挡',()=>{
  const assets=[
    {label:'背景',box:[0,0,1,1]},
    {label:'橙片',box:[.3,.3,.5,.5]},
    {label:'商品',box:[.1,.1,.4,.6]}
  ];
  const front=new Pass('商品','.3,.1,.2,.6;0,1;橙片:.4,.3,.25,.5#0.25,0,.5,1',48,null,assets);
  assert.deepEqual(front.previews(220).map(x=>x.order),[2]);
  assert.equal(front.tasks[1].asset,null);
  const behind=new Pass('橙片','.4,0,.25,.6;1,1#0.25,-1,.5,2',48,front,assets);
  const frames=behind.previews(210);
  assert.deepEqual(frames.map(x=>x.order),[1,2]);
  assert.equal(frames[1].cutout,true);
  assert.deepEqual(frames[1].full,[.3,-.8,.2,1.2]);
  assert.ok(Math.abs(frames[0].full[1]+.4)<1e-8);
  assert.equal(frames[0].full[3],1);
  const paint=[];
  const c={globalAlpha:1,save(){},restore(){},drawImage(){paint.push(this.globalCompositeOperation);}};
  Crew.placeLayers({w:900,h:640,c},frames);
  assert.deepEqual(paint,[undefined,'destination-out']);
});
test('同名同范围、过期坐标、缺少投影时均不猜测 PS 素材',()=>{
  const layer={label:'插图',box:[0,0,.4,.4]};
  for(const [box,assets] of [
    ['0,0,.4,.4;0,1#0,0,1,1',[layer,layer]],
    ['.2,0,.4,.4;0,1#0,0,1,1',[layer]],
    ['0,0,.4,.4;0,1',[layer]],
    ['0,0,.4,.4;0,1#0,no,1,1',[layer]]
  ]){
    const pass=new Pass('插图',box,48,null,assets);
    assert.deepEqual(pass.previews(140),[]);
    assert.equal(pass.tasks.length,1);
  }
});
property('PS 辅助指针沿连续曲线错开运动，避开选框、标签、边缘和相邻指针',int=>{
  const t=int(60000),n=1+int(40);
  const points=Crew.studioHelpers(1875,1132,n,t,[[510,0,855,1132],[36,55,85,25]]);
  assert.ok(points.length<=n);
  for(const [i,p] of points.entries()){
    assert.ok(p.x>12&&p.x<1863&&p.y>12&&p.y<1120);
    assert.ok(p.x<498||p.x>1377);
    assert.ok(p.alpha>0&&p.alpha<=1);
    assert.ok(points.slice(i+1).every(q=>Math.hypot(p.x-q.x,p.y-q.y)>24));
  }
});
