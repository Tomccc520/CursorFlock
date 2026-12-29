/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
const $=id=>document.getElementById(id);
const icons={
  globe:'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2c-5 5-5 15 0 20c5-5 5-15 0-20',
  external:'M5 19L19 5M6 5H19V18',
  copy:'M9 9H21V21H9Z M15 6V3H3V15H6',
  movie:'M3 4H21V20H3Z M3 9H21 M7 4L10 9 M14 4L17 9 M10 12L14 14.5L10 17Z',
  signal:'M8 8Q4 12 8 16 M16 8Q20 12 16 16 M5 5Q-1 12 5 19 M19 5Q25 12 19 19 M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
  code:'M7 7L2 12L7 17 M17 7L22 12L17 17 M14 4L10 20',
  upload:'M12 16V3M6 9L12 3L18 9M4 15V21H20V15',
  sun:'M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6.5 6.5M17.5 17.5L19 19M5 19L6.5 17.5M17.5 6.5L19 5',
  expand:'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',picture:'M3 4H21V20H3ZM4 18L10 12L14 16L16 14L21 19M15 9H16',
  play:'M7 4L20 12L7 20Z',pause:'M7 5H10V19H7ZM14 5H17V19H14Z',
  replay:'M4 4V10H10M4 10A8 8 0 1 1 5 17',loop:'M3 11V9Q3 6 6 6H20L17 3M20 6L17 9M21 13V15Q21 18 18 18H4L7 21M4 18L7 15',
  folder:'M3 5H10L12 8H21V19H3Z',minus:'M6 12H18',plus:'M6 12H18M12 6V18',lock:'M6 10H18V20H6ZM8 10V7A4 4 0 0 1 16 7V10M12 14V16',x:'M5 5L19 19M19 5L5 19',check:'M5 12L10 17L19 7'
};
/** 图标只能来自内置路径表。 */
function icon(key,size=17){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(['play','pause'].includes(key)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>';}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const mac=window.webkit?.messageHandlers?.flock;
const win=window.chrome?.webview;
const native=mac||win;
const windows=!!win||/Win/.test(navigator.platform);

// 桌面应用只向宿主发送固定入口标识，浏览器直接使用新标签页链接。
if(native)for(const link of document.querySelectorAll('a[data-project]')){
  link.addEventListener('click',event=>{
    event.preventDefault();
    native.postMessage({action:'projectLink',id:link.dataset.project});
  });
}
/** 只关闭当前播放器，外部 AI 和编辑器继续运行。 */
$('quitPlayer').onclick=()=>{
  if(native){native.postMessage({action:'quitPlayer'});return;}
  setPlaying(false);disconnect();
  if(window.opener)window.close();
  notice('播放已停止，可按 ⌘W 或 Ctrl+W 关闭此标签页');
};
let psLayer=null;
if(native){
  $('import').setAttribute('aria-label','导入图片、PSD、AI、DXF、PPTX 或 Figma 图层文件');
  $('drop').textContent='松开以导入，PSD 和 AI 文件默认在对应的 Adobe 软件里回放';
}
/** 在副本内自动回放当前画板，跟随保持独立且默认关闭。 */
$('aiLink').onclick=()=>{
  notice('正在准备 Illustrator 副本，框选一次完整绘图区后自动播放');
  native?.postMessage({action:'aiStart',count:String(config.count)});
};
$('aiLink').hidden=$('psLink').hidden=$('psWatch').hidden=$('aiWatch').hidden=!native;
/** 只读跟随 Illustrator 多个选中对象，不向宿主发送编辑命令。 */
$('aiWatch').onclick=()=>{
  native?.postMessage({action:'aiWatch',team:config.collaboration?'1':'0',count:String(config.count)});
};
/** 在本机 PS 切到前台后才读取位置，等待时允许用户取消。 */
$('psWatch').onclick=()=>{
  const watching=$('psWatch').dataset.waiting==='yes';
  native?.postMessage({action:watching?'psCancel':'psWatch',team:config.collaboration?'1':'0',count:String(config.count)});
  if(!watching)notice('请切到 Photoshop 并选择要跟随的文档，仅读取活动图层位置');
};
/** 只从桌面端主动发起，网页没有传入脚本、文件路径或文档 ID 的权限。 */
$('psLink').onclick=()=>{
  notice('正在连接 Photoshop，将在独立文档中展示当前原稿');
  native?.postMessage({action:'psStart',team:config.collaboration?'1':'0',count:String(config.count)});
};
$('overlay').hidden=!native;
$('overlay').onclick=()=>native?.postMessage({action:'overlay'});
const screenPainter=new Painter($('screen'));
const adaptive=new AdaptivePlayback(savedAdaptive());
const cutPanel=new CutPanel();
let urgentFrame=true;
const sample=makePoster();
const config={collaboration:false,follow:true,count:Swarm.defaults,pointerSize:Swarm.defaultSize,labels:true,boxes:true,trails:true};
let source={img:sample,name:'Fresh Orange.png'};
let mode='demo',playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,loop=true,ms=0,duration=Swarm.duration;
let log=Timeline.create(),lastTick=performance.now(),lastChange=lastTick,recordedImage,loadedURL,loadSerial=0;
let toastTimer,oldKey='',serial=0,dirty=true,lastPercent='',nativeWatching=false,raf,watch,selectedImage=false;
let autoAgents=true,lastUI=-Infinity,liveBuildAt=0;
let effect='rebuild',longSample,priorSource,chosenEffect;
let lastScrollImage=null,story=null;
/** 图片尺寸确定后复用分屏路径，以图像比例控制时长。 */
function layoutFor(img){
  if(img?.dxf||img?.design==='PPTX')return null;
  if(lastScrollImage!==img){lastScrollImage=img;story=ScrollStory.layout(img);}
  return story;
}
/** 单图演示逐屏展开。真实工作流随时可被下一张预览打断。 */
function previewSpan(frame,layout){
  if(!layout)return frame?.presentation?(frame.effect==='layers'?20000:Swarm.duration):6000;
  return frame?.presentation?layout.duration:Math.min(layout.duration,18000);
}
/** 仅为最后一幅重建预览留足展示时间。精华时长与原始进度不变。 */
function adjustReview(){
  if(mode!=='review'||Timeline.isDigest(pace))return;
  const last=reel.frames.at(-1);
  if(!Timeline.canBuild(last)||last.image!==loadedURL||!recordedImage)return;
  const span=previewSpan(last,layoutFor(recordedImage));
  duration=Math.max(reel.duration,last.previewAt+span);
  $('end').textContent=stamp(duration);
}
/** 根据用户选择显示长图演示或普通海报步骤。 */
function showDemo(img,layers=effect==='layers'){
  const layout=layoutFor(img);
  if(img?.design){
    const n=img.pages.length,i=DesignReplay.position(ms/duration,n).index;
    const message=(img.pages[i].elements.length-1)+' 个对象 · 近似回放'+(img.skipped?' · 全稿跳过 '+img.skipped+' 项':'');
    return {...Timeline.demo(20000*ms/duration),title:img.design+' · '+(i+1)+' / '+n,design:img.design,message};
  }
  if(img?.dxf){
    const message=img.jobs.length+' 层 · '+img.entities+' 个实体'+(img.skipped?' · 跳过 '+img.skipped+' 个不支持的实体':' · 按图层绘制');
    return {...Timeline.demo(20000*ms/duration),title:'CAD 图层',dxf:true,message};
  }
  if(img?.psd){
    const message=img.approximate?'部分蒙版、剪贴或调整层已跳过，复杂效果为近似显示':'按可见图层从底到顶展示 · 点击图层可定位';
    return {...Timeline.demo(20000*ms/duration),title:'PSD 图层',psd:true,message};
  }
  if(layers){
    const f=layout?ScrollStory.panel(layout,ms/duration):Timeline.demo(20000*ms/duration);
    return {...f,title:layout?'长图分层':'图片分层',message:layout?'第 '+(f.step+1)+' / '+layout.count+' 屏 · 边滚动边生成图层':'点击图层定位，点击眼睛预览隐藏区域'};
  }
  return layout?ScrollStory.panel(layout,ms/duration):Timeline.rebuildDemo(ms);
}
let reel={frames:[]},snapshot={frames:[]},pace='real',demoCount=Swarm.defaults;
let reportedAt=0,elapsedAtUpdate=0;
/** 显示短暂的操作反馈。 */
function notice(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3300);}
/** 只在图片变化后更新尺寸和名称。 */
function fileInfo(img,name){
  $('filename').textContent=name;$('dimensions').textContent=img?img.width+' × '+img.height:'';
  document.querySelector('.file').hidden=!img;
}
/** 记录和演示的状态来源完全分离。 */
function current(){return mode==='demo'?showDemo(source.img):mode==='live'?log.frames.at(-1):Timeline.at(reel,ms);}
let pendingSync=false;
/** WebKit 会暂停被遮挡窗口的动画帧，独立同步新事件和图片，避免切回时显示旧进度。 */
function invalidate(urgent=true){
  urgentFrame=urgentFrame||urgent;
  dirty=true;
  if(!pendingSync){
    pendingSync=true;
    queueMicrotask(()=>{
      pendingSync=false;
      syncPanel(current());
    });
  }
  if(!raf)raf=requestAnimationFrame(tick);
}
/** 使用图片对象原始尺寸，避免 CSS 影响位置。 */
function decode(data){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>img.width*img.height>64000000?reject(Error('图片超过 6400 万像素，请缩小后再试')):resolve(img);
    img.onerror=()=>reject(Error('无法解码图片'));
    img.src=data;
  });
}
/** 异步加载事件图，使用序号丢弃迟到的旧帧。 */
function updatePreview(url){
  if(url===loadedURL)return;
  loadedURL=url;const key=++loadSerial;recordedImage=null;
  if(!url){fileInfo(selectedImage&&!current()?.standalone?source.img:null,source.name);return;}
  decode(url).then(img=>{
    if(key!==loadSerial)return;
    recordedImage=img;adjustReview();fileInfo(img,'任务预览');invalidate();
  }).catch(e=>{if(key===loadSerial)notice(e.message);});
}
/** 桌面端与网页共用调节逻辑，无法使用本地存储时默认开启。 */
function savedAdaptive(){
  if(mac)return window.flockAdaptive!==false;
  try{return localStorage.getItem('cursorflock.adaptive')!=='false';}
  catch{return true;}
}
/** 只显示档位目标，避免把设定的帧率当成实测数据。 */
function showQuality(){
  const status=$('quality');
  status.dataset.level=adaptive.enabled?String(adaptive.level):'off';
  status.textContent=adaptive.enabled?['流畅','均衡 · 30 帧','轻量 · 20 帧'][adaptive.level]:'已关闭';
}
/** 保存开关本身，自动降档不覆盖用户选择，也不会写入任务记录。 */
function changeAdaptive(){
  const value=$('adaptive').checked;
  adaptive.setEnabled(value);
  showQuality();invalidate();
  if(mac){mac.postMessage({action:'adaptivePlayback',value});return;}
  try{localStorage.setItem('cursorflock.adaptive',String(value));}
  catch{ /* 本次会话仍然可用。 */ }
}
/** 恢复本机指针偏好，隐私模式不允许读取存储时仍可在会话内调节。 */
function savedPointerSize(){
  if(mac)return window.flockPointerSize;
  try{return localStorage.getItem('cursorflock.pointerSize');}
  catch{return Swarm.defaultSize;}
}
/** 只在松开滑块或按下重置时保存，不把显示偏好写入任务记录。 */
function savePointerSize(){
  if(mac){mac.postMessage({action:'pointerSize',value:config.pointerSize});return;}
  try{localStorage.setItem('cursorflock.pointerSize',String(config.pointerSize));}
  catch{ /* 本次播放继续使用当前大小。 */ }
}
/** 拖动中立即重绘静止帧，保持播放位置和鼠标数量。 */
function updatePointerSize(value){
  const size=config.pointerSize=Swarm.pointerSize(value);
  const input=$('pointerSize');
  input.value=size;
  input.style.setProperty('--at',(size-Number(input.min))*100/(input.max-input.min)+'%');
  input.setAttribute('aria-valuetext',size+'%');
  $('pointerValue').textContent=size+'%';
  $('resetSize').disabled=size===Swarm.defaultSize;
  invalidate();
}
/** 更新协作指针的颜色和可见数量上限。 */
function updateCount(n){
  config.count=clamp(n,1,Swarm.limit);$('count').textContent=config.count;
  for(const button of $('density').children)button.setAttribute('aria-pressed',Number(button.dataset.count)===config.count);
  $('less').disabled=config.count===1;$('more').disabled=config.count===Swarm.limit;
  $('swatches').innerHTML=tones.slice(0,Math.min(config.count,palette.length)).map(color=>'<span style="color:'+color+'"><svg width="16" height="16" viewBox="-1 -1 25 26"><path fill="currentColor" d="'+arrow+'"/></svg></span>').join('');
  invalidate();
}
/** 格式化相对时间。 */
function stamp(time){
  const parts=[Math.floor(time/60000)%60,Math.floor(time/1000)%60];
  if(time>=3600000)parts.unshift(Math.floor(time/3600000));
  return parts.map(x=>String(x).padStart(2,'0')).join(':');
}
/** 真实计时独立于动画时钟。停留在某一阶段时，不自行增加进度。 */
function showTiming(){
  const reviewMode=mode==='review', latest=log.frames.at(-1);
  $('timing').hidden=mode==='demo'||!latest||latest.presentation;
  $('live').classList.toggle('hasUpdates',reviewMode&&log.frames.length>snapshot.frames.length);
  if(mode==='demo'||!latest)return;
  if(reviewMode){
    const last=snapshot.frames.at(-1);
    $('timing').textContent='原长 '+stamp(last.t)+' · 展示 '+reel.frames.length+' / '+snapshot.frames.length+' 个节点'+
      (log.frames.length>snapshot.frames.length?' · 实时任务有更新':'');
    return;
  }
  const elapsed=latest.terminal||!reportedAt?latest.t:elapsedAtUpdate+Math.max(0,performance.now()-reportedAt);
  const silence=elapsed-latest.t;
  $('timing').textContent=(latest.terminal?'任务用时 ':'已计时 ')+stamp(elapsed)+
    (silence>=10000?' · 上次更新在 '+Math.floor(silence/1000)+' 秒前':'');
}
/** 处理播放、暂停和播放结束。 */
function setPlaying(on){
  playing=on;$('play').innerHTML=icon(on?'pause':'play',18);$('play').setAttribute('aria-label',on?'暂停':'播放');
  lastTick=performance.now();invalidate();
}
/** 跳转到演示或记录的指定位置。 */
function seekTo(t){screenPainter.panel.selected=null;ms=clamp(t,0,duration);lastTick=performance.now();invalidate();}
/** 回放使用独立快照。后台追加事件时，正在查看的进度条不会抖动。 */
function review(nextPace=Timeline.defaultPace(log)){
  if(!log.frames.length)return;
  snapshot={frames:log.frames.slice()};
  mode='review';setPace(nextPace);
  seekTo(0);setPlaying(true);updateMode();
}
/** 首播和切换节奏共用同一段时长计算。 */
function setPace(next){
  pace=next;reel=Timeline.reelFor(snapshot,pace);
  duration=reel.duration;adjustReview();
}
/** 按事件序号二分定位，跳过的节点停在最近的已发生事件。 */
function changePace(){
  const i=Timeline.indexAt(reel,ms);
  const old=reel.frames[i],end=reel.frames[i+1]?.t??duration;
  const ratio=old?clamp((ms-old.t)/Math.max(1,end-old.t),0,1):0;
  setPace($('pace').value);
  if(!old){seekTo(0);updateMode();return;}
  const j=Timeline.indexAt(reel,old.sourceIndex,'sourceIndex');
  const from=reel.frames[j],to=reel.frames[j+1]?.t??duration;
  seekTo(from.t+(from.sourceIndex===old.sourceIndex?(to-from.t)*ratio:0));updateMode();
}
/** 切换视图时重置过期指针和任务信息。 */
function updateMode(){
  const live=mode==='live',demo=mode==='demo',idle=live&&!log.frames.length;
  $('demo').setAttribute('aria-pressed',demo);$('live').setAttribute('aria-pressed',!demo);
  $('bar').hidden=live;$('events').hidden=!live;$('onboard').hidden=!idle;
  $('pace').hidden=mode!=='review'||current()?.presentation===true;$('pace').value=pace;
  const timed=demo&&(source.img.design||source.img.dxf);
  $('objectTime').hidden=!timed;
  if(timed)$('objectTime').value=String(duration/1000);
  const pages=demo&&source.img.pages?.length||0,jump=$('slideJump');
  jump.hidden=pages<2;
  if(pages>1&&jump.options.length!==pages){
    jump.replaceChildren(...Array.from({length:pages},(_,i)=>new Option('第 '+(i+1)+' 页',String(i))));
  }
  $('liveTab').textContent=mode==='review'?'回到实时':'实时任务';
  $('review').textContent=log.frames.at(-1)?.t>60000?'精华回放':'回放';
  if(mode!=='review')snapshot={frames:[]};
  showTiming();
  $('save').disabled=!log.frames.length;$('review').disabled=!log.frames.length;
  $('vision').hidden=!mac||hasLayers(source.img);$('end').textContent=stamp(duration);
  $('summary').textContent=idle?'等待开始事件':log.frames.length+' 条记录';
  $('privacy').textContent=demo&&hasLayers(source.img)?'图层顺序演示 · 原件未修改':current()?.presentation?'成图演示 · 原图未修改':demo?'本机演示 · 不生成 PSD':live?'进度由任务提供':Timeline.isDigest(pace)?'精华回放 · 原记录已保留':pace==='guide'?'讲解节奏 · 已调整停留时长':'回放使用记录时间';
  $('effect').hidden=!demo||hasLayers(source.img);$('longSample').hidden=!demo;
  $('longSample').textContent=longSample&&source.img===longSample?'返回原图':'长图示例';
  if(demo)updateCount(demoCount);
  else if(autoAgents)updateCount(desiredCount(current()));
  $('import').title=native?'支持 PPTX、Figma 画框清单和 DXF。AI 文件在 Illustrator 自动回放。PSD 默认在 Photoshop 回放，按住 Shift 点击可在播放器内预览':demo?'导入 PPTX、Figma 清单、DXF、PSD 或图片':'导入 PPTX、Figma 清单、DXF、PSD 或图片并切换到流程演示';
  $('waiting').textContent=mac?'打开后台写入的任务文件，或用当前图片试试本机识别。':'打开正在写入的任务文件，或拖入已保存的记录。';
  oldKey='';lastPercent='';
  if(!demo&&recordedImage&&current()?.image===loadedURL)fileInfo(recordedImage,'任务预览');
  else fileInfo(demo||selectedImage&&!current()?.standalone?source.img:null,source.name);
  invalidate();
}
/** 停止读取本地文件，不会终止外部生成任务。 */
function disconnect(){
  serial++;clearInterval(watch);
  if(nativeWatching)native?.postMessage({action:'stop'});
  nativeWatching=false;
}
/** 切回演示不丢失刚才导入的原图。 */
function demo(){
  mode='demo';duration=source.img.duration??layoutFor(source.img)?.duration??(effect==='rebuild'?Swarm.duration:20000);reel={frames:[]};autoAgents=true;
  updatePreview(undefined);seekTo(0);setPlaying(true);updateMode();
}
/** 等待外部任务；进入该状态不会创建演示事件。 */
function live(){
  if(mode==='live')return;
  designRequest++;
  mode='live';reel={frames:[]};setPlaying(false);updateMode();
}
/** 只有明确新建才释放上一份任务记录。 */
function newTask(){
  disconnect();log=Timeline.create();reel={frames:[]};autoAgents=true;mode='live';updatePreview(undefined);setPlaying(false);updateMode();
}
/** 只列出当前时间之前最近的 24 次图层上报，点击可回到对应预览。 */
function layerHistory(index){
  const frames=mode==='review'?snapshot.frames:log.frames;
  const steps=$('steps');
  while(index!=null&&steps.childElementCount<24){
    const item=frames[index],button=document.createElement('button'),name=document.createElement('span');
    const time=document.createElement('small');
    time.textContent=stamp(item.t);name.textContent=item.layerName;
    button.className=steps.childElementCount?'step done':'step active';
    button.title=item.layerName+' · '+item.message;
    const target=mode==='review'?reel.frames.find(frame=>frame.sourceIndex===index):null;
    button.disabled=!target;
    if(target)button.onclick=()=>{setPlaying(false);seekTo(target.t);};
    button.append(time,name);steps.append(button);
    index=item.previousLayer;
  }
  steps.scrollTop=0;
}
/** 步骤列表只在阶段改变时重建，避免每帧触发布局。 */
function sidebar(f){
  const replay=mode==='review',isDemo=mode==='demo';
  const key=[mode,pace,f?.layerIndex,f?.step,f?.type,f?.title,f?.steps.join('|')].join('/');
  if(oldKey!==key){
    oldKey=key;$('steps').replaceChildren();$('title').textContent=f?.title||'实时任务';
    $('tag').dataset.mode=f?.type==='error'?'error':mode;
    $('tag').lastElementChild.textContent=config.collaboration&&f?.type!=='error'?(f?.psd?'PSD · 协作回放':isDemo||f?.presentation?'协作展示 · 模拟':'协作展示 · 指针示意'):f?.psd?'PSD · 可见图层':isDemo?(effect==='layers'?'分层演示 · 模拟':f.story?'长图重建 · 演示':effect==='rebuild'?'群鼠重建 · 演示':'模拟演示'):f?.presentation?(f.effect==='layers'?'分层演示 · 模拟':'成图重建 · 演示'):replay?(Timeline.isDigest(pace)?pace+' 秒精华回放':pace==='guide'?'任务回放 · 讲解':'任务回放'):!f?'等待连接':f.type==='done'?'任务完成':f.type==='error'?'任务失败':'实时任务';
    if(f?.design)$('tag').lastElementChild.textContent=f.design+' · 对象回放';
    if(f?.dxf)$('tag').lastElementChild.textContent='DXF · 分层回放';
    if(f?.layerIndex!=null){
      layerHistory(f.layerIndex);
      if(f.type!=='error')$('tag').lastElementChild.textContent=replay?'图层记录 · 回放':f.terminal?'图层记录 · 完成':'图层记录 · 实时';
    }else for(const [i,s] of (f?.steps || []).entries()){
      const b=document.createElement('button'),em=document.createElement('em'),span=document.createElement('span');
      const done=f.type==='done'||i<f.step;
      b.className='step '+(done?'done':i===f.step?'active':'');
      if(done)em.innerHTML=icon('check',14);else em.textContent=i+1;
      span.textContent=s;b.append(em,span);
      const target=isDemo||f.presentation?i*duration/f.steps.length:reel.stepTimes?.[i];
      b.disabled=mode==='live'||target==null;b.onclick=()=>seekTo(target);$('steps').append(b);
    }
    const active=$('steps').children[f?.step??0];
    if(f?.layerIndex==null&&active&&!$('steps').hidden&&f.steps.length>5)$('steps').scrollTop=Math.max(0,(f.step-2)*active.offsetHeight);
  }
  const p=f?.progress;
  const pc=p==null?(f?'处理中':'—'):f?.type!=='done'&&p===100?'收尾中':Math.floor(p)+'%';
  const display=f?.type==='error'?'已停止':pc;
  if(lastPercent!==display){
    lastPercent=display;$('percent').textContent=display;$('progress').style.width=(p||0)+'%';
    $('progress').classList.toggle('unknown',!!f&&p==null&&!f.terminal);
  }
  const desc=f?.message||'尚未收到任务，进度不会自动前进。';
  if($('detail').textContent!==desc)$('detail').textContent=desc;
  $('detail').classList.toggle('error',f?.type==='error');
}
/** 优先使用 AI 请求的数量。没有指定数量时，至少容纳所有真实定位。 */
function desiredCount(frame){
  return frame?.cursorCount??Math.max(Swarm.defaults,frame?.agents.length||0);
}
/** 面板和预览解码由任务事件驱动，画布按屏幕刷新率绘制。 */
function syncPanel(f){
  if(mode==='demo'&&source.img.pages?.length>1&&!$('slideJump').hidden){
    const index=DesignReplay.position(ms/duration,source.img.pages.length).index;
    if($('slideJump').selectedIndex!==index)$('slideJump').selectedIndex=index;
  }
  const layers=mode==='demo'?effect==='layers':(config.collaboration||f?.effect==='layers')&&Timeline.canBuild(f);
  $('steps').hidden=layers;$('layerStack').hidden=!layers;
  sidebar(mode==='review'&&f?.presentation?{...showDemo(recordedImage,layers),effect:f.effect,presentation:true}:f);
  const img=mode==='demo'?source.img:f?.image?recordedImage:selectedImage&&!f?.standalone?source.img:null;
  const canFollow=layoutFor(img)&&(mode==='demo'?true:Timeline.canBuild(f)||f?.agents.length||f?.focusY!=null);
  $('follow').hidden=!canFollow;
  if(mode==='demo'&&canFollow&&!priorSource)$('longSample').hidden=true;
  const hint=$('agentHint');
  hint.hidden=mode==='demo'||!f||f.presentation;
  if(mode==='demo')return;
  updatePreview(f?.image);
  if(autoAgents&&config.count!==desiredCount(f))updateCount(desiredCount(f));
  if(hint.hidden)return;
  const real=f.agents.length;
  const desc=real?('实际定位 '+Math.min(config.count,real)+' / '+real+(config.count>real?' · 其余指针辅助展示':'')):
    (f.focusY!=null?'长图跟随 · 工作位置 '+Math.round(f.focusY*100)+'%':Timeline.canBuild(f)?'图片重建为演示 · 进度由任务提供':'指针仅展示状态 · 暂无定位');
  if(hint.textContent!==desc)hint.textContent=desc;
}
/** 根据系统刷新节拍绘制，每个回调至多绘制一次。面板文字与滑条单独限频。 */
function tick(now){
  raf=0;
  if(document.hidden||cutPanel.active)return;
  const liveMode=mode==='live';
  const linked=psLayer&&screenPainter.overlay==='pointers';
  if(!dirty&&!playing&&!liveMode&&!linked)return;
  const level=adaptive.level;
  if(!adaptive.begin(now,urgentFrame||(!linked&&!playing&&!liveMode))){
    raf=requestAnimationFrame(tick);
    return;
  }
  if(level!==adaptive.level)showQuality();
  urgentFrame=false;
  const started=performance.now();
  if(linked){
    if(psLayer.finished){
      const progress=config.collaboration?(now-psLayer.finishAt)/780:1;
      if(Crew.leave(screenPainter,progress)){
        adaptive.record(performance.now()-started);
        raf=requestAnimationFrame(tick);
      }else adaptive.rest();
      return;
    }
    const view=adaptive.settings({...config,count:psLayer.count,studio:config.collaboration&&!psLayer.illustrator,speed:Number($('speed').value)},1);
    if(psLayer.live){
      if(!psLayer.draw(screenPainter,now,view)){adaptive.rest();return;}
    }else psLayer.draw(screenPainter,now,view,(mode='')=>native.postMessage({action:'psNext',mode}));
    adaptive.record(performance.now()-started);
    if(!raf&&(!psLayer.sent||config.collaboration))raf=requestAnimationFrame(tick);
    return;
  }
  if(playing&&mode!=='live'){
    ms+=Math.max(0,now-lastTick)*Number($('speed').value);
    if(ms>=duration){if(loop)ms%=duration;else{ms=duration;setPlaying(false);}}
  }
  lastTick=now;
  const f=current(),demoMode=mode==='demo';
  const panel=dirty||now-lastUI>=50||ms>=duration||mode==='review'&&f?.image!==loadedURL;
  dirty=false;
  if(!liveMode&&panel){
    lastUI=now;
    syncPanel(f);
    $('seek').value=10000*ms/duration;$('seek').style.setProperty('--at',100*ms/duration+'%');
    if($('now').textContent!==stamp(ms))$('now').textContent=stamp(ms);
  }
  const image=demoMode?source.img:f?.image?recordedImage:selectedImage&&!f?.standalone?source.img:null;
  const idx=demoMode?-1:liveMode?log.frames.length-1:Timeline.indexAt(reel,ms);
  const delta=liveMode?now-lastChange:ms-(f?.t||0);
  const motionClock=liveMode?(f?.terminal?lastChange:now):ms;
  const buildNow=liveMode?(f?.previewAt??0)+Math.max(0,now-liveBuildAt):ms;
  const rebuild=demoMode?ms/duration:Timeline.buildTime(f,buildNow,liveMode?Infinity:duration,previewSpan(f,layoutFor(image)));
  const layers=demoMode?effect==='layers':(config.collaboration||f?.effect==='layers')&&rebuild!=null;
  if(playing&&screenPainter.panel.selected)screenPainter.panel.selected=null;
  const view=adaptive.settings(config,f?.agents.length||0);
  screenPainter.draw({image,rebuild,layers,frame:f,config:view,clock:motionClock,
    previous:(liveMode?log:reel).frames[idx-1],lerp:delta/380,focus:document.body.classList.contains('focus')});
  adaptive.record(performance.now()-started);
  if(raf)return;
  if(playing||liveMode&&Timeline.animateLive(f,rebuild,delta,screenPainter.overlay==='pointers',view))
    raf=requestAnimationFrame(tick);
  else adaptive.rest();
}
/** 文件自带的真实图层使用专用回放，不调用图像分块和系统识别。 */
function hasLayers(img){return !!(img.psd||img.dxf||img.design);}
let designRequest=0;
/** 只提交最近一次打开的文档，忽略过期的解压和图片解码结果。 */
async function openDesign(input,name,count){
  const token=++designRequest;
  try{
    const file=typeof input!=='string';
    if(file&&input.size>DesignReplay.limit)throw Error('请选择 32 MB 内的设计文件');
    notice('正在读取本机设计对象…');
    const data=/\.pptx$/i.test(name)
      ?await Pptx.parse(file?new Uint8Array(await input.arrayBuffer()):DesignReplay.binary(input))
      :DesignReplay.figma(file?await input.text():input);
    if(token!==designRequest)return;
    const doc=await DesignReplay.build(data);
    if(token!==designRequest)return;
    disconnect();
    demoCount=Number.isInteger(count)&&count>=1&&count<=64?count:34;
    setCrew(true,false);setSource(doc,name);demo();
    notice(doc.design+' · '+doc.pages.length+' 页 · '+doc.pages.reduce((n,p)=>n+p.elements.length-1,0)+' 个对象');
  }catch(error){if(token===designRequest)importFailure(name,error);}
}
/** 导入二维 CAD 线稿，切换到按轨迹绘制的协作模式。 */
function openDxf(text,name,count){
  try{
    const drawing=Dxf.read(text);
    if(Number.isInteger(count)&&count>=1&&count<=64)demoCount=count;
    setCrew(true,false);setSource(drawing,name);demo();
  }catch(error){importFailure(name,error);}
}
/** 首次导入长图优先显示分层，用户手选效果后保留选择。 */
function setSource(img,name){
  designRequest++;
  priorSource=null;source={img,name};selectedImage=!hasLayers(img);
  effect=hasLayers(img)?'layers':chosenEffect??(ScrollStory.layout(img)?'layers':'rebuild');
  $('effect').value=effect;setFollow(true);
}
/** 导入本地图片，不发送到远端。 */
async function importImage(file){
  if(!file)return;
  if(/\.dxf$/i.test(file.name)){
    if(file.size>Dxf.limit)throw Error('请选择 8 MB 内的文本 DXF');
    openDxf(await file.text(),file.name);return;
  }
  if(/\.psd$/i.test(file.name)){
    if(file.size>32*1024*1024)throw Error('请选择 32 MB 内的 PSD');
    setSource(PsdLayers.read(await file.arrayBuffer()),file.name);demo();return;
  }
  if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>32*1024*1024)throw Error('请选择 32 MB 内的 JPG、PNG、WebP 或 GIF');
  const url=URL.createObjectURL(file);
  try{
    const img=await decode(url);setSource(img,file.name);
    demo();
  }finally{URL.revokeObjectURL(url);}
}
/** 接收后台事件，终态出现之前不把任务判断为成功。 */
function accept(lines,reset=false,fromDisk=false){
  const previous=log.frames.at(-1);
  const historical=reset&&fromDisk&&lines.trim().length>0;
  const next=historical?Timeline.read(lines):reset?Timeline.create():log;
  if(!historical)for(const line of lines.split(/\r?\n/)){
    if(!line.trim())continue;
    Timeline.append(next,JSON.parse(line));
  }
  if(historical&&next.frames.length)next.started=Date.now()-next.frames.at(-1).t;
  if(reset&&next.frames[0]?.collaboration!==undefined)setCrew(next.frames[0].collaboration,false);
  if(reset){if(psLayer?.finished)psLayer=null;log=next;reel={frames:[]};autoAgents=true;mode='live';setPlaying(false);updateMode();}
  const f=log.frames.at(-1);
  if(reset||previous?.previewIndex!==f?.previewIndex)liveBuildAt=performance.now();
  if(lines.trim()&&f){
    reportedAt=performance.now();elapsedAtUpdate=f.t;
    $('review').textContent=f.t>60000?'精华回放':'回放';
    showTiming();
  }
  if(mode!=='live')return;

  if(f?.terminal&&!reset&&screenPainter.overlay==='pointers'&&config.collaboration&&screenPainter.lastCrew?.length){
    window.Flock.psFrame('','',config.count);
  }
  lastChange=performance.now();$('onboard').hidden=!!f;$('save').disabled=$('review').disabled=!f;
  $('summary').textContent=f?log.frames.length+' 条记录 · '+(f.terminal?(f.type==='done'?'已完成':'失败'):'跟随中'):'已连接，等待首条事件';
  // 高频工作位置合并到下一次绘制，开始、终态和新图片仍立即刷新。
  invalidate(reset||!!f?.terminal||previous?.previewIndex!==f?.previewIndex);
}
/** 读取已保存记录，失败时保留当前画面。 */
async function loadRecord(file){
  if(!file)return;
  if(file.size>Timeline.maxBytes)throw Error('记录超过 32 MB');
  const next=Timeline.read(await file.text());
  disconnect();log=next;reportedAt=0;autoAgents=true;review();
}
/** 在支持文件句柄的浏览器中，增量读取完整行并保留最后的半行。 */
async function watchFile(handle){
  disconnect();const key=serial;
  let offset=0,busy=false,buffer='',decoder=new TextDecoder(),initial=true;
  /** 只读取新增字节，自动识别已经完成的任务。 */
  async function readNew(){
    if(busy||key!==serial)return;
    busy=true;
    try{
      const file=await handle.getFile();
      if(file.size>Timeline.maxBytes || file.size<offset)throw Error('记录过大或已被截断，请重新连接');
      if(file.size===offset&&!initial)return;
      const data=await file.slice(offset).arrayBuffer();
      if(key!==serial)return;
      buffer+=decoder.decode(data,{stream:true});offset=file.size;
      let last=buffer.lastIndexOf('\n')+1;
      if(buffer.length>last){
        try{const e=JSON.parse(buffer.slice(last));if(['done','error'].includes(e.type))last=buffer.length;}catch{}
      }
      accept(buffer.slice(0,last),initial,initial);buffer=buffer.slice(last);
      if(log.frames.at(-1)?.terminal){clearInterval(watch);if(initial)review();}
      initial=false;
    }catch(e){if(key===serial){clearInterval(watch);fail(e.message);}}
    finally{busy=false;}
  }
  watch=setInterval(readNew,300);await readNew();
}
/** 选择本地事件流，兼容不支持持续文件访问的浏览器。 */
async function choose(){
  $('help').close();
  if(native){native.postMessage({action:'open'});return;}
  if(window.showOpenFilePicker){
    try{const [handle]=await showOpenFilePicker({types:[{description:'任务记录',accept:{'application/json':['.jsonl','.ndjson','.flock']}}]});await watchFile(handle);return;}
    catch(e){if(e.name==='AbortError')return;}
  }
  notice('此浏览器支持导入回放，持续跟随请使用桌面版或 Chrome');$('logfile').click();
}
/** 明确告知用户连接中断，不伪造结束事件。 */
function fail(message){
  notice(message);$('summary').textContent='读取中断 · '+message;$('waiting').textContent=message;
}
/** 将当前画面缩放到识别开销可控的尺寸，再交给系统 Vision。 */
function analyze(){
  const img=source.img,scale=Math.min(1,1400/Math.max(img.width,img.height));
  const temp=document.createElement('canvas');temp.width=Math.max(1,Math.round(img.width*scale));temp.height=Math.max(1,Math.round(img.height*scale));
  temp.getContext('2d').drawImage(img,0,0,temp.width,temp.height);
  mac.postMessage({action:'vision',image:temp.toDataURL('image/jpeg',.9)});
}
/** 原生端只传递经过本地读取的字符串，不执行文件中的代码。 */
window.Flock={
  updates:native?ReleaseNotice.create($,{mac:!!mac,post:message=>native.postMessage(message)}):null,
  /** 等待 PS 切到前台时保留取消入口，退出后恢复正常控件。 */
  psWaiting(active){
    $('cutLink').disabled=active;
    $('psWatch').dataset.waiting=active?'yes':'no';
    $('psWatch').textContent=active?'取消跟随':'PS 跟随';
    $('aiLink').disabled=$('psLink').disabled=$('aiWatch').disabled=active;
    $('overlay').disabled=active;
  },
  /** 跟随帧只绘制透明指针，与修改演示副本的回放回调分离。 */
  psObserve(label,region,count,illustrator=false){
    if(!psLayer?.live)psLayer=new PhotoshopFollow(count);
    psLayer.illustrator=illustrator;
    psLayer.collaboration=config.collaboration;
    if(psLayer.observe(label,region,performance.now()))invalidate();
  },
  /** 收到设计软件的确认才更换选框。完成后清空所有虚拟指针，保留原生画布。 */
  psFrame(label,region,count,preview='',illustrator=false){
    if(region&&!psLayer)setCrew(region.split(';')[1]?.includes(',')===true,false);
    if(region&&psLayer instanceof PhotoshopPass.Movie){
      try{psLayer.confirm(region);invalidate();}
      catch(error){notice(error.message);native.postMessage({action:'restorePlayer'});}
      return;
    }
    let assets=psLayer?.assets,movie=null;
    if(region&&preview){
      // 演示原件最多解码 2400 万个图层像素，复杂文件只显示指针，由 PS 显示最终图层。
      try{
        const source=PsdLayers.fromURL(preview,24000000);
        assets=source.approximate?null:source.elements;
        if(config.collaboration)movie=PhotoshopPass.Movie.open(source,region,count);
      }catch{assets=null;}
    }
    psLayer=region?(movie||new PhotoshopPass(label,region,count,psLayer,assets)):{finished:true,finishAt:performance.now()};
    if(region&&illustrator)psLayer.span=Math.max(620,psLayer.span+280);
    invalidate();
  },
  /** 复用实时任务和回放。只在进入演示时从头播放，退出后恢复原有布局。 */
  overlay(style){
    const cut=style==='cut';
    if(cut)style='pointers';
    if(!style){psLayer=null;screenPainter.lastCrew=null;window.Flock.psWaiting(false);}
    screenPainter.overlay=style;
    document.body.classList.toggle('overlay',!!style);
    document.body.classList.toggle('pointers',style==='pointers');
    screenPainter.resize();
    screenPainter.column.reset();
    screenPainter.paper.prepare(null);
    screenPainter.c.clearRect(0,0,screenPainter.w,screenPainter.h);
    if(cut||!style)cutPanel.overlay(cut);
    if(style&&!cut&&!psLayer&&mode!=='live'){seekTo(0);setPlaying(true);}
    invalidate();
  },
  receive(text,reset=false,replay=false){
    try{
      if(reset){nativeWatching=false;disconnect();nativeWatching=true;}
      accept(text,reset,replay);
      if(replay&&log.frames.at(-1)?.terminal)review();
    }catch(e){disconnect();fail('事件解析失败 · '+e.message);}
  },
  fail,
  async openImage(data,name,runVision=false,count=0){
    try{
      const img=/\.psd$/i.test(name)?PsdLayers.fromURL(data):await decode(data);
      if(img.psd&&Number.isInteger(count)&&count>=1&&count<=64)demoCount=count;
      setSource(img,name);
      if(runVision&&!img.psd){newTask();analyze();}else demo();
    }catch(e){importFailure(name,e);}
  }
};
/** 下载当前记录，保存的内容可能包含预览图。 */
function save(){
  const text=log.lines.join('\n')+'\n';
  if(native){native.postMessage({action:'save',text});return;}
  const url=URL.createObjectURL(new Blob([text],{type:'application/x-ndjson'})),a=document.createElement('a');
  a.download='CursorFlock.jsonl';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
/** 专注模式隐藏所有不参与录屏的界面。 */
function focusMode(){document.body.classList.toggle('focus');screenPainter.resize();invalidate();}
/** PSD 导入失败时暂停旧演示，避免用户把样例动画误认为本次结果。 */
function importFailure(name,error){
  if(/\.(psd|dxf|pptx|flockfig\.json)$/i.test(name)){
    if(mode!=='live')setPlaying(false);
    native?.postMessage({action:'restorePlayer'});
  }
  notice(error.message);
}
/** 统一处理拖放及粘贴的文件。 */
function handleFile(file){
  designRequest++;
  if(/\.(pptx|flockfig\.json)$/i.test(file?.name))return openDesign(file,file.name);
  if(/\.(ppt|fig)$/i.test(file?.name))return notice('请使用 .pptx 或 Figma 插件导出的 .flockfig.json');
  if(/\.json$/i.test(file?.name))return cutPanel.file(file);
  if(/\.dwg$/i.test(file?.name))return notice('请从 CAD 导出文本 DXF 后再导入');
  if(/\.ai$/i.test(file?.name))return notice('请用桌面版的导入按钮选择 .ai，在 Illustrator 中自动回放');
  if(!file)return;
  (/\.(jsonl|ndjson|flock)$/i.test(file.name)?loadRecord(file):importImage(file)).catch(e=>importFailure(file.name,e));
}
/** 一键体验长图，再次点击恢复先前图片，不替换任务记录。 */
$('longSample').onclick=()=>{
  if(priorSource){source=priorSource;priorSource=null;}
  else{
    priorSource=source;
    if(!longSample)longSample=makeLongPoster(sample);
    source={img:longSample,name:'Orange · 商品详情页'};
  }
  setFollow(true);effect=priorSource||hasLayers(source.img)?'layers':(chosenEffect??(ScrollStory.layout(source.img)?'layers':'rebuild'));$('effect').value=effect;demo();
};
/** 切换视窗只改变观察方式，不改变真实进度和时间。 */
function setFollow(value){
  config.follow=value;
  $('follow').textContent=value?'查看全图':'跟随指针';
  $('follow').setAttribute('aria-pressed',value);invalidate();
}
$('follow').onclick=()=>setFollow(!config.follow);
/** 仅手动导航独立演示，实时事件和工作流回放始终按上报的坐标定位。 */
function interactiveStory(){
  if(!config.follow||mode==='live'||mode==='review'&&!current()?.presentation)return null;
  return screenPainter.column.image&&screenPainter.column.spec.count>1?screenPainter.column.spec:null;
}
/** 选择小地图中的某一屏，跳到该屏展示关键区域的时刻。 */
$('screen').addEventListener('click',event=>{
  const spec=interactiveStory(),nav=screenPainter.column.nav;
  if(!spec||!nav||event.offsetX<nav.x-8||event.offsetX>nav.x+nav.w+8||event.offsetY<nav.y||event.offsetY>nav.y+nav.h)return;
  const n=clamp(Math.round(((event.offsetY-nav.y)/nav.h-spec.visible/2)/spec.step),0,spec.count-1);
  const column=screenPainter.column;
  if(column.image.psd||column.image.objectLayer){
    const center=n*spec.step+spec.visible/2;
    const nearest=column.layerJobs().reduce((best,job)=>Math.abs(job.box[1]+job.box[3]/2-center)<Math.abs(best.box[1]+best.box[3]/2-center)?job:best);
    const fraction=(nearest.end+.00001)/spec.count;
    const local=config.collaboration?Crew.seek(fraction):fraction;
    seekTo(duration*((column.image.pageIndex||0)+local)/(column.image.pageCount||1));return;
  }
  const fraction=(n+.54)/spec.count;
  seekTo(duration*(config.collaboration?Crew.seek(fraction):fraction));
});
/** 触控板上下滚动可快速细看长图，松手后由用户决定何时继续。 */
$('screen').addEventListener('wheel',event=>{
  const spec=interactiveStory();
  if(!spec||event.ctrlKey||!event.deltaY)return;
  event.preventDefault();
  if(playing)setPlaying(false);
  const delta=event.deltaY*(event.deltaMode===1?20:event.deltaMode===2?screenPainter.h:1);
  seekTo(ms+delta*duration/(spec.count*screenPainter.column.h));
},{passive:false});
$('demo').onclick=demo;$('live').onclick=live;
const copyStates=new WeakMap();
/** 切换场景时清除上一句的复制反馈，防止把新提示词误显示成已复制。 */
function clearCopyState(button){
  const state=copyStates.get(button);
  if(!state)return;
  clearTimeout(state.timer);
  state.caption.textContent=state.label;
  copyStates.delete(button);
}
/** 桌面端交给本机剪贴板，浏览器受限时选中文字供快捷键复制。 */
async function copyGuideText(button,source,suffix=''){
  clearCopyState(button);
  const text=source.textContent+suffix;
  const caption=button.querySelector('span')||button;
  const state={caption,label:caption.textContent};
  copyStates.set(button,state);
  let feedback='已复制';
  try{
    if(native)native.postMessage({action:'copy',text});
    else await navigator.clipboard.writeText(text);
  }catch{
    if(copyStates.get(button)!==state)return;
    const range=document.createRange();
    range.selectNodeContents(source);
    getSelection().removeAllRanges();getSelection().addRange(range);
    feedback=windows?'请按 Ctrl+C 复制':'请按 ⌘C 复制';
  }
  if(copyStates.get(button)!==state)return;
  caption.textContent=feedback;
  state.timer=setTimeout(()=>clearCopyState(button),2000);
}
/** 根据场景显示一条可直接发给 AI 的提示词。 */
function guidePanel(id){
  $('tryLong').textContent=['slides','figmaGuide','drawing'].includes(id)?'导入文件':'先看示例';
  clearCopyState($('copyPrompt'));
  for(const item of document.querySelectorAll('.guideNav button')){
    const selected=item.dataset.panel===id;
    item.setAttribute('aria-pressed',String(selected));
    $(item.dataset.panel).hidden=!selected;
  }
}
$('installer').textContent=windows?'Install-Codex.cmd':'安装到Codex.command';
$('mcpCommand').textContent=(windows?'py -3':'python3')+' skills/cursorflock/scripts/bridge.py --stdio';
$('workflowCommand').textContent=(windows?'py -3':'python3')+' examples/workflow.py';
for(const item of document.querySelectorAll('.guideNav button'))item.onclick=()=>guidePanel(item.dataset.panel);
/** 每次打开都回到提示词，首次连接和脚本说明按需展开。 */
function openGuide(id){
  for(const details of $('help').querySelectorAll('details'))details.open=false;
  guidePanel(id);
  $('help').showModal();
  $('help').scrollTop=0;
}
$('guide').onclick=()=>openGuide('images');
$('how').onclick=()=>openGuide('agents');
$('copyPrompt').onclick=()=>copyGuideText($('copyPrompt'),$('help').querySelector('section:not([hidden]) .promptText'));
$('close').onclick=()=>$('help').close();
$('tryImport').onclick=()=>{$('help').close();$('import').click();};
$('tryLong').onclick=()=>{
  $('help').close();
  if(!$('slides').hidden||!$('figmaGuide').hidden||!$('drawing').hidden){$('import').click();return;}
  if(priorSource){effect='layers';$('effect').value=effect;setFollow(true);demo();}
  else $('longSample').click();
};
$('example').textContent=[
  {type:'start',title:'图片分层',steps:['识别','分层'],t:0},
  {type:'progress',step:1,progress:60,agents:[{id:'a',label:'主体',x:.5,y:.22,box:[.3,.2,.4,.6]}],t:1600},
  {type:'done',message:'已导出',t:4100}
].map(e=>JSON.stringify(e)).join('\n');
$('copy').onclick=()=>copyGuideText($('copy'),$('example'),'\n');
/** 桌面版通过原生选择器把 PSD 和 AI 文件交给对应软件，浏览器和按住 Shift 的本地预览保留原入口。 */
$('import').onclick=e=>{
  if(native&&!e.shiftKey)native.postMessage({action:'open',count:String(config.count)});
  else $('imagefile').click();
};
for(const key of ['imagefile','logfile'])$(key).onchange=e=>{handleFile(e.target.files[0]);e.target.value='';};
$('choose').onclick=$('attach').onclick=choose;
$('record').onclick=()=>{$('help').close();choose();};
$('newtask').onclick=newTask;$('vision').onclick=analyze;$('save').onclick=save;$('review').onclick=()=>review();
$('pace').onchange=changePace;
/** 调整总时长，保持当前页面、完成比例和暂停状态。 */
$('objectTime').onchange=()=>{
  const seconds=Number($('objectTime').value),doc=source.img;
  if(mode!=='demo'||!(doc.dxf||doc.design)||![15,30,60].includes(seconds))return;
  const progress=ms/duration;
  duration=doc.duration=seconds*1000;
  if(doc.pages)for(const page of doc.pages)page.duration=duration/doc.pages.length;
  $('end').textContent=stamp(duration);
  seekTo(progress*duration);
};
/** 从所选页面的起点继续播放，避免停在空白首帧。 */
$('slideJump').onchange=()=>{
  const pages=source.img.pages,index=$('slideJump').selectedIndex;
  if(mode!=='demo'||!pages||index<0||index>=pages.length)return;
  seekTo(duration*index/pages.length);setPlaying(true);
};
$('effect').onchange=()=>{
  chosenEffect=effect=$('effect').value;
  if(effect==='rebuild')setCrew(false,false);
  demo();
};
/** 单独选择展示方式，任务记录和设计文件保持不变。 */
function setCrew(enabled,restart=true){
  config.collaboration=!!enabled;
  $('accurate').setAttribute('aria-pressed',String(!enabled));
  $('cooperate').setAttribute('aria-pressed',String(!!enabled));
  oldKey='';
  if(enabled&&mode==='demo'&&restart){
    effect=chosenEffect='layers';$('effect').value=effect;setFollow(true);demo();
  }else invalidate();
}
$('cooperate').onclick=()=>setCrew(true);
$('accurate').onclick=()=>setCrew(false);
$('expand').onclick=focusMode;$('bg').onclick=()=>{$('stage').classList.toggle('light');invalidate();};
$('play').onclick=()=>{if(ms>=duration)seekTo(0);setPlaying(!playing);};
$('restart').onclick=()=>{seekTo(0);setPlaying(true);};
$('loop').onclick=()=>{loop=!loop;$('loop').setAttribute('aria-pressed',loop);};
$('seek').oninput=e=>seekTo(e.target.value*duration/10000);
/** 演示数量单独记忆，实时任务默认由真实指针数量决定。 */
function changeCount(change){
  if(mode!=='demo')autoAgents=false;
  updateCount(config.count+change);
  if(mode==='demo')demoCount=config.count;
}
$('pointerSize').oninput=e=>updatePointerSize(e.target.value);
$('pointerSize').onchange=savePointerSize;
$('resetSize').onclick=()=>{updatePointerSize(Swarm.defaultSize);savePointerSize();};
$('adaptive').checked=adaptive.enabled;
$('adaptive').onchange=changeAdaptive;
showQuality();
updatePointerSize(savedPointerSize());
for(const btn of $('density').children)btn.onclick=()=>changeCount(Number(btn.dataset.count)-config.count);
$('more').onclick=()=>changeCount(1);
$('less').onclick=()=>changeCount(-1);
for(const key of ['labels','boxes','trails'])$(key).onchange=e=>{config[key]=e.target.checked;invalidate();};
document.addEventListener('keydown',e=>{
  if($('cutDialog').open||e.target.id==='pointerSize'||e.target.id==='resetSize'||$('help').open||$('updatePanel').open||e.metaKey||e.ctrlKey||e.altKey||e.target.tagName==='SELECT')return;
  if(e.key==='Escape'&&document.body.classList.contains('focus')||e.code==='KeyF')focusMode();
  if(mode==='live')return;
  if(e.code==='Space'){e.preventDefault();$('play').click();}
  if(['ArrowLeft','ArrowRight'].includes(e.key)&&e.target.id!=='seek'){e.preventDefault();seekTo(ms+(e.key==='ArrowLeft'?-1000:1000));}
});
document.addEventListener('paste',e=>handleFile(e.clipboardData?.files[0]));
document.addEventListener('dragover',e=>{e.preventDefault();$('drop').hidden=false;});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true;});
document.addEventListener('drop',e=>{e.preventDefault();$('drop').hidden=true;handleFile(e.dataTransfer.files[0]);});
new ResizeObserver(()=>{screenPainter.resize();invalidate();}).observe($('stage'));
document.addEventListener('visibilitychange',()=>{
  cutPanel.last=null;lastTick=performance.now();adaptive.rest();
  if(!document.hidden)invalidate();
});
setInterval(()=>{
  if(!document.hidden&&mode==='live'&&log.frames.length&&!log.frames.at(-1).terminal)showTiming();
},1000);
screenPainter.resize();updateMode();setPlaying(playing);
if(window.flockCollaboration)setCrew(true,false);
else if(native&&!window.flockPrecise&&!window.flockPlayerOnly)setCrew(true,false);
if(native&&config.collaboration){demoCount=Crew.defaultCount;updateCount(demoCount);}
// Windows 只接收宿主分发的结构化消息，文件内容始终按数据处理。
win?.addEventListener('message',event=>{
  const m=event.data;
  switch(m.action){
    case 'cutFocus':cutPanel.focus(m.visible);break;
    case 'cut':cutPanel.open(m.text,m.name,m.count);break;
    case 'updateStart':window.Flock.updates.start(m);break;
    case 'updateResult':window.Flock.updates.finish(m.tag);break;
    case 'receive':window.Flock.receive(m.text,m.reset,m.reset);break;
    case 'finishCrew':window.Flock.psFrame('','',0);break;
    case 'endDrop':$('drop').hidden=true;break;
    case 'design':openDesign(m.text,m.name,m.count);break;
    case 'dxf':openDxf(m.text,m.name,m.count);break;
    case 'image':window.Flock.openImage(m.data,m.name,false,m.count);break;
    case 'fail':window.Flock.fail(m.message);break;
    case 'demo':$('longSample').click();break;
    case 'psWaiting':window.Flock.psWaiting(m.active);break;
    case 'psObserve':window.Flock.psObserve(m.label,m.region,m.count,m.illustrator);break;
    case 'psFrame':window.Flock.psFrame(m.label,m.region,m.count,m.preview,m.illustrator);break;
    case 'restore': window.Flock.overlay('');break;
  }
});
native?.postMessage({action:'ready'});
