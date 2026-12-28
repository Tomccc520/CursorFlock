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
function paint(frame,style='pointers',pointerSize){
  const calls=[],p=painter();
  Object.assign(p,{
    w:800,h:500,overlay:style,panel:{},column:{reset(){}},paper:{prepare(){}},
    canvas:{parentElement:{classList:{contains:()=>false}}},
    c:{clearRect(){calls.push('clear');}},
    cursor(x,y,color,k){calls.push(pointerSize?[x,y,k]:[x,y]);},selection(rect){calls.push([...rect]);}
  });
  p.draw({frame,config:{count:1,pointerSize,boxes:true,follow:true},lerp:2,clock:1000,rebuild:null,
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
