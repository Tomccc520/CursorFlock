/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
const FollowRoles=typeof module!=='undefined'?require('./crew'):Crew;
/** 独立目标并行预选，组内素材由 PS 在演示副本中分批显示。 */
class PhotoshopPass {
  /** 以原稿栈序标识各组，同名图层也能在 PS 确认后接着上一次的位置工作。 */
  constructor(label,region,count,previous,assets){
    this.label=label;this.count=count;this.start=null;this.sent=false;
    const [record,projection]=region.split('#');
    this.projection=projection?.split(',').map(Number);
    this.assets=assets;
    // 原生确认上一批之后才把它加入遮挡集合，不能把尚未显示的层误作前景。
    this.shown=assets&&previous?.assets===assets?new Set(previous.shown):new Set();
    if(assets&&previous?.assets===assets){
      for(const task of previous.tasks)if(task.asset)this.shown.add(task.asset.order);
    }
    const [current,order='0',...future]=record.split(';');
    const [offset,batch=1]=order.split(',').map(Number);
    this.batch=batch;
    this.sentAt=null;
    // 用上一次 PS 响应时间抵消部分通信等待。首轮留出加载时间，避免抢跑。
    this.latency=previous?.sentAt==null?90:Math.max(0,Math.min(260,performance.now()-previous.sentAt));
    this.tasks=[];
    this.add(offset,label,current,0,previous);
    for(const [i,entry] of future.slice(0,FollowRoles.maxLeads-1).entries()){
      const [name,box]=entry.split(':');
      this.add(offset+i+1,decodeURIComponent(name),box,i+1,previous);
    }
    // 首屏底图与装饰快速铺开，主视觉、文字稍作停留。
    const focus=this.tasks.some(a=>a.rank<batch&&/主视觉|文字/.test(FollowRoles.role(a.label,a.id)));
    this.span=(focus?445:310)+(batch-1)*24;
  }
  /** 必须与 PS 本帧实际可见范围匹配。同名同范围或无法确定来源时跳过临时预览。 */
  match(label,box){
    const m=this.projection;
    if(!this.assets||m?.length!==4||!m.every(Number.isFinite)||m[2]<=0||m[3]<=0)return null;
    const options=[];
    for(const [order,item] of this.assets.entries()){
      const [x,y,w,h]=item.box;
      const l=m[0]+x*m[2],t=m[1]+y*m[3],r=w*m[2],b=h*m[3];
      const left=Math.max(0,l),top=Math.max(0,t);
      const rect=[left,top,Math.min(1,l+r)-left,Math.min(1,t+b)-top];
      if(rect.every((v,i)=>Math.abs(v-box[i])<.0015))
        options.push({order,item,full:[l,t,r,b]});
    }
    const named=options.filter(a=>a.item.label===label||'文字 '+a.item.label===label);
    if(named.length===1)return named[0];
    // PS 会把文件中最底部的不透明层改名为背景。
    return options.length===1&&options[0].order===0&&/^(背景|Background)$/i.test(label)?options[0]:null;
  }
  /** 画布外图层仍按顺序复制，绝不借用其他区域作落点。 */
  add(id,label,region,rank,previous){
    if(region==='offscreen')return;
    const box=region.split(',').map(Number),[x,y,w,h]=box;
    if(box.length!==4||!box.every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>1.00001||y+h>1.00001)
      throw Error('PS 图层边界无效');
    const prior=previous?.tasks?.find(item=>item.id===id);
    const asset=rank<this.batch?this.match(label,box):null;
    this.tasks.push({id,label,box,rank,origin:prior?.anchor,asset,from:asset?0:prior?.progress??prior?.to??0,to:[1,.72,.51,.38,.29,.21,.14,.08][Math.max(0,rank-this.batch+1)]});
  }
  /** 主操作完成后沿已选边缘复核，预选指针继续在各自的图层内定位。 */
  position(task,time,team,text,W,H){
    const {from,to,rank,box:[x,y,w,h]}=task;
    const duration=team?(this.live?650:this.span-(this.batch-1)*24):850;
    const t=Math.max(0,Math.min(1,time/duration));
    let f=from+(to-from)*t*t*(3-2*t);
    const wait=Math.max(0,time-duration)/1000;
    const checking=team&&wait>0;
    const distance=checking?(1-Math.cos(wait*(3.6+rank*.27)))/2:0;
    if(checking&&to<1)f+=Math.min(.21,.92-to,118/Math.max(1,w*W,h*H))*distance;
    const name=team?FollowRoles.role(task.label,task.id):null;
    const pos=team?FollowRoles.pose(name,task.box,f,W,H):{x:x+w*f,y:y+h*f,box:[x,y,w*f,h*f]};
    if(team&&['拖动','对齐'].includes(FollowRoles.operation(name))){
      return {...pos,f,x:pos.x-Math.min(55/W,w*.34)*distance};
    }
    const endX=pos.x,endY=pos.y;
    const alongX=text||w*W>=h*H;
    const scan=to===1?Math.min(116,(alongX?w*W:h*H)*.58)*distance:0;
    return {x:endX-(alongX?scan/W:0),y:endY-(alongX?0:scan/H),f,box:pos.box};
  }
  /** 预选时在素材内部沿弧线寻找落点，交接给下一批时连续回到操作手柄。 */
  approach(task,pos,time,clock){
    const [x,y,w,h]=task.box;
    if(!this.live&&task.rank>=this.batch){
      const name=FollowRoles.role(task.label,task.id);
      return {...pos,...FollowRoles.preselect(name,task.box,task.id,clock)};
    }
    if(!task.origin||time>=145)return pos;
    const a=FollowRoles.ease(time/145);
    const [u,v]=task.origin;
    return {...pos,x:pos.x*a+(x+u*w)*(1-a),y:pos.y*a+(y+v*h)*(1-a)};
  }
  /** 数量只作上限，一个真实图层只分配一根指针。同范围或过近的落点优先当前层。 */
  points(painter,elapsed,config,clock=elapsed){
    const budget=Math.min(this.count,config.visible??this.count);
    const leaders=[],regions=[];
    const W=painter.w,H=painter.h;
    for(const task of this.tasks){
      if(leaders.length>=budget)break;
      const {id,label,box:[x,y,w,h],rank}=task;
      if(regions.some(([a,b,c,d])=>Math.abs(a-x)*W<3&&Math.abs(b-y)*H<3&&
         Math.abs(c-w)*W<3&&Math.abs(d-h)*H<3))continue;
      const time=task.started==null?elapsed-rank*(config.collaboration?24:55):elapsed-task.started;
      const text=config.collaboration&&FollowRoles.role(label,id)==='文字';
      let pos=this.position(task,time,config.collaboration,text,W,H);
      if(config.studio){
        pos=this.approach(task,pos,time,clock);
        task.anchor=[(pos.x-x)/w,(pos.y-y)/h];
      }
      task.progress=pos.f;
      if(leaders.some(p=>Math.hypot((p.x-pos.x)*W,(p.y-pos.y)*H)<20))continue;
      regions.push(task.box);
      let old=this.position(task,time-72,config.collaboration,text,W,H);
      if(config.studio)old=this.approach(task,old,time-72,clock-72);
      const working=this.live?rank===0&&time<680:rank<this.batch;
      leaders.push({...(config.studio?{working}:{}),id:'lead'+id,tone:id%4,label,x:pos.x,y:pos.y,box:pos.box,
        target:task.box,slot:id,phase:pos.f,previous:[old.x,old.y]});
    }
    return leaders;
  }
  /** 只为即将由 PS 显示的这一批画临时素材，先后顺序遵照原稿。 */
  previews(elapsed){
    const items=[];
    for(const a of this.tasks){
      if(!a.asset)continue;
      const phase=a.progress??FollowRoles.ease((elapsed-24*a.rank)/(this.span-24*(this.batch-1)));
      items.push({...a.asset,phase,role:FollowRoles.role(a.label,a.id),id:a.id});
    }
    if(items.length){
      const floor=Math.min(...items.map(a=>a.order));
      const [x,y,w,h]=this.projection;
      // 在当前缩放下重投影前景。仅处理与屏幕和本次动画区域相交的原稿层。
      for(const order of this.shown){
        if(order<=floor)continue;
        const item=this.assets[order],[l,t,r,b]=item.box;
        const full=[x+l*w,y+t*h,w*r,h*b];
        if(full[0]>=1||full[1]>=1||full[0]+full[2]<=0||full[1]+full[3]<=0)continue;
        if(!items.some(a=>!a.cutout&&a.order<order&&
          a.full[0]-.12<full[0]+full[2]&&a.full[0]+a.full[2]+.12>full[0]&&
          a.full[1]-.12<full[1]+full[3]&&a.full[1]+a.full[3]+.12>full[1]))continue;
        items.push({order,item,full,phase:1,cutout:true});
      }
    }
    return items.sort((a,b)=>a.order-b.order);
  }
  /** 仅向宿主提交一次，下一轮由 PS 确认触发。 */
  draw(painter,now,config,advance){
    if(this.start===null)this.start=now;
    const speed=config.collaboration?Math.min(2,Math.max(.5,config.speed||1)):1;
    const elapsed=(now-this.start)*speed,agents=this.points(painter,elapsed,config,now);
    const previews=config.studio&&this.assets?this.previews(elapsed):null;
    painter.draw({frame:{agents},previews,projection:this.projection,psReplay:config.studio,config,clock:now,lerp:1,rebuild:null,drag:Math.min(1,elapsed/850)});
    // 框选到后段时就请求显示，指针继续绘制。下一批仍由原生确认触发。
    const lead=Math.min(this.span*.32,this.latency*.78*speed);
    if(!this.sent&&elapsed>=(config.collaboration?this.span-lead:1020)){
      this.sent=true;this.sentAt=now;advance();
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
    const [first,...selected]=region.split('#');
    const [box,key,viewport]=first.split(';');
    if(box==='offscreen'||!region){
      this.tasks=[];this.viewport=null;return true;
    }
    const id=Number(key);
    if(!Number.isSafeInteger(id)||!viewport)throw Error('PS 当前图层定位无效');
    // Illustrator 每帧提供完整选区，撤选即移除。PS 只报告当前层，保留短时间内的连续操作。
    const recent=!this.illustrator&&this.viewport===viewport?this.tasks.filter(a=>a.id!==id&&now-a.started<1800):[];
    this.viewport=viewport;
    this.tasks=[];
    this.add(id,label,box,0);
    this.tasks[0].started=now;
    const limit=this.collaboration?FollowRoles.maxLeads:4;
    // Illustrator 同一帧的每个可见对象只占一个位置。
    for(const entry of selected.slice(0,limit-1)){
      const [slot,area,text]=entry.split(':'),key=Number(slot);
      if(!Number.isSafeInteger(key)||this.tasks.some(a=>a.id===key))continue;
      this.add(key,decodeURIComponent(text),area,0);
      this.tasks.at(-1).started=now;
    }
    for(const old of recent){
      if(this.tasks.length>=limit)break;
      if(!this.tasks.some(a=>a.id===old.id))this.tasks.push(old);
    }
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
/** 同一份 PSD 只排一次时间轴。PS 确认控制可前进的上限，永远不因一次通信而从头开始。 */
class PhotoshopMovie {
  /** 对照 PS 的可见图层栈和每个边界，不能核对的文件继续使用原生分批回放。 */
  static open(source,region,count){
    const plan=region.split('#')[2];
    if(!plan||!source?.psd||source.approximate)return null;
    const rows=plan.split(';'),seen=new Set(),elements=[];
    if(rows.length!==source.elements.length||rows.length<2)return null;
    for(const entry of rows){
      const row=entry.split(',').map(Number),[index,background,...box]=row;
      const layer=source.elements[index];
      if(!layer||seen.has(index)||row.length!==6||!row.every(Number.isFinite))return null;
      // PS 会把首层背景扩展到整张画布，文件中仍只取原始像素。
      const expanded=background===1&&index===0&&box.join(',')==='0,0,1,1';
      if(!expanded&&box.some((v,i)=>Math.abs(v-layer.box[i])*(i%2?source.height:source.width)>1.5))return null;
      seen.add(index);elements.push({...layer,stack:index});
    }
    return new PhotoshopMovie({...source,elements},count);
  }
  /** 图层按确认进度播放，单独累计等待时长供预选和辅助光标使用。 */
  constructor(image,count){
    this.image=image;this.count=count;this.assets=image.elements;
    this.duration=Math.min(45000,Math.max(6000,image.elements.length*540));
    this.elapsed=0;this.waited=0;this.confirmed=0;this.sent=false;this.preparing=true;
  }
  /** 校验每次回传对应上一批，切换文档或异常进度时停止派发。 */
  confirm(region){
    const [record,projection]=region.split('#');
    const [done,batch]=record.split(';')[1].split(',').map(Number);
    const m=projection?.split(',').map(Number);
    if(!this.sent||done!==this.confirmed+(this.batch||0)||!Number.isInteger(batch)||batch<1||
       done+batch>this.assets.length||m?.length!==4||!m.every(Number.isFinite)||m[2]<=0||m[3]<=0)
      throw Error('PS 回放进度或视口无法核对，请停止后重新回放');
    this.confirmed=done;this.batch=batch;this.projection=m;
    this.sent=false;this.preparing=false;
  }
  /** 以图层落位时刻触发一次原生显示；若 PS 较慢，仅在下一次落位前等待。 */
  draw(painter,now,config,advance){
    if(this.preparing){
      if(!this.sent){this.sent=true;advance('prepare');}
      return;
    }
    const step=this.previous==null?0:Math.min(80,Math.max(0,now-this.previous));
    this.previous=now;
    const n=this.assets.length,next=this.confirmed+this.batch;
    const due=next===n?1:FollowRoles.seek((next-.24)/n);
    const ceiling=next===n?1:FollowRoles.seek((next+.23)/n);
    const requested=this.elapsed+step*Math.max(.5,Math.min(2,config.speed||1));
    this.elapsed=Math.min(ceiling*this.duration,requested);
    // 等待原生回执时不推进图层，也不让辅助光标跟着停顿。回执到达后保持连续。
    this.waited+=requested-this.elapsed;
    const progress=this.elapsed/this.duration;
    painter.draw({movie:this,frame:{agents:[]},config,clock:now,rebuild:progress});
    if(!this.sent&&progress>=due){this.sent=true;advance('player');}
  }
}
PhotoshopPass.Movie=PhotoshopMovie;
PhotoshopPass.Follow=PhotoshopFollow;
if(typeof module!=='undefined')module.exports=PhotoshopPass;
