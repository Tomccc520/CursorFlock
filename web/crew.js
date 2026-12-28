/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 协作展示只消费可见的绘制信息。角色和小箭头均为视觉提示，不向宿主提交操作。 */
const Crew=(()=>{
  const motion=typeof module!=='undefined'?require('./swarm'):Swarm;
  const colors=['#1875ed','#ec591e','#009679','#8945e9','#e72e72','#197eab','#c4419c','#227545'];
  const maxLeads=colors.length,maxHelpers=40,defaultCount=48;
  /** 把进度限制到闭区间并平滑起停。 */
  function ease(x){
    const t=Math.min(1,Math.max(0,x));
    return t*t*(3-2*t);
  }
  /** 固定首尾时间留给入场与全图，反向映射供图层列表和导航定位使用。 */
  function timeline(p){return Math.max(0,Math.min(1,(p-.042)/.839));}
  /** 将图层的完成位置换回协作演示时钟。 */
  function seek(p){return .042+.839*p;}
  /** 名称仅用于选择动画，不对文件内容做文字识别。 */
  function role(label,id){
    if(/文字|标题|文案|大字|说明|页脚|标注|text|type|title/i.test(label))return '文字';
    if(/拖动|移动|drag|move/i.test(label))return '拖动';
    if(/缩放|变换|resize|scale/i.test(label))return '缩放';
    if(/布局|排版|layout/i.test(label))return '布局';
    if(/边框|对齐|参考线|横向|标尺|align/i.test(label))return '对齐';
    if(/底色|背景|配色|色板|渐变|背景色|color|background/i.test(label))return '配色';
    if(/主视觉|人物|主体|商品|产品|罐身|罐体|主图|hero/i.test(label))return '主视觉';
    if(/纹理|气泡|装饰|细节|叶片|橙片|点缀|高光|纹样/i.test(label))return '细节';
    if(/置入|图片|照片|image|photo/i.test(label))return '置入';
    return ['置入','变换','布局','对齐'][id%4];
  }
  /** 保留工作内容，用动作区分拖动、置入、缩放和吸附。 */
  function operation(name){
    switch(name){
      case '文字':return '打字';
      case '布局':case '对齐':return '对齐';
      case '细节':case '拖动':return '拖动';
      case '缩放':case '变换':return '缩放';
      case '配色':return '配色';
      default:return '置入';
    }
  }
  /** 画布内部回放使用像素区域，归一化后与 PS 悬浮层共享动画。 */
  function pixelPose(name,box,f,W,H,anchor){
    const [l,t,w,h]=box;
    const pos=pose(name,[l/W,t/H,w/W,h/H],f,W,H,anchor);
    const [x,y,b,d]=pos.box;
    return {x:pos.x*W,y:pos.y*H,box:[x*W,y*H,b*W,d*H]};
  }
  /** 从目标范围计算动画选框。拖动保持尺寸，缩放围绕中心，文字按字位推进。 */
  function pose(name,area,f,W=1,H=1,anchor=area){
    const [x,y,w,h]=area,op=operation(name);
    if(op==='打字'){
      const steps=W===1?0:Math.min(35,Math.max(5,Math.round(w*W/16)));
      const width=steps?w*Math.floor(f*steps)/steps:w*f;
      return {x:x+width,y:y+h*.84,box:[x,y,width,h]};
    }
    if(op==='拖动'||op==='对齐'){
      const t=op==='对齐'?ease(f/.88):f;
      const dx=Math.min(w*.4,78/W)*(1-t),dy=Math.min(h*.38,58/H)*(1-t);
      // PS 镜头会移动。按原稿位置选定拖入方向，不在图层经过视口中心时突然换边。
      const [l,b,r,s]=anchor;
      const left=x+(l+r*.5>.5?dx:-dx),top=y+(b+s*.5>.5?dy:-dy);
      return {x:left+w*.5,y:top+h*.5,box:[left,top,w,h]};
    }
    if(op==='缩放'){
      const factor=.28+.72*f,l=x+w*(1-factor)/2,b=y+h*(1-factor)/2;
      return {x:l+w*factor,y:b+h*factor,box:[l,b,w*factor,h*factor]};
    }
    return {x:x+w*f,y:y+h*f,box:[x,y,w*f,h*f]};
  }
  /** 仅回放时改变绘制坐标。画面、变换框和指针共用一套投影，首尾还原整幅画面。 */
  function camera(column,progress,q,jobs,done,top){
    const {p,image,spec,w,h,d}=column;
    const fit=Math.min(w,h*image.width/image.height);
    const strength=ease(progress/.135)*(1-ease((progress-.88)/.099));
    const index=Math.min(jobs.length-1,done),job=jobs[index];
    if(!job)return column;
    // 相邻素材间插值，拖动进度条和反向播放时无需维护上一帧的位置。
    const before=jobs[Math.max(0,index-1)],mix=ease((q-job.start+.09)/(job.end-job.start+.09));
    const [a,b,r,s]=before.box,[x,y,rw,rh]=job.box;
    const focusX=(a+r/2)*(1-mix)+(x+rw/2)*mix;
    const focusY=(b+s/2)*(1-mix)+(y+rh/2)*mix;
    const portion=Math.min(1,Math.max(r,rw,s/spec.visible,rh/spec.visible));
    const zoom=1.09+.33*(1-portion);
    const width=fit+(w*zoom-fit)*strength,height=width*image.height/image.width;
    const centerY=spec.count>1?top+spec.visible/2:.5;
    const deltaX=Math.max(-.12,Math.min(.12,focusX-.5));
    const deltaY=Math.max(-.09,Math.min(.09,(focusY-centerY)/spec.visible));
    const left=(p.w-width)/2-deltaX*(width-w)*strength*.8;
    const middle=.5+(centerY-.5+deltaY*spec.visible*.48)*strength;
    return {x:left,y:p.h/2-middle*height,w:width,h:height,spec:{visible:1},d};
  }
  /** 文字模拟逐字显示，素材与光标共用边界，保证尾帧完整。 */
  function reveal(job,q,name){
    const value=LayerPass.reveal(job,q);
    if(name!=='文字')return value;
    const steps=Math.min(30,Math.max(5,Math.round(job.box[2]/job.box[3]*1.6)));
    return Math.floor(value*steps)/steps;
  }
  /** 按图层编号错开预选节奏，文字沿基线移动。画布和 PS 原生分批回放共用。 */
  function preselect(name,area,id,clock){
    const [x,y,w,h]=area,t=clock*.003+id*1.7;
    const u=.08+.7*(.5+.5*Math.cos(t*.42));
    const v=name==='文字' ? .84 : .08+.64*(.5+.5*Math.sin(t*.58));
    return {x:x+w*u,y:y+h*v};
  }
  /** 计算准备、操作和收尾时的落点。每个目标只产生一根主指针。 */
  function targets(jobs,q,view,hidden,image,limit,clock){
    const list=[];
    // 长图与短海报使用相同的收尾时长，避免少量图层的主指针长时间停在松手处。
    const release=view.msPerUnit?Math.min(.12,170/view.msPerUnit):.12;
    for(const j of jobs){
      if(hidden.has(j.id)||j.end<q-release)continue;
      if(j.start>q+Math.min(.5,3*(j.end-j.start)+.12))break;
      const [x,y,w,h]=LayerPass.rect(j,view,0);
      if(x+w<0||y+h<0||x>view.right||y>view.bottom)continue;
      const name=role(j.label,j.id),f=reveal(j,q,name);
      const wait=Math.max(j.start-q,0),after=Math.max(q-j.end,0),active=!wait&&!after;
      const text=name==='文字';
      const preview=wait?preselect(name,[x,y,w,h],j.id,clock):null;
      const priorPreview=wait?preselect(name,[x,y,w,h],j.id,clock-78):null;
      let px=preview?.x??(x+w*f),py=preview?.y??(y+h*(text ? .84 : f));
      // 压缩回放也沿播放器轨迹预选。只在抓取前接向手柄，松手后停在实际落点淡出。
      if(view.film&&!active&&wait<.12){
        const grip=text?{x:x+w*f,y:y+h*.84}:pixelPose(name,[x,y,w,h],f,view.right,view.bottom,j.box);
        const mix=ease(wait/.12);
        px=grip.x+(px-grip.x)*mix;
        py=grip.y+(py-grip.y)*mix;
        if(priorPreview){
          priorPreview.x=grip.x+(priorPreview.x-grip.x)*mix;
          priorPreview.y=grip.y+(priorPreview.y-grip.y)*mix;
        }
      }
      const old=active?reveal(j,q-.012,name):f;
      const anchor=view.film?j.box:undefined;
      const poseAt=active&&name!=='文字'?pixelPose(name,[x,y,w,h],f,view.right,view.bottom,anchor):null;
      const prior=poseAt?pixelPose(name,[x,y,w,h],old,view.right,view.bottom,anchor):null;
      const alpha=after?1-ease(after/release):1-ease((wait-.18)/.30);
      if(alpha<=0)continue;
      list.push({id:j.id,label:j.label,role:name,x:poseAt?.x??px,y:poseAt?.y??py,f,alpha,active,
        priority:active?0:wait||after+.25,previous:priorPreview?[priorPreview.x,priorPreview.y]:prior?[prior.x,prior.y]:active?[x+w*old,y+h*(text ? .84 : old)]:null,
        area:[x,y,w,h],box:poseAt?poseAt.box:active?[x,y,w*f,h*(text?1:f)]:null,
        dimensions:[Math.round(j.box[2]*image.width),Math.round(j.box[3]*image.height)]});
    }
    return list.sort((a,b)=>a.priority-b.priority).slice(0,limit);
  }
  /** 把重建模式的弧线投影至当前可见画面和两侧留白，避开工作中的素材、标签和相邻指针。 */
  function replayHelpers(w,h,n,clock,block,exit,workspace,trails){
    if(n<=0||w<80||h<80)return [];
    const [x,y,width,height]=workspace;
    const left=Math.max(0,x),top=Math.max(0,y),right=Math.min(w,x+width),bottom=Math.min(h,y+height);
    if(right<=left||bottom<=top)return [];
    const cx=(left+right)/2,cy=(top+bottom)/2;
    const sx=Math.min(w-24,Math.max(w*.55,(right-left)*1.32)),sy=Math.min(h-24,Math.max(h*.55,(bottom-top)*1.1));
    const points=[];
    for(let id=0;id<n;id++){
      // 给两侧留白分配固定编号，铺满整屏的底图出现时仍有校对指针，避免临时补位闪烁。
      const flank=id%3===0?ease((.92-(right-left)/w)/.25):0;
      const center=cx+(id%2?1:-1)*w*.32*flank,span=sx+(w*.37-sx)*flank;
      const pos=motion.relay(id,clock);
      const out=exit?ease((exit-(id*13%17)/48)/.64):0;
      const px=center+(pos.x-.5)*span*(1+out*2),py=cy+(pos.y-.5)*sy*(1+out*2);
      let gap=Math.min(px,py,w-px,h-py);
      for(const [l,t,b,d] of block){
        if(gap<=14)break;
        gap=Math.min(gap,Math.max(l-px,px-l-b,t-py,py-t-d));
      }
      if(gap<=14)continue;
      for(const q of points)gap=Math.min(gap,Math.hypot(q.x-px,q.y-py)-10);
      const alpha=ease((gap-14)/18)*(1-out);
      if(alpha<=.01)continue;
      const old=trails&&!exit?motion.relay(id,clock-78):null;
      points.push({id,x:px,y:py,alpha,previous:old?[center+(old.x-.5)*span,cy+(old.y-.5)*sy]:null});
    }
    return points;
  }
  /** 固定分区内的异步短程移动。接近主指针、选区或面板时淡出，不重新随机选点。 */
  function helpers(w,h,n,clock,block,exit=0,capacity=n){
    if(!n||w<80||h<80)return [];
    const cols=Math.max(1,Math.min(Math.round(Math.sqrt(capacity*w/h)),Math.floor(w/42)));
    const rows=Math.min(Math.ceil(capacity/cols),Math.floor(h/39));
    const pitchX=w/cols,pitchY=h/rows,points=[];
    const cells=Math.min(n,rows*cols);
    // 降档只减少可见编号。候补编号从固定容量之后开始，避免撞上现有光标。
    const slots=Math.min(capacity,rows*cols);
    // 主画面占据中间分区时，优先用两侧空白补位。保留原有路径，避免全体瞬移。
    const extras=block.length&&n>=20&&pitchX>=95&&pitchY>=95?rows*2:0;
    let visible=0;
    for(let i=0;i<cells+extras;i++){
      const extra=i>=cells;
      if(extra&&(visible>=22||points.length>=n))break;
      // 53 与 1 到 40 互质，降档时分散保留各区的原编号，避免只剩顶部几排。
      const id=extra?slots+i-cells:cells===slots?i:(i*53)%slots;
      // 两轴共享单调相位，错开转向时间。半径缓变，避免两轴同时到达折返点。
      const seed=id*2.39996323,seconds=clock*.001;
      const rate=(1.85+.38*Math.sin(seed*4))*Math.min(1.6,Math.max(.65,226/Math.min(pitchX,pitchY)));
      const phase=seed+(id%2?-1:1)*(seconds*rate+.21*Math.sin(seconds*1.9+seed));
      const col=extra?((i-cells)%2?cols-1:0):id%cols;
      const row=extra?Math.floor((i-cells)/2):Math.floor(id/cols);
      const radius=extra ? .162 : .318+.052*Math.sin(seconds*1.38+seed);
      const dx=radius*Math.sin(phase),dy=radius*Math.cos(phase);
      const out=exit?ease((exit-(id*13%17)/48)/.64):0;
      const x=(col+.5+dx)*pitchX+(col<cols/2?-1:1)*out*w*.6;
      const y=(row+.5+dy)*pitchY+(row<rows/2?-1:1)*out*h*.44;
      let clearance=100;
      for(const [l,b,r,s] of block){
        const dist=Math.max(l-x,x-l-r,b-y,y-b-s);
        if(dist<clearance)clearance=dist;
        if(clearance<=14)break;
      }
      if(extra)for(const q of points)clearance=Math.min(clearance,Math.hypot(q.x-x,q.y-y)-9);
      const alpha=ease((clearance-14)/15)*(1-out)*(extra?ease(22-visible):1);
      visible+=alpha;
      if(alpha>.01)points.push({id,x,y,alpha});
    }
    return points;
  }
  /** 记录最后一次实际绘制的指针，用于结束时分批退出。 */
  function departing(point,progress,w,h){
    const t=ease((progress-(point.id*13%17)/48)/.64);
    const edge=point.x<w/2?-36:w+36;
    return {x:point.x+(edge-point.x)*t,y:point.y+(point.y-h/2)*.58*t-32*Math.sin(t*Math.PI),
      alpha:point.alpha*(1-ease((t-.6)/.4))};
  }
  /** 退出只清空透明层，不再绘制选框，不请求下一次原生操作。 */
  function leave(p,progress){
    const c=p.c;
    c.clearRect(0,0,p.w,p.h);
    p.hits=[];
    if(progress>=1||!p.lastCrew?.length){p.lastCrew=null;return false;}
    for(const a of p.lastCrew){
      const pos=departing(a,progress,p.w,p.h);
      if(pos.alpha<=.01)continue;
      c.save();c.globalAlpha*=pos.alpha;
      c.translate(pos.x,pos.y);c.scale(a.flipX,a.flipY);
      p.cursor(0,0,a.color,a.size);c.restore();
    }
    return true;
  }
  /** 轻量标牌自动翻边，按遮挡面积选择位置。空间不足时优先保留主鼠标。 */
  function badge(p,a,color,k){
    const c=p.c,text='AI '+String(a.slot+1).padStart(2,'0')+'   '+(a.role==='主视觉'?'置入主图':a.role==='细节'?'拖动细节':operation(a.role));
    c.save();c.font='600 '+Math.round(12*k)+'px -apple-system,"PingFang SC",sans-serif';
    const w=Math.ceil(c.measureText(text).width)+18*k,h=23*k;
    let chosen;
    for(const [u,v] of [[14,17],[-w-9,16],[14,-h-9],[-w-9,-h-8],[12,39],[-w-10,40]]){
      const x=a.x+u,y=a.y+v;
      if(x<4||y<4||x+w>p.w-4||y+h>p.h-4)continue;
      const overlap=p.hits.some(([l,t,r,b])=>l<x+w+2&&l+r>x-2&&t<y+h+2&&t+b>y-2);
      if(!overlap){chosen=[x,y];break;}
    }
    if(chosen){
      const [x,y]=chosen;
      p.hits.push([x,y,w,h]);
      c.shadowColor='#060b273d';c.shadowBlur=6;c.shadowOffsetY=2;c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,4*k);c.fill();
      c.shadowColor='transparent';c.textAlign='center';c.textBaseline='middle';c.fillStyle='white';c.fillText(text,x+w/2,y+h/2+.5);
    }
    c.restore();
  }
  /** 画出变换控制点、对齐参考线、文字插入符和短暂的落点反馈。 */
  function action(p,a,color,config,replay){
    const c=p.c,[x,y,w,h]=a.box,f=a.f;
    c.save();
    if(config.boxes&&w>1&&h>1){
      c.lineWidth=1;c.strokeStyle=color;
      const op=operation(a.role);
      if(op==='打字'){
        c.beginPath();c.moveTo(x,a.y);c.lineTo(a.x,a.y);c.moveTo(a.x,y);c.lineTo(a.x,y+h);c.stroke();
      }else{
        if((op==='拖动'||op==='对齐')&&a.area&&f<.98){
          const [l,t,r,b]=a.area;
          c.save();c.globalAlpha*=.55;c.setLineDash([4,4]);c.strokeRect(l,t,r,b);
          c.beginPath();c.moveTo(a.x,a.y);c.lineTo(l+r/2,t+b/2);c.stroke();c.restore();
        }
        c.strokeRect(x,y,w,h);
        if(a.role==='置入'||a.role==='主视觉'||a.role==='变换'){
          c.globalAlpha*=.46;c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y+h);c.moveTo(x+w,y);c.lineTo(x,y+h);c.stroke();c.globalAlpha/=.46;
        }
        if(w>16&&h>16)for(const [u,v] of [[0,0],[1,0],[0,1],[1,1],[.5,0],[1,.5],[0,.5],[.5,1]]){
          c.fillStyle='white';c.fillRect(x+w*u-2,y+h*v-2,4,4);c.strokeRect(x+w*u-2,y+h*v-2,4,4);
        }
        if(op!=='拖动'&&op!=='对齐'&&a.dimensions&&w>115&&h>70&&f>.2&&f<.96&&a.active){
          const [dw,dh]=a.dimensions,tx=a.x-86,ty=a.y-42,unit=a.unit||"px";
          c.fillStyle='#111522db';c.beginPath();c.roundRect(tx,ty,79,35,4);c.fill();
          c.font='11px ui-monospace,monospace';c.textAlign='left';c.textBaseline='middle';c.fillStyle='#fff';
          c.fillText('W '+Math.round(dw*w/(a.area?.[2]||w))+' '+unit,tx+7,ty+10);c.fillText('H '+Math.round(dh*h/(a.area?.[3]||h))+' '+unit,tx+7,ty+24);
        }
      }
      if(!replay&&f>.25&&f<1&&op==='对齐'){
        c.strokeStyle='#e349dcab';c.beginPath();c.moveTo(a.x,0);c.lineTo(a.x,p.h);c.moveTo(0,a.y);c.lineTo(p.w,a.y);c.stroke();
      }
    }
    if(f<.26||f>.89){
      const t=f<.26?f/.26:(f-.89)/.11;
      c.globalAlpha*=1-t;c.fillStyle=color+'55';c.beginPath();c.arc(a.x,a.y,4+16*t,0,2*Math.PI);c.fill();
    }
    c.restore();
  }
  /** 用 PS 本帧的完整画布投影绘制已核对的原始图层，原生确认后自然交接。 */
  function placeLayers(p,items){
    const c=p.c;
    for(const {item,full,phase:f,role:name,cutout} of items){
      if(f<=0)continue;
      const [x,y,w,h]=full,[l,t,r,b]=[x*p.w,y*p.h,w*p.w,h*p.h];
      const op=operation(name);
      c.save();
      c.globalAlpha*=item.alpha*ease(f/.82);
      if(cutout){
        // 擦去前景已经占用的像素，后加入的底层不会在过渡帧盖住商品。
        c.globalCompositeOperation='destination-out';
        c.drawImage(item.sprite,l,t,r,b);
      }else if(op==='打字'||op==='配色'){
        const steps=Math.max(6,Math.min(36,Math.round(r/18)));
        const extent=op==='打字'?Math.floor(steps*f)/steps:1;
        c.beginPath();c.rect(l,t,r*extent,b);c.clip();
        c.drawImage(item.sprite,l,t,r,b);
      }else{
        const rect=pixelPose(name,[l,t,r,b],f,p.w,p.h).box;
        c.drawImage(item.sprite,...rect);
      }
      c.restore();
    }
  }
  /** 非等距散点走过不同弧线。工作区边缘和选框附近渐隐，不在画布两旁排成列。 */
  function studioHelpers(w,h,n,clock,block){
    if(n<=0||w<95||h<95)return [];
    const points=[],s=clock*.001;
    const extent=Math.min(1,w/1300,h/780);
    let weight=0;
    for(let i=0;i<n+Math.ceil(n*.58)&&points.length<n;i++){
      if(i>=n&&weight>=Math.min(n,25))break;
      const seed=i*2.39996323;
      const u=(i*.754877666+.26)%1,v=(i*.56984029+.17)%1;
      const phase=seed+s*(1.24+.44*Math.sin(seed))+.29*Math.sin(s*2+seed);
      const span=(78+51*Math.cos(seed*3))*extent;
      const x=w*(.05+u*.9)+span*Math.sin(phase)+extent*65*Math.cos(phase*.69+seed);
      const y=h*(.04+v*.92)+extent*89*Math.cos(phase*1.17+seed)+span*.55*Math.sin(s+seed);
      let gap=Math.min(x,y,w-x,h-y);
      for(const [l,t,r,b] of block){
        if(gap<=12)break;
        gap=Math.min(gap,Math.max(l-x,x-l-r,t-y,y-t-b));
      }
      if(gap<=12)continue;
      for(const q of points)gap=Math.min(gap,Math.hypot(x-q.x,y-q.y)-12);
      const alpha=ease((gap-12)/30)*(i>=n?ease(25-weight):1);
      if(alpha<.04)continue;
      weight+=alpha;
      points.push({id:i,x,y,alpha,scale:.57+.085*Math.sin(seed*1.8),pulse:(s*.37+i*.61803)%1});
    }
    return points;
  }
  /** 放大高分屏下的协作标牌，优先沿用上帧的停靠方向，避让其他光标。 */
  function studioBadge(p,a,color,k){
    const c=p.c,active=a.working;
    const label=a.role==='变换'?'缩放':a.role;
    const text='AI '+String(a.slot+1).padStart(2,'0')+'  '+label;
    const scale=k*(active?1:.89);
    c.save();c.font='600 '+Math.round(13*scale)+'px -apple-system,"PingFang SC",sans-serif';
    const w=Math.ceil(c.measureText(text).width+18*scale),h=25*scale;
    const offsets=[[13,17],[-w/scale-10,17],[14,-33],[-w/scale-10,-33],[20,40],[-w/scale-14,40]];
    const last=p.docks?.[a.slot];
    const options=last==null?[0,1,2,3,4,5]:[last,0,1,2,3,4,5];
    for(const i of options){
      const x=Math.round(a.x+offsets[i][0]*scale),y=Math.round(a.y+offsets[i][1]*scale);
      if(x<4||y<4||x+w>p.w-4||y+h>p.h-4)continue;
      if(p.hits.some(([l,t,r,b])=>l<x+w+4&&l+r>x-4&&t<y+h+4&&t+b>y-4))continue;
      (p.docks??=[])[a.slot]=i;
      p.hits.push([x,y,w,h]);
      c.fillStyle=color;c.shadowColor='#0b0d2966';c.shadowBlur=6*scale;c.shadowOffsetY=2*scale;
      c.beginPath();c.roundRect(x,y,w,h,6*scale);c.fill();
      c.shadowColor='transparent';c.lineWidth=1;c.strokeStyle='#ffffff60';c.stroke();
      c.textBaseline='middle';c.textAlign='center';c.fillStyle='white';c.fillText(text,x+w/2,y+h/2+.5);
      break;
    }
    c.restore();
  }
  /** 只给正在执行的操作画控制框，其他预选鼠标保留身份，不提前铺满画布。 */
  function studioAction(p,a,color,k,config){
    if(!a.working||!a.box||!config.boxes)return;
    const c=p.c,[x,y,w,h]=a.box,op=operation(a.role);
    const f=a.f;
    if(w<1||h<1)return;
    c.save();
    c.strokeStyle=color;c.fillStyle=color;
    c.lineWidth=Math.max(1,k);c.lineJoin='round';
    c.globalAlpha*=.89*(1-.48*ease((f-.87)/.13));
    if(op==='打字'){
      const height=Math.min(64*k,h);
      c.fillRect(a.x-1,a.y-height,2*k,height*1.12);
      c.fillRect(x,a.y,w,1.2*k);
    }else{
      c.fillStyle=color+'0a';c.fillRect(x,y,w,h);c.strokeRect(x,y,w,h);
      if(op==='对齐'&&f>.38){
        const span=Math.max(42,Math.min(100,k*65));
        c.strokeStyle='#ef50cb';c.setLineDash([6,4]);
        c.beginPath();c.moveTo(x-span,y+h/2);c.lineTo(x+w+span,y+h/2);
        c.moveTo(x+w/2,y-span);c.lineTo(x+w/2,y+h+span);c.stroke();
        c.setLineDash([]);c.strokeStyle=color;
      }
      if(w>16&&h>16){
        const d=4.5*k;
        c.fillStyle='white';
        for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
          const l=x+u*w-d/2,t=y+v*h-d/2;
          c.fillRect(l,t,d,d);c.strokeRect(l,t,d,d);
        }
      }
    }
    c.restore();
    const pulse=ease((f-.76)/.24);
    if(pulse>0&&pulse<1){
      c.save();c.globalAlpha*=1-pulse;c.strokeStyle=color;c.lineWidth=2*k;
      c.beginPath();c.arc(a.x,a.y,(6+20*pulse)*k,0,2*Math.PI);c.stroke();c.restore();
    }
  }
  /** 所有展示路径共用同一组角色、总数上限与避让规则。 */
  function paint(p,candidates,config,clock,k,fade=1,exit=0,workspace=null){
    const c=p.c,budget=Math.min(config.count,config.visible??config.count),list=[],block=[];
    const studio=config.studio,zoom=studio?Math.max(.94,Math.min(1.65,p.w/1150,p.h/700)):1;
    const snapshot=p.overlay==='pointers'?[]:null;
    for(const a of candidates){
      if(list.length>=Math.min(maxLeads,budget))break;
      if(a.x<0||a.y<0||a.x>p.w||a.y>p.h)continue;
      if(list.some(b=>Math.hypot(a.x-b.x,a.y-b.y)<34))continue;
      const area=a.area||a.box;
      if(area&&block.some(([x,y,w,h])=>Math.abs(x-area[0])+Math.abs(y-area[1])+Math.abs(w-area[2])+Math.abs(h-area[3])<5))continue;
      if(area&&a.active)block.push(area);
      let slot=a.id%maxLeads;
      while(list.some(b=>b.slot===slot))slot=(slot+1)%maxLeads;
      list.push({...a,slot,role:a.role||role(a.label,slot)});
    }
    c.save();c.globalAlpha*=fade;
    // 每帧只有一组参考线。优先正在操作的主光标，换层时跟随下一位预选指针。
    if(workspace&&config.boxes&&!exit){
      const lead=list.find(a=>a.active)||list.find(a=>a.previous&&a.alpha>.55);
      if(lead)p.crosshair(lead.x,lead.y,'#f768c2');
    }
    for(const a of list){
      p.hits.push([a.x-5,a.y-5,18,19]);
      if(studio&&a.box&&!exit)studioAction(p,a,colors[a.slot],zoom,config);
      block.push([a.x-28,a.y-26,72,66]);
      if(a.box&&a.area&&a.box!==a.area)block.push(a.box);
      if(!studio&&!exit&&a.box)action(p,a,colors[a.slot],config,workspace);
      if(!exit&&config.trails&&a.previous){
        const [x,y]=a.previous;
        c.save();c.globalAlpha*=a.alpha??1;
        p.trail(a.x,a.y,x,y,colors[a.slot],p.pointerScale(config,k));
        c.restore();
      }
    }
    const size=p.pointerScale(config,k);
    // 标签优先于装饰箭头，占用区域随后参与全局避让。
    for(const a of list){
      c.save();c.globalAlpha*=a.alpha??1;
      const color=colors[a.slot];
      if(studio)c.globalAlpha*=a.working?1:.86;
      if(studio&&config.labels&&!exit)studioBadge(p,a,color,zoom);
      else if(config.labels&&!exit)badge(p,a,color,Math.max(.84,Math.min(1.15,k)));
      const item={id:a.slot,x:a.x,y:a.y,color,size:size*(studio?zoom*(a.working?1.13:.94):1.08),alpha:c.globalAlpha,flipX:a.x>p.w-22?-1:1,flipY:a.y>p.h-24?-1:1};
      if(snapshot)snapshot.push(item);
      const pos=exit?departing(item,exit,p.w,p.h):a;
      c.translate(pos.x,pos.y);c.scale(item.flipX,item.flipY);
      p.cursor(0,0,color,item.size);
      c.restore();
    }
    const n=Math.min(maxHelpers,budget-list.length);
    // 被合并的目标也要避让，避免同一选区内又出现小箭头。
    for(const a of candidates)if(a.active&&a.area&&!block.includes(a.area))block.push(a.area);
    block.push(...p.hits);
    // 画布和 PS 使用同一组轨迹。按设定数量分区，性能调节不改变在场光标的位置。
    const capacity=Math.min(maxHelpers,config.count);
    const small=workspace?replayHelpers(p.w,p.h,n,clock,block,exit,workspace,config.trails):
      studio?studioHelpers(p.w,p.h,n,clock,block):helpers(p.w,p.h,n,clock,block,exit,capacity);
    for(const point of small){
      c.save();c.globalAlpha*=point.alpha*.90;
      const color=workspace?motion.palette[point.id%motion.palette.length]:point.id%5===0?'#658bb1':colors[point.id%maxLeads];
      const scale=workspace?size*.78:studio?size*point.scale*zoom:size*.59;
      if(point.previous)p.trail(point.x,point.y,...point.previous,color,scale);
      if(studio&&point.pulse<.085){
        const f=point.pulse/.085;
        c.save();c.globalAlpha*=.6*(1-f);c.strokeStyle=color;c.lineWidth=1.4*zoom;
        c.beginPath();c.arc(point.x,point.y,(4+12*f)*zoom,0,2*Math.PI);c.stroke();c.restore();
      }
      if(snapshot)snapshot.push({...point,id:point.id+maxLeads,color,size:scale,alpha:point.alpha*.90,flipX:1,flipY:1});
      p.cursor(point.x,point.y,color,scale);
      c.restore();
    }
    if(snapshot)p.lastCrew=snapshot;
    c.restore();
  }
  return {maxLeads,maxHelpers,defaultCount,operation,pose,pixelPose,placeLayers,studioHelpers,departing,leave,ease,timeline,seek,role,reveal,camera,preselect,targets,helpers,replayHelpers,paint};
})();
if(typeof module!=='undefined')module.exports=Crew;
