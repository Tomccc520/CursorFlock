/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');

/** 用真实渲染逻辑测试定位和长图参数，隔离浏览器绘图依赖。 */
function painter(){
  const source=fs.readFileSync(require.resolve('../web/render.js'),'utf8');
  const Painter=vm.runInNewContext(source+'\nPainter',{
    Swarm:require('../web/swarm.js'),ScrollStory:require('../web/scroll.js')
  });
  return Object.create(Painter.prototype);
}

/** 仅记录箭头位置和选区坐标，检查透明指针模式。 */
function paint(frame,style='pointers',pointerSize,width=800,height=500,previous,lerp=2){
  const calls=[],p=painter();
  Object.assign(p,{
    w:width,h:height,overlay:style,panel:{},column:{reset(){}},paper:{prepare(){}},
    canvas:{parentElement:{classList:{contains:()=>false}}},
    c:{clearRect(){calls.push('clear');}},
    cursor(x,y,color,k){calls.push(pointerSize?[x,y,k]:[x,y]);},selection(rect){calls.push([...rect]);}
  });
  p.draw({frame,config:{count:1,pointerSize,boxes:true,follow:true},previous,lerp,clock:1000,rebuild:null,
    image:frame.image,ms:1000,demo:false});
  return calls;
}

test('悬浮定位从所选画布左上角开始，不受长图镜头裁剪和播放器留白影响',()=>{
  const agents=[{id:'focus',x:.25,y:.75,box:[.125,.25,.5,.25]}];
  const expected=['clear',[100,125,400,125],[200,375]];
  assert.deepEqual(paint({agents}),expected);
  assert.deepEqual(paint({agents,image:{width:900,height:4640}}),expected);
});

test('仅鼠标群在无定位、任务停止及结束时清空，不残留工具栏或旧位置',()=>{
  assert.deepEqual(paint({agents:[]}),['clear']);
  for(const type of ['error','done']){
    assert.deepEqual(paint({type,agents:[{id:'focus',x:.5,y:.4}],terminal:true}),['clear']);
  }
});

test('悬浮指针从 50% 放大到 150%，箭头尖端和框选坐标不变',()=>{
  const frame={agents:[{id:'a',x:.4,y:.1,box:[.2,.1,.3,.2]}]};
  const small=paint(frame,'pointers',50),big=paint(frame,'pointers',150);
  assert.deepEqual(small[1],big[1]);
  assert.deepEqual(small[2].slice(0,2),big[2].slice(0,2));
  assert.ok(Math.abs(small[2][2]*3-big[2][2])<1e-9);
});

test('长图群鼠重建在播放器与悬浮展示中都传递完整分屏布局',()=>{
  for(const overlay of ['', 'pointers','material']){
    const p=painter();
    let layout;
    Object.assign(p,{overlay,w:800,h:500,panel:{},paper:{prepare(){}},c:{clearRect(){}},
      canvas:{parentElement:{classList:{contains:()=>false}}},
      column:{setup(image,spec){layout=spec;},draw(){}}});
    p.draw({image:{width:900,height:4640},frame:{agents:[]},demo:true,rebuild:.17,
      config:{follow:true,count:64,pointerSize:75}});
    assert.equal(layout.count,5);
    assert.ok(layout.visible>0&&layout.visible<1);
  }
});

const property=require('./generate');
property('任意悬浮画幅中，指针大小不改变锚点和选区，终态清空画面',int=>{
  const w=100+int(3000),h=100+int(2000),x=int(101)/100,y=int(101)/100;
  const frame={agents:[{id:'a',x,y,box:[x/2,y/2,.5,.5]}],image:{width:w,height:h*12}};
  const size=50+int(21)*5;
  const small=paint(frame,'pointers',50,w,h),big=paint(frame,'pointers',size,w,h);
  assert.deepEqual(small[1],big[1]);
  assert.deepEqual(small[2].slice(0,2),big[2].slice(0,2));
  assert.ok(Math.abs(big[2][0]-w*x)<1e-8&&Math.abs(big[2][1]-h*y)<1e-8);
  assert.ok(Math.abs(small[2][2]*size/50-big[2][2])<1e-9);
  assert.equal(require('../web/swarm').pointerSize(size),size);
  assert.deepEqual(paint({...frame,terminal:true}),['clear']);
});

property('同图同名指针从旧锚点过渡，更换预览后绝不引用上一张图的位置',int=>{
  const step=int(100),frame={previewIndex:step,agents:[{id:'a',x:.45,y:.52}]};
  const prior={previewIndex:step,agents:[{id:'a',x:int(70)/100,y:int(70)/100}]};
  const view=paint(frame,'pointers',75,800,500,prior,0);
  assert.deepEqual(view[1].slice(0,2),[prior.agents[0].x*800,prior.agents[0].y*500]);
  prior.previewIndex=step-1;
  assert.deepEqual(paint(frame,'pointers',75,800,500,prior,0),
    paint(frame,'pointers',75,800,500,undefined,0));
});

const Adaptive=require('../web/adaptive');
property('轻量悬浮展示保留原本可见的真实坐标，不改变任务和手动设置',(int,i)=>{
  const p=painter(),control=new Adaptive(),calls=[];
  const agents=Array.from({length:i%64+1},(_,n)=>({id:String(n),x:int(101)/100,y:int(101)/100}));
  const config=Object.freeze({count:64,pointerSize:75,boxes:false,trails:true});
  const original=JSON.stringify(agents);
  Object.assign(p,{
    w:800,h:500,overlay:'pointers',panel:{},column:{reset(){}},paper:{prepare(){}},
    canvas:{parentElement:{classList:{contains:()=>false}}},c:{clearRect(){}},
    cursor(x,y){calls.push([x,y]);},trail(){throw Error('降档时不应绘制轨迹');}
  });
  control.level=2;
  p.draw({frame:{agents},config:control.settings(config,agents.length),lerp:2,clock:1000,rebuild:null});
  assert.equal(calls.length,Math.max(16,agents.length));
  agents.forEach(({x,y},j)=>{
    assert.ok(Math.abs(calls[j][0]-x*800)<1e-8&&Math.abs(calls[j][1]-y*500)<1e-8);
  });
  assert.equal(JSON.stringify(agents),original);
},64);

property('悬浮框选只绘制实际元素，数量上限不会在同一框里补指针',int=>{
  const p=painter(),calls=[];
  Object.assign(p,{w:800,h:500,overlay:'pointers',panel:{},column:{reset(){}},paper:{prepare(){}},
    canvas:{parentElement:{classList:{contains:()=>false}}},c:{clearRect(){}},
    cursor(x,y){calls.push([x,y]);}});
  const agent={id:'商品',x:.5,y:.6,box:[.2,.3,.3,.3]};
  p.draw({frame:{agents:[agent]},config:{count:1+int(64),boxes:false,trails:false},lerp:2,clock:1000,rebuild:null});
  assert.deepEqual(calls,[[400,300]]);
});
