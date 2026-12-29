/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
// 事件只携带数据。禁止从日志中加载网络地址、文件路径或脚本。
const Timeline = (() => {
  const maxBytes = 32 * 1024 * 1024;
  const limit = 10000;
  // 一个 UTF-16 单元最多占三个 UTF-8 字节。短行共享缓冲，避免逐事件分配字节数组。
  const encoder=new TextEncoder(),scratch=new Uint8Array(4096);
  const demoSteps = ['分析画面','定位主体','提取文字','分离背景','组装图层'];
  const hints = ['寻找画面中明暗变化明显的区域','沿着主体边缘标记选区','框选可能的标题和文案区域','检查背景、阴影和装饰区域','将各个选区归入图层，预览拆分过程'];
  /** 将外部字段限制为短文本。 */
  function clean(value, fallback = '', length = 80) {
    const text=typeof value==='string'?value.trim():'';
    // 与 Python 桥接层按 Unicode 码点计数的上限一致，避免截断表情后产生重复 ID。
    return text.length>length?Array.from(text.slice(0,2*length)).slice(0,length).join(''):text||fallback;
  }
  /** 校验归一化位置，防止异常数值进入绘图循环。 */
  function unit(value) { return Number.isFinite(value) && value >= 0 && value <= 1; }
  /** 每个任务最多显示 64 个协作指针，ID 用于跨帧匹配。 */
  function pointers(items) {
    if (!Array.isArray(items) || items.length > 64) throw Error('agents 需要包含 0–64 个指针');
    const seen = new Set();
    return items.map((item,i) => {
      const id = clean(item?.id, String(i), 40);
      if (seen.has(id) || !unit(item?.x) || !unit(item?.y)) throw Error('指针 ID 重复或坐标无效');
      seen.add(id);
      const box = item.box;
      if (box != null && (!Array.isArray(box) || box.length !== 4 || !box.every(unit) ||
          box[2] <= 0 || box[3] <= 0 || box[0]+box[2]>1.00001 || box[1]+box[3]>1.00001)) throw Error('选区超出图片范围');
      return {id, x:item.x, y:item.y, label:clean(item.label,'协作 '+(i+1),14),box:box&&box.slice()};
    });
  }
  /** 构造可供实时与回放共用的记录器。 */
  function create() { return {frames:[],lines:[],bytes:0,started:0}; }
  /** 原子地应用一条事件，异常记录不能改变前一个有效状态。 */
  function append(log, event, now=Date.now()) {
    const prev = log.frames.at(-1);
    const type = event?.type;
    if (!['start','progress','done','error'].includes(type)) throw Error('事件类型无效');
    if (!prev && type !== 'start') throw Error('首条事件须为 start');
    if (prev && (type === 'start' || prev.terminal)) throw Error('每个文件只支持一次任务');
    // 任务标识只参与相等比较，不能按显示文案截断，否则长前缀相同的任务会串线。
    const id = (typeof event.taskId==='string'&&event.taskId.trim())||prev?.id||'local';
    if (prev && id !== prev.id) throw Error('任务 ID 不匹配');
    const steps = prev?.steps || event.steps || ['处理任务'];
    if (!prev && (!Array.isArray(steps) || !steps.length || steps.length>24 || steps.some(x=>!clean(x)))) throw Error('步骤必须为 1–24 个名称');
    const step = event.step ?? prev?.step ?? 0;
    if (!Number.isInteger(step) || step < (prev?.step || 0) || step >= steps.length) throw Error('步骤序号无效或倒退');
    const progress = type === 'done' ? 100 : event.progress ?? prev?.progress ?? null;
    if (progress !== null && (!Number.isFinite(progress) || progress < (prev?.progress || 0) || progress > 100)) throw Error('进度无效或倒退');
    const image = event.image ?? prev?.image;
    if (event.image != null && (typeof image !== 'string' || image.length>12*1024*1024 ||
       !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image))) throw Error('仅接收内嵌 PNG、JPEG 或 WebP 预览');
    const elapsed = now - (prev ? log.started : now);
    const t = event.t ?? Math.max((prev?.t || 0) + (prev ? 1 : 0), elapsed);
    if (!Number.isSafeInteger(t) || t < (prev?.t || 0) || t>86400000) throw Error('相对时间须为递增的毫秒数，最长 24 小时');
    // 每次上报都是该时刻已完成的整张画布，绝不对它重新做纹理拆分。
    const layerName=clean(event.layer_name,'',100);
    if(event.layer_name!==undefined&&(!layerName||type!=='progress'||!event.image||prev?.presentation))
      throw Error('图层进度需要名称和本次完整画布预览');
    const effect=layerName?'track':event.effect??prev?.effect??'track';
    if(!['track','rebuild','layers'].includes(effect))throw Error('未知的展示效果');
    const cursorCount=event.cursor_count??prev?.cursorCount;
    if(cursorCount!=null&&(!Number.isInteger(cursorCount)||cursorCount<1||cursorCount>64))throw Error('鼠标数量须为 1–64 的整数');
    const agents=event.agents===undefined?(event.image!=null?[]:prev?.agents||[]):pointers(event.agents);
    if(event.focus_y!==undefined&&!unit(event.focus_y))throw Error('focus_y 必须是 0–1 的数值');
    const focusY=event.focus_y??(event.image!=null||event.agents!==undefined?undefined:prev?.focusY);
    const previewAt=event.image!=null?t:prev?.previewAt;
    const previewIndex=event.image!=null?log.frames.length:prev?.previewIndex;
    const presentation=prev?.presentation??(event.presentation===true&&effect!=='track'&&!!image);
    const terminal = type==='done' || type==='error';
    // 只保存前一条图层事件的下标，避免长任务重复复制整个图层列表。
    const layerIndex=layerName?log.frames.length:prev?.layerIndex;
    const frame = {id, collaboration:prev?prev.collaboration:typeof event.collaboration==="boolean"?event.collaboration:undefined, layerName, layerIndex, previousLayer:prev?.layerIndex, type, t, terminal, effect, cursorCount, focusY, previewAt, previewIndex, presentation, highlight:!!layerName||event.highlight===true, preview:event.image!=null,
      steps:prev?.steps || steps.map(s=>clean(s,'',24)),standalone:prev?.standalone??(event.backdrop==='status'),
      title:prev?.title || clean(event.title,'AI 任务',50),step,progress,agents,image,
      message:clean(event.message,terminal ? (type==='done'?'任务完成':'任务出错') : '正在处理，等待后台更新')};
    const line = JSON.stringify({...event,t});
    const bytes=(line.length*3<=scratch.length
      ?encoder.encodeInto(line,scratch).written:encoder.encode(line).length)+1;
    if (log.bytes+bytes>maxBytes || log.frames.length>=limit) throw Error('记录超出 32 MB 或 10000 条事件上限');
    if (!prev) log.started=now-t;
    log.bytes+=bytes; log.frames.push(frame); log.lines.push(line);
    return frame;
  }
  /** 独立计算讲解时钟。保留每一条原始事件及其真实时间，不修改保存内容。 */
  function playback(log, guided, indexed=false) {
    if (!guided&&!indexed) return log;
    let t = 0;
    const frames = log.frames.map((frame,index) => {
      const previous = log.frames[index-1];
      if (guided&&previous) {
        const nextPhase = !!frame.layerName || frame.step !== previous.step || frame.terminal;
        const gap = frame.t-previous.t;
        t += Math.min(3500,Math.max(nextPhase ? 1650 : 0,gap));
      }
      return indexed?{...frame,sourceIndex:index,t:guided?t:frame.t}:{...frame,t};
    });
    return {frames};
  }
  /** 短任务及长时间等待适合讲解节奏，普通记录默认原速。 */
  function needsGuide(log) {
    return log.frames.length > 1 && (log.frames.at(-1).t < 3000 ||
      log.frames.some((frame,i)=>i>0 && frame.t-log.frames[i-1].t>10000));
  }
  /** 单个优先级内按原始顺序均匀取样，让长任务的首尾都有机会入选。 */
  function sample(indices, slots) {
    if(indices.length<=slots)return indices;
    if(slots===1)return [indices[Math.floor(indices.length/2)]];
    return Array.from({length:slots},(_,i)=>indices[Math.round(i*(indices.length-1)/(slots-1))]);
  }
  /** 仅选取已有事件。每段保留可读的停留时间，结束帧始终忠实呈现完成、失败或尚未结束。 */
  function digest(log,seconds) {
    if(![15,30,60].includes(seconds))throw Error('精华版时长无效');
    const a=log.frames, duration=1000*seconds;
    if(!a.length)return {frames:[],duration:0};
    const chosen=new Set([0,a.length-1]), groups=[[],[],[],[]];
    const limit=Math.floor(seconds/1.15);
    for(let i=1;i<a.length-1;i++){
      const f=a[i],prev=a[i-1];
      const rank=f.highlight?0:f.step!==prev.step?1:f.preview?2:3;
      groups[rank].push(i);
    }
    for(const group of groups){
      if(chosen.size>=limit)break;
      for(const i of sample(group,limit-chosen.size))chosen.add(i);
    }
    const frames=[...chosen].sort((a,b)=>a-b).map((i,order)=>({
      ...a[i],sourceIndex:i,t:Math.floor(duration*order/chosen.size)
    }));
    return {frames,duration};
  }
  /** 对超过一分钟的工作自动提供 30 秒精华，原始计时仍然可以手动切回。 */
  function defaultPace(log) {
    if(log.frames[0]?.presentation)return 'real';
    if(log.frames.length>1 && log.frames.at(-1).t>60000)return '30';
    return needsGuide(log)?'guide':'real';
  }
  /** 在固定的任务快照上选取回放方式，不改写或丢弃后台事件。 */
  function reelFor(log,pace) {
    const cut=isDigest(pace)?digest(log,Number(pace)):null;
    const frames=cut?.frames??playback(log,pace==='guide',true).frames;
    const stepTimes=[];
    let source,at;
    // 精华回放可能跳过原始预览事件，按保留帧重新计算图片第一次可见的时刻。
    for(const f of frames){
      stepTimes[f.step]??=f.t;
      if(f.previewIndex!==source){source=f.previewIndex;at=f.t;}
      f.previewAt=at;
    }
    const last=frames.at(-1);
    let duration=cut?.duration??(last?last.t+1250:0);
    if(!cut&&canBuild(last))duration=Math.max(duration,last.previewAt+(last.presentation?12000:6000));
    return {frames,duration,stepTimes};
  }
  /** 真实定位和失败状态优先于装饰动画。 */
  function canBuild(f){
    return (f?.effect==='rebuild'||f?.effect==='layers')&&f.image!=null&&f.type!=='error'&&f.focusY==null&&!f.agents.length;
  }
  /** 当前预览的演示位置只受播放器时钟影响，不写回上游进度。 */
  function buildTime(f,now,duration=Infinity,span){
    if(!canBuild(f))return null;
    const length=Math.min(span??(f.presentation?12000:6000),Math.max(1,duration-f.previewAt));
    return Math.max(0,Math.min(1,(now-f.previewAt)/length));
  }
  /** 独立的重建演示时间线只描述画面变化。 */
  function rebuildDemo(ms){
    const p=Math.max(0,Math.min(1,ms/12000)),step=Math.min(4,Math.floor(p*5));
    return {type:p===1?'done':'demo',terminal:p===1,step,steps:['集结指针','搭建画布','填入图像','拼合细节','对齐收尾'],
      title:'群鼠重建',message:['分配位置并拉出画布边界','沿参考线拖出区域，标注实时尺寸','多组指针同时填入素材与文字带','依次对齐边缘，补齐剩余图块','收起辅助线，展示完整原图'][step],progress:Math.floor(p*100),agents:[]};
  }
  /** 判断是否选择了精华时长。 */
  function isDigest(pace){return ['15','30','60'].includes(pace);}
  /** 取不晚于目标的最后一帧。首事件前没有可展示的信息，同毫秒按写入顺序取末帧。 */
  function indexAt(log, time, field='t') {
    let lo=-1, hi=log.frames.length;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(log.frames[mid][field]<=time)lo=mid;else hi=mid;
    }
    return lo;
  }
  /** 完整回放下标即原始序号。精华版只接受精确命中，不能跳到被省略图层的前一帧。 */
  function sourceFrame(reel,index){
    const direct=reel.frames[index];
    if(direct&&direct.sourceIndex===index)return direct;
    const frame=reel.frames[indexAt(reel,index,'sourceIndex')];
    return frame?.sourceIndex===index?frame:undefined;
  }
  /** 空悬浮只清屏一次，重建完成即休眠。等待动效最长持续十秒。 */
  function animateLive(frame,rebuild,elapsed,pointers,view){
    if(!frame)return false;
    if(rebuild!=null)return rebuild<1;
    if(pointers&&(!frame.agents.length||frame.terminal))return false;
    // 主指针在 380 ms 到位，落点光环在约 676 ms 消失。仅有静态锚点时不空转。
    if(frame.terminal)return elapsed<680;
    if(elapsed>=10000)return false;
    const count=view?.visible??view?.count;
    if(elapsed<680||!count||frame.agents.length<count)return true;
    return !!view.boxes&&frame.agents.some((a,i)=>i<count&&a.box!=null);
  }
  /** 获取指定播放时间最近一条已发生的事件。 */
  function at(log,time) {return log.frames[indexAt(log,time)];}
  /** 将没有时间戳的历史文件按事件顺序排布，仅供回放。 */
  function read(text) {
    const log=create();
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      let event;
      try { event=JSON.parse(line); } catch { throw Error('第 '+(log.frames.length+1)+' 条记录不是有效 JSON'); }
      // append 需要绝对时钟，导入时只从上一帧的相对时刻前进一次。
      append(log,event,log.started+(log.frames.at(-1)?.t ?? -1300)+1300);
    }
    if (!log.frames.length) throw Error('记录为空');
    return log;
  }
  /** 演示时间线只影响动画，绝不向实时任务写入进度。 */
  function demo(ms) {
    const p=Math.min(1,ms/20000), step=Math.min(4,Math.floor(p*5));
    return {type:p===1?'done':'demo',terminal:p===1,step,steps:demoSteps,title:'图片转 PSD',
      message:p===1?'模拟演示结束，未生成 PSD 文件':hints[step],progress:Math.floor(p*100),agents:[]};
  }
  return {create,append,at,indexAt,sourceFrame,animateLive,read,demo,canBuild,buildTime,rebuildDemo,maxBytes,playback,needsGuide,digest,defaultPace,reelFor,isDigest};
})();
if (typeof module !== 'undefined') module.exports=Timeline;
