/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
/** 在可见窗口内绘制长图，始终只保留当前分段和下一分段的分工表。 */
class ScrollRenderer {
  /** 底图和交互层复用普通播放器的两个画布。 */
  constructor(painter){this.p=painter;this.pages=new Map();}
  /** 离开长图时释放页缓存，防止普通预览残留底图。 */
  reset(){
    if(!this.image)return;
    this.p.paper.c.clearRect(0,0,this.p.w,this.p.h);
    this.jobs=this.image=this.texture=this.cachedTexture=this.thumb=this.key=this.nav=null;this.pages.clear();
  }
  /** 以可见屏而非整幅长图分配像素。图片导航缩略图只需要一个小画布。 */
  setup(image,spec,count,pad){
    const p=this.p,d=p.ratio;
    const gutter=p.overlay?0:p.w>540?84:24,ratio=image.height/image.width*spec.visible;
    const w=p.overlay==='pointers'?p.w:Math.max(1,Math.min(p.w-gutter*2,(p.h-2*pad)/ratio));
    const h=p.overlay==='pointers'?p.h:w*ratio,x=(p.w-w)/2,y=(p.h-h)/2;
    if(this.image!==image||w!==this.w||h!==this.h||x!==this.x||y!==this.y||d!==this.d||count!==this.count){
      this.reset();Object.assign(this,{image,spec,count,x,y,w,h,d});
      this.texture=document.createElement('canvas');
      this.texture.width=Math.max(1,Math.round(w*d));this.texture.height=Math.max(1,Math.round(h*d));
      this.thumb=document.createElement('canvas');this.thumb.width=96;this.thumb.height=Math.min(1024,Math.round(96*image.height/image.width));
      this.thumb.getContext('2d').drawImage(image,0,0,this.thumb.width,this.thumb.height);
    }
    // 先把小地图和页码计入避让区域，指针放大时标签也不会压住导航。
    if(spec.count>1&&!p.overlay){
      const nh=Math.min(h*.7,312),nw=Math.min(48,nh*image.width/image.height);
      const gap=(p.w-w)/2,wide=gap>78;
      const nx=x+w+(wide?(gap-nw)*.5:7),ny=(p.h-nh)*.5;
      this.nav={x:nx,y:ny,w:wide?nw:4,h:nh,wide};
      p.hits.push([nx-6,ny-6,this.nav.w+12,nh+(wide?39:12)]);
    }
  }
  /** 汇总缩略图的颜色与透明度边缘，供选区和重建共同使用。 */
  energy(ctx){
    const data=ctx.getImageData(0,0,96,96).data,energy=new Float32Array(96*96);
    for(let i=97;i<energy.length;i++)for(let k=i*4;k<i*4+4;k++){
      energy[i]+=Math.abs(data[k]-data[k-4])+Math.abs(data[k]-data[k-384]);
    }
    return energy;
  }
  /** 只对本屏的新增内容做纹理切分，分配顺序整体从上到下。 */
  page(index){
    if(this.pages.has(index))return this.pages.get(index);
    const b=ScrollStory.band(this.spec,index),image=this.image;
    const sample=document.createElement('canvas');sample.width=sample.height=96;
    const ctx=sample.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,b.start*image.height,image.width,b.height*image.height,0,0,96,96);
    const energy=this.energy(ctx);
    const parts=Swarm.divide(clamp(image.width/(b.height*image.height),.125,8),energy,20);
    parts.sort((a,b)=>a.box[1]+a.order*.38-b.box[1]-b.order*.38);
    const plan=Swarm.schedule(parts,this.count);
    const page={...b,plan,y:this.y+b.inset*this.h,h:(1-b.inset)*this.h};
    for(const job of plan.jobs){
      const [x,y,w,h]=job.box;
      job.rect=[this.x+x*this.w,page.y+y*page.h,w*this.w,h*page.h];
    }
    this.pages.set(index,page);
    for(const key of this.pages.keys())if(Math.abs(index-key)>1)this.pages.delete(key);
    return page;
  }
  /** 从原图直接取当前一屏。相同画面反复绘制时复用缓存，避免创建超长纹理。 */
  crop(top){
    if(this.cachedTop===top&&this.cachedTexture===this.texture)return;
    const tex=this.texture,c=tex.getContext('2d'),im=this.image;
    c.clearRect(0,0,tex.width,tex.height);
    c.drawImage(im,0,top*im.height,im.width,this.spec.visible*im.height,0,0,tex.width,tex.height);
    this.cachedTop=top;this.cachedTexture=tex;
  }
  /** 叠加淡色定位底图，让向下移动时可以预见下一屏内容。 */
  base(top,complete,light){
    const {x,y,w,h}=this,c=this.p.paper.c;
    if(this.key==='layers')this.thumb.getContext('2d').drawImage(this.image,0,0,this.thumb.width,this.thumb.height);
    const key=top+'/'+complete+'/'+light;
    if(key===this.key)return;
    this.key=key;this.crop(top);
    c.clearRect(0,0,this.p.w,this.p.h);
    if(complete>=1){c.drawImage(this.texture,x,y,w,h);return;}
    c.save();
    if(!this.p.overlay){
      c.fillStyle=light?'#f6f6fa':'#1b1d24';c.fillRect(x,y,w,h);
      c.globalAlpha=light?.18:.21;c.drawImage(this.texture,x,y,w,h);c.globalAlpha=1;
    }
    if(complete>0){
      c.beginPath();c.rect(x,y,w,h*complete);c.clip();
      c.clearRect(x,y,w,h);c.drawImage(this.texture,x,y,w,h);
    }
    c.restore();
  }
  /** 批量裁剪已完成和正在拖动的图块，只合成一次可见纹理。 */
  reveal(page,t,top){
    const c=this.p.c,d=this.d;
    const shift=(page.top-top)*this.h/this.spec.visible;
    c.save();c.beginPath();c.rect(this.x,this.y,this.w,this.h);c.clip();c.beginPath();
    for(const job of page.plan.jobs){
      if(t<=job.at)continue;
      const f=Swarm.ease((t-job.at)/job.span);
      const [x,baseY,w,h]=job.rect,y=baseY+shift;
      const left=x+(job.flip?w*(1-f):0),right=left+w*f,bottom=y+h*(job.kind==='line'?1:f);
      c.rect(Math.round(left*d)/d,Math.round(y*d)/d,(Math.round(right*d)-Math.round(left*d))/d,(Math.round(bottom*d)-Math.round(y*d))/d);
    }
    c.clip();c.drawImage(this.texture,this.x,this.y,this.w,this.h);c.restore();
  }
  /** 选框与图像使用相同的纵向偏移，正在拖动的指针一直锁在框角。 */
  project(page,t,top,i){
    const point=Swarm.point(page.plan,i,t),shift=(page.top-top)*this.h/this.spec.visible;
    let rect;
    if(point.job){
      const [l,y,w,h]=point.job.rect;
      rect=[l,y+shift,w,h];
    }
    return {...point,x:this.x+this.w*point.x,y:page.y+page.h*point.y+shift,rect,band:page.height};
  }
  /** 先遣指针提前框选下一屏的内容，收尾指针随后跟进。 */
  point(page,next,f,i){
    const a=this.project(page,f.t,f.top,i);
    if(!next||!f.travel)return a;
    const b=this.project(next,f.nextTime,f.top,i);
    const last=page.plan.lanes[i].at(-1);
    const delay=last?clamp((last.at+last.span-.65)*3,0,.65):.13+.4*((i*.618)%1);
    const turn=clamp((f.travel-delay)/.32,0,1);
    if(turn<=0)return a;
    if(turn>=1)return b;
    const flight=Swarm.flight([a.x,a.y],[b.x,b.y],turn,i);
    flight.y=clamp(flight.y,this.y,this.y+this.h);
    return flight;
  }
  /** 在工作和滚动时保持指针连续，前一采样点也由时间轴直接求出。 */
  agents(page,next,f,config,k){
    if(f.last&&f.t>=.97)return;
    const p=this.p,c=p.c,list=[],size=p.pointerScale(config,k)*clamp(1.08-Math.sqrt(this.count)*.059,.55,.98);
    let guides=0,labels=0;
    const earlier=ScrollStory.frame(this.spec,(f.index+Math.max(0,f.part-.014))/this.spec.count);
    c.save();if(f.last)c.globalAlpha=1-Swarm.ease((f.t-.89)/.08);
    for(let i=0;i<this.count;i++){
      const a=this.point(page,next,f,i),color=tones[i];
      if(config.trails){
        const b=this.point(page,next,earlier,i);
        p.trail(a.x,a.y,b.x,b.y,color,size);
      }
      if(a.y<this.y-18||a.y>this.y+this.h)continue;
      if(a.job&&config.boxes&&guides<4){
        c.save();c.beginPath();c.rect(this.x-4,this.y-4,this.w+8,this.h+8);c.clip();
        p.guides(a,color,a.rect,guides++===0);c.restore();
      }
      p.hits.push([a.x-2,a.y-2,22*size,25*size]);list.push({...a,id:i});
    }
    for(let i=list.length-1;i>=0;i--){
      const a=list[i];p.cursor(a.x,a.y,tones[a.id],size*(a.job||!a.id?1.14:1));
    }
    if(config.labels){
      for(const a of list){
        const i=a.id;
        if(f.travel>0&&i===0&&!a.job)p.label(a.x,a.y,'Agent 01  ↓  向下滚动',tones[i],Math.min(1,k));
        if(!a.job||++labels>(p.w<540?2:3))continue;
        const [, ,w,h]=a.job.box;
        const label=labels===1?'Agent '+String(i+1).padStart(2,'0')+(a.job.kind==='line'?' · 排版':' · 框选'):
          Math.round(w*this.image.width*a.f)+' × '+Math.round(h*a.band*this.image.height*a.f);
        p.label(a.x,a.y,label,tones[i],Math.min(1,k));
      }
    }
    c.restore();
  }
  /** 预先规划自动选区。样例按绘图元素框选，导入图按纹理分成若干独立区域。 */
  layerJobs(){
    if(this.jobs)return this.jobs;
    const im=this.image;
    let areas;
    if(im.elements)areas=im.elements;
    else if(im.parts)areas=posterElements(im);
    else{
      areas=[];
      for(let i=0;i<this.spec.count;i++){
        const b=ScrollStory.band(this.spec,i),thumb=document.createElement('canvas');
        thumb.width=thumb.height=96;
        const c=thumb.getContext('2d',{willReadFrequently:true});
        c.drawImage(im,0,b.start*im.height,im.width,b.height*im.height,0,0,96,96);
        const parts=Swarm.divide(clamp(im.width/(im.height*b.height),.125,8),this.energy(c),this.spec.count===1?12:8);
        parts.sort((a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0]);
        for(const {box:[x,y,w,h],kind} of parts){
          const label=(kind==='line'?'横向选区 ':'图像选区 ')+String(areas.length+1).padStart(2,'0');
          areas.push([label,x,b.start+y*b.height,w,h*b.height]);
        }
      }
    }
    this.jobs=LayerPass.schedule(areas,this.spec);
    return this.jobs;
  }
  /** 让负责选区的光标抓住右下角，其他光标在画面内错峰校准与接力。 */
  layerPoint(i,q,top,jobs){
    const angle=i*2.39996;
    const drift=.14+.27*((i*.723)%1);
    const x=this.x+this.w*(.5+drift*Math.cos(angle+q*4.1)+.066*Math.sin(q*17+i));
    const y=this.y+this.h*(.55+drift*Math.sin(angle+q*4.7)+.053*Math.cos(q*16+i));
    let best=null,distance=Infinity;
    // 按序号错开主指针，余下指针在选区边缘校准。
    const team=Math.min(this.count,jobs.length,8);
    const role=Math.floor(i/team);
    for(let j=i%team;j<jobs.length;j+=team){
      const job=jobs[j],gap=Math.max(job.start-q,q-job.end,0);
      if(gap<distance){best=job;distance=gap;}
    }
    if(!best||distance>.17)return {x,y};
    const rect=LayerPass.rect(best,this,top),[l,t,w,h]=rect;
    const f=LayerPass.reveal(best,q);
    const blend=1-Swarm.ease(distance/.17);
    const u=role===0?f:role===1?f:role===2?0:role===3?1-f:.5+.5*Math.cos(angle+q*9);
    const v=role===0?f:role===1?0:role===2?f:role===3?1:.5+.5*Math.sin(angle+q*9);
    const weight=role===0?blend:blend*(.55+.17*(i%3));
    const bx=clamp(l+w*u,this.x,this.x+this.w),by=clamp(t+h*v,this.y,this.y+this.h);
    return {x:x+(bx-x)*weight,y:y+(by-y)*weight,
      pick:role===0&&distance===0?best:null,rect,f};
  }
  /** 从空白画布逐层合成。选中框的右下角就是可见像素的边界，未开始的素材完全不绘制。 */
  compose(c,view,top,jobs,q,hidden,light){
    const {x,y,w,h}=view;
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
    if(!this.p.overlay){c.fillStyle=light?'#fff':'#24252c';c.fillRect(x,y,w,h);}
    const d=view.d||1;
    for(const job of jobs){
      if(q<=job.start)break;
      if(hidden.has(job.id))continue;
      const [l,t,bw,bh]=LayerPass.rect(job,view,top);
      if(t>=y+h||t+bh<=y)continue;
      const f=LayerPass.reveal(job,q);
      c.save();
      if(f<1){
        c.beginPath();c.rect(l,t,bw*f,bh*f);c.clip();
      }
      if(job.sprite)c.drawImage(job.sprite,l,t,bw,bh);
      else{
        // 普通导入图片没有原始分层，按独立纹理分区裁切，确保最终覆盖整张原图。
        const [a,b,r,s]=job.box,im=this.image;
        const x0=Math.round(l*d)/d,y0=Math.round(t*d)/d;
        const x1=Math.round((l+bw)*d)/d,y1=Math.round((t+bh)*d)/d;
        if(x1>x0&&y1>y0)c.drawImage(im,a*im.width,b*im.height,r*im.width,s*im.height,x0,y0,x1-x0,y1-y0);
      }
      c.restore();
    }
    c.restore();
  }
  /** 画面向下滚动时，上一屏的操作继续收尾，新一组同时在下方建选区。 */
  layers(progress,config,k,light,overview){
    const spec=this.spec,f=ScrollStory.frame(spec,progress),q=progress*spec.count;
    const jobs=this.layerJobs(),{done}=LayerPass.state(jobs,q),panel=this.p.panel;
    panel.update(this.image,jobs,done,spec.count);
    const p=this.p,c=p.c,top=f.top;
    if(this.key!=='layers'){
      p.paper.c.clearRect(0,0,p.w,p.h);this.key='layers';
    }
    if(overview){
      this.compose(c,overview,0,jobs,q,panel.hidden,light);return;
    }
    if(p.overlay!=='pointers')this.compose(c,this,top,jobs,q,panel.hidden,light);
    if(spec.count>1&&!p.overlay){
      const thumb=this.thumb,ctx=thumb.getContext('2d');
      this.compose(ctx,{x:0,y:0,w:thumb.width,h:thumb.height,spec:{visible:1}},0,jobs,q,panel.hidden,light);
    }
    c.save();c.beginPath();c.rect(this.x,this.y,this.w,this.h);c.clip();
    const selected=panel.selected;
    if(selected&&config.boxes)p.selection(LayerPass.rect(selected,this,top),tones[selected.id%Math.min(this.count,8)],0);
    if(done&&!selected&&config.boxes){
      const recent=jobs[done-1],age=q-recent.end;
      if(age<.11){
        c.save();c.globalAlpha=1-age/.11;
        p.selection(LayerPass.rect(recent,this,top),tones[recent.id%Math.min(this.count,8)],q*3300);c.restore();
      }
    }
    c.restore();
    const size=p.pointerScale(config,k)*clamp(1.07-Math.sqrt(this.count)*.054,.57,1);
    const list=[];
    c.save();c.globalAlpha=1-Swarm.ease((q-spec.count+.13)/.105);
    for(let i=0;i<this.count;i++){
      const a=this.layerPoint(i,q,top,jobs);
      if(config.trails){
        const old=this.layerPoint(i,q-.017,ScrollStory.frame(spec,(q-.017)/spec.count).top,jobs);
        p.trail(a.x,a.y,old.x,old.y,tones[i],size);
      }
      if(config.boxes&&a.pick){
        const [x,y,w,h]=a.rect;
        c.save();c.beginPath();c.rect(this.x-4,this.y-4,this.w+8,this.h+8);c.clip();
        p.selection([x,y,w*a.f,h*a.f],tones[i],progress*spec.duration);c.restore();
      }
      p.hits.push([a.x-2,a.y-2,22*size,25*size]);list.push(a);
    }
    for(let i=list.length-1;i>=0;i--){
      const a=list[i];
      p.cursor(a.x,a.y,tones[i],size*(a.pick?1.22:.9));
    }
    if(config.labels)for(let i=0;i<list.length;i++){
      const a=list[i];
      if(a.pick){
        const name='Agent '+String(i+1).padStart(2,'0');
        p.label(a.x,a.y,p.overlay==='pointers'?name:name+' · '+a.pick.label,tones[i],Math.min(.94,k));
      }
    }
    c.restore();
    if(spec.count>1)this.navigator(top,Math.round(top/spec.step));
  }
  /** 右侧小地图标出当前视窗，点击可跳转显示该屏的时间点。 */
  navigator(top,index){
    if(this.p.overlay)return;
    const p=this.p,c=p.c;
    const {x,y,w,h,wide}=this.nav;
    c.save();
    if(wide){
      c.fillStyle='#11121bec';c.beginPath();c.roundRect(x-6,y-6,w+12,h+39,8);c.fill();
      c.globalAlpha=.46;c.drawImage(this.thumb,x,y,w,h);c.globalAlpha=1;
      c.save();c.beginPath();c.rect(x,y+top*h,w,this.spec.visible*h);c.clip();c.drawImage(this.thumb,x,y,w,h);c.restore();
      c.strokeStyle='#d1c3ff';c.lineWidth=2;c.strokeRect(x-1,y+top*h,w+2,this.spec.visible*h);
      c.font='600 11px ui-monospace, Menlo, monospace';c.textAlign='center';c.fillStyle='#f8f5ff';
      c.fillText((index+1)+' / '+this.spec.count,x+w/2,y+h+21,Math.max(30,w));
    }else{
      c.fillStyle='#525360';c.fillRect(x,y,4,h);c.fillStyle='#bdabff';c.fillRect(x,y+top*h,4,h*this.spec.visible);
    }
    c.restore();
  }
  /** 分屏重建只在过渡期间移动画面，静止区间的底图无需重绘。 */
  draw(progress,config,k,light){
    const f=ScrollStory.frame(this.spec,progress),page=this.page(f.index);
    const next=f.travel>0?this.page(f.index+1):null;
    const complete=clamp(((f.t>=.865?page.end:page.start)-f.top)/this.spec.visible,0,1);
    if(this.p.overlay!=='pointers'){
      this.base(f.top,complete,light);
      if(f.t<.865)this.reveal(page,f.t,f.top);
      if(next)this.reveal(next,f.nextTime,f.top);
    }
    this.agents(page,next,f,config,k);
    this.navigator(f.top,Math.round(f.top/this.spec.step));
  }
}
