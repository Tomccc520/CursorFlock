/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 只读取选中画框的直接子对象。组件和分组按一个完整图层导出。 */
async function exportFrame(api){
  const selection=api.currentPage.selection,frame=selection[0];
  if(selection.length!==1||frame.type!=='FRAME'||!frame.absoluteBoundingBox||frame.visible===false)
    throw Error('请选中一个可见的 Frame 画框');
  const transform=frame.absoluteTransform;
  if(transform[0][0]<=0||transform[1][1]<=0||Math.abs(transform[1][0])+Math.abs(transform[0][1])>.0001)
    throw Error('请选取未旋转且未翻转的画框');
  const rect=frame.absoluteBoundingBox;
  if(!(rect.width>0&&rect.height>0)||Math.max(rect.width,rect.height)>32768)throw Error('画框尺寸超出限制');
  const scale=Math.min(2,1800/Math.max(rect.width,rect.height));
  const fills=Array.isArray(frame.fills)?frame.fills.filter(f=>f.visible!==false):[];
  const fill=fills[0],solid=fills.length===1&&fill.type==='SOLID'&&(fill.opacity===undefined||fill.opacity===1);
  const background=solid?'#'+['r','g','b'].map(k=>Math.round(fill.color[k]*255).toString(16).padStart(2,'0')).join(''):'#ffffff';
  const layers=[];
  let bytes=0,pixels=0;
  for(const node of frame.children){
    if(!node.visible||node.opacity===0)continue;
    if(node.isMask)throw Error('请先将顶层蒙版及其内容放入同一组');
    const bounds=node.absoluteRenderBounds;
    if(!bounds||bounds.width<=0||bounds.height<=0)continue;
    const x=(bounds.x-rect.x)/rect.width,y=(bounds.y-rect.y)/rect.height,w=bounds.width/rect.width,h=bounds.height/rect.height;
    if(x>=1||y>=1||x+w<=0||y+h<=0)continue;
    pixels+=Math.ceil(bounds.width*scale)*Math.ceil(bounds.height*scale);
    if(w>8||h>8||layers.length>=256||pixels>45000000)throw Error('对象过多或过大，请拆分画框后导出');
    const png=await node.exportAsync({format:'PNG',contentsOnly:true,useAbsoluteBounds:false,constraint:{type:'SCALE',value:scale}});
    bytes+=png.length;
    if(bytes>23*1024*1024)throw Error('图片数据过大，请拆分画框后导出');
    layers.push({label:(node.type==='TEXT'?'文字 · ':'')+node.name.slice(0,72),box:[x,y,w,h],png:api.base64Encode(png)});
  }
  if(!layers.length)throw Error('所选画框没有可播放的可见子对象');
  return {format:'cursorflock-figma-v1',width:rect.width,height:rect.height,background,layers};
}
/** 由用户点击确认保存到本机，不联网、不改变原稿或选区。 */
async function run(api){
  try{
    const file=await exportFrame(api);
    api.showUI(__html__,{width:320,height:206,title:'CursorFlock'});
    api.ui.onmessage=msg=>{if(msg==='close')api.closePlugin();};
    api.ui.postMessage(file);
  }catch(error){api.closePlugin(error.message);}
}
if(typeof figma!=='undefined')run(figma);
if(typeof module!=='undefined')module.exports=exportFrame;
