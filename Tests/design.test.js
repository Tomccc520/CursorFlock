/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const Design=require('../web/design'),Pptx=require('../web/pptx'),exportFrame=require('../Tools/figma/code');
const ppt=fs.readFileSync(require.resolve('../examples/sunclub.pptx'));
const fig=fs.readFileSync(require.resolve('../examples/pace.flockfig.json'),'utf8');
test('逐页播放覆盖首尾，反复回拖和动态拖动的时间相同',()=>{
  for(let count=1;count<=60;count++){
    assert.deepEqual(Design.position(1,count),{index:count-1,local:1});
    for(let page=0;page<count;page++){
      for(const duration of [15000,30000,60000]){
        assert.deepEqual(Design.position((duration*page/count)/duration,count),{index:page,local:0});
      }
    }
    for(let k=900;k>=0;k-=3){
      const {index,local}=Design.position(k/900,count);
      assert.ok(index>=0&&index<count&&local>=0&&local<=1);
      assert.ok(Math.abs((index+local)/count-k/900)<1e-10);
    }
  }
});
test('PPTX 样例含两页独立对象，压缩目录可本地读取',async()=>{
  const z=Pptx.archive(ppt);
  const xml=Buffer.from(await z.read('ppt/presentation.xml')).toString();
  assert.equal(xml.match(/<p:sldId /g).length,2);
  for(const n of [1,2]){
    const slide=Buffer.from(await z.read('ppt/slides/slide'+n+'.xml')).toString();
    assert.equal(slide.match(/<p:sp>/g).length,n===1?15:21);
  }
});
test('损坏、超限和虚假解压长度的文稿被拒绝',async()=>{
  for(const raw of [ppt.subarray(0,500),new Uint8Array(0),new Uint8Array(Design.limit+1)])assert.throws(()=>Pptx.archive(raw));
  const z=Pptx.archive(ppt);
  const file='ppt/presentation.xml';
  z.files.get(file).size=2;
  await assert.rejects(z.read(file),/超出/);
});
test('模拟画框含 28 个独立图片，坐标数据不能替换成外部资源',()=>{
  const {pages}=Design.figma(fig);
  assert.equal(pages[0].items.length,28);
  for(const item of pages[0].items)assert.equal(Design.dimensions(item.bytes)[2],'image/png');
  const frame=JSON.parse(fig);
  for(const change of [{box:[0,0,0,1]},{box:[2,0,1,1]},{png:'https://example.org/a.png'}]){
    assert.throws(()=>Design.figma(JSON.stringify({...frame,layers:[{...frame.layers[0],...change}]})));
  }
  assert.throws(()=>Design.figma('{"tracks":[]}'));
  assert.throws(()=>Design.dimensions(Buffer.from('<svg></svg>')));
});
test('Figma 只读导出保留栈序、隐藏状态和归一化坐标，蒙版不静默丢失',async()=>{
  const layer={name:'标题',type:'TEXT',visible:true,absoluteRenderBounds:{x:130,y:90,width:240,height:100},
    /** 模拟 Figma 的节点导出，确认只导出本节点。 */
    async exportAsync(opts){assert.equal(opts.contentsOnly,true);return new Uint8Array([1,2,3]);}};
  const frame={type:'FRAME',absoluteBoundingBox:{x:10,y:40,width:480,height:500},absoluteTransform:[[1,0,10],[0,1,40]],
    children:[layer,{...layer,visible:false},{...layer,opacity:0},{...layer,name:'按钮',type:'INSTANCE'}]};
  const api={currentPage:{selection:[frame]},base64Encode:b=>Buffer.from(b).toString('base64')};
  const data=await exportFrame(api);
  assert.deepEqual(data.layers.map(l=>l.label),['文字 · 标题','按钮']);
  assert.deepEqual(data.layers[0].box,[.25,.1,.5,.2]);
  frame.children[0].isMask=true;
  await assert.rejects(exportFrame(api),/蒙版/);
  api.currentPage.selection=[];
  await assert.rejects(exportFrame(api),/Frame/);
});

require('./generate')('Figma 对象保持遮挡顺序，画框外的对象与非正尺寸不会进入回放',int=>{
  const layers=Array.from({length:1+int(30)},(_,i)=>({
    label:'素材'+i,box:[int(100)/100,int(100)/100,.2,.3],png:'AQID'
  }));
  const parse=items=>Design.figma(JSON.stringify({format:'cursorflock-figma-v1',width:960,height:540,layers:items}));
  const items=parse(layers).pages[0].items;
  assert.deepEqual(items.map(({label,box})=>[label,box]),layers.map(l=>[l.label,l.box]));
  for(const box of [[1,0,.2,.3],[-1,0,.5,1],[0,1,1,1],[0,0,0,1],[0,0,1,-1]]){
    const bad=layers.slice();
    bad[int(layers.length)]={...layers[0],box};
    assert.throws(()=>parse(bad),/坐标无效/);
  }
});
