/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 只在内存读取当前演示所需的 OOXML 条目，不解包到磁盘，不访问外部关系。 */
const Pptx=(()=>{
  const utf=new TextDecoder('utf-8',{fatal:true}),MB=1024*1024;
  /** 校验中央目录及每个条目的字节范围，限制解压后的实际输出。 */
  function archive(bytes){
    if(bytes.length>32*MB||bytes.length<22)throw Error('请选择 32 MB 内的 PPTX');
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
    /** 读取 ZIP 小端整数。 */
    const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
    let end=bytes.length-22;
    while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--;
    if(end<Math.max(0,bytes.length-65557)||u16(end+10)>4096||u16(end+4)||u16(end+6))
      throw Error('无法读取 PPTX，需未加密、非分卷且最多 4096 个条目');
    const files=new Map();
    let pos=u32(end+16),budget=48*MB;
    for(let i=0;i<u16(end+10);i++){
      if(pos+46>end||u32(pos)!==0x02014b50)throw Error('PPTX 目录损坏');
      const len=u16(pos+28),name=utf.decode(bytes.subarray(pos+46,pos+46+len));
      if(files.has(name)||u16(pos+8)&1)throw Error('PPTX 包含重复或加密条目');
      files.set(name,{off:u32(pos+42),method:u16(pos+10),packed:u32(pos+20),size:u32(pos+24)});
      pos+=46+len+u16(pos+30)+u16(pos+32);
    }
    /** 限制解压流的真实字节数，不依赖 ZIP 中声明的长度。 */
    async function read(name){
      const item=files.get(name);
      if(!item)throw Error('PPTX 缺少所需内容');
      const {off,method,packed,size}=item;
      if(off+30>end||u32(off)!==0x04034b50||size>12*MB||(budget-=size)<0)throw Error('PPTX 结构异常或展开内容过大');
      const from=off+30+u16(off+26)+u16(off+28);
      if(from+packed>u32(end+16))throw Error('PPTX 条目不完整');
      const buffer=bytes.subarray(from,from+packed);
      if(method===0&&packed===size)return buffer;
      if(method!==8)throw Error('不支持此 PPTX 压缩方式');
      let stream;
      try{stream=new DecompressionStream('deflate-raw');}catch{throw Error('请用支持解压的新版浏览器打开 PPTX');}
      const reader=new Blob([buffer]).stream().pipeThrough(stream).getReader(),out=new Uint8Array(size);
      let p=0;
      while(true){
        const {value,done}=await reader.read();
        if(done)break;
        if(p+value.length>size){await reader.cancel();throw Error('PPTX 内容超出声明大小');}
        out.set(value,p);p+=value.length;
      }
      if(p!==size)throw Error('PPTX 解压不完整');
      return out;
    }
    /** 在解析前排除外部实体声明，不向页面挂载 XML 节点。 */
    async function xml(path){
      if((files.get(path)?.size||0)>3*MB)throw Error('请简化过大的幻灯片');
      const text=utf.decode(await read(path));
      if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('不支持带实体声明的 PPTX');
      const doc=new DOMParser().parseFromString(text,'application/xml');
      if(doc.getElementsByTagNameNS('*','parsererror').length)throw Error('幻灯片 XML 解析失败');
      return doc.documentElement;
    }
    return {files,read,xml};
  }
  /** 通过局部名兼容不同的命名空间前缀。 */
  const children=(n,k)=>Array.from(n?.children||[]).filter(c=>c.localName===k);
  /** 取单个直接子节点，避免读到组内其他对象的坐标。 */
  const child=(n,k)=>children(n,k)[0];
  /** 读取关系标识，不使用幻灯片的数值序号。 */
  const rel=(n,k)=>Array.from(n?.attributes||[]).find(a=>a.localName===k&&a.namespaceURI?.endsWith('/relationships'))?.value;
  /** 将内部关系解析为包内路径，不处理 URI、网络或跨根目录跳转。 */
  async function links(zip,path){
    const i=path.lastIndexOf('/')+1,dir=path.slice(0,i),name=dir+'_rels/'+path.slice(i)+'.rels',map=new Map();
    if(!zip.files.has(name))return map;
    for(const r of children(await zip.xml(name),'Relationship')){
      const target=r.getAttribute('Target');
      if(!target||r.getAttribute('TargetMode')==='External'||/[:\\?#]/.test(target))continue;
      const parts=[];
      for(const part of (target.startsWith('/')?target:dir+target).split('/')){
        if(part==='..'){if(!parts.length)throw Error('无效的内部关系');parts.pop();}
        else if(part&&part!=='.')parts.push(part);
      }
      map.set(r.getAttribute('Id'),parts.join('/'));
    }
    return map;
  }
  /** 读取对象的直接 RGB 色或主题色。 */
  function color(node,palette,defaultColor){
    const fill=child(node,'solidFill'),rgb=child(fill,'srgbClr')?.getAttribute('val');
    if(/^[a-f0-9]{6}$/i.test(rgb||''))return '#'+rgb;
    return palette.get(child(fill,'schemeClr')?.getAttribute('val'))||defaultColor;
  }
  /** 从版式或母版继承占位符的几何框。 */
  function placeholder(node){
    const ph=child(child(child(node,'nvSpPr'),'nvPr'),'ph');
    return ph&&{idx:ph.getAttribute('idx')||'0',kind:ph.getAttribute('type')||'body'};
  }
  /** 解析页面顺序、可见对象和图片，隐藏页不计入回放。 */
  async function parse(bytes){
    const z=archive(bytes),main='ppt/presentation.xml',doc=await z.xml(main),rels=await links(z,main);
    const sz=child(doc,'sldSz'),w=+sz?.getAttribute('cx'),h=+sz?.getAttribute('cy');
    if(!(w>0&&h>0&&w/h>=.2&&w/h<=5&&w<1e9&&h<1e9))throw Error('幻灯片尺寸无效');
    const pages=[],palette=new Map([['tx1','#202232'],['bg1','#ffffff']]),layouts=new Map(),media=new Map();
    const ids=children(child(doc,'sldIdLst'),'sldId');
    if(!ids.length||ids.length>60)throw Error('请选择 1–60 页的 PPTX');
    if(z.files.has('ppt/theme/theme1.xml')){
      const scheme=child(child(await z.xml('ppt/theme/theme1.xml'),'themeElements'),'clrScheme');
      for(const n of scheme?.children||[]){
        const hex=child(n,'srgbClr')?.getAttribute('val')||child(n,'sysClr')?.getAttribute('lastClr');
        if(/^[a-f0-9]{6}$/i.test(hex||''))palette.set(n.localName,'#'+hex);
      }
    }
    let total=0,skipped=0;
    for(const id of ids){
      const path=rels.get(rel(id,'id'));
      if(!path?.startsWith('ppt/slides/'))throw Error('无法按原始顺序定位幻灯片');
      const slide=await z.xml(path);
      if(['0','false'].includes(slide.getAttribute('show')))continue;
      const refs=await links(z,path),cs=child(slide,'cSld'),items=[];
      const layout=[...refs.values()].find(x=>x.startsWith('ppt/slideLayouts/'));
      if(layout&&!layouts.has(layout)&&z.files.has(layout)){
        const tree=child(child(await z.xml(layout),'cSld'),'spTree');
        layouts.set(layout,children(tree,'sp').map(node=>({ph:placeholder(node),xf:child(child(node,'spPr'),'xfrm')})));
      }
      /** 逐层换算组内坐标，图片和文字使用与指针相同的画布坐标。 */
      async function visit(tree,x,y,sx,sy,depth){
        if(depth>16)throw Error('幻灯片分组嵌套过深');
        for(const n of tree?.children||[]){
          const type=n.localName;
          if(['nvGrpSpPr','grpSpPr','extLst'].includes(type))continue;
          if(++total>512)throw Error('可处理的幻灯片对象上限为 512 个，请拆分演示');
          const group=type==='grpSp',prop=child(n,group?'grpSpPr':'spPr'),meta=child(n.firstElementChild,'cNvPr');
          if(['true','1'].includes(meta?.getAttribute('hidden')))continue;
          const ph=placeholder(n),direct=child(prop,'xfrm');
          const xf=child(direct,'ext')?direct:ph&&layouts.get(layout)?.find(a=>a.ph?.idx===ph.idx)?.xf;
          const off=child(xf,'off'),ext=child(xf,'ext'),left=x+sx*Number(off?.getAttribute('x')),top=y+sy*Number(off?.getAttribute('y'));
          const width=sx*Number(ext?.getAttribute('cx')),height=sy*Number(ext?.getAttribute('cy'));
          if(![left,top,width,height].every(Number.isFinite)||width<=0||height<=0||left>=1||top>=1||left+width<=0||top+height<=0||width>8||height>8){skipped++;continue;}
          if(group){
            const o=child(xf,'chOff'),e=child(xf,'chExt'),a=width/Number(e?.getAttribute('cx')),b=height/Number(e?.getAttribute('cy'));
            if(!(a>0&&b>0)){skipped++;continue;}
            await visit(n,left-a*Number(o?.getAttribute('x')),top-b*Number(o?.getAttribute('y')),a,b,depth+1);continue;
          }
          const item={box:[left,top,width,height],label:(meta?.getAttribute('name')||'对象').slice(0,72)};
          if(type==='pic'){
            const target=refs.get(rel(child(child(n,'blipFill'),'blip'),'embed'));
            if(!/^ppt\/media\/.+\.(png|jpe?g)$/i.test(target)||!z.files.has(target)){skipped++;continue;}
            if(!media.has(target))media.set(target,await z.read(target));
            item.bytes=media.get(target);item.label='图片 · '+item.label;
            const crop=child(child(n,'blipFill'),'srcRect');
            if(crop)item.crop=['l','t','r','b'].map(k=>Number(crop.getAttribute(k))/100000);
          }else if(type==='sp'){
            const shape=child(prop,'prstGeom')?.getAttribute('prst'),body=child(n,'txBody');
            item.lines=children(body,'p').slice(0,64).map(p=>{
              const text=Array.from(p.getElementsByTagNameNS('*','t'),v=>v.textContent).join('');
              const pp=child(p,'pPr'),style=child(child(p,'r'),'rPr')||child(pp,'defRPr');
              const size=+style?.getAttribute('sz')/100||(/title/i.test(ph?.kind)?38:20);
              return {text:text.slice(0,1024),size:size*12700*sy,align:pp?.getAttribute('algn'),bold:style?.getAttribute('b')==='1',ink:color(style,palette,'#202232')};
            });
            const line=child(prop,'ln');
            item.stroke=color(line,palette,null);item.weight=(+line?.getAttribute('w')||12700)*sx;
            item.fill=color(prop,palette,null);
            item.shape=shape;
            if(item.lines.some(l=>l.text)){
              item.label='文字 · '+item.lines.find(l=>l.text).text.slice(0,36);
              const bp=child(body,'bodyPr');
              item.anchor=bp?.getAttribute('anchor')||(/title/i.test(ph?.kind)?'ctr':'t');
              item.pad=['lIns','tIns','rIns','bIns'].map((k,i)=>Number(bp?.getAttribute(k)??(i%2?45720:91440))*(i%2?sy:sx));
            }else if(!item.fill&&!item.stroke){skipped++;continue;}
          }else{skipped++;continue;}
          items.push(item);
        }
      }
      await visit(child(cs,'spTree'),0,0,1/w,1/h,0);
      pages.push({items,bg:color(child(child(cs,'bg'),'bgPr'),palette,'#ffffff')});
    }
    if(!pages.some(p=>p.items.length))throw Error('没有可展示的幻灯片对象');
    return {kind:'PPTX',width:1600,height:Math.round(h/w*1600),pages,skipped};
  }
  return {parse,archive};
})();
if(typeof module!=='undefined')module.exports=Pptx;
