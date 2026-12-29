/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 从文本 DXF 的模型空间提取二维线稿。只消费组码和值，不读取外部引用。 */
const Dxf=(()=>{
  const limit=8*1024*1024,rad=Math.PI/180;
  const colors=['#c4e4ff','#5acbfa','#f3bd76','#69dbc2','#fb8b90','#ac9efa','#a5c865','#ec98de'];
  /** 转换坐标时拒绝缺失值、无穷大和超出绘制范围的数值。 */
  function number(value){
    if(!value||!Number.isFinite(+value)||Math.abs(+value)>1e12)throw Error('DXF 坐标或组码值无效');
    return +value;
  }
  /** 将同一实体的组码归组，重复的顶点字段保持原顺序。 */
  function* records(text){
    if(typeof text!=='string'||text.length>limit||text.includes('\0'))throw Error('请选择 8 MB 内的文本 DXF');
    if(text.includes('\uFFFD'))throw Error('请另存为 UTF-8 文本 DXF');
    const lines=text.replace(/^\uFEFF/,'').trimEnd().split(/\r\n?|\n/);
    if(lines.length%2||lines.length>500000)throw Error('DXF 组码不完整或文件过于复杂');
    let entity=null;
    for(let i=0;i<lines.length;i+=2){
      const code=lines[i].trim(),value=lines[i+1].trim();
      if(!/^\d{1,4}$/.test(code))throw Error('无法识别 DXF 组码');
      if(+code===0){
        if(entity)yield entity;
        entity={kind:value,fields:new Map()};
      }else if(entity){
        if(!entity.fields.has(+code))entity.fields.set(+code,[]);
        entity.fields.get(+code).push(value);
      }
    }
    if(entity)yield entity;
  }
  /** 逆时针展开跨零度的圆弧。含凸度的多段线跳过，避免把弧线画成直线。 */
  function geometry(kind,f){
    const val=k=>number(f.get(k)?.[0]);
    if(kind==='TEXT'){
      const text=f.get(1)?.[0];
      if(!text||text.length>128||f.has(51)&&val(51)||f.has(71)&&val(71))return null;
      const h=val(40),hx=f.has(72)?val(72):0,vy=f.has(73)?val(73):0;
      if(h<=0||![0,1,2].includes(hx)||![0,1,2,3].includes(vy))return null;
      const aligned=hx||vy,x=val(aligned?11:10),y=val(aligned?21:20);
      const angle=(f.has(50)?val(50):0)*rad,cos=Math.cos(angle),sin=Math.sin(angle);
      const width=[...text].reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.62),0)*h*(f.has(41)?val(41):1);
      if(width<=0||width>1e12)return null;
      const base=vy===0?.43:1-vy/2;
      const l=x-cos*width*hx/2-sin*h*base,b=y-sin*width*hx/2+cos*h*base;
      const pts=[[l,b],[l+cos*width,b+sin*width]];
      pts.note={text,angle,h,width};
      return pts;
    }
    if(kind==='LINE')return [[val(10),val(20)],[val(11),val(21)]];
    if(kind==='LWPOLYLINE'){
      if(f.get(42)?.some(v=>number(v)!==0))return null;
      const xs=f.get(10)||[],ys=f.get(20)||[];
      if(xs.length!==ys.length||xs.length!==val(90)||xs.length<2)throw Error('DXF 多段线顶点数不符');
      const points=xs.map((x,i)=>[number(x),number(ys[i])]);
      if(f.has(70)&&val(70)&1)points.push(points[0]);
      return points;
    }
    if(kind!=='ARC'&&kind!=='CIRCLE')return null;
    const x=val(10),y=val(20),radius=val(40),a=kind==='ARC'?val(50):0;
    const span=kind==='ARC'?((val(51)-a)%360+360)%360:360;
    if(radius<=0||!span)return null;
    const steps=Math.max(2,Math.ceil(span/3));
    return Array.from({length:steps+1},(_,i)=>{
      const t=(a+span*i/steps)*rad;
      return [x+radius*Math.cos(t),y+radius*Math.sin(t)];
    });
  }
  /** 按首次出现顺序归并同名图层，跳过关闭、冻结、隐藏及图纸空间实体。 */
  function read(text){
    const layers=new Map(),hidden=new Set();
    let section='',skipped=0,entities=0,segments=0,eof=false;
    let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity;
    for(const {kind,fields:f} of records(text)){
      const get=k=>f.get(k)?.[0];
      if(kind==='SECTION'){section=get(2);continue;}
      if(kind==='ENDSEC'){section='';continue;}
      if(kind==='EOF'){eof=true;break;}
      if(section==='TABLES'&&kind==='LAYER'&&(+get(62)<0||(+get(70)&1)))hidden.add(get(2)?.toUpperCase());
      if(section!=='ENTITIES')continue;
      const name=get(8)||'0',key=name.toUpperCase();
      if(name.length>255)throw Error('DXF 图层名过长');
      if(hidden.has(key)||+get(60)===1||+get(67)===1)continue;
      if(+get(210)||+get(220)||(f.has(230)&&+get(230)!==1)||(+get(30)||0)!==(+get(31)||0)&&kind==='LINE'){skipped++;continue;}
      const pts=geometry(kind,f);
      if(!pts){skipped++;continue;}
      if(!layers.has(key))layers.set(key,{label:name,paths:[]});
      layers.get(key).paths.push(pts);
      segments+=pts.length-1;
      if(layers.size>128||++entities>8000||segments>40000)throw Error('请拆分图纸，单次最多 128 层、8000 个实体和 4 万条线段');
      const dx=pts.note?Math.abs(Math.sin(pts.note.angle))*pts.note.h/2:0;
      const dy=pts.note?Math.abs(Math.cos(pts.note.angle))*pts.note.h/2:0;
      for(const [x,y] of pts){
        left=Math.min(left,x-dx);bottom=Math.min(bottom,y-dy);right=Math.max(right,x+dx);top=Math.max(top,y+dy);
      }
    }
    if(!eof||section)throw Error('DXF 结构不完整，缺少结束标记');
    const size=Math.max(right-left,top-bottom);
    if(!(size>0))throw Error('没有可回放的可见二维线稿，请将图块炸开后另存文本 DXF');
    // 全图保持等比例，CAD 的正 Y 轴在屏幕上朝上。只对零宽或零高图纸扩展视口。
    const scale=1800/size,width=Math.max(180,(right-left)*scale),height=Math.max(180,(top-bottom)*scale);
    if(!Number.isFinite(scale)||scale<=0)throw Error("DXF 图幅范围无效");
    const jobs=[];
    for(const {label,paths} of layers.values()){
      let length=0,l=width,r=0,t=height,b=0;
      const strokes=[];
      for(const path of paths){
        let last=null;
        const note=path.note?{...path.note,h:path.note.h*scale,width:path.note.width*scale}:null;
        const dx=note?Math.abs(Math.sin(note.angle))*note.h/2:0,dy=note?Math.abs(Math.cos(note.angle))*note.h/2:0;
        for(const [u,v] of path){
          const x=width/2+(u-left-(right-left)/2)*scale,y=height/2+(top-v-(top-bottom)/2)*scale;
          l=Math.min(l,x-dx);r=Math.max(r,x+dx);t=Math.min(t,y-dy);b=Math.max(b,y+dy);
          if(last){
            const d=Math.hypot(x-last[0],y-last[1]);
            if(d>0)strokes.push({a:last,b:[x,y],start:length,end:length+=d,note});
          }
          last=[x,y];
        }
      }
      if(!length)continue;
      const id=jobs.length;
      // 贴边细线的最小选框向画布内扩展，笔尖仍使用原始坐标。
      const w=Math.min(1,Math.max(.01,r-l)/width),h=Math.min(1,Math.max(.01,b-t)/height);
      const box=[Math.max(0,Math.min(l/width,1-w)),Math.max(0,Math.min(t/height,1-h)),w,h];
      jobs.push({id,label,strokes,length,color:colors[id%colors.length],box});
    }
    if(!jobs.length)throw Error('图纸只包含零长度线段');
    const span=Math.min(4,jobs.length),units=jobs.length-1+span;
    for(const j of jobs){j.start=j.id/units;j.end=(j.id+span)/units;}
    return {dxf:true,width,height,jobs,entities,skipped,duration:30000};
  }
  /** 在真实累计线长上求端点。后续实体从自己的起点开始，不跨空白区连线。 */
  function point(job,f){
    const d=job.length*Math.max(0,Math.min(1,f)),lines=job.strokes;
    let lo=0,hi=lines.length-1;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(lines[mid].end<d)lo=mid+1;else hi=mid;
    }
    const {start,end,a,b}=lines[lo],q=(d-start)/(end-start);
    return {x:a[0]+q*(b[0]-a[0]),y:a[1]+q*(b[1]-a[1]),index:lo};
  }
  /** 文字沿基线显示，使用本机字体近似原字形。字宽与笔尖共用图纸长度。 */
  function lettering(c,s,color,f=1){
    const {text,angle,h,width}=s.note;
    c.save();c.translate(...s.a);c.rotate(-angle);
    c.fillStyle=color;c.textBaseline='middle';c.textAlign='left';
    c.font='500 100px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    if(f<1){c.beginPath();c.rect(0,-h,width*f,h*2);c.clip();}
    c.scale(width/Math.max(1,c.measureText(text).width),h/100);
    c.fillText(text,0,0);c.restore();
  }
  /** 缩略图复用完整路径，右侧列表不为每层创建整幅位图。 */
  function prepare(job,image){
    if(job.path)return;
    const path=job.path=new Path2D();
    job.notes=[];
    for(const s of job.strokes){
      if(s.note){job.notes.push(s);continue;}
      path.moveTo(...s.a);path.lineTo(...s.b);
    }
    const [l,t,w,h]=job.box,canvas=job.sprite=document.createElement('canvas');
    const scale=150/Math.max(w*image.width,h*image.height);
    canvas.width=Math.max(1,Math.ceil(w*image.width*scale));canvas.height=Math.max(1,Math.ceil(h*image.height*scale));
    const c=canvas.getContext('2d');
    c.scale(scale,scale);c.translate(-l*image.width,-t*image.height);
    c.lineWidth=3/scale;c.strokeStyle=job.color;c.stroke(path);
    for(const s of job.notes)lettering(c,s,job.color);
  }
  /** 与播放器共用时间轴、图层显隐、定位和鼠标样式，活动指针与笔画共用端点。 */
  function paint(p,image,progress,config,k,clock){
    const {jobs,width,height}=image,c=p.c,overlay=p.overlay==='pointers',pad=overlay?0:52;
    const scale=Math.max(.001,Math.min((p.w-pad*2)/width,(p.h-pad*2)/height));
    const x=(p.w-width*scale)/2,y=(p.h-height*scale)/2,view=[x,y,width*scale,height*scale];
    const q=config.collaboration?Crew.timeline(progress):progress,done=LayerPass.completed(jobs,q),actors=[];
    for(let i=0;i<done;i++)prepare(jobs[i],image);
    p.panel.update(image,jobs,done,1);
    c.save();c.translate(x,y);c.scale(scale,scale);c.lineCap='round';
    if(!overlay){c.fillStyle='#101e2e';c.fillRect(-16/scale,-16/scale,width+32/scale,height+32/scale);}
    for(const j of jobs){
      if(j.start>q)break;
      if(p.panel.hidden.has(j.id))continue;
      c.lineWidth=(j.id===0?2.2:1.45)/scale;c.strokeStyle=j.color;
      if(q>=j.end){
        if(!overlay){
          c.stroke(j.path);
          for(const s of j.notes)lettering(c,s,j.color);
        }
        continue;
      }
      const f=(q-j.start)/(j.end-j.start),tip=point(j,f);
      if(!overlay){
        c.beginPath();
        for(let i=0;i<=tip.index;i++){
          const s=j.strokes[i];
          if(s.note)continue;
          c.moveTo(...s.a);
          if(i===tip.index)c.lineTo(tip.x,tip.y);else c.lineTo(...s.b);
        }
        c.stroke();
        for(let i=0;i<=tip.index;i++){
          const s=j.strokes[i];
          if(s.note)lettering(c,s,j.color,i===tip.index?(j.length*f-s.start)/(s.end-s.start):1);
        }
      }
      const old=point(j,f-.07);
      actors.push({id:j.id,role:j.label.slice(0,10),label:j.label,x:x+tip.x*scale,y:y+tip.y*scale,
        previous:old.index===tip.index?[x+old.x*scale,y+old.y*scale]:null,
        active:true,working:true,f});
    }
    c.restore();
    if(p.panel.selected&&config.boxes)p.selection(LayerPass.rect(p.panel.selected,{x,y,w:view[2],h:view[3],spec:{visible:1}},0),colors[1],clock);
    const exit=Crew.ease((progress-.88)/.075);
    if(exit<1)Crew.paint(p,actors,{...config,studio:true,count:config.collaboration?config.count:actors.length},
      clock,k,Crew.ease(progress/.025)*(1-exit),exit,view);
  }
  return {limit,read,point,paint};
})();
if(typeof module!=='undefined')module.exports=Dxf;
