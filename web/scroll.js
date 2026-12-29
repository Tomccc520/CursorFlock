/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
/** 长图使用原图归一化坐标。画布缩放、拖动和回放共用同一条镜头路径。 */
const ScrollStory=(()=>{
  /** 以单屏约 1.2 倍图宽、相邻屏重叠 18% 为基准，限制超长画布的播放长度。 */
  function layout(image){
    if(!image?.width||image.presentationPage||image.height<image.width*2)return null;
    const count=Math.min(32,Math.ceil(1+(image.height/image.width/1.22-1)/.82));
    const visible=1/(1+.82*(count-1)),step=(1-visible)/(count-1);
    return {count,visible,step,duration:Math.min(60000,Math.max(12000,count*4400))};
  }
  /** 只有新进入的区域需要重建，首屏之后保留上一屏的尾部。 */
  function band(spec,index){
    const top=index*spec.step;
    const start=index===0?0:top+spec.visible-spec.step;
    const end=index===spec.count-1?1:top+spec.visible;
    return {index,top,start,end,height:end-start,inset:(start-top)/spec.visible};
  }
  /** 每屏先操作，再平滑滚动。跨屏不清空内容，最后停在图底。 */
  function frame(spec,progress){
    const q=Math.min(1,Math.max(0,progress))*spec.count;
    const index=Math.min(spec.count-1,Math.floor(q)),part=q-index;
    const last=index===spec.count-1;
    const travel=last?0:Math.max(0,(part-.72)/.28);
    const offset=travel*travel*travel*(10+travel*(6*travel-15));
    // 当前屏收尾与下一屏开工重叠，两组操作在同一原图坐标系内平移。
    const t0=index===0?0:.22;
    const t=last?t0+(1-t0)*part:t0+(.87-t0)*Math.min(1,part/.926);
    const nextTime=.10+.12*Math.max(0,(travel-.29)/.71);
    return {index,part,last,t,nextTime,travel,top:(index+offset)*spec.step};
  }
  /** 用真实定位控制镜头，靠近首尾时停止在边界。 */
  function topFor(spec,y){
    return Math.min(1-spec.visible,Math.max(0,y-spec.visible*.5));
  }
  /** 计算长图专属的分屏进度。该百分比仅用于单图演示。 */
  function panel(spec,progress){
    const f=frame(spec,progress),done=progress>=1;
    const steps=Array.from({length:spec.count},(_,i)=>'第 '+(i+1)+' 屏'+(i===0?' · 首屏':i===spec.count-1?' · 页尾':''));
    const message=done?'已到达图底，长图展示完成':f.travel>0?'领队向下滚动，其余指针跟进下一屏':
      f.last&&f.t>.87?'检查页尾，收起选区':'在当前区域分工，拖框并还原图像';
    return {type:done?'done':'demo',terminal:done,step:Math.round(f.top/spec.step),steps,title:'长图重建',message,
      progress:Math.floor(progress*100),agents:[],story:true};
  }
  return {layout,band,frame,topFor,panel};
})();
if(typeof module!=='undefined')module.exports=ScrollStory;
