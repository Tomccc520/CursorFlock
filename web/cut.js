/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';
/** 只保留剪辑时间和轨道种类，不打开素材、字幕内容或草稿引用的其他文件。 */
const CutTimeline=(()=>{
  const {completed}=typeof module!=='undefined'?require('./layers'):LayerPass;
  const types=new Map([
    ['video',['视频','剪辑','#31c4bb']],['text',['文字','字幕','#ff9978']],
    ['audio',['音频','混音','#619eff']],['sticker',['贴纸','贴纸','#ef85ba']],
    ['effect',['特效','特效','#ae8cf8']],['filter',['滤镜','调色','#c6be6c']],
    ['adjust',['调节','调色','#c6be6c']],['transition',['转场','转场','#ad90fa']]
  ]);
  const limit=16*1024*1024;
  /** 兼容剪映和 CapCut 明文草稿、仅包含相同时间字段的 AI 清单。时间统一为微秒。 */
  function parse(text){
    if(typeof text!=='string'||text.length>limit)throw Error('请选择 16 MB 以内的时间轴文件');
    let data;
    try{data=JSON.parse(text.replace(/^\uFEFF/,''));}
    catch{throw Error('无法读取此草稿。请由制作工具提供明文时间清单 .flockcut.json');}
    if(!Array.isArray(data?.tracks))throw Error('请选择含 tracks 的草稿内容文件，项目索引和元数据不能回放');
    const rows=[];
    let count=0,end=0;
    for(const track of data.tracks){
      if(!Array.isArray(track?.segments))throw Error('轨道缺少片段时间信息');
      if(!track.segments.length)continue;
      if(rows.length>=64||count+track.segments.length>5000)throw Error('请分段展示，每次最多 64 条轨道、5000 个片段');
      const [kind,role,color]=types.get(track.type)||['其他','编排','#91a0b7'];
      const clips=[];
      for(const segment of track.segments){
        const {start,duration}=segment?.target_timerange||{};
        if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(duration)||duration<=0||!Number.isSafeInteger(start+duration))
          throw Error('片段缺少有效的起点或时长，请检查 target_timerange（微秒）');
        clips.push({start,end:start+duration});
        end=Math.max(end,start+duration);
        count++;
      }
      clips.sort((a,b)=>a.start-b.start||a.end-b.end);
      rows.push({kind,role,color,clips,index:rows.length,weight:track.type==='video'?2:1,enabled:true});
    }
    if(!count)throw Error('没有可回放的片段，请选择已保存的时间轴');
    // 主视频上方通常是叠加轨和文字，下方是音频。允许按实际界面校正顺序和行高。
    const audio=rows.filter(r=>r.kind==='音频');
    return {end,count,rows:rows.filter(r=>r.kind!=='音频').reverse().concat(audio)};
  }
  /** 保留时间空隙，压缩的只是演示节奏。相邻剪辑边界使用同一份归一化坐标。 */
  function plan(source){
    const rows=source.rows.filter(r=>r.enabled);
    const total=rows.reduce((n,r)=>n+r.weight,0);
    let top=0;
    return rows.map((row,i)=>{
      const y=top/total,h=row.weight/total;
      top+=row.weight;
      const n=row.clips.length,offset=.025+.16*i/Math.max(1,rows.length-1);
      const clips=row.clips.map(({start,end},j)=>{
        const x=start/source.end,right=end/source.end;
        const begin=offset+.57*(.52*x+.48*j/n);
        return {x,right,begin};
      });
      // 单轨也覆盖整段回放，片段密集时允许交叠预选，最后留出光标退场时间。
      clips.forEach((clip,j)=>{
        const stop=clips[j+1]?.begin??.95;
        clip.span=Math.max(.035,stop-clip.begin);
        // 终点为下一起点与最短展示终点的较大值，按轨道有序，复用图层的二分定位。
        clip.end=clip.begin+clip.span;
      });
      return {...row,y,h,clips};
    });
  }
  /** 为每个可见轨道优先安排一名执行者，多余指针由共用避让算法分配。 */
  function frame(rows,q,w,h,duration){
    const leads=[],extra=[];
    for(const row of rows){
      let assigned=false;
      if(leads.length===8)break;
      for(let i=completed(row.clips,q);i<row.clips.length;i++){
        const clip=row.clips[i];
        // 后续轨道的首位仍优先，补位只保留最终可能显示的前缀。
        if(clip.begin>q||(assigned&&leads.length+extra.length>=8))break;
        const x=clip.x*w,y=row.y*h,width=(clip.right-clip.x)*w,height=row.h*h;
        const f=(q-clip.begin)/clip.span;
        const prev=Math.max(0,f-75/(duration*clip.span));
        const cy=y+height*.66;
        const actor={id:row.index,role:row.role,active:true,working:true,f,
          x:x+width*f,y:cy,previous:[x+width*prev,cy],
          area:[x,y,width,height],box:[x,y,width*f,height]};
        (assigned?extra:leads).push(actor);
        assigned=true;
      }
    }
    return leads.concat(extra).slice(0,8);
  }
  /** 预览只绘制时间块，不生成或读取视频帧。 */
  function block(c,row,x,y,w,h,i){
    if(h<2||w<=0)return;
    if(w<4||h<7){
      c.fillStyle=row.color+'66';c.fillRect(x,y+1,w,h-2);return;
    }
    c.save();
    c.beginPath();c.roundRect(x+1,y+2,Math.max(0,w-2),Math.max(0,h-4),4);c.clip();
    c.fillStyle=row.color+'49';c.fillRect(x,y,w,h);
    c.fillStyle=row.color;c.fillRect(x,y,3,h);
    if(w>50&&h>22){
      c.fillStyle='#f0f3ff';c.font='500 12px -apple-system,"PingFang SC",sans-serif';
      c.textBaseline='middle';c.fillText(row.kind+' '+String(i+1).padStart(2,'0'),x+9,y+h/2);
    }
    c.restore();
  }
  /** 悬浮时只遮住未展示的片段，逐段揭开下方真实时间轴。结束后透明层完全清空。 */
  function paint(p,rows,q,duration,config,mode){
    const {c,w,h}=p;
    c.clearRect(0,0,w,h);p.hits=[];
    if(!w||!h||!rows.length||q>=1&&mode!=='preview'){p.lastCrew=null;return;}
    for(const row of rows){
      const y=h*row.y,rh=h*row.h;
      if(mode==='preview'){
        c.fillStyle='#20232c';c.fillRect(0,y+1,w,rh-2);
      }
      if(mode==='pointers')continue;
      for(let i=0;i<row.clips.length;i++){
        const clip=row.clips[i];
        if(mode==='preview'&&clip.begin>q)break;
        const x=clip.x*w,r=clip.right*w;
        const f=Math.max(0,Math.min(1,(q-clip.begin)/clip.span));
        if(mode==='preview')block(c,row,x,y,(r-x)*f,rh,i);
        else if(f<1){
          c.fillStyle='#1c1e23';c.fillRect(x+(r-x)*f,y,(r-x)*(1-f),rh);
        }
      }
    }
    const active=frame(rows,q,w,h,duration);
    const fade=Math.max(0,Math.min(1,q/.05,(.95-q)/.055));
    if(fade>0&&active.length){
      Crew.paint(p,active,{...config,studio:true},q*duration,1,fade,0,[0,0,w,h]);
    }else p.lastCrew=null;
  }
  return {limit,parse,plan,frame,paint};
})();
if(typeof module!=='undefined')module.exports=CutTimeline;
