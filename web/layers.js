/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 选区按原图坐标保存，图层出现时间和鼠标松开的时间使用同一份计划。 */
const LayerPass=(()=>{
  /** 在下一屏进入视窗时开始框选，让新一组与上一组的工作区间重叠。 */
  function schedule(areas,spec){
    const total=spec.count,groups=Array.from({length:total},()=>[]);
    for(const area of areas){
      if(area.sprite){groups[area.screen].push({...area,index:area.screen});continue;}
      const [label,x,y,w,h]=area;
      const index=total===1?0:Math.max(0,Math.min(total-1,Math.ceil((y+h*.55-spec.visible)/spec.step)));
      groups[index].push({label,box:[x,y,w,h],index});
    }
    const jobs=[];
    for(const [i,group] of groups.entries()){
      const first=i===0?.012:i-.18,last=i+(i===total-1?.61:.68);
      group.forEach((job,j)=>{
        const start=first+(last-first)*j/Math.max(1,group.length-1);
        const end=start+(total===1?.174:.233);
        jobs.push({...job,start,end,id:jobs.length});
      });
    }
    return jobs;
  }
  /** 根据被框选区域与当前视窗的相对位置计算屏幕像素。 */
  function rect(job,view,top){
    const [x,y,w,h]=job.box;
    return [view.x+x*view.w,view.y+(y-top)*view.h/view.spec.visible,w*view.w,h*view.h/view.spec.visible];
  }
  /** 框选与像素合成严格共享同一个缓动值。 */
  function reveal(job,q){
    const t=Math.min(1,Math.max(0,(q-job.start)/(job.end-job.start)));
    return t*t*(3-2*t);
  }
  /** 支持跳转、倒放和暂停，图层只在对应选区松开时入列。 */
  function state(jobs,q){
    let done=0;
    while(done<jobs.length&&jobs[done].end<=q)done++;
    return {done,active:jobs.filter(j=>j.start<=q&&q<j.end)};
  }
  return {schedule,rect,state,reveal};
})();
if(typeof module!=='undefined')module.exports=LayerPass;
