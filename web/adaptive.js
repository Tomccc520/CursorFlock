/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
'use strict';

/** 只观察本窗口的刷新间隔和绘制耗时，不读取系统进程，也不修改任务或播放时钟。 */
class AdaptivePlayback {
  /** 首次使用跟随屏幕刷新，保留手动关闭的选择。 */
  constructor(enabled=true){
    this.setEnabled(enabled);
  }
  /** 关闭时立即恢复原来的显示设置，清空旧样本。 */
  setEnabled(enabled){
    this.enabled=enabled;
    this.level=0;
    this.rest();
  }
  /** 暂停、后台和长时间等待不计入性能样本。 */
  rest(){
    this.last=null;
    this.deadline=0;
    this.streak=0;
    this.clearSamples();
  }
  /** 每个观察窗口独立统计回调数与实际画帧数。 */
  clearSamples(){
    this.elapsed=this.callbacks=this.work=this.paints=0;
  }
  /** 持续两秒吃紧才降档，连续四秒有余量再逐级恢复，避免在边界反复切换。 */
  evaluate(){
    const interval=this.elapsed/this.callbacks,cost=this.work/Math.max(1,this.paints);
    const busy=this.level===0?interval>24||cost>10:interval>38||cost>20;
    const easy=this.level===2?interval<30&&cost<14:interval<20&&cost<7;
    if(busy&&this.level<2)this.streak=Math.max(0,this.streak)+1;
    else if(easy&&this.level>0)this.streak=Math.min(0,this.streak)-1;
    else this.streak=0;
    if(this.streak>=2||this.streak<=-4){
      this.level+=this.streak>0?1:-1;
      this.streak=this.deadline=0;
    }
    this.clearSamples();
  }
  /** 每次屏幕刷新都采样，主动跳过的绘制不会被误判为掉帧。紧急更新可以立即显示。 */
  begin(now,urgent=false){
    if(!this.enabled)return true;
    const gap=this.last===null?0:now-this.last;
    if(gap>500||gap<0)this.rest();
    else if(gap>0){
      this.elapsed+=gap;
      this.callbacks++;
      if(this.elapsed>=1000)this.evaluate();
    }
    this.last=now;
    if(!this.level)return true;
    if(!urgent&&now+0.5<this.deadline)return false;
    const period=1000/(this.level===1?30:20);
    // 保留跨刷新周期的余量，让 75 Hz 和 120 Hz 的屏幕都能接近目标帧率。
    this.deadline=urgent||!this.deadline||now-this.deadline>=period?now+period:this.deadline+period;
    return true;
  }
  /** 限制单次解码或系统停顿对整秒平均值的影响。 */
  record(ms){
    if(!this.enabled)return;
    this.work+=Math.min(80,Math.max(0,ms));
    this.paints++;
  }
  /** 只限制辅助指针，保留手动数量、真实锚点及原分工表。 */
  settings(config,real){
    if(!this.level)return config;
    const cap=this.level===1?32:16;
    return {...config,visible:Math.min(config.count,Math.max(real,cap)),trails:false};
  }
}
if(typeof module!=='undefined')module.exports=AdaptivePlayback;
