/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const property=require('./generate'),Pass=require('../web/photoshop');
const script=new vm.Script(fs.readFileSync(require.resolve('../Resources/IllustratorReplay.jsx'),'utf8'));
/** 在内存中模拟反向图层栈和两个画板。冻结原稿，写入只允许发生在新文档。 */
function scene(boxes){
  const parent={typename:'Layer',name:'文字|背景;:#',visible:true,layers:[],opacity:100};
  parent.pageItems=boxes.map((bounds,i)=>Object.freeze({
    parent,typename:'GroupItem',visibleBounds:bounds,name:'素材;|#:'+i,
    /** 模拟将完整的编组复制到独立图层。 */
    duplicate(layer){
      const copy={visibleBounds:bounds};
      layer.pageItems.push(copy);return copy;
    }
  }));
  parent.pageItems.push({parent,hidden:true},{parent,guides:true},{parent,visibleBounds:[120,90,140,60]});
  Object.freeze(parent);
  const board={artboardRect:[0,100,100,0]};
  const source=Object.freeze({layers:[parent,{visible:false}],artboards:{1:board,getActiveArtboardIndex:()=>1}});
  const app={activeDocument:source,documents:[source],
    /** 画布刷新由真实宿主负责，单测只校验对象状态。 */
    redraw(){}
  };
  /** 模拟 Illustrator 向图层栈顶部插入新层。 */
  app.documents.add=()=>{
    const layers=[];
    /** 新建的图层可从当前栈中移除。 */
    layers.add=()=>{
      const layer={layers:[],visible:true,pageItems:[],remove(){layers.splice(layers.indexOf(layer),1);}};
      layers.unshift(layer);return layer;
    };
    layers.add();
    return app.activeDocument={layers,artboards:[board],activeView:{bounds:[0,100,100,0]}};
  };
  /** 每批重新加载同一份生产 JSX，仅传递宿主返回的会话值。 */
  const step=(key='')=>script.runInNewContext({app,arguments:['',key],ElementPlacement:{}}).split('|');
  return {app,step,source};
}
property('AI 回放按画板自上而下提交每个对象一次，堆叠顺序保持，隐藏层和画板外对象不参与',int=>{
  const boxes=Array.from({length:1+int(18)},()=>{const y=10+int(85);return [0,y,20,y-5];});
  boxes.push([0,100,100,0]);
  const {app,step}=scene(boxes);
  let [key,name,region]=step(),seen=0;
  const layers=app.activeDocument.layers;
  assert.equal(layers.length,boxes.length+1);
  assert.equal(decodeURIComponent(name),'素材;|#:'+(boxes.length-1));
  while(key!=='done'){
    assert.ok(seen<boxes.length);
    const pass=new Pass(decodeURIComponent(name),region,48);
    assert.ok(pass.batch>=1&&pass.batch<=3);
    assert.equal(pass.tasks[0].id,seen);
    assert.equal(layers.filter(l=>l.visible&&l.pageItems.length).length,seen);
    seen+=pass.batch;
    [key,name,region]=step(key);
  }
  assert.equal(seen,boxes.length);
  assert.deepEqual(layers.map(l=>l.pageItems[0].visibleBounds),boxes);
  assert.ok(layers.every(l=>l.visible));
},24);
test('背景优先，后续按顶部位置安排，同排最多三个，名称中的分隔符可完整还原',()=>{
  const {step}=scene([[10,30,20,15],[60,80,70,60],[50,80,55,60],[40,80,42,60],[20,80,30,60],[0,100,100,0]]);
  const [key,name,region]=step();
  const pass=new Pass(decodeURIComponent(name),region,48);
  assert.deepEqual(pass.tasks.map(t=>t.label),[5,4,3,2,1,0].map(n=>'素材;|#:'+n));
  const [,second,area]=step(key);
  assert.equal(new Pass(decodeURIComponent(second),area,48).batch,3);
});
test('切回原件、重复提交或切换到其他副本均不显示额外对象',()=>{
  const {app,source,step}=scene([[0,90,20,85],[0,55,20,50],[0,15,20,10]]);
  const [key]=step(),copy=app.activeDocument;
  assert.equal(step('watch:0')[0],'error');
  app.activeDocument=source;
  assert.equal(step(key)[0],'error');
  app.activeDocument=copy;
  const [next]=step(key);
  assert.equal(step(key)[0],'error');
  assert.equal(copy.layers.filter(l=>l.visible&&l.pageItems.length).length,1);
  app.activeDocument=source;
  step();
  assert.equal(step(next)[0],'error');
});
test('仅一个对象可完成，空画板与超限画板不会创建副本',()=>{
  const one=scene([[0,30,40,20]]);
  assert.equal(one.step(one.step()[0])[0],'done');
  for(const n of [0,513]){
    const {app,source,step}=scene(Array(n).fill([0,20,30,0]));
    assert.equal(step()[0],'error');
    assert.equal(app.activeDocument,source);
  }
});
