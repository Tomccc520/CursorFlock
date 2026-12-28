/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
const palette=['#a188ff','#32d5b2','#fc6b91','#59adff','#ffc754','#be77ee','#ff854e','#72df72','#f768c2','#60ddeb','#fb6158','#b6d840'];
const tones=Array.from({length:Swarm.limit},(_,i)=>palette[i%palette.length]);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=x=>x*x*(3-2*x);
const arrow='M0 0L8 23L11.7 13.7L21.5 10Z';
/** 从低分辨率亮度梯度估计各区域的视觉重心。这里只为演示取点，不进行语义推断。 */
function regions(image, sample=false){
  if(sample)return [[.31,.242,.414,.576],[.05,.085,.899,.19],[.065,.553,.347,.316],[.66,.31,.293,.382],[.045,.9,.32,.066],[.683,.67,.206,.196]];
  const a=document.createElement('canvas');a.width=a.height=96;
  const c=a.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0,96,96);
  const data=c.getImageData(0,0,96,96).data;
  /** 估算边缘对比度，兼顾透明轮廓。 */
  function grad(i,j){return Math.abs(data[i]-data[j])+Math.abs(data[i+1]-data[j+1])+Math.abs(data[i+2]-data[j+2])+Math.abs(data[i+3]-data[j+3]);}
  return [[.5,.49,.5,.57],[.48,.175,.74,.18],[.22,.67,.29,.31],[.8,.44,.25,.32],[.55,.873,.59,.14],[.78,.79,.26,.22]].map(([cx,cy,w,h])=>{
    let sx=0,sy=0,total=0;
    for(let y=1;y<95;y++)for(let x=1;x<95;x++){
      const i=(y*96+x)*4,dx=(x/96-cx)/w,dy=(y/96-cy)/h;
      const k=(1+grad(i,i-4)+grad(i,i-384))*Math.exp(-6*(dx*dx+dy*dy));
      sx+=x*k;sy+=y*k;total+=k;
    }
    return [clamp(sx/total/96-w/2,.01,.99-w),clamp(sy/total/96-h/2,.01,.99-h),w,h];
  });
}
/** 根据阶段生成各自独立、可随时间轴精确定位的操作路径。 */
function simulated(id,ms,boxes){
  const index=id%6,offset=Math.floor(id/6);
  const labels=[
    ['分析主体','寻找标题','检查细节','扫描背景','定位文案','识别装饰'],
    ['勾勒主体','校对标题','提取前景','检查边缘','框选文字','定位图形'],
    ['核对边界','提取标题','检查纹理','处理装饰','提取文案','对齐图标'],
    ['保留主体','分离底色','提取阴影','填补背景','检查留白','细化边缘'],
    ['主体图层','标题图层','前景图层','背景图层','文案图层','装饰图层']
  ];
  const step=Math.min(4,Math.floor(ms/4000));
  const box=boxes[index], [x,y,w,h]=box;
  const f=ms/1000;
  const q=offset*1.527+f*(.75+.035*index)+[1.32,3.65,.67,2.47,2.9,1.72][index];
  const points=[[0,0],[1,0],[1,1],[0,1],[0,0]];
  const n=Math.floor(q%4),a=smooth(q%1);
  const u=points[n][0]*(1-a)+points[n+1][0]*a;
  const v=points[n][1]*(1-a)+points[n+1][1]*a;
  const drift=Math.sin(f*3+index)*.025;
  const focused=[1,0,1,3,0][step]===index || (step===2&&index===4);
  const px=x+w*clamp(u+drift,0,1),py=y+h*clamp(v-drift,0,1);
  return {x:px,y:py,box:!offset&&(focused||step===4)?box:null,label:offset?null:labels[step][index],pulse:offset?1:q%1};
}
/** 画布在屏幕缩放变化时使用真实像素，所有交互坐标仍使用 CSS 像素。 */
class Painter {
  /** 初始化可复用的箭头路径。 */
  constructor(canvas){this.canvas=canvas;this.c=canvas.getContext('2d');this.path=new Path2D(arrow);this.hits=[];
    this.paper=new Rebuild(document.getElementById('paper'));this.sprites=new Map();this.column=new ScrollRenderer(this);this.panel=new LayerPanel();}
  /** 按容器尺寸自适应图片比例。 */
  resize(){
    const r=this.canvas.getBoundingClientRect(),scale=Math.min(devicePixelRatio||1,2);
    if(this.w===r.width&&this.h===r.height&&this.ratio===scale)return;
    this.w=r.width;this.h=r.height;this.ratio=scale;this.sprites.clear();
    this.canvas.width=Math.round(r.width*scale);this.canvas.height=Math.round(r.height*scale);
    this.c.setTransform(scale,0,0,scale,0,0);this.paper.resize(this.canvas,scale);this.column.reset();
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
  /** 为正在操作的区域显示基线、尺寸、十字落点与对齐参考线。 */
  guides(p,color,box,showGuide){
    const c=this.c,[x,y,w,h]=box,line=p.job.kind==='line',f=p.f;
    const u=x+w*(p.job.flip?1-f:f),v=y+h*(line?.52:f);
    c.save();c.strokeStyle=color;c.lineWidth=1.25;
    if(showGuide){
      c.globalAlpha=.63;c.setLineDash([4,4]);c.beginPath();c.moveTo(0,v);c.lineTo(this.w,v);
      c.moveTo(u,0);c.lineTo(u,this.h);c.stroke();c.setLineDash([]);c.globalAlpha=1;
    }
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
      const p=Swarm.point(plan,i,t),x=l+w*p.x,y=top+h*p.y,color=tones[i];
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
    const {image,ms,frame,config,demo,boxes,clock,previous,lerp,focus,rebuild}=view;
    const c=this.c,W=this.w,H=this.h;c.clearRect(0,0,W,H);
    if(!W||!H)return;
    if(!view.layers&&this.panel.image)this.panel.release();
    if(!frame){this.column.reset();this.paper.prepare(null);return;}
    const floating=!!this.overlay,pointers=this.overlay==='pointers';
    // 真实定位按用户框出的可见画布投影，不假设目标软件已经按播放器节奏滚动。
    const direct=pointers&&!demo&&rebuild==null;
    if(direct&&(!frame.agents.length||frame.terminal))return;
    const pad=floating?0:focus?15:W<540?48:56;
    const scale=image?Math.max(.00001,Math.min((W-2*(floating?0:focus?16:36))/image.width,(H-pad*2)/image.height)):1;
    let w=image?image.width*scale:W*.70,h=image?image.height*scale:H*.65;
    if(pointers){w=W;h=H;}
    let l=(W-w)/2,t=(H-h)/2;
    const k=clamp(Math.min(W/610,H/510),.75,1.16),active=image&&rebuild!=null;
    this.hits=[[0,0,128,56],[W-105,0,105,56],[0,H-38,200,38]];
    const light=this.canvas.parentElement.classList.contains('light');
    const layout=ScrollStory.layout(image),story=(floating||config.follow)&&!direct?layout:null;
    if(view.layers&&active){
      this.paper.prepare(null);
      const spec=layout||{count:1,visible:1,step:1,duration:20000};
      this.column.setup(image,spec,config.count,pad);
      this.column.layers(rebuild,config,k,light,layout&&!config.follow&&!floating?{x:l,y:t,w,h,d:this.ratio,spec:{visible:1}}:null);
      if(layout&&!config.follow&&!floating){
        const page=ScrollStory.frame(layout,rebuild);
        if(config.boxes)this.selection([l,t+page.top*h,w,h*layout.visible],tones[0],clock);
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
    const track=story&&!demo&&!active&&(frame.focusY!=null||frame.agents.length);
    let crop=null;
    if(story&&(active||track)){
      this.paper.prepare(null);
      const column=this.column;
      column.setup(image,story,config.count,pad);
      if(active){column.draw(rebuild,config,k,light);return;}
      // 镜头与指针使用同一缓动时钟。只跟随真实工作坐标，事件进度保持原值。
      const target=frame.focusY??frame.agents[0].y;
      const prior=previous?.previewAt===frame.previewAt?(previous?.focusY??previous?.agents[0]?.y??target):target;
      const center=prior+(target-prior)*smooth(clamp(lerp,0,1));
      const top=ScrollStory.topFor(story,center);
      if(!pointers)column.base(top,1,light);
      l=column.x;w=column.w;h=column.h/story.visible;t=column.y-top*h;
      crop={top,y:column.y,bottom:column.y+column.h};
      c.save();c.beginPath();c.rect(0,crop.y,W,column.h);c.clip();
    }else{
      this.column.reset();
      this.paper.prepare(image,l,t,w,h,config.count,active);
      if(image&&!pointers)this.paper.paint(c,rebuild,light,floating);
    }
    if(!image&&!floating){
      this.drawStatus(frame);this.hits.push([W*.26,H*.5-70*k,W*.48,165*k]);
    }
    if(active){this.rebuild(rebuild,config,k);return;}
    const fallback=!demo&&!frame.agents.length;
    const count=config.count;
    const size=this.pointerScale(config,k)*clamp(1.14-Math.sqrt(count)*.061,.56,1);
    const prior=new Map(previous?.agents.map(a=>[a.id,a]));
    const list=[];
    for(let i=0;i<count;i++){
      /** 同一条曲线采样两次，避免每个轨迹重复计算十几次。 */
      function point(before){
        if(demo)return simulated(i,Math.max(0,ms-before),boxes);
        if(fallback){
          const angle=(clock-before)/4600+2*Math.PI*i/count;
          const radius=.47+.075*Math.sin(i*8.7+(clock-before)/940);
          const y=.5+radius*Math.sin(angle);
          return {x:.5+radius*Math.cos(angle),y:crop?crop.top+story.visible*y:y,
            label:i===0?(frame.terminal?frame.type==='done'?'完成':'已停止':frame.steps[frame.step]):''};
        }
        // 额外指针只沿已报告的选区边缘协作。没有框时停留在真实锚点附近。
        const root=frame.agents[i%frame.agents.length],helper=i>=frame.agents.length;
        const cur=root,old=prior.get(cur.id)||{x:clamp(cur.x+(cur.x>.5?-.13:.13),0,1),y:clamp(cur.y+(i%2?.1:-.1),0,1)};
        const f=smooth(clamp(lerp-before/380,0,1));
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
      const a=point(0),color=tones[i],x=l+a.x*w,y=t+a.y*h;
      if(config.boxes&&a.box){
        const [bx,by,bw,bh]=a.box;
        this.selection([l+bx*w,t+by*h,bw*w,bh*h],color,clock);
      }
      if(crop&&(y<crop.y-28||y>crop.bottom))continue;
      if(config.trails){
        const b=point(85);
        this.trail(x,y,l+b.x*w,t+b.y*h,color,size);
      }
      this.hits.push([x-3,y-3,26*size,29*size]);list.push({...a,x,y,color,helper:!demo&&!fallback&&i>=frame.agents.length});
    }
    let labels=0;
    for(const {x,y,pulse,color,label,helper} of list){
      if(pulse<.28){
        c.save();c.globalAlpha=1-pulse/.28;c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.arc(x,y,4+pulse*60,0,7);c.stroke();c.restore();
      }
      this.cursor(x,y,color,helper?size*.76:size);
      if(config.labels&&label&&labels++<(W<520?3:6))this.label(x,y,label,color,k);
    }
    if(crop){c.restore();this.column.navigator(crop.top,Math.round(crop.top/story.step));}
  }
}
