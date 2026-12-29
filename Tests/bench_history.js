/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-29
 */
'use strict';
/** 在独立测试窗口执行，替换该窗口的任务。计入 24 个按钮的创建、绑定和同步布局。 */
function benchHistory(){
  const image=document.createElement('canvas').toDataURL();
  const input=Array.from({length:10000},(_,i)=>JSON.stringify({
    type:i?'progress':'start',t:i*100,...i&&i%80===0?{image,layer_name:'图层'+i}:{}
  }));
  log=Timeline.read(input.join(String.fromCharCode(10)));
  review('guide');setPlaying(false);
  const steps=$('steps'),samples=[];
  for(let round=0;round<11;round++){
    const start=performance.now();
    for(let j=0;j<32;j++){
      steps.replaceChildren();
      layerHistory(log.frames[9999-j*80].layerIndex);
      if(steps.childElementCount!==24||steps.scrollHeight<=0)throw Error('图层列表未显示');
    }
    if(round>=2)samples.push((performance.now()-start)/32);
  }
  const result={ms:samples.sort((a,b)=>a-b)[4]};
  for(const kind of ['guide','real','30']){
    setPace(kind);
    steps.replaceChildren();
    let index=log.frames.at(-1).layerIndex,enabled=0;
    layerHistory(index);
    for(const button of steps.children){
      const f=reel.frames.find(item=>item.sourceIndex===index);
      if(button.disabled===!!f||button.lastChild.textContent!=='图层'+index)throw Error('图层按钮状态错误');
      if(f){
        button.click();
        if(ms!==f.t||playing)throw Error('跳转目标错误');
        enabled++;
      }
      index=log.frames[index].previousLayer;
    }
    result[kind]=enabled;
  }
  return result;
}
