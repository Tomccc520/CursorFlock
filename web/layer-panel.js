/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 图层面板只在新增选区或回拖时更新 DOM。缩略图来自实际框选的内容。 */
class LayerPanel {
  /** 图层显隐以预览图为单位保存，切换图片时释放上一张图的缩略图。 */
  constructor(){
    this.container=document.getElementById('layerList');
    this.byPage=new WeakMap();this.hidden=new Set();this.revision=0;this.done=0;this.selected=null;
  }
  /** 按整图坐标裁切一个缩略图，显示框选名称与对应指针颜色。 */
  row(job){
    const item=document.createElement('div'),eye=document.createElement('button'),entry=document.createElement('button');
    const thumb=document.createElement('canvas'),title=document.createElement('span');
    item.className='layerRow';item.dataset.layer=job.id;
    eye.className='eye';eye.title='显示或隐藏此区域';
    eye.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="cross" d="M3 3L21 21"/></svg>';
    eye.setAttribute('aria-label','显示或隐藏'+job.label);
    eye.setAttribute('aria-pressed',!this.hidden.has(job.id));
    eye.onclick=()=>{
      if(this.hidden.has(job.id))this.hidden.delete(job.id);else this.hidden.add(job.id);
      this.revision++;
      eye.setAttribute('aria-pressed',!this.hidden.has(job.id));invalidate();
    };
    entry.className='layerEntry';entry.title='定位到「'+job.label+'」的选区';
    const im=this.image,[x,y,w,h]=job.box;
    thumb.width=84;thumb.height=54;
    const scale=Math.min(84/(w*im.width),54/(h*im.height)),tw=w*im.width*scale,th=h*im.height*scale;
    const crop=thumb.getContext('2d');
    if(job.sprite)crop.drawImage(job.sprite,(84-tw)/2,(54-th)/2,tw,th);
    else crop.drawImage(im,x*im.width,y*im.height,w*im.width,h*im.height,(84-tw)/2,(54-th)/2,tw,th);
    title.textContent=job.label;
    entry.append(thumb,title);
    entry.onclick=()=>{
      if(mode==='live'||mode==='review'&&!current()?.presentation){this.selected=job;invalidate();return;}
      setPlaying(false);setFollow(true);
      const fraction=(job.end+.00001)/this.count;
      const local=config.collaboration?Crew.seek(fraction):fraction;
      seekTo(duration*((im.pageIndex||0)+local)/(im.pageCount||1));
      this.selected=job;
    };
    item.append(eye,entry);return item;
  }
  /** 正播逐行加入，回拖时移除尚未完成的选区，避免显示未来图层。 */
  update(im,jobs,n,count){
    if(this.image!==im){
      this.release();this.image=im;
      // 每页独立保存眼睛按钮的状态，退出文稿后随页面一起回收。
      if(im.pageCount>1){
        if(!this.byPage.has(im))this.byPage.set(im,new Set());
        this.hidden=this.byPage.get(im);
      }
    }
    this.count=count;
    if(this.done===n&&this.total===jobs.length)return;
    this.total=jobs.length;
    while(this.done>n){this.container.firstElementChild.remove();this.done--;}
    while(this.done<n)this.container.prepend(this.row(jobs[this.done++]));
    this.container.scrollTop=0;
    document.getElementById('layerCount').textContent=n+' / '+jobs.length;
    if(this.selected&&this.selected.id>=n)this.selected=null;
  }
  /** 离开图片时移除界面引用，不保留上一次预览的数据。 */
  release(){
    this.image=null;this.selected=null;this.done=0;this.total=0;this.hidden=new Set();this.revision++;this.container.replaceChildren();
  }
}
