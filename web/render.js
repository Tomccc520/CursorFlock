/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
const palette=Swarm.palette;
const tones=Array.from({length:Swarm.limit},(_,i)=>palette[i%palette.length]);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const arrow='M0 0L8 23L11.7 13.7L21.5 10Z';
/** 画布在屏幕缩放变化时使用真实像素，所有交互坐标仍使用 CSS 像素。 */
class Painter {
  /** 初始化可复用的箭头路径。 */
  constructor(canvas){this.canvas=canvas;this.c=canvas.getContext('2d');this.path=new Path2D(arrow);this.hits=[];
    this.paper=new Rebuild(document.getElementById('paper'));this.sprites=new Map();this.column=new ScrollRenderer(this);this.panel=new LayerPanel();}
  /** 按容器尺寸自适应图片比例。 */
  resize(standalone=false){
    const r=this.canvas.getBoundingClientRect();
    // 透明工作区只画指针，限制高分屏每帧清空与合成的像素，坐标仍是屏幕逻辑点。
    const ceiling=this.overlay==='pointers'?Math.max(1,Math.sqrt(3500000/Math.max(1,r.width*r.height))):2;
    const scale=Math.min(devicePixelRatio||1,2,ceiling);
    if(this.w===r.width&&this.h===r.height&&this.ratio===scale)return;
    this.w=r.width;this.h=r.height;this.ratio=scale;this.sprites.clear();
    this.canvas.width=Math.round(r.width*scale);this.canvas.height=Math.round(r.height*scale);
    this.c.setTransform(scale,0,0,scale,0,0);if(!standalone)this.paper.resize(this.canvas,scale);this.column.reset();
  }
  /** 仅缩放指针、轨迹与标签避让范围，箭头尖端和选框仍锚定原来的位置。 */
  pointerScale(config,k){
    return k*Swarm.pointerSize(config.pointerSize)/100;
  }
  /** 绘制逐段出现的选区与节点。 */
  selection(box,color,clock){
    const c=this.c,[x,y,w,h]=box;c.save();c.lineWidth=1.5;
    if(!this.overlay){c.fillStyle=color+'13';c.fillRect(x,y,w,h);}
    c.strokeStyle='#1820385c';c.strokeRect(x,y,w,h);
    c.strokeStyle=color;c.setLineDash([6,3]);c.lineDashOffset=-clock/55;c.strokeRect(x,y,w,h);
    c.setLineDash([]);
    for(const dx of [0,w])for(const dy of [0,h]){
      c.fillStyle='#fff';c.fillRect(x+dx-3.5,y+dy-3.5,7,7);c.strokeRect(x+dx-3.5,y+dy-3.5,7,7);
    }
    c.restore();
  }
  /** 在指针周围为标签寻找未被其他指针占用的位置。 */
  label(x,y,s,color,k){
    const c=this.c;c.save();c.font='600 '+(12.5*k)+'px -apple-system, "PingFang SC", sans-serif';
    const w=Math.min(this.w-14,c.measureText(s).width+20*k),h=26*k;
    const options=[[15,17],[-w/k-8,15],[13,-34],[-w/k-9,-34],[10,46],[-w/k-9,-62]];
    let best=Infinity,l,t;
    for(const [dx,dy] of options){
      const a=clamp(x+dx*k,6,this.w-w-6),b=clamp(y+dy*k,6,this.h-h-6);
      let score=Math.abs(a-x-dx*k)+Math.abs(b-y-dy*k);
      for (const [u,v,r,d] of this.hits)score+=Math.max(0,Math.min(a+w,u+r)-Math.max(a,u))*Math.max(0,Math.min(b+h,v+d)-Math.max(b,v));
      if(score<best){l=a;t=b;best=score;}
    }
    this.hits.push([l-3,t-3,w+6,h+6]);
    c.shadowColor='#12112140';c.shadowBlur=7;c.shadowOffsetY=2;c.beginPath();c.roundRect(l,t,w,h,7*k);
    c.fillStyle=color;c.fill();c.shadowColor='transparent';c.fillStyle='#101224';c.textAlign='center';c.textBaseline='middle';c.fillText(s,l+w/2,t+h/2+.8*k,w-6);c.restore();
  }
  /** 在没有预览图的任务中显示真实阶段。节点仅按已收到的状态变色。 */
  drawStatus(frame){
    const c=this.c, cx=this.w/2, cy=this.h/2;
    const light=this.canvas.parentElement.classList.contains('light');
    const k=clamp(Math.min(this.w/680,this.h/580),.65,1.25);
    const accent=frame.type==='error'?'#fc6b91':frame.type==='done'?'#32d5b2':'#a188ff';
    const number=frame.steps.length;
    const span=Math.min(this.w*.42,300*k);
    const size=Math.min(11*k,span/number*.62);
    c.save();c.translate(cx,cy);c.textAlign='center';
    const glow=c.createRadialGradient(0,0,0,0,0,210*k);
    glow.addColorStop(0,accent+'20');glow.addColorStop(1,accent+'00');
    c.fillStyle=glow;c.fillRect(-215*k,-215*k,430*k,430*k);
    c.font='600 '+13*k+'px ui-monospace, Menlo, monospace';
    c.fillStyle=light?'#44405e':accent;
    const step=frame.type==='done'?number:frame.step+1;
    c.fillText('STEP  '+String(step).padStart(2,'0')+'  /  '+String(number).padStart(2,'0'),0,-52*k);
    c.font='650 '+30*k+'px -apple-system, "PingFang SC", sans-serif';
    c.fillStyle=light?'#191b26':'#f7f6ff';
    c.fillText(frame.type==='done'?'任务完成':frame.type==='error'?'任务停止':frame.steps[frame.step],0,-6*k,this.w*.52);
    c.fillStyle=light?'#353842':'#c2c3d0';c.font='500 '+14*k+'px -apple-system, "PingFang SC", sans-serif';
    const text=Array.from(frame.message),limit=Math.floor(this.w*.47/(14*k));
    const lines=text.length>limit?2:1;
    for(let i=0;i<lines;i++){
      let line=text.slice(i*limit,(i+1)*limit).join('');
      if(i===1&&text.length>2*limit)line+='…';
      c.fillText(line,0,(26+21*i)*k,this.w*.5);
    }
    const gap=number>1?Math.min(46*k,span/(number-1)):0;
    c.translate(-(number-1)*gap/2,73*k);
    for(let i=0;i<number;i++){
      const on=i<step;
      if(i){
        c.strokeStyle=on?accent:light?'#a2a3ad':'#484859';c.lineWidth=2;
        c.beginPath();c.moveTo((i-1)*gap,0);c.lineTo(i*gap,0);c.stroke();
      }
      c.fillStyle=on?accent:light?'#a2a3ad':'#484859';
      c.beginPath();c.arc(i*gap,0,size*.5,0,Math.PI*2);c.fill();
      if(i===step-1){
        c.lineWidth=1.5;c.strokeStyle=accent;c.beginPath();c.arc(i*gap,0,size,0,Math.PI*2);c.stroke();
      }
    }
    c.restore();
  }
  /** 复用带描边和投影的彩色光标，移动时只拷贝小图。 */
  cursor(x,y,color,k){
    // 放大时改用双倍分辨率的缓存，避免描边发糊。
    const d=this.ratio*(k>1.08?2:1),key=color+'/'+d;
    let sprite=this.sprites.get(key);
    if(!sprite){
      sprite=document.createElement('canvas');sprite.width=sprite.height=40*d;
      const c=sprite.getContext('2d');c.scale(d,d);c.translate(7,7);c.lineJoin='round';
      c.strokeStyle='white';c.lineWidth=3.1;c.fillStyle=color;c.shadowColor='#12152886';
      c.shadowBlur=4*d;c.shadowOffsetY=2*d;c.stroke(this.path);c.shadowColor='transparent';c.fill(this.path);
      this.sprites.set(key,sprite);
    }
    this.c.drawImage(sprite,x-7*k,y-7*k,40*k,40*k);
  }
  /** 由当前落点和短时间前的落点绘制一条渐细、无历史依赖的轨迹。 */
  trail(x,y,oldX,oldY,color,k){
    const c=this.c,dx=x-oldX,dy=y-oldY,len=Math.hypot(dx,dy);
    if(len<2)return;
    const w=1.85*k/len;
    c.beginPath();c.moveTo(x-dy*w,y+dx*w);c.lineTo(oldX,oldY);c.lineTo(x+dy*w,y-dx*w);
    c.fillStyle=color+'8a';c.fill();
  }
  /** 群鼠重建和分层回放共用一组对齐虚线，交点始终落在操作手柄上。 */
  crosshair(x,y,color){
    const c=this.c;
    c.save();c.globalAlpha*=.7;c.lineWidth=1.25;c.strokeStyle=color;
    c.setLineDash([4,4]);c.beginPath();c.moveTo(0,y);c.lineTo(this.w,y);
    c.moveTo(x,0);c.lineTo(x,this.h);c.stroke();c.restore();
  }
  /** 为正在操作的区域显示基线、尺寸、十字落点与对齐参考线。 */
  guides(p,color,box,showGuide){
    const c=this.c,[x,y,w,h]=box,line=p.job.kind==='line',f=p.f;
    const u=x+w*(p.job.flip?1-f:f),v=y+h*(line?.52:f);
    c.save();c.strokeStyle=color;c.lineWidth=1.25;
    if(showGuide)this.crosshair(u,v,color);
    if(line){
      c.fillStyle=color;c.fillRect(u-1,y,2,h);
    }else{
      const a=p.job.flip?u:x,b=w*f,d=h*f;
      c.strokeRect(a,y,b,d);c.fillStyle='#fff';
      for(const xx of [a,a+b])for(const yy of [y,y+d]){c.fillRect(xx-2,yy-2,4,4);c.strokeRect(xx-2,yy-2,4,4);}
      c.beginPath();c.moveTo(u-7,v);c.lineTo(u+7,v);c.moveTo(u,v-7);c.lineTo(u,v+7);c.stroke();
    }
    c.restore();
  }
  /** 使用时间轴直接求出协作位置，预览出现后由同一批指针逐块搭建。 */
  rebuild(t,config,k){
    if(t>=.97)return;
    const {plan,x:l,y:top,w,h,image}=this.paper,c=this.c;
    const count=plan.lanes.length,scale=this.pointerScale(config,k)*clamp(1.08-Math.sqrt(count)*.059,.55,.98);
    const list=[];let boxes=0;
    c.save();c.globalAlpha=1-Swarm.ease((t-.89)/.08);
    for(let i=0;i<count;i++){
      const p=Swarm.point(plan,i,t);
      // 不重新分配工作，仍显示正在拖框的指针，避免重建途中素材跳变。
      if(i>=(config.visible??count)&&!p.job)continue;
      const x=l+w*p.x,y=top+h*p.y,color=tones[i];
      if(config.trails){
        const old=Swarm.point(plan,i,Math.max(0,t-.0065));
        this.trail(x,y,l+w*old.x,top+h*old.y,color,scale);
      }
      if(config.boxes&&p.job&&boxes<5)this.guides(p,color,p.job.rect,boxes++===0);
      this.hits.push([x-2,y-2,22*scale,25*scale]);list.push({x,y,color,p});
    }
    for(const a of list)this.cursor(a.x,a.y,a.color,scale*(a.p.job?1.15:1));
    let captions=0;
    if(config.labels&&t>.065&&t<.895)for(const {x,y,color,p} of list){
      if(!p.job||++captions>(this.w<520?2:4))continue;
      const [, ,bw,bh]=p.job.box;
      const caption=p.job.kind==='line'?'逐行排版':Math.round(image.width*bw*p.f)+' × '+Math.round(image.height*bh*p.f);
      this.label(x,y,caption,color,Math.min(1,k));
    }
    c.restore();
  }
  /** 绘制一帧。AI 事件仅提供真实状态，装饰性指针不会增加任务进度。 */
  draw(view){
    // 换页发生在查找缓存之前，正播和回拖都使用页内时间。
    if(view.image?.design&&view.rebuild!=null){
      const page=DesignReplay.position(view.rebuild,view.image.pages.length);
      view={...view,image:view.image.pages[page.index],rebuild:page.local};
    }
    const {image,frame,config,clock,previous,lerp,focus,rebuild}=view;
    const c=this.c,W=this.w,H=this.h;c.clearRect(0,0,W,H);
    if(!W||!H)return;
    if(!view.layers&&this.panel.image)this.panel.release();
    if(!frame){this.column.reset();this.paper.prepare(null);return;}
    const floating=!!this.overlay,pointers=this.overlay==='pointers';
    // 真实定位按用户框出的可见画布投影，不假设目标软件已经按播放器节奏滚动。
    const direct=pointers&&rebuild==null;
    if(pointers&&view.movie){
      this.paper.prepare(null);this.column.playInPhotoshop(view.movie,rebuild,config);return;
    }
    if(direct&&((!frame.agents.length&&!view.previews?.length)||frame.terminal)){this.hits=[];this.lastCrew=null;return;}
    const pad=floating?0:focus?15:W<540?48:56;
    const scale=image?Math.max(.00001,Math.min((W-2*(floating?0:focus?16:36))/image.width,(H-pad*2)/image.height)):1;
    let w=image?image.width*scale:W*.70,h=image?image.height*scale:H*.65;
    if(pointers){w=W;h=H;}
    let l=(W-w)/2,t=(H-h)/2;
    const k=clamp(Math.min(W/610,H/510),.75,1.16),active=image&&rebuild!=null;
    this.hits=[[0,0,128,56],[W-105,0,105,56],[0,H-38,200,38]];
    const light=this.canvas.parentElement.classList.contains('light');
    if(image?.dxf&&active){
      this.column.reset();this.paper.prepare(null);
      Dxf.paint(this,image,rebuild,config,k,clock);return;
    }
    const layout=ScrollStory.layout(image),story=(floating||config.follow)&&!direct?layout:null;
    if(view.layers&&active){
      this.paper.prepare(null);
      const spec=layout||{count:1,visible:1,step:1,duration:20000};
      this.column.setup(image,spec,config.count,pad);
      this.column.layers(rebuild,config,k,light,layout&&!config.follow&&!floating?{x:l,y:t,w,h,d:this.ratio,spec:{visible:1}}:null);
      if(layout&&!config.follow&&!floating){
        const top=image.psd?LayerPass.camera(this.column.layerJobs(),rebuild*layout.count,layout):ScrollStory.frame(layout,rebuild).top;
        if(config.boxes)this.selection([l,t+top*h,w,h*layout.visible],tones[0],clock);
      }
      return;
    }
    if(layout&&!config.follow&&!floating&&active){
      this.column.reset();this.paper.prepare(image,l,t,w,h,config.count,false);
      this.paper.paint(c,null,light);
      const page=ScrollStory.frame(layout,rebuild);
      if(config.boxes)this.selection([l,t+page.top*h,w,h*layout.visible],tones[0],clock);
      return;
    }
    const track=story&&!active&&(frame.focusY!=null||frame.agents.length);
    let crop=null;
    if(story&&(active||track)){
      this.paper.prepare(null);
      const column=this.column;
      column.setup(image,story,config.count,pad);
      if(active){column.draw(rebuild,config,k,light);return;}
      // 镜头与指针使用同一缓动时钟。只跟随真实工作坐标，事件进度保持原值。
      const target=frame.focusY??frame.agents[0].y;
      const prior=previous?.previewIndex===frame.previewIndex?(previous?.focusY??previous?.agents[0]?.y??target):target;
      const center=prior+(target-prior)*Swarm.ease(lerp);
      const top=ScrollStory.topFor(story,center);
      if(!pointers)column.base(top,1,light);
      l=column.x;w=column.w;h=column.h/story.visible;t=column.y-top*h;
      crop={top,y:column.y,bottom:column.y+column.h};
      c.save();c.beginPath();c.rect(0,crop.y,W,column.h);c.clip();
    }else{
      this.column.reset();
      this.paper.prepare(direct?null:image,l,t,w,h,config.count,active);
      if(image&&!pointers)this.paper.paint(c,rebuild,light,floating);
    }
    if(!image&&!floating){
      this.drawStatus(frame);this.hits.push([W*.26,H*.5-70*k,W*.48,165*k]);
    }
    if(active){this.rebuild(rebuild,config,k);return;}
    const fallback=!frame.agents.length;
    // 真实框选按实际目标绘制，只有无框的普通鼠标特效按用户设置补齐。
    if(config.studio&&view.previews?.length){
      const [x,y,w,h]=view.projection;
      c.save();c.beginPath();c.rect(x*W,y*H,w*W,h*H);c.clip();
      Crew.placeLayers(this,view.previews);
      c.restore();
    }
    if(config.collaboration&&frame.agents.length&&!frame.terminal){
      // 真实坐标只负责绘制。将选区从图像归一化坐标转换一次，不改动上报事件。
      const actors=frame.agents.map((a,i)=>{
        const box=a.box&&[l+a.box[0]*w,t+a.box[1]*h,a.box[2]*w,a.box[3]*h];
        const area=a.target?[l+a.target[0]*w,t+a.target[1]*h,a.target[2]*w,a.target[3]*h]:box;
        const previous=a.previous?[l+a.previous[0]*w,t+a.previous[1]*h]:null;
        // 只读跟随显示当前屏幕的选区宽高，不冒充原稿的文档像素。
        const dimensions=area&&a.target?[area[2],area[3]]:null;
        // PS 分批回放只给正在操作的图层画选框，预选阶段保留角色标签。
        const active=!view.psReplay||a.working;
        return {id:a.slot??i,label:a.label,x:l+a.x*w,y:t+a.y*h,area,box:active?box:null,
          f:a.phase??1,active,working:a.working,previous,dimensions,unit:'px'};
      });
      // 大文件原生分批回放也以 PS 的文档投影作为光标活动范围。
      const workspace=view.psReplay?(view.projection?.map((v,i)=>v*(i%2?H:W))||[0,0,W,H]):null;
      Crew.paint(this,actors,view.psReplay?{...config,studio:false}:config,clock,k,1,0,workspace);
      if(crop){c.restore();this.column.navigator(crop.top,Math.round(crop.top/story.step));}
      return;
    }
    const anchored=view.drag!=null||frame.agents.some(a=>a.box);
    const count=anchored?Math.min(frame.agents.length,config.visible??config.count):config.visible??config.count;
    const size=this.pointerScale(config,k)*clamp(1.14-Math.sqrt(count)*.061,.56,1);
    // 新图使用新的坐标系，不从旧图的同名锚点飞入。
    const prior=previous?.previewIndex===frame.previewIndex&&previous?.agents;
    if(this.oldAgents!==prior){
      this.oldAgents=prior;this.byID=prior?new Map(prior.map(a=>[a.id,a])):null;
    }
    const list=[],byID=this.byID;
    for(let i=0;i<count;i++){
      /** 同一条曲线采样两次，避免每个轨迹重复计算十几次。 */
      function point(before){
        if(fallback){
          const angle=(clock-before)/4600+2*Math.PI*i/count;
          const radius=.47+.075*Math.sin(i*8.7+(clock-before)/940);
          const y=.5+radius*Math.sin(angle);
          return {x:.5+radius*Math.cos(angle),y:crop?crop.top+story.visible*y:y,
            label:i===0?(frame.terminal?frame.type==='done'?'完成':'已停止':frame.steps[frame.step]):''};
        }
        // 额外指针只沿已报告的选区边缘协作。没有框时停留在真实锚点附近。
        // PS 已按实际视图和图层大小分配各指针，直接使用落点，避免二次插值。
        if(view.drag!=null)return frame.agents[i];
        const root=frame.agents[i%frame.agents.length],helper=i>=frame.agents.length;
        const cur=root,old=byID?.get(cur.id)||{x:clamp(cur.x+(cur.x>.5?-.13:.13),0,1),y:clamp(cur.y+(i%2?.1:-.1),0,1)};
        const f=Swarm.ease(lerp-before/380);
        const bend=Math.sin(f*Math.PI)*(i%2?.12:-.12);
        const dx=cur.x-old.x,dy=cur.y-old.y;
        const px=clamp(old.x+dx*f-dy*bend,0,1),py=clamp(old.y+dy*f+dx*bend,0,1);
        if(helper){
          const a=(clock-before)/1440+i*2.39996;
          if(cur.box){
            const [bx,by,bw,bh]=cur.box,cos=Math.cos(a),sin=Math.sin(a);
            const m=.5/Math.max(Math.abs(cos),Math.abs(sin));
            return {x:bx+bw*(.5+m*cos),y:by+bh*(.5+m*sin)};
          }
          const r=.04+.12*((i*.618)%1);
          return {x:clamp(px+r*Math.cos(a),0,1),y:clamp(py+r*Math.sin(a)*(crop?story.visible:1),0,1)};
        }
        return {...cur,x:px,y:py,
          pulse:lerp>=1&&Math.abs(dx)+Math.abs(dy)>.01?(lerp-1)*.36:1};
      }
      const a=point(0),color=tones[view.drag!=null?a.tone:i],x=l+a.x*w,y=t+a.y*h;
      if(config.boxes&&a.box){
        const [bx,by,bw,bh]=a.box;
        this.selection([l+bx*w,t+by*h,bw*w,bh*h],color,clock);
      }
      if(crop&&(y<crop.y-28||y>crop.bottom))continue;
      if(config.trails){
        const b=point(85);
        this.trail(x,y,l+b.x*w,t+b.y*h,color,size);
      }
      this.hits.push([x-3,y-3,26*size,29*size]);list.push({...a,x,y,color,helper:!fallback&&i>=frame.agents.length});
    }
    let labels=0;
    for(const {x,y,pulse,color,label,helper} of list){
      if(pulse<.28){
        c.save();c.globalAlpha=1-pulse/.28;c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.arc(x,y,4+pulse*60,0,7);c.stroke();c.restore();
      }
      // 在 PS 画布边缘向内翻转箭头，尖端仍紧贴选框的实际拖动角。
      if(view.drag!=null&&(W-x<20*size||H-y<24*size)){
        c.save();c.translate(x,y);c.scale(W-x<20*size?-1:1,H-y<24*size?-1:1);
        this.cursor(0,0,color,size);c.restore();
      }else this.cursor(x,y,color,helper?size*.76:size);
      if(config.labels&&label&&labels++<(W<520?3:6))this.label(x,y,label,color,k);
    }
    if(crop){c.restore();this.column.navigator(crop.top,Math.round(crop.top/story.step));}
  }
}
