/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 只使用 PSD 内的独立像素，禁止用合成预览填补缺失图层。 */
const PsdLayers=(()=>{
  /** 将灰度蒙版对齐到图层原点，画布外按蒙版的默认颜色处理。 */
  function maskPixels(layer,rgba){
    const m=layer.mask;
    if(!m||m.disabled)return;
    const mask=AgPsd.getLayerMaskImageData(layer),density=m.userMaskDensity??1;
    if(!mask)throw Error('蒙版数据缺失');
    for(let y=0;y<rgba.height;y++){
      const my=y+layer.top-m.top;
      for(let x=0;x<rgba.width;x++){
        const mx=x+layer.left-m.left,i=(y*rgba.width+x)*4+3;
        const value=mx>=0&&mx<mask.width&&my>=0&&my<mask.height?mask.data[(my*mask.width+mx)*4]:m.defaultColor;
        rgba.data[i]*=1-density+density*value/255;
      }
    }
  }
  /** 只解析本机明确选择的文件。任务记录中的图片仍走原有的格式白名单。 */
  function read(buffer,limit=64000000){
    if(buffer.byteLength>32*1024*1024)throw Error('请选择 32 MB 内的 PSD');
    const header=new DataView(buffer);
    if(buffer.byteLength<26||header.getUint32(0)!==0x38425053||header.getUint16(4)!==1)
      throw Error('无法识别 PSD 文件头，请使用 Photoshop PSD 格式');
    if(header.getUint16(22)!==8||header.getUint16(24)!==3)throw Error('暂时只支持 RGB 8 位 PSD');
    const width=header.getUint32(18),height=header.getUint32(14);
    if(!width||!height||width*height>64000000)throw Error('PSD 画布尺寸无效或超过 6400 万像素');
    let doc;
    try{
      doc=AgPsd.readPsd(AgPsd.createReader(buffer),{
        skipCompositeImageData:true,skipLinkedFilesData:true,skipThumbnail:true,
        imageResourcesWhitelist:[],useRawData:true,totalMemoryLimit:128*1024*1024
      });
    }catch{throw Error('PSD 结构无法读取或超出内存上限');}
    const elements=[];
    let pixels=0,approximate=false;
    /** 按文件栈从底到顶展开。隐藏组不解码，画布外的内容不进入缩略图。 */
    function visit(layers,opacity,depth){
      if(depth>64)throw Error('PSD 分组嵌套过深');
      for(const layer of layers||[]){
        const alpha=opacity*(layer.opacity??1)*(layer.fillOpacity??1);
        if(layer.hidden||!alpha)continue;
        if(layer.clipping||layer.vectorMask||layer.children&&layer.mask&&!layer.mask.disabled||layer.realMask||layer.adjustment){
          approximate=true;continue;
        }
        if(layer.mask?.userMaskFeather||layer.effects||layer.children&&alpha!==1)approximate=true;
        const blend=layer.blendMode;
        if(blend&&blend!=='normal'&&blend!=='pass through')approximate=true;
        if(layer.children){visit(layer.children,alpha,depth+1);continue;}
        const {left,top,right,bottom}=layer,x=Math.max(0,left),y=Math.max(0,top);
        const w=Math.min(width,right)-x,h=Math.min(height,bottom)-y;
        if(!(w>0&&h>0))continue;
        if(!layer.rawData?.channels.some(ch=>ch.id===0&&ch.data)){approximate=true;continue;}
        pixels+=(right-left)*(bottom-top);
        if(layer.mask&&!layer.mask.disabled){
          const m=layer.mask;
          pixels+=Math.max(0,m.right-m.left)*Math.max(0,m.bottom-m.top);
        }
        if(pixels>limit||elements.length>=512)throw Error('可见图层过多或像素总量过大，请分组导出较小的 PSD');
        const sprite=document.createElement('canvas');
        sprite.width=w;sprite.height=h;
        try{
          const rgba=AgPsd.getLayerImageData(layer);
          maskPixels(layer,rgba);
          // 完全透明的占位层不计入展示进度。
          let i=3;
          while(i<rgba.data.length&&!rgba.data[i])i+=4;
          if(i>=rgba.data.length)continue;
          sprite.getContext('2d').putImageData(rgba,left-x,top-y);
        }catch{throw Error('无法读取 PSD 图层像素，请检查文件或缩小图层');}
        elements.push({psd:true,label:layer.name||'图层 '+(elements.length+1),sprite,alpha,
          box:[x/width,y/height,w/width,h/height]});
      }
    }
    visit(doc.children,1,0);
    if(elements.length<2)throw Error('未找到两个可播放的可见像素层，请检查合层、隐藏、蒙版或图层像素');
    return {psd:true,width,height,elements,approximate,duration:Math.max(6000,Math.min(60000,1600*elements.length))};
  }
  /** 桌面端传入本机文件的 Base64，网页导入则直接使用原始字节。 */
  function fromURL(data,limit){
    const bytes=atob(data.slice(data.indexOf(',')+1)),buffer=new Uint8Array(bytes.length);
    for(let i=0;i<bytes.length;i++)buffer[i]=bytes.charCodeAt(i);
    return read(buffer.buffer,limit);
  }
  return {read,fromURL};
})();
