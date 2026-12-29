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
    // PSD 的前后遮挡取决于图层栈，不能按屏幕位置重新排序。
    if(areas[0]?.psd||areas[0]?.objectLayer){
      const slot=spec.count/areas.length;
      return areas.map((area,id)=>({...area,id,start:(id+.24)*slot,end:(id+.76)*slot}));
    }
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
  /** 同一计划内每个选区的持续时间相同，开始和结束均有序，二分定位完成边界。 */
  function completed(jobs,q){
    let lo=0,hi=jobs.length;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(jobs[mid].end<=q)lo=mid+1;else hi=mid;
    }
    return lo;
  }
  /** 只遍历能吸引鼠标的时间窗口。同一组指针共享距离最近的任务，平局取先出现的选区。 */
  function targets(jobs,q,count){
    const team=Math.min(count,jobs.length,8),slots=new Array(team);
    let first=completed(jobs,q);
    while(first>0&&q-jobs[first-1].end<=.17)first--;
    for(let j=first;j<jobs.length;j++){
      const job=jobs[j];
      if(job.start-q>.17)break;
      const distance=Math.max(job.start-q,q-job.end,0),i=j%team;
      if(!slots[i]||distance<slots[i].distance)slots[i]={job,distance};
    }
    return slots;
  }
  /** 支持跳转、倒放和暂停，图层只在对应选区松开时入列。 */
  function state(jobs,q){
    const done=completed(jobs,q);
    let end=done;
    while(end<jobs.length&&jobs[end].start<=q)end++;
    return {done,active:jobs.slice(done,end)};
  }
  /** 长 PSD 在两次框选之间移动到下一层中心，松开时画面保持静止。 */
  function camera(jobs,q,spec){
    if(spec.count===1)return 0;
    const next=completed(jobs,q),a=jobs[Math.max(0,next-1)],b=jobs[next];
    const from=ScrollStory.topFor(spec,a.box[1]+a.box[3]/2);
    if(!next||!b)return from;
    const to=ScrollStory.topFor(spec,b.box[1]+b.box[3]/2);
    return from+(to-from)*reveal({start:a.end,end:b.start},q);
  }
  return {schedule,rect,state,reveal,completed,targets,camera};
})();
if(typeof module!=='undefined')module.exports=LayerPass;
