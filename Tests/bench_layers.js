/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 在独立的 web/index.html 测试窗口中调用 benchLayers()，固定时间轴，避免按屏幕刷新率封顶。 */
function benchLayers(){
  setPlaying(false);
  const tall=document.createElement('canvas');
  tall.width=220;tall.height=7300;
  const ctx=tall.getContext('2d');
  for(let y=0;y<tall.height;y+=240)ctx.drawImage(sample,0,y,220,240);
  const p=screenPainter,output=[],cfg={...config,count:64,labels:true,trails:true,boxes:true};
  /** 抽查画布的像素值，用于同一机器上的前后对照。 */
  function pixels(c){
    const data=c.getImageData(0,0,c.canvas.width,c.canvas.height).data;
    let result=0;
    for(const byte of data)result=Math.imul(result^byte,16777619);
    return result>>>0;
  }
  for(const image of [makeLongPoster(sample),tall]){
    /** 使用实际绘图、轨迹、图层列表和导航逻辑。 */
    function render(t){
      p.draw({image,frame:{agents:[]},rebuild:t,layers:true,config:cfg,clock:t*60000});
    }
    /** 计时末尾读回一个像素，等待画布提交。 */
    function pass(){
      const start=performance.now();
      for(let j=0;j<180;j++)render(j/179);
      p.c.getImageData(0,0,1,1);
      return performance.now()-start;
    }
    pass();
    const times=Array.from({length:5},pass).sort((a,b)=>a-b);
    let draws=0;
    const prototype=CanvasRenderingContext2D.prototype,draw=prototype.drawImage;
    try{
      // 单独统计缩略图画布的绘图次数，计时段不插桩。
      prototype.drawImage=function(...args){
        if(this.canvas.width===96)draws++;
        return draw.apply(this,args);
      };
      pass();
    }finally{prototype.drawImage=draw;}
    const samples=[];
    for(const t of [0,.032,.18,.26,.46,.79,1,.37,.18,1]){
      render(t);
      samples.push([p.panel.done,pixels(p.c),pixels(p.column.thumb.getContext('2d'))]);
    }
    output.push({pages:p.column.spec.count,layers:p.panel.total,draws,ms:times[2],times,samples});
  }
  return output;
}
