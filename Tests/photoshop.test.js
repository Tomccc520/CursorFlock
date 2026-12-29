/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const property=require('./generate'),Pass=require('../web/photoshop.js');
const jsx=fs.readFileSync(require.resolve('../Resources/Photoshop.jsx'),'utf8');
/** 模拟 PS 文档集合，记录实际复制对象，并故意让源文件包含隐藏层。 */
function project(){
  const source={id:1,width:{as:()=>100},height:{as:()=>100},mode:'rgb',layers:[]};
  const target={id:2,layers:[]};
  for(let i=0;i<4;i++){
    source.layers.push({id:i+10,name:'层 | '+i,visible:i!==1,
      bounds:[i,0,100,60].map(n=>({as:()=>n})),
      duplicate(doc){assert.equal(doc,target);doc.layers.unshift({id:this.id});}
    });
  }
  const app={activeDocument:source,documents:[source],refresh(){}};
  app.documents.add=()=>{
    target.layers.push({id:33,remove(){target.layers.pop();}});
    app.documents.push(target);app.activeDocument=target;
    return target;
  };
  /** 同一会话只接收上一次 PS 返回的校验标识。 */
  function run(token=''){
    return vm.runInNewContext(jsx,{app,arguments:['',token],DocumentMode:{RGB:'rgb'},NewDocumentMode:{},DocumentFill:{},ElementPlacement:{}});
  }
  return {source,target,app,run};
}
test('PS 每次确认只新增一个可见原生层，保留原稿且顺序正确',()=>{
  const {source,target,run}=project();
  let next=run();
  for(const i of [3,2,0]){
    const [token,label,region]=next.split('|');
    assert.equal(decodeURIComponent(label),'层 | '+i);
    assert.equal(region.split(',').map(Number)[0],i/100);
    next=run(token);
    assert.equal(target.layers[0].id,i+10);
  }
  assert.equal(next,'done');
  assert.deepEqual(target.layers.map(x=>x.id),[10,12,13]);
  assert.deepEqual(source.layers.map(x=>x.id),[10,11,12,13]);
});
test('切换 PS 文档、替换源图层或重复上一条指令均停止',()=>{
  for(const change of [p=>p.app.activeDocument=p.source,p=>p.source.layers[3].id++,p=>p.target.layers[0].id++]){
    const p=project(),token=p.run().split('|')[0];
    change(p);
    assert.match(p.run(token),/^error\|/);
    assert.equal(p.target.layers.length,1);
  }
  const p=project(),token=p.run().split('|')[0];
  p.run(token);
  assert.match(p.run(token),/^error\|/);
});
property('指针叠加不绘制图像，帧率波动时也只提交一次 PS 操作',int=>{
  const x=int(90)/100,y=int(90)/100;
  const layer=new Pass('标题',[x,y,.1,.1].join(','),40);
  let n=0,last=0;
  const painter={w:800,h:600,draw(view){
    assert.equal(view.image,undefined);
    assert.equal(view.rebuild,null);
    assert.ok(view.drag>=last&&view.drag<=1);last=view.drag;
  }};
  for(let now=0;now<4000;now+=1+int(100)){
    layer.draw(painter,now,{},()=>n++);
    assert.equal(n,Number(now>=1020));
  }
});
/** 复现 Photoshop 2027 的视口描述，验证平移、缩放和局部裁切后的坐标。 */
function projected(matrix,box){
  const descriptor={
    getObjectValue(){return this;},getList(){return this;},count:6,
    getType(){return 'int';},getDouble(i){return matrix[i];},
    getInteger(name){return {left:116,top:164,right:1991,bottom:1296}[name];}
  };
  const doc={width:{as:()=>1200},height:{as:()=>1280}};
  const code=jsx.slice(0,jsx.indexOf('    var source, target'))+'var views={};return project(box,doc);})()';
  return vm.runInNewContext(code,{doc,box,DescValueType:{INTEGERTYPE:'int'},stringIDToTypeID:x=>x,
    executeActionGet:()=>descriptor,ActionReference:class {putProperty(){} putEnumerated(){}}});
}
test('实际 66.7% 视图可定位画布和图层，放大平移后只选可见部分',()=>{
  const [area,rect]=projected([1.5,0,0,1.49882903981265,-794.25,-196.346604215457],[.25,.25,.5,.5]).split('|');
  assert.equal(rect,'646,295,800,854');
  const [x,y,w,h]=area.split(',').map(Number);
  assert.ok(Math.abs(800*x-200)<1&&Math.abs(854*y-213.5)<1);
  assert.ok(Math.abs(800*w-400)<1&&Math.abs(854*h-427)<1);
  assert.equal(projected([.5,0,0,.5,400,200],[0,0,.1,.1]),'offscreen|116,164,1600,1132');
  assert.equal(projected([.5,0,0,.5,400,200],[0,0,1,1]),'0,0,1,1|116,164,1600,1132');
});
property('四组协作时每一根指针都在自己的图层内，领队尖端准确贴住选框',int=>{
  const pass=new Pass('标题','0,0,.5,.5;0;商品:.5,0,.5,.5;装饰:0,.5,.5,.5;标志:.5,.5,.5,.5',40);
  const view={w:800,h:854},elapsed=int(2000),points=pass.points(view,elapsed,{});
  assert.equal(points.length,4);
  assert.deepEqual(points.filter(p=>p.label).map(p=>p.label),['标题','商品','装饰','标志']);
  for(const p of points){
    const [x,y,w,h]=pass.tasks[p.tone].box;
    assert.ok(x<=p.x&&p.x<=x+w&&y<=p.y&&p.y<=y+h);
    if(p.box){
      assert.equal(p.x,p.box[0]+p.box[2]);
      assert.equal(p.y,p.box[1]+p.box[3]);
    }
  }
  const after=new Pass('商品','.5,0,.5,.5;1;装饰:0,.5,.5,.5;标志:.5,.5,.5,.5',40,pass);
  // 按交接前实际绘制的帧检查，不能假定所有随机样本已经播放到 1100 毫秒。
  const handoff=after.points(view,0,{})[0],last=points[1];
  assert.deepEqual(handoff,{...last,previous:[last.x,last.y]});
  // 同时覆盖完成预选后的交接，保留原先的固定时刻检查。
  const settled=pass.points(view,1100,{})[1];
  const ready=new Pass('商品','.5,0,.5,.5;1',40,pass);
  assert.deepEqual(ready.points(view,0,{})[0],settled);
  const budget=1+int(40);
  assert.equal(pass.points(view,elapsed,{visible:budget}).length,Math.min(4,budget));
});

property('PS 单个元素永远只有一个指针，重叠图层不堆叠，数量设置只作上限',int=>{
  const count=1+int(64),view={w:1024,h:768},now=int(3000);
  const p=new Pass('标题','0,0,1,1;0;重合:0,0,1,1;近似:0.001,0,.999,1',count);
  assert.equal(p.points(view,now,{}).length,1);
  const live=new Pass.Follow(count);
  live.observe('文案','0,0,1,1;7;屏幕;8',0);
  live.observe('文案','0,0,1,1;7;屏幕;9',10);
  assert.equal(live.points(view,now,{}).length,1);
});
test('只读跟随按活动图层变化分工，切换视口或失去文档清除旧位置，空闲停止',()=>{
  const watch=new Pass.Follow(40);
  const frames=[],paint={w:800,h:700,draw(v){frames.push(v.frame.agents);}};
  assert.ok(watch.observe('标题','0,0,.3,.2;1;屏幕;1',0));
  assert.equal(watch.observe('标题','0,0,.3,.2;1;屏幕;1',200),false);
  watch.observe('商品','.6,.6,.3,.3;2;屏幕;2',600);
  watch.draw(paint,800,{},()=>assert.fail('只读模式不能提交 PS 操作'));
  assert.deepEqual(frames.pop().map(a=>a.label),['商品','标题']);
  watch.observe('商品','.3,.3,.3,.3;2;平移;2',900);
  watch.draw(paint,1000,{});
  assert.deepEqual(frames.pop().map(a=>a.label),['商品']);
  assert.equal(watch.draw(paint,2700,{}),false);
  assert.equal(watch.observe('商品','.3,.3,.3,.3;2;平移;2',2800),false);
  watch.observe('图层','offscreen;1;平移;3',2900);
  assert.equal(watch.draw(paint,3000,{}),false);
  watch.observe('图层','0,0,.4,.5;1;平移;4',3001);
  watch.observe('','',3002);
  assert.equal(watch.draw(paint,3003,{}),false);
});
test('JSX 跟随仅查询绑定文档，不触发打开、复制、保存和选层动作',()=>{
  const units=n=>({as:()=>n});
  const layer={id:55,visible:true,name:'标签 | %',bounds:[50,50,100,100].map(units)};
  const doc=Object.freeze({id:12,activeLayer:layer,width:units(100),height:units(100)});
  const app=Object.freeze({documents:Object.freeze([doc]),activeDocument:doc});
  const mock={getObjectValue(){return this;},getList(){return this;},count:6,
    getType(){return 'int';},getDouble(i){return [1,0,0,1,0,0][i];},
    getInteger(k){return {left:0,top:0,right:100,bottom:100,ID:1}[k];}};
  /** 以只读文档运行随包脚本，任何写入口都没有定义。 */
  function run(token){
    return vm.runInNewContext(jsx,{app,arguments:['',token],stringIDToTypeID:k=>k,DescValueType:{INTEGERTYPE:'int'},
      executeActionGet:()=>mock,ActionReference:class{putProperty(){} putEnumerated(){}}});
  }
  assert.equal(run('watch:0'),'12|'+encodeURIComponent(layer.name)+'|0.5,0.5,0.5,0.5;55;0,0,100,100,0,0,100,100;1|0,0,100,100');
  assert.equal(run('watch:13'),'wait');
  layer.parent={visible:false};
  assert.match(run('watch:12'),/^12\|\|offscreen/);
  layer.parent=null;layer.bounds=[100,50,100,50].map(units);
  assert.match(run('watch:12'),/^12\|\|offscreen/);
  assert.match(run('watch:invalid'),/^error/);
});

/** 运行发布版排程函数，验证纵向顺序独立于原始层栈。 */
function pagePlan(jobs,aspect){
  const code=jsx.slice(0,jsx.indexOf('    var source, target'))+
    'orderPage(jobs);return groupSize(jobs,aspect);})()';
  return vm.runInNewContext(code,{jobs,aspect});
}
property('任意图层堆叠按顶部位置排序，同高保持叠放关系，批次不会跨屏',int=>{
  const jobs=Array.from({length:2+int(40)},(_,i)=>({rank:i,box:[int(8)/10,int(10)/10,.15,.08]}));
  const n=pagePlan(jobs,5);
  assert.ok(n>=1&&n<=3);
  for(let j=1;j<jobs.length;j++){
    const a=jobs[j-1],b=jobs[j];
    assert.ok(a.box[1]<b.box[1]||a.box[1]===b.box[1]&&a.rank<b.rank);
    if(j<n)assert.equal(b.box[1],jobs[0].box[1]);
  }
});
test('全页背景单独出现，同一行的不同目标合为一批，重叠框不重复占位',()=>{
  const row=[0,.3,.6].map((x,rank)=>({rank,box:[x,.1,.25,.18]}));
  assert.equal(pagePlan(row,4),3);
  assert.equal(pagePlan([...row,{rank:3,box:[0,0,1,1]}],4),1);
  assert.equal(pagePlan([row[0],row[0]],4),1);
});

/** 构造宿主和播放器共享的图层边界，模拟 PS 把首个底图扩展到整张画布。 */
function movieSample(n){
  const elements=Array.from({length:n},(_,i)=>({psd:true,label:'素材'+i,box:[0,i/n,1,1/n]}));
  const plan=elements.map(({box},i)=>i?[i,0,...box].join(','):'0,1,0,0,1,1').join(';');
  return {source:{psd:true,elements,width:900,height:4000},region:'0,0,1,1;0,1#0,0,1,1#'+plan};
}
property('PS 对不上图层时沿用原生回放，不使用错误或缺失的像素',(int,i)=>{
  const n=i?3+int(62):4,{source,region}=movieSample(n);
  const [meta,projection,plan]=region.split('#');
  /** 用随机非背景图层模拟源文件和宿主坐标不匹配或序号重复。 */
  function corrupt(field,value){
    const rows=plan.split(';'),j=1+int(n-1),row=rows[j].split(',');
    row[field]=value;rows[j]=row.join(',');
    return [meta,projection,rows.join(';')].join('#');
  }
  assert.ok(Pass.Movie.open(source,region,48));
  assert.equal(Pass.Movie.open({...source,approximate:true},region,48),null);
  const shift=i?corrupt(3,-.1):region.replace('1,0,0,0.25','1,0,0,0.35');
  const repeat=i?corrupt(0,0):region.replace('2,0,0,0.5','1,0,0,0.5');
  assert.equal(Pass.Movie.open(source,shift,48),null);
  assert.equal(Pass.Movie.open(source,repeat,48),null);
  assert.equal(Pass.Movie.open(source,region.split('#').slice(0,2).join('#'),48),null);
});
test('PS 37 层回放只准备一次，慢响应和切换窗口不会重置时间轴或漏交图层',()=>{
  const {source,region}=movieSample(37);
  const film=Pass.Movie.open(source,region,48);
  let sent=[],time=0,now=0;
  const painter={draw({movie,rebuild}){
    assert.equal(movie,film);
    assert.ok(rebuild>=time&&rebuild<=1);
    time=rebuild;
  }};
  /** 模拟多次重绘和原生宿主等待。 */
  function tick(delta){film.draw(painter,now+=delta,{speed:1},mode=>sent.push(mode));}
  tick(0);tick(500);
  assert.deepEqual(sent,['prepare']);
  for(let i=0;i<37;i++){
    film.confirm('0,0,1,1;'+i+',1#0,0,1,1');
    const limit=sent.length;
    for(let j=0;j<100&&sent.length===limit;j++)tick(33);
    tick(4500);tick(200);
    assert.equal(sent.length,i+2);
    assert.equal(sent.at(-1),'player');
    if(i<36)assert.ok((time-.042)/.839*37<i+1.24);
  }
  assert.equal(time,1);
  assert.throws(()=>film.confirm('0,0,1,1;0,1#0,0,1,1'));
});

test('PS 回执延迟时图层保持不动，辅助光标时间继续推进且确认后不跳回',()=>{
  const {source,region}=movieSample(37);
  const film=Pass.Movie.open(source,region,48);
  let now=0,requests=0;
  /** 以固定帧间隔等待宿主，只记录实际发送的换层请求。 */
  function tick(){
    film.draw({draw(){}},now+=40,{speed:1},()=>requests++);
    return film.elapsed+film.waited;
  }
  tick();
  film.confirm('0,0,1,1;0,1#0,0,1,1');
  for(let i=0;i<60;i++)tick();
  const clock=tick(),held=film.elapsed;
  for(let i=1;i<=12;i++){
    assert.equal(tick(),clock+i*40);
    assert.equal(film.elapsed,held);
    assert.equal(requests,2);
  }
  film.confirm('0,0,1,1;1,1#0,0,1,1');
  assert.equal(tick(),clock+520);
  assert.ok(film.elapsed>held);
});

property('PS 任意批次与延迟回执只派发一次，等待期间两个时钟之和连续',int=>{
  const n=2+int(63),{source,region}=movieSample(n),film=Pass.Movie.open(source,region,48);
  const sent=[];
  let now=0,total=0;
  /** 覆盖慢帧、变速和停留，按独立时钟检查图层及辅助光标的时间守恒。 */
  function tick(){
    const dt=1+int(350),speed=[.5,1,1.5,2][int(4)],before=film.elapsed;
    if(!film.preparing&&film.previous!=null)total+=Math.min(80,dt)*speed;
    film.draw({draw(){}},now+=dt,{speed},mode=>sent.push(mode));
    assert.ok(film.elapsed>=before&&film.elapsed<=film.duration);
    assert.ok(Math.abs(film.elapsed+film.waited-total)<1e-6);
  }
  tick();tick();
  assert.deepEqual(sent,['prepare']);
  for(let done=0;done<n;){
    const count=Math.min(n-done,1+int(8)),requests=sent.length;
    const reply='0,0,1,1;'+done+','+count+'#0,0,1,1';
    film.confirm(reply);
    assert.throws(()=>film.confirm(reply));
    for(let j=0;j<2000&&sent.length===requests;j++)tick();
    for(let j=0,delay=int(40);j<delay;j++)tick();
    assert.equal(sent.length,requests+1);
    assert.equal(sent.at(-1),'player');
    done+=count;
  }
  assert.equal(film.elapsed,film.duration);
});
