/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
const tones=['#a188ff','#32d5b2','#fc6b91','#59adff','#ffc754','#be77ee'];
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
function simulated(index,ms,boxes){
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
  const q=f*(.75+.035*index)+[1.32,3.65,.67,2.47,2.9,1.72][index];
  const points=[[0,0],[1,0],[1,1],[0,1],[0,0]];
  const n=Math.floor(q%4),a=smooth(q%1);
  const u=points[n][0]*(1-a)+points[n+1][0]*a;
  const v=points[n][1]*(1-a)+points[n+1][1]*a;
  const drift=Math.sin(f*3+index)*.025;
  const focused=[1,0,1,3,0][step]===index || (step===2&&index===4);
  const px=x+w*clamp(u+drift,0,1),py=y+h*clamp(v-drift,0,1);
  return {x:px,y:py,box:focused || step===4?box:null,label:labels[step][index],pulse:q%1};
}
/** 画布在屏幕缩放变化时使用真实像素，所有交互坐标仍使用 CSS 像素。 */
class Painter {
  /** 初始化可复用的箭头路径。 */
  constructor(canvas){this.canvas=canvas;this.c=canvas.getContext('2d');this.path=new Path2D(arrow);this.hits=[];}
  /** 按容器尺寸自适应图片比例。 */
  resize(){
    const r=this.canvas.getBoundingClientRect(),scale=Math.min(devicePixelRatio||1,2);
    this.w=r.width;this.h=r.height;
    this.canvas.width=Math.round(r.width*scale);this.canvas.height=Math.round(r.height*scale);
    this.c.setTransform(scale,0,0,scale,0,0);
  }
  /** 绘制逐段出现的选区与节点。 */
  selection(box,color,clock){
    const c=this.c,[x,y,w,h]=box;c.save();c.lineWidth=1.5;
    c.fillStyle=color+'13';c.fillRect(x,y,w,h);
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
  /** 绘制一帧。真实进度只来自记录，点位过渡只负责视觉平滑。 */
  draw(view){
    const {image,ms,frame,config,demo,boxes,clock,previous,lerp,focus}=view;
    const c=this.c,W=this.w,H=this.h;c.clearRect(0,0,W,H);
    if(!frame || !W || !H)return;
    const pad=focus?15:W<540?48:56;
    const scale=image?Math.min((W-2*(focus?16:36))/image.width,(H-pad*2)/image.height):1;
    const w=image?image.width*scale:W*.70,h=image?image.height*scale:H*.65;
    const l=(W-w)/2,t=(H-h)/2;
    if(image){
      c.save();c.shadowColor='#0005';c.shadowBlur=22;c.shadowOffsetY=6;c.fillStyle='#0001';c.fillRect(l,t,w,h);c.restore();c.drawImage(image,l,t,w,h);
    }else{
      this.drawStatus(frame);
    }
    const fallback=!demo&&!frame.agents.length;
    const count=demo||fallback ? config.count : Math.min(frame.agents.length,config.count);
    const k=clamp(Math.min(W/610,H/510),.75,1.18);
    this.hits=[[0,0,128,56],[W-105,0,105,56],[0,H-38,200,38]];
    if(!image)this.hits.push([W*.26,H*.5-70*k,W*.48,165*k]);
    const list=[];
    for(let i=0;i<count;i++){
      /** 按相同时间基准计算当前点与短轨迹，支持倒放和跳转。 */
      function point(before){
        if(demo)return simulated(i,Math.max(0,ms-before),boxes);
        if(fallback){
          const angle=(clock-before)/4200+2*Math.PI*i/count;
          return {x:.5+.445*Math.cos(angle),y:.5+.445*Math.sin(angle),
            label:i===0?(frame.terminal?frame.type==='done'?'完成':'已停止':frame.steps[frame.step]):''};
        }
        const cur=frame.agents[i],prior=previous?.agents.find(a=>a.id===cur.id);
        // 第一次展示区域时，让指针从附近移入，动画终点始终使用后台给出的坐标。
        const old=prior || {x:clamp(cur.x+(cur.x>.5?-.13:.13),0,1),y:clamp(cur.y+(i%2?.1:-.1),0,1)};
        const f=smooth(clamp(lerp-before/380,0,1));
        const bend=Math.sin(f*Math.PI)*(i%2?.12:-.12);
        const dx=cur.x-old.x,dy=cur.y-old.y;
        return {...cur,x:clamp(old.x+dx*f-dy*bend,0,1),y:clamp(old.y+dy*f+dx*bend,0,1),
          pulse:lerp>=1&&Math.abs(dx)+Math.abs(dy)>.01?(lerp-1)*.36:1};
      }
      const a=point(0),color=tones[i],x=l+a.x*w,y=t+a.y*h;
      if(config.boxes&&a.box){
        const [bx,by,bw,bh]=a.box;
        this.selection([l+bx*w,t+by*h,bw*w,bh*h],color,clock);
      }
      if(config.trails){
        c.save();c.lineCap='round';c.strokeStyle=color;
        let dx=x,dy=y;
        for(let j=1;j<=12;j++){
          const b=point(j*17);c.beginPath();c.moveTo(dx,dy);dx=l+b.x*w;dy=t+b.y*h;c.lineTo(dx,dy);
          c.globalAlpha=(13-j)/17;c.lineWidth=(13-j)*.29*k;c.stroke();
        }
        c.restore();
      }
      this.hits.push([x-3,y-3,26*k,29*k]);list.push({...a,x,y,color});
    }
    for(const {x,y,pulse,color,label} of list){
      c.save();c.translate(x,y);c.scale(k,k);c.lineJoin='round';
      if(pulse<.28){
        c.save();c.globalAlpha=1-pulse/.28;c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.arc(0,0,4+pulse*60,0,7);c.stroke();c.restore();
      }
      c.strokeStyle='white';c.lineWidth=3.3;c.fillStyle=color;c.shadowColor='#15102370';c.shadowBlur=5;c.shadowOffsetY=2;c.stroke(this.path);c.shadowColor='transparent';c.fill(this.path);c.restore();
      if(config.labels&&label)this.label(x,y,label,color,k);
    }
  }
}
