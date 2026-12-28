/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const test=require('node:test'),assert=require('node:assert/strict');
const property=require('./generate'),timeline=require('../web/timeline.js');
/** 使用真实离线读取器和独立的 psd-tools 测试文件，只替换画布的像素存取接口。 */
function load(){
  const document={createElement:()=>({
    getContext(){
      return {
        createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
        putImageData:rgba=>{this.data=rgba.data;}
      };
    }
  })};
  const scope=vm.createContext({document,Uint8ClampedArray,console,ScrollStory:require('../web/scroll.js')});
  for(const file of ['vendor/psd-reader','psd','layers','scroll-render']){
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/'+file+'.js'),'utf8'),scope);
  }
  return vm.runInContext('({PsdLayers,LayerPass,ScrollRenderer})',scope);
}
const {PsdLayers,LayerPass,ScrollRenderer}=load();
/** 让测试文件与浏览器本地导入一样只暴露有效字节范围。 */
function fixture(name){
  return Uint8Array.from(fs.readFileSync(path.join(__dirname,'fixtures',name+'.psd'))).buffer;
}
test('PSD 保留图层栈、中文名称、像素蒙版及透明度，跳过隐藏层',()=>{
  const img=PsdLayers.read(fixture('test'));
  assert.deepEqual(Array.from(img.elements,x=>x.label),['背景','商品','标题']);
  assert.deepEqual(Array.from(img.elements[1].box),[.2,5/12,.4,.5]);
  assert.equal(img.elements[1].sprite.data[3],0);
  assert.equal(img.elements[1].sprite.data[7],255);
  assert.equal(img.elements[2].alpha,128/255);
  assert.throws(()=>PsdLayers.read(fixture('flat')),/两个/);
  assert.throws(()=>PsdLayers.read(new ArrayBuffer(0)),/文件头/);
  const bytes=fixture('test');
  new DataView(bytes).setUint16(22,16);
  assert.throws(()=>PsdLayers.read(bytes),/RGB/);
});
property('任意堆叠顺序和滚动位置，PSD 松开前不显示局部像素，松开后按原顺序完整加入',int=>{
  const count=1+int(12),spec={count,visible:1/count};
  const layers=Array.from({length:2+int(80)},(_,i)=>({psd:true,alpha:1,sprite:i+1,box:[0,int(98)/100,1,.02]}));
  const jobs=LayerPass.schedule(layers,spec),n=int(jobs.length),job=jobs[n];
  const view={x:0,y:0,w:100,h:100,spec:{visible:1}},painter=new ScrollRenderer({overlay:true});
  for(const q of [(job.start+job.end)/2,job.end]){
    const shown=[],hidden=new Set([int(jobs.length)]);
    const ctx=new Proxy({globalAlpha:1,drawImage:im=>shown.push(im)},{get:(t,k)=>t[k]??(()=>{})});
    painter.compose(ctx,view,0,jobs,q,hidden,true);
    const done=n+Number(q===job.end);
    assert.equal(LayerPass.completed(jobs,q),done);
    assert.deepEqual(shown,layers.slice(0,done).filter((x,i)=>!hidden.has(i)).map(x=>x.sprite));
    const center=job.box[1]+.01,top=LayerPass.camera(jobs,q,spec);
    assert.ok(top<=center&&center<=top+spec.visible);
  }
});
test('同一步骤的各个图层按上报顺序停留，不能退回整图扩散或提前显示下一层',()=>{
  const log=timeline.create();
  timeline.append(log,{type:'start',effect:'rebuild',t:0});
  const event={type:'progress',t:1,layer_name:'背景'};
  assert.throws(()=>timeline.append(log,event),/预览/);
  for(const name of ['背景','商品','标题']){
    const frame=timeline.append(log,{...event,layer_name:name,image:'data:image/png;base64,AA=='});
    assert.equal(timeline.canBuild(frame),false);
    assert.equal(frame.highlight,true);
  }
  timeline.append(log,{type:'done',t:2});
  const reel=timeline.reelFor(log,'guide');
  assert.deepEqual(reel.frames.map(f=>f.t),[0,1650,3300,4950,6600]);
  assert.equal(timeline.at(reel,3300).layerName,'商品');
  assert.equal(reel.frames.at(-1).layerIndex,3);
  assert.equal(reel.frames[3].previousLayer,2);
});
