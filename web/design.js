/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 将实际对象转换为独立画布，复用已有协作指针、图层面板和长图镜头。 */
const DesignReplay=(()=>{
  const limit=32*1024*1024;
  /** 在解码前检查 PNG 或 JPEG 的真实尺寸，拒绝外部地址及其他格式。 */
  function dimensions(b){
    const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
    if(b.length>=24&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(12)===0x49484452)
      return [v.getUint32(16),v.getUint32(20),'image/png'];
    if(b[0]===255&&b[1]===216){
      for(let p=2;p+9<b.length&&b[p]===255;){
        const code=b[p+1],len=v.getUint16(p+2);
        if(len<2||code===218)break;
        if([192,193,194].includes(code))return [v.getUint16(p+7),v.getUint16(p+5),'image/jpeg'];
        p+=len+2;
      }
    }
    throw Error('仅支持嵌入的 PNG 或 JPEG 图片');
  }
  /** 将 Figma 插件的对象快照转换为图片任务，保留子节点栈序。 */
  function figma(text){
    if(text.length>limit)throw Error('请将 Figma 画框拆小后再导出');
    const d=JSON.parse(text);
    if(d.format!=='cursorflock-figma-v1'||![d.width,d.height].every(n=>Number.isFinite(n)&&n>0&&n<=32768)||
      !Array.isArray(d.layers)||!d.layers.length||d.layers.length>256)throw Error('请选择 CursorFlock 导出的 Figma 画框');
    const items=d.layers.map(l=>{
      if(!Array.isArray(l?.box)||l.box.length!==4||!l.box.every(Number.isFinite)||typeof l.png!=='string'||typeof l.label!=='string')
        throw Error('Figma 图层数据不完整');
      const [x,y,w,h]=l.box;
      if(w<=0||h<=0||w>8||h>8||x>=1||y>=1||x+w<=0||y+h<=0)throw Error('Figma 对象坐标无效');
      return {label:l.label.slice(0,80)||'组件',box:l.box,bytes:binary(l.png)};
    });
    return {kind:'Figma',width:Math.round(d.width)||1,height:Math.round(d.height)||1,
      pages:[{items,bg:/^#[0-9a-f]{6}$/i.test(d.background)?d.background:'#ffffff'}],skipped:0};
  }
  /** 桌面桥和插件只传内嵌字节，不解析 URL。 */
  function binary(value){
    if(value.length>Math.ceil(limit/3)*4)throw Error('文件大于 32 MB');
    const raw=atob(value),out=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
    return out;
  }
  /** 以段落首个文本样式近似绘制，文字定位限定在原始框内。 */
  function drawText(c,item,w,h,W,H){
    const [l,t,r,b]=item.pad,avail=w-(l+r)*W,lines=[];
    if(!(avail>0))return;
    for(const p of item.lines){
      const px=Math.min(512,Math.max(1,p.size*H));
      if(!Number.isFinite(px))continue;
      const font=(p.bold?'700 ':'400 ')+px+'px "Helvetica Neue","Segoe UI",sans-serif';
      c.font=font;
      let row='';
      for(const ch of p.text){
        if(lines.length>256)throw Error('单个文本框过长，请简化幻灯片');
        if(row&&c.measureText(row+ch).width>avail){lines.push({...p,font,px,row});row='';}
        row+=ch;
      }
      lines.push({...p,font,px,row});
    }
    const height=lines.reduce((a,p)=>a+p.px*1.17,0);
    let y=t*H+Math.max(0,h-(t+b)*H-height)*(item.anchor==='ctr'?.5:item.anchor==='b'?1:0);
    c.textBaseline='middle';
    let left=w,right=0;
    for(const p of lines){
      if(y>=h)break;
      c.font=p.font;c.fillStyle=p.ink;c.textAlign=p.align==='ctr'?'center':p.align==='r'?'right':'left';
      const x=l*W+avail*(p.align==='ctr'?.5:p.align==='r'?1:0);
      const metrics=c.measureText(p.row);
      if(p.row){
        left=Math.min(left,x-metrics.actualBoundingBoxLeft-3);
        right=Math.max(right,x+metrics.actualBoundingBoxRight+3);
      }
      c.fillText(p.row,x,y+p.px*.57,avail);y+=p.px*1.17;
    }
    return [Math.max(0,Math.floor(left)),Math.min(w,Math.ceil(right))];
  }
  /** 纯色背景和矩形只需一个像素，绘制时仍按真实边界伸展。 */
  function flat(item){
    return item.fill&&!item.pad&&!item.stroke&&(!item.shape||item.shape==='rect');
  }
  /** 根据对象尺寸分配有限的像素缓存，图片仅从内存解码一次。 */
  async function build(data){
    const {width,height,kind,skipped}=data,pages=[],decoded=new Map();
    let available=40000000,images=48000000;
    // 对象多的文稿先估算需要的像素，统一缩小栅格缓存，不改变对象和光标坐标。
    let area=0;
    for(const page of data.pages)for(const item of page.items){
      if(!flat(item)&&(!item.bytes||item.crop))area+=width*height*item.box[2]*item.box[3];
    }
    const factor=Math.min(1,1800/Math.max(width,height),Math.sqrt(36000000/Math.max(1,area)));
    for(const page of data.pages){
      const elements=[];
      for(const item of [{box:[0,0,1,1],label:'背景底色',fill:page.bg},...page.items]){
        const [, ,bw,bh]=item.box;
        const w=flat(item)?1:Math.max(1,Math.round(width*bw*factor)),h=flat(item)?1:Math.max(1,Math.round(height*bh*factor));
        const sprite=item.bytes&&!item.crop?null:document.createElement('canvas');
        // 纯图片节点直接复用解码后的位图。
        if(!item.bytes||item.crop){
          if(w>8192||h>8192||(available-=w*h)<0)throw Error('对象像素过多，请将文件分段导入');
          sprite.width=w;sprite.height=h;
        }
        let bitmap=sprite,box=item.box;
        if(item.bytes){
          if(!decoded.has(item.bytes)){
            const [iw,ih,type]=dimensions(item.bytes);
            if(!iw||!ih||iw>16384||ih>16384||(images-=iw*ih)<0)throw Error('图片像素过多，请缩小后重试');
            const url=URL.createObjectURL(new Blob([item.bytes],{type}));
            try{decoded.set(item.bytes,await decode(url));}finally{URL.revokeObjectURL(url);}
          }
          bitmap=decoded.get(item.bytes);
          if(item.crop){
            const [l,t,r,b]=item.crop;
            if(!item.crop.every(Number.isFinite)||l+r>=1||t+b>=1)throw Error('无效的图片裁切区域');
            sprite.getContext('2d').drawImage(bitmap,l*bitmap.width,t*bitmap.height,(1-r-l)*bitmap.width,(1-b-t)*bitmap.height,0,0,w,h);
            bitmap=sprite;
          }
        }else{
          const c=sprite.getContext('2d');
          if(item.shape==='ellipse')c.ellipse(w/2,h/2,w/2,h/2,0,0,2*Math.PI);
          else if(item.shape==='roundRect'&&c.roundRect)c.roundRect(0,0,w,h,Math.min(w,h)*.16);
          else c.rect(0,0,w,h);
          if(item.fill){c.fillStyle=item.fill;c.fill();}
          if(item.stroke){c.strokeStyle=item.stroke;c.lineWidth=Math.min(200,item.weight*width*factor*2);c.stroke();}
          if(item.pad){
            const bounds=drawText(c,item,w,h,width*factor,height*factor);
            // 对齐文字墨迹而不是空白文本框，同时保持页面上的原始位置。
            if(bounds&&!item.fill&&!item.stroke&&bounds[1]>bounds[0]&&bounds[1]-bounds[0]<w){
              const [left,right]=bounds;
              bitmap=document.createElement('canvas');bitmap.width=right-left;bitmap.height=h;
              bitmap.getContext('2d').drawImage(sprite,-left,0);
              box=[box[0]+left/w*bw,box[1],bitmap.width/w*bw,bh];
              sprite.width=0;
            }
          }
        }
        elements.push({objectLayer:true,label:item.label,sprite:bitmap,box,alpha:1});
      }
      pages.push({width,height,elements,objectLayer:true,presentationPage:kind==='PPTX',duration:30000/data.pages.length,pageIndex:pages.length,pageCount:data.pages.length});
    }
    return {design:kind,width,height,pages,skipped,duration:30000};
  }
  /** 进度 1 固定在末页末帧，反向拖动与顺播采用同一公式。 */
  function position(progress,count){
    const raw=Math.min(1,Math.max(0,progress))*count;
    // 在精确页界处消除浮点误差，防止跳到上一页末尾。
    const p=Math.abs(raw-Math.round(raw))<1e-10?Math.round(raw):raw,index=Math.min(count-1,Math.floor(p));
    return {index,local:p-index};
  }
  return {binary,figma,build,position,dimensions,limit};
})();
if(typeof module!=='undefined')module.exports=DesignReplay;
