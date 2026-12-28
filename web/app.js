/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
const $=id=>document.getElementById(id);
const icons={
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
const screenPainter=new Painter($('screen'));
const sample=makePoster();
const config={count:Swarm.defaults,labels:true,boxes:true,trails:true};
let source={img:sample,name:'Fresh Orange.png',boxes:regions(sample,true)};
let mode='demo',playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,loop=true,ms=0,duration=Swarm.duration;
let log=Timeline.create(),lastTick=performance.now(),lastChange=lastTick,recordedImage,loadedURL,loadSerial=0;
let toastTimer,oldKey='',serial=0,dirty=true,lastPercent='',nativeWatching=false,raf,watch,selectedImage=false;
let autoAgents=true,lastUI=-Infinity,liveBuildAt=0;
let effect='rebuild';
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
function current(){return mode==='demo'?(effect==='rebuild'?Timeline.rebuildDemo(ms):Timeline.demo(ms)):mode==='live'?log.frames.at(-1):Timeline.at(reel,ms);}
let pendingSync=false;
/** WebKit 会暂停被遮挡窗口的动画帧，独立同步新事件和图片，避免切回时显示旧进度。 */
function invalidate(){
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
    recordedImage=img;fileInfo(img,'任务预览');invalidate();
  }).catch(e=>{if(key===loadSerial)notice(e.message);});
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
function seekTo(t){ms=clamp(t,0,duration);lastTick=performance.now();invalidate();}
/** 回放使用独立快照。后台追加事件时，正在查看的进度条不会抖动。 */
function review(nextPace=Timeline.defaultPace(log)){
  if(!log.frames.length)return;
  snapshot={frames:log.frames.slice()};
  pace=nextPace;
  reel=Timeline.reelFor(snapshot,pace);
  mode='review';duration=reel.duration;
  seekTo(0);setPlaying(true);updateMode();
}
/** 切换节奏时定位到最近的已发生节点，保留暂停状态，不跳至未来的成果。 */
function changePace(){
  const i=Timeline.indexAt(reel,ms);
  if(i<0)return;
  const old=reel.frames[i],end=reel.frames[i+1]?.t??duration;
  const ratio=clamp((ms-old.t)/Math.max(1,end-old.t),0,1);
  pace=$('pace').value;
  reel=Timeline.reelFor(snapshot,pace);
  duration=reel.duration;
  let j=0;
  while(j+1<reel.frames.length&&reel.frames[j+1].sourceIndex<=old.sourceIndex)j++;
  const from=reel.frames[j],to=reel.frames[j+1]?.t??duration;
  seekTo(from.t+(from.sourceIndex===old.sourceIndex?(to-from.t)*ratio:0));updateMode();
}
/** 切换视图时重置过期指针和任务信息。 */
function updateMode(){
  const live=mode==='live',demo=mode==='demo',idle=live&&!log.frames.length;
  $('demo').setAttribute('aria-pressed',demo);$('live').setAttribute('aria-pressed',!demo);
  $('bar').hidden=live;$('events').hidden=!live;$('onboard').hidden=!idle;
  $('pace').hidden=mode!=='review'||current()?.presentation===true;$('pace').value=pace;
  $('liveTab').textContent=mode==='review'?'回到实时':'实时任务';
  $('review').textContent=log.frames.at(-1)?.t>60000?'精华回放':'回放';
  if(mode!=='review')snapshot={frames:[]};
  showTiming();
  $('save').disabled=!log.frames.length;$('review').disabled=!log.frames.length;
  $('vision').hidden=!mac;$('end').textContent=stamp(duration);
  $('summary').textContent=idle?'等待开始事件':log.frames.length+' 条记录';
  $('privacy').textContent=current()?.presentation?'成图演示 · 原图未修改':demo?'本机演示 · 不生成 PSD':live?'进度由任务提供':Timeline.isDigest(pace)?'精华回放 · 原记录已保留':pace==='guide'?'讲解节奏 · 已调整停留时长':'回放使用记录时间';
  $('effect').hidden=!demo;
  if(demo)updateCount(demoCount);
  else if(autoAgents)updateCount(desiredCount(current()));
  $('import').title=demo?'导入图片':'导入图片并切换到流程演示';
  $('waiting').textContent=mac?'打开后台写入的任务文件，或用当前图片试试本机识别。':'打开正在写入的任务文件，或拖入已保存的记录。';
  oldKey='';lastPercent='';
  if(!demo&&recordedImage&&current()?.image===loadedURL)fileInfo(recordedImage,'任务预览');
  else fileInfo(demo||selectedImage&&!current()?.standalone?source.img:null,source.name);
  invalidate();
}
/** 停止读取本地文件，不会终止外部生成任务。 */
function disconnect(){
  serial++;clearInterval(watch);
  if(nativeWatching)mac?.postMessage({action:'stop'});
  nativeWatching=false;
}
/** 切回演示不丢失刚才导入的原图。 */
function demo(){
  mode='demo';duration=effect==='rebuild'?Swarm.duration:20000;reel={frames:[]};autoAgents=true;
  updatePreview(undefined);seekTo(0);setPlaying(true);updateMode();
}
/** 等待外部任务；进入该状态不会创建演示事件。 */
function live(){
  if(mode==='live')return;
  mode='live';reel={frames:[]};setPlaying(false);updateMode();
}
/** 只有明确新建才释放上一份任务记录。 */
function newTask(){
  disconnect();log=Timeline.create();reel={frames:[]};autoAgents=true;mode='live';updatePreview(undefined);setPlaying(false);updateMode();
}
/** 步骤列表只在阶段改变时重建，避免每帧触发布局。 */
function sidebar(f){
  const replay=mode==='review',isDemo=mode==='demo';
  const key=[mode,f?.step,f?.type,f?.title,f?.steps.join('|')].join('/');
  if(oldKey!==key){
    oldKey=key;$('steps').replaceChildren();$('title').textContent=f?.title||'实时任务';
    $('tag').dataset.mode=f?.type==='error'?'error':mode;
    $('tag').lastElementChild.textContent=isDemo?(effect==='rebuild'?'群鼠重建 · 演示':'模拟演示'):f?.presentation?'成图重建 · 演示':replay?(Timeline.isDigest(pace)?pace+' 秒精华回放':pace==='guide'?'任务回放 · 讲解':'任务回放'):!f?'等待连接':f.type==='done'?'任务完成':f.type==='error'?'任务失败':'实时任务';
    for(const [i,s] of (f?.steps || []).entries()){
      const b=document.createElement('button'),em=document.createElement('em'),span=document.createElement('span');
      const done=f.type==='done'||i<f.step;
      b.className='step '+(done?'done':i===f.step?'active':'');
      if(done)em.innerHTML=icon('check',14);else em.textContent=i+1;
      span.textContent=s;b.append(em,span);
      const target=isDemo||f.presentation?i*duration/f.steps.length:reel.frames.find(frame=>frame.step===i)?.t;
      b.disabled=mode==='live'||target==null;b.onclick=()=>seekTo(target);$('steps').append(b);
    }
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
  sidebar(mode==='review'&&f?.presentation?{...Timeline.rebuildDemo(ms),presentation:true}:f);
  const hint=$('agentHint');
  hint.hidden=mode==='demo'||!f||f.presentation;
  if(mode==='demo')return;
  updatePreview(f?.image);
  if(autoAgents&&config.count!==desiredCount(f))updateCount(desiredCount(f));
  if(hint.hidden)return;
  const real=f.agents.length;
  const desc=real?('实际定位 '+Math.min(config.count,real)+' / '+real+(config.count>real?' · 其余指针辅助展示':'')):
    (Timeline.canBuild(f)?'图片重建为演示 · 进度由任务提供':'指针仅展示状态 · 暂无定位');
  if(hint.textContent!==desc)hint.textContent=desc;
}
/** 根据系统刷新节拍绘制，每个回调至多绘制一次。面板文字与滑条单独限频。 */
function tick(now){
  raf=0;
  if(playing&&mode!=='live'){
    ms+=Math.max(0,now-lastTick)*Number($('speed').value);
    if(ms>=duration){if(loop)ms%=duration;else{ms=duration;setPlaying(false);}}
  }
  lastTick=now;
  const f=current(),demoMode=mode==='demo',liveMode=mode==='live';
  if(!dirty&&!playing&&!liveMode)return;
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
  const rebuild=demoMode?(effect==='rebuild'?ms/duration:null):Timeline.buildTime(f,buildNow,liveMode?Infinity:duration);
  screenPainter.draw({image,ms,rebuild,frame:f,config,demo:demoMode,boxes:source.boxes,clock:motionClock,
    previous:(liveMode?log:reel).frames[idx-1],lerp:delta/380,focus:document.body.classList.contains('focus')});
  const assembling=rebuild!=null&&rebuild<1;
  if((playing||liveMode&&f&&(assembling||delta<(f.terminal?650:10000)))&&!raf)raf=requestAnimationFrame(tick);
}
/** 导入本地图片，不发送到远端。 */
async function importImage(file){
  if(!file)return;
  if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>32*1024*1024)throw Error('请选择 32 MB 内的 JPG、PNG、WebP 或 GIF');
  const url=URL.createObjectURL(file);
  try{
    const img=await decode(url);source={img,name:file.name,boxes:regions(img)};selectedImage=true;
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
  if(reset){log=next;reel={frames:[]};autoAgents=true;mode='live';setPlaying(false);updateMode();}
  const f=log.frames.at(-1);
  if(reset||previous?.previewAt!==f?.previewAt||previous?.image!==f?.image)liveBuildAt=performance.now();
  if(lines.trim()&&f){
    reportedAt=performance.now();elapsedAtUpdate=f.t;
    $('review').textContent=f.t>60000?'精华回放':'回放';
    showTiming();
  }
  if(mode!=='live')return;

  lastChange=performance.now();$('onboard').hidden=!!f;$('save').disabled=$('review').disabled=!f;
  $('summary').textContent=f?log.frames.length+' 条记录 · '+(f.terminal?(f.type==='done'?'已完成':'失败'):'跟随中'):'已连接，等待首条事件';
  invalidate();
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
  if(mac){mac.postMessage({action:'open'});return;}
  if(window.showOpenFilePicker){
    try{const [handle]=await showOpenFilePicker({types:[{description:'任务记录',accept:{'application/json':['.jsonl','.ndjson','.flock']}}]});await watchFile(handle);return;}
    catch(e){if(e.name==='AbortError')return;}
  }
  notice('此浏览器支持导入回放，持续跟随请使用 Mac 版或 Chrome');$('logfile').click();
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
  receive(text,reset=false,replay=false){
    try{
      if(reset){nativeWatching=false;disconnect();nativeWatching=true;}
      accept(text,reset,replay);
      if(replay&&log.frames.at(-1)?.terminal)review();
    }catch(e){disconnect();fail('事件解析失败 · '+e.message);}
  },
  fail,
  openImage(data,name,runVision=false){
    decode(data).then(img=>{
      source={img,name,boxes:regions(img)};selectedImage=true;
      if(runVision){newTask();analyze();}else demo();
    }).catch(e=>notice(e.message));
  }
};
/** 下载当前记录，保存的内容可能包含预览图。 */
function save(){
  const text=log.lines.join('\n')+'\n';
  if(mac){mac.postMessage({action:'save',text});return;}
  const url=URL.createObjectURL(new Blob([text],{type:'application/x-ndjson'})),a=document.createElement('a');
  a.download='CursorFlock.jsonl';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
/** 专注模式隐藏所有不参与录屏的界面。 */
function focusMode(){document.body.classList.toggle('focus');screenPainter.resize();invalidate();}
/** 统一处理拖放及粘贴的文件。 */
function handleFile(file){
  if(!file)return;
  (/\.(jsonl|ndjson|flock)$/i.test(file.name)?loadRecord(file):importImage(file)).catch(e=>notice(e.message));
}
$('demo').onclick=demo;$('live').onclick=live;
$('guide').onclick=$('how').onclick=()=>$('help').showModal();$('close').onclick=()=>$('help').close();
$('example').textContent=[
  {type:'start',title:'图片分层',steps:['识别','分层'],t:0},
  {type:'progress',step:1,progress:60,agents:[{id:'a',label:'主体',x:.5,y:.22,box:[.3,.2,.4,.6]}],t:1600},
  {type:'done',message:'已导出',t:4100}
].map(e=>JSON.stringify(e)).join('\n');
$('copy').onclick=async()=>{
  const text=$('example').textContent+'\n';
  try{if(mac)mac.postMessage({action:'copy',text});else await navigator.clipboard.writeText(text);$('copy').textContent='已复制';setTimeout(()=>$('copy').textContent='复制事件示例',1700);}
  catch{const r=document.createRange();r.selectNodeContents($('example'));getSelection().removeAllRanges();getSelection().addRange(r);$('copy').textContent='请按 ⌘C 复制';}
};
$('import').onclick=()=>$('imagefile').click();
for(const key of ['imagefile','logfile'])$(key).onchange=e=>{handleFile(e.target.files[0]);e.target.value='';};
$('choose').onclick=$('attach').onclick=$('record').onclick=choose;
$('newtask').onclick=newTask;$('vision').onclick=analyze;$('save').onclick=save;$('review').onclick=()=>review();
$('pace').onchange=changePace;
$('effect').onchange=()=>{effect=$('effect').value;demo();};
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
for(const btn of $('density').children)btn.onclick=()=>changeCount(Number(btn.dataset.count)-config.count);
$('more').onclick=()=>changeCount(1);
$('less').onclick=()=>changeCount(-1);
for(const key of ['labels','boxes','trails'])$(key).onchange=e=>{config[key]=e.target.checked;invalidate();};
document.addEventListener('keydown',e=>{
  if($('help').open||e.metaKey||e.ctrlKey||e.altKey||e.target.tagName==='SELECT')return;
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
document.addEventListener('visibilitychange',()=>{lastTick=performance.now();});
setInterval(()=>{
  if(!document.hidden&&mode==='live'&&log.frames.length&&!log.frames.at(-1).terminal)showTiming();
},1000);
screenPainter.resize();updateMode();setPlaying(playing);
mac?.postMessage({action:'ready'});
