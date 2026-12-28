/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 轨道适配器只占用当前回放的动画帧。与 Adobe 会话分开，不轮询剪辑软件。 */
class CutPanel {
  /** 绑定导入、校准、定位和手动暂停入口。 */
  constructor(){
    this.dialog=$('cutDialog');
    this.preview=null;
    this.quality=new AdaptivePlayback(true);
    this.elapsed=0;this.running=false;this.pending=false;this.active=false;
    $('cutLink').onclick=()=>this.source?this.show():this.example();
    $('cutExample').onclick=()=>this.example();
    $('cutChoose').onclick=()=>$('cutInput').click();
    $('cutInput').onchange=e=>{this.file(e.target.files[0]);e.target.value='';};
    $('cutExit').onclick=()=>this.dialog.close();
    $('cutStart').hidden=$('cutOptions').hidden=!native;
    $('cutStart').onclick=()=>{
      if(!this.rows?.length||!native)return;
      this.run(false);this.pending=true;
      this.dialog.close();
      native.postMessage({action:'cutOverlay'});
    };
    this.dialog.onclose=()=>{
      if(this.active||this.dialog.open)return;
      this.request=(this.request||0)+1;
      this.run(false);
      if(!this.pending&&!this.active)setPlaying(this.wasPlaying);
    };
    $('cutPlay').onclick=()=>{
      if(this.elapsed>=this.duration)this.elapsed=0;
      this.run(!this.running);
    };
    $('cutScrub').oninput=e=>{
      this.run(false);this.elapsed=Number(e.target.value)/1000*this.duration;this.paint();
    };
    $('cutDuration').onchange=()=>this.restart();
    new ResizeObserver(()=>{if(this.dialog.open)this.paint();}).observe($('cutCanvas'));
  }
  /** 示例与外部草稿走同一个解析器，始终标明数据来源。 */
  example(){
    const tracks=[['video',[0,4,10,14,19,24]],['video',[2,7,12,16,22]],['text',[0,3,8,12,17,21,24]],
      ['effect',[1,8,15,23]],['audio',[0,9,16,24]]].map(([type,times])=>({
        type,segments:times.slice(1).map((end,i)=>({target_timerange:{start:times[i]*1e6,duration:(end-times[i])*1e6}}))
      }));
    this.open(JSON.stringify({tracks}),'示例轨道',0,true);
  }
  /** 本地文件仅在此处解码，不把素材信息送往其他应用。 */
  async file(file){
    if(!file)return;
    const id=this.request=(this.request||0)+1;
    try{
      if(file.size>CutTimeline.limit)throw Error('草稿超过 16 MB，请用精简时间清单');
      const text=await file.text();
      if(this.request===id)this.open(text,file.name);
    }catch(e){if(this.request===id)this.fail(e.message);}
  }
  /** 失败时撤下旧草稿，防止误把示例或上个项目送入悬浮层。 */
  fail(message){
    this.source=null;this.rows=[];this.run(false);
    $('cutStatus').textContent=message;$('cutStatus').classList.add('bad');
    $('cutContent').hidden=true;$('cutStart').disabled=true;
    this.show();
  }
  /** 数据解析完成后丢弃原文，只保留投影所需的片段时间。 */
  open(text,name,count=0,sample=false){
    this.request=(this.request||0)+1;
    try{this.source=CutTimeline.parse(text);}
    catch(e){this.fail(e.message);return;}
    this.count=count>0?Math.min(64,count):null;
    this.sample=sample;
    $('cutStatus').classList.remove('bad');
    $('cutStatus').textContent=name+'  ·  '+this.source.rows.length+' 轨  /  '+this.source.count+' 个片段  /  '+(this.source.end/1e6).toFixed(2)+' 秒';
    $('cutContent').hidden=false;$('cutLanes').open=false;
    this.rows=null;this.show();this.lanes();this.restart();
  }
  /** 弹窗期间暂停主播放器，不将时间轴混入普通任务记录。 */
  show(){
    if(!this.preview){
      this.preview=new Painter($('cutCanvas'));
      this.preview.overlay='pointers';
    }
    if(!this.dialog.open){
      this.wasPlaying=playing;setPlaying(false);
      this.dialog.showModal();
    }
    this.paint();
  }
  /** 校准列表从上到下排列，可排除折叠轨、隐藏轨和不在工作区的轨道。 */
  lanes(){
    const tracks=this.source.rows;
    $('cutRows').replaceChildren();
    tracks.forEach((track,i)=>{
      const line=document.createElement('div'),label=document.createElement('label');
      const check=document.createElement('input');
      check.type='checkbox';check.checked=track.enabled;
      check.onchange=()=>{track.enabled=check.checked;this.restart();};
      label.append(check,track.kind+' '+(track.index+1)+' · '+track.clips.length+' 段');
      label.style.color=track.color;
      line.append(label);
      const scale=document.createElement('select');
      scale.setAttribute('aria-label',label.textContent+' 相对高度');
      for(const k of [1,1.25,1.5,1.75,2,2.5,3,4])scale.add(new Option('行高 × '+k,k));
      scale.value=String(track.weight);
      scale.onchange=()=>{track.weight=Number(scale.value);this.restart();};
      line.append(scale);
      for(const step of [-1,1]){
        const button=document.createElement('button');
        button.textContent=step<0?'上移':'下移';button.disabled=!tracks[i+step];
        button.onclick=()=>{
          [tracks[i],tracks[i+step]]=[tracks[i+step],tracks[i]];
          this.lanes();this.restart();
        };
        line.append(button);
      }
      $('cutRows').append(line);
    });
  }
  /** 切换时长或布局时重建一次计划，不在逐帧渲染时排序。 */
  restart(){
    this.rows=CutTimeline.plan(this.source);
    this.duration=Number($('cutDuration').value)*1000;this.elapsed=0;
    $('cutPlay').disabled=$('cutScrub').disabled=!this.rows.length;
    $('cutStart').disabled=!this.rows.length||this.sample;
    $('cutHint').textContent=this.sample?'示例只在播放器内预览。导入自己的草稿后可在剪映或 CapCut 悬浮回放。':
      this.rows.length?'将时间轴缩放到能看见完整作品，按实际轨道从上到下校准。框选从 0 秒到最后片段末尾，排除标尺和左侧轨道名。':'请至少选中一条轨道。';
    this.run(!!this.rows.length);
    this.paint();
  }
  /** 播放器与悬浮层共用一个时钟，页面隐藏或重新框选时不计入已播放时间。 */
  run(on){
    cancelAnimationFrame(this.raf);
    this.running=on;this.last=null;this.quality.rest();
    $('cutPlay').textContent=on?'暂停':this.elapsed>=this.duration?'重播':'播放';
    if(on)this.raf=requestAnimationFrame(now=>this.tick(now));
  }
  /** 沿用主播放器性能调节，降帧只减少辅助指针。 */
  tick(now){
    if(!this.running)return;
    if(this.last!=null&&!document.hidden)this.elapsed=Math.min(this.duration,this.elapsed+Math.min(100,now-this.last));
    this.last=document.hidden?null:now;
    if(this.quality.enabled!==adaptive.enabled)this.quality.setEnabled(adaptive.enabled);
    if(this.elapsed>=this.duration||this.quality.begin(now)){
      const start=performance.now();this.paint();this.quality.record(performance.now()-start);
    }
    if(this.elapsed>=this.duration){this.run(false);return;}
    this.raf=requestAnimationFrame(t=>this.tick(t));
  }
  /** 预览绘制时间块。实际悬浮只使用时间轴的屏幕范围，无需读取屏幕。 */
  paint(){
    if(!this.source||!this.rows||!this.active&&!this.dialog.open)return;
    const p=this.active?screenPainter:this.preview;
    if(!this.active){
      p.resize(true);
      $('cutScrub').value=String(Math.round(this.elapsed/this.duration*1000));
      $('cutTime').textContent=(this.elapsed/1000).toFixed(1)+' / '+this.duration/1000+' s';
    }
    const mode=this.active?($('cutReveal').checked?'reveal':'pointers'):'preview';
    const settings=this.quality.settings({...config,count:this.count||config.count},Math.min(8,this.rows.length));
    CutTimeline.paint(p,this.rows,this.elapsed/this.duration,this.duration,settings,mode);
  }
  /** 暂停离开前台的时间轴，避免切回剪映时突然跳到片尾。 */
  focus(visible){
    if(!this.active||this.elapsed>=this.duration)return;
    this.run(visible);
  }
  /** 把播放起点绑定到用户完成框选的时刻，取消后恢复预览。 */
  overlay(on){
    if(on){
      if(!this.pending&&!this.active)return;
      this.active=true;this.pending=false;this.elapsed=0;this.run(true);
    }else if(this.pending||this.active){
      this.active=this.pending=false;this.run(false);
      this.dialog.showModal();this.paint();
    }
  }
}
