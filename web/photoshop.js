/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 多组指针并行预选，PS 每次只提交当前一层，保证图层之间的遮挡关系。 */
class PhotoshopPass {
  /** 以原稿栈序标识各组，同名图层也能在 PS 确认后接着上一次的位置工作。 */
  constructor(label,region,count,previous){
    this.label=label;this.count=count;this.start=null;this.sent=false;
    const [current,order='0',...future]=region.split(';');
    this.tasks=[];
    this.add(Number(order),label,current,0,previous);
    for(const [i,entry] of future.slice(0,3).entries()){
      const [name,box]=entry.split(':');
      this.add(Number(order)+i+1,decodeURIComponent(name),box,i+1,previous);
    }
  }
  /** 画布外图层仍按顺序复制，绝不借用其他区域作落点。 */
  add(id,label,region,rank,previous){
    if(region==='offscreen')return;
    const box=region.split(',').map(Number),[x,y,w,h]=box;
    if(box.length!==4||!box.every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>1.00001||y+h>1.00001)
      throw Error('PS 图层边界无效');
    const prior=previous?.tasks?.find(item=>item.id===id);
    this.tasks.push({id,label,box,rank,from:prior?.to??0,to:[1,.72,.47,.23][rank]});
  }
  /** 数量只作上限，一个真实图层只分配一根指针。同范围或过近的落点优先当前层。 */
  points(painter,elapsed,config){
    const budget=Math.min(this.count,config.visible??this.count);
    const leaders=[],regions=[];
    const W=painter.w,H=painter.h;
    for(const task of this.tasks){
      if(leaders.length>=budget)break;
      const {id,label,box:[x,y,w,h],from,to,rank}=task;
      if(regions.some(([a,b,c,d])=>Math.abs(a-x)*W<3&&Math.abs(b-y)*H<3&&
         Math.abs(c-w)*W<3&&Math.abs(d-h)*H<3))continue;
      const time=task.started==null?elapsed-rank*55:elapsed-task.started;
      const t=Math.max(0,Math.min(1,time/850));
      const f=from+(to-from)*t*t*(3-2*t);
      const px=x+w*f,py=y+h*f;
      if(leaders.some(p=>Math.hypot((p.x-px)*W,(p.y-py)*H)<20))continue;
      regions.push(task.box);
      leaders.push({id:'lead'+id,tone:id%4,label,x:px,y:py,box:[x,y,px-x,py-y]});
    }
    return leaders;
  }
  /** 先完成框选，再提交一次 PS 操作。下一轮只能由 PS 的成功回调开启。 */
  draw(painter,now,config,advance){
    if(this.start===null)this.start=now;
    const elapsed=now-this.start,agents=this.points(painter,elapsed,config);
    painter.draw({frame:{agents},config,clock:now,lerp:1,rebuild:null,drag:Math.min(1,elapsed/850)});
    if(!this.sent&&elapsed>=1020){
      this.sent=true;advance();
    }
  }
}
/** 只读跟随只保留最近实测的可见图层。视口变化后立即作废旧屏幕坐标。 */
class PhotoshopFollow extends PhotoshopPass {
  /** 通过文档视图与活动层变化驱动动画，绝不向 PS 发送下一层指令。 */
  constructor(count){
    super('', 'offscreen', count);
    this.live=true;
  }
  /** 同一层的连续修改更新同一个任务。重复采样不重播、不延长动画。 */
  observe(label,region,now){
    const signature=label+'|'+region;
    if(signature===this.signature)return false;
    this.signature=signature;
    const [box,key,viewport]=region.split(';');
    if(box==='offscreen'||!region){
      this.tasks=[];this.viewport=null;return true;
    }
    const id=Number(key);
    if(!Number.isSafeInteger(id)||!viewport)throw Error('PS 当前图层定位无效');
    const recent=this.viewport===viewport?this.tasks.filter(a=>a.id!==id&&now-a.started<1800):[];
    this.viewport=viewport;
    this.tasks=[];
    this.add(id,label,box,0);
    this.tasks[0].started=now;
    this.tasks.push(...recent.slice(0,3));
    return true;
  }
  /** 工作中分组，空闲时清空最后一帧并让浏览器停止刷新。 */
  draw(painter,now,config){
    this.tasks=this.tasks.filter(a=>now-a.started<1800);
    const agents=this.points(painter,now,config);
    painter.draw({frame:{agents},config,clock:now,lerp:1,rebuild:null,drag:1});
    return agents.length>0;
  }
}
PhotoshopPass.Follow=PhotoshopFollow;
if(typeof module!=='undefined')module.exports=PhotoshopPass;
