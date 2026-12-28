/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
/** 在单独的底图层合成已经完成的区域。只有正在操作的图层逐帧绘制。 */
class Rebuild {
  /** 维护一张高分屏底图和最近一份分区规划。 */
  constructor(canvas){
    this.canvas=canvas;this.c=canvas.getContext('2d');this.parts=new WeakMap();
  }
  /** 跟随主画布缩放并使静态区域失效。 */
  resize(canvas,ratio){
    this.ratio=ratio;this.canvas.width=canvas.width;this.canvas.height=canvas.height;
    this.c.setTransform(ratio,0,0,ratio,0,0);this.image=null;this.base=null;this.plan=null;
  }
  /** 普通图片、长图分屏和分层选区共用同一套纹理取样与切分规则。 */
  static tiles(image,start,height,count){
    const sample=document.createElement('canvas');sample.width=sample.height=96;
    const ctx=sample.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,start*image.height,image.width,height*image.height,0,0,96,96);
    const data=ctx.getImageData(0,0,96,96).data,energy=new Float32Array(96*96);
    for(let i=97;i<energy.length;i++)for(let k=i*4;k<i*4+4;k++)
      energy[i]+=Math.abs(data[k]-data[k-4])+Math.abs(data[k]-data[k-384]);
    return Swarm.divide(clamp(image.width/(image.height*height),.125,8),energy,count);
  }
  /** 小尺寸像素分析只在首次显示该图片时运行。 */
  partition(image){
    if(image.parts)return image.parts;
    if(this.parts.has(image))return this.parts.get(image);
    const parts=Rebuild.tiles(image,0,1,48);
    this.parts.set(image,parts);return parts;
  }
  /** 对齐设备像素边缘，避免相邻裁片出现发丝状缝隙。 */
  rect(box){
    const [x,y,w,h]=box,d=this.ratio;
    const l=Math.round((this.x+x*this.w)*d)/d,t=Math.round((this.y+y*this.h)*d)/d;
    return [l,t,Math.round((this.x+(x+w)*this.w)*d)/d-l,Math.round((this.y+(y+h)*this.h)*d)/d-t];
  }
  /** 依据输入或尺寸重建贴图，避免每帧缩放原始大图。 */
  prepare(image,x,y,w,h,count,active){
    if(!image){
      if(this.image){this.c.clearRect(0,0,this.canvas.width,this.canvas.height);this.image=this.plan=this.base=null;}
      return;
    }
    if(image!==this.image||x!==this.x||y!==this.y||w!==this.w||h!==this.h){
      Object.assign(this,{image,x,y,w,h,plan:null,key:null});
      const small=this.base=document.createElement('canvas');
      small.width=Math.max(1,Math.round(w*this.ratio));small.height=Math.max(1,Math.round(h*this.ratio));
      small.getContext('2d').drawImage(image,0,0,small.width,small.height);
    }
    if(active&&this.plan?.lanes.length!==count){
      this.plan=Swarm.schedule(this.partition(image),count);this.key=null;
      for(const job of this.plan.jobs)job.rect=this.rect(job.box);
    }
  }
  /** 按分区裁切已缓存的图片，内置示例则合成独立的原始绘制图层。 */
  put(c,job,f){
    const [x,y,w,h]=job.rect,wide=w*f,high=job.kind==='line'?h:h*f;
    if(wide<=0||high<=0)return;
    c.save();c.beginPath();c.rect(job.flip?x+w-wide:x,y,wide,high);c.clip();
    if(job.image)c.drawImage(job.image,x,y,w,h);
    else c.drawImage(this.base,this.x,this.y,this.w,this.h);
    c.restore();
  }
  /** 保留已经完成的连续图层。前后拖动时间轴时按同一顺序重新合成。 */
  paint(overlay,t,light,transparent=false){
    if(!this.image)return;
    const jobs=this.plan?.jobs,done=t==null||t>=.865;
    let n=0;
    if(!done)while(n<jobs.length&&t>=jobs[n].at+jobs[n].span)n++;
    const key=done?'full':light+':'+transparent,c=this.c;
    // 只增量合成连续完成的前缀。回拖、切换背景或换图时，恢复为空白再按原顺序重画。
    if(this.key!==key||n<this.painted){
      this.key=key;this.painted=0;
      c.clearRect(0,0,this.canvas.width,this.canvas.height);
      if(done)c.drawImage(this.base,this.x,this.y,this.w,this.h);
      else if(!transparent){
        c.fillStyle=light?'#fff':'#202127';c.fillRect(this.x,this.y,this.w,this.h);
        c.strokeStyle=light?'#969ba8':'#50535f';c.lineWidth=1;c.strokeRect(this.x,this.y,this.w,this.h);
      }
    }
    if(done)return;
    for(let i=this.painted;i<n;i++)this.put(c,jobs[i],1);
    this.painted=n;
    for(let i=n;i<jobs.length;i++){
      const job=jobs[i];
      if(t<=job.at)continue;
      const f=Swarm.ease((t-job.at)/job.span);
      this.put(overlay,job,job.kind==='line'?Math.ceil(f*22)/22:f);
    }
  }
}
