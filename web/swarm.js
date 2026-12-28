/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
/** 构建独立于刷新率的协作动作，所有位置都可以从指定时间直接求出。 */
const Swarm=(()=>{
  const palette=['#a188ff','#32d5b2','#fc6b91','#59adff','#ffc754','#be77ee','#ff854e','#72df72','#f768c2','#60ddeb','#fb6158','#b6d840'];
  const limit=64,defaults=24,duration=12000,defaultSize=75;
  /** 大小按旧版相同数量、视口下的百分比计算，错误的本机设置回退到默认值。 */
  function pointerSize(value){
    const n=Number(value);
    return n>=50&&n<=150?Math.round(n/5)*5:defaultSize;
  }
  /** 将时间限制在一次动作之内。 */
  function unit(t){return Math.max(0,Math.min(1,t));}
  /** 在出发和落点附近平滑减速。 */
  function ease(t){t=unit(t);return t*t*(3-2*t);}
  /** 固定伪随机序列，拖动进度条时保持任务分配和轨迹一致。 */
  function noise(i){const r=Math.sin(i*71.35+7.2)*43758.5453;return r-Math.floor(r);}
  /** 递归寻找纹理较少的切分线，完整覆盖图片。只做图像分区，不推断文字或图层。 */
  function divide(aspect,energy,amount=48){
    const result=[];
    /** 根据区域比例以及切线两侧像素差选择下一条界线。 */
    function split(x,y,w,h,n){
      if(n===1){
        result.push({box:[x/96,y/96,w/96,h/96],kind:w*aspect>2.2*h?'line':'box'});
        return;
      }
      const vertical=h===1||w>1&&w*aspect>h,span=vertical?w:h;
      const k=Math.max(1,Math.round(n*(.39+noise(x+117*y+n)*.22)));
      let cut=Math.max(1,Math.min(span-1,Math.round(span*k/n))),best=Infinity;
      for(let i=Math.max(1,Math.floor(span*(k/n-.1)));i<=Math.min(span-1,Math.ceil(span*(k/n+.1)));i++){
        let score=0, length=vertical?h:w;
        for(let j=0;j<length;j++)score+=energy[(y+(vertical?j:i))*96+x+(vertical?i:j)]||0;
        score=score/length+130*Math.abs(i/span-k/n);
        if(score<best){cut=i;best=score;}
      }
      if(vertical){split(x,y,cut,h,k);split(x+cut,y,w-cut,h,n-k);}
      else{split(x,y,w,cut,k);split(x,y+cut,w,h-cut,n-k);}
    }
    split(0,0,96,96,amount);
    // 让中心、边缘和文字带交错出现，避免按网格逐行扫描。
    result.forEach(({box:b},i)=>{result[i].order=noise(i+9)*.57+.43*b[1];});
    return result.sort((a,b)=>a.order-b.order);
  }
  /** 生成实际工作列表。内置海报有真实绘制分层，普通图片使用自适应裁片。 */
  function schedule(parts,count){
    const lanes=Array.from({length:count},()=>[]),jobs=[];
    const custom=parts[0].at!=null;
    const spacing=.62/Math.max(1,parts.length-1);
    for(let i=0;i<parts.length;i++){
      const src=parts[i],index=i%count,lane=lanes[index];
      const at=custom?src.at:.106+spacing*i;
      const span=custom?src.span:Math.min(.1+.035*noise(i),spacing*count*.74);
      const flip=src.kind!=='line'&&noise(i+18)>.54;
      const job={...src,index,at,span,flip};
      const prev=lane.at(-1);
      if(prev)prev.span=Math.min(prev.span,(at-prev.at)*.78);
      lane.push(job);jobs.push(job);
    }
    return {lanes,jobs};
  }
  /** 计算工作起止点，输入文本沿基线推进，框选可以反向拖动。 */
  function corner(job,f){
    const [x,y,w,h]=job.box;
    return [x+w*(job.flip?1-f:f),y+h*(job.kind==='line'?.52:f)];
  }
  /** 为辅助指针安排分散的对齐与校对落点。 */
  function anchor(i,j,count){
    const col=(i+j*11)%count;
    const a=2*Math.PI*(col/count+j*.08);
    const r=.32+.26*noise(i*5+j);
    return [.5+r*Math.cos(a),.5+r*Math.sin(a)];
  }
  /** 从上一处落点沿弧线飞到下一处。 */
  function flight(a,b,p,i){
    const f=ease(p),bend=Math.sin(Math.PI*f)*(.13+.13*noise(i))*(i%2?1:-1);
    const dx=b[0]-a[0],dy=b[1]-a[1];
    return {x:a[0]+dx*f-dy*bend,y:a[1]+dy*f+dx*bend};
  }
  /** 沿群鼠重建的校对落点连续转场。错开出发时间和飞行方向，转弯处混合两侧轨迹。 */
  function relay(id,ms){
    // 弧线向外弯，防止转场前后沿原路反折。各指针分布在不同的校对区域。
    const direction=id%2?-1:1;
    const time=ms/(1340+noise(id+5)*560)+noise(id+93)*7;
    /** 使用固定的分工编号，自动降档不会把其他光标重新排队。 */
    function sample(t){
      const j=Math.floor(t);
      return flight(anchor(id,j*direction,40),anchor(id,(j+1)*direction,40),t-j,id);
    }
    const a=sample(time-.11),b=sample(time+.11);
    const span=.54+.53*noise(id+63),offset=(1-span)*.43,theta=id*2.39996323;
    return {x:.5+(a.x+b.x-1)*.5*span+offset*Math.cos(theta),
      y:.5+(a.y+b.y-1)*.5*span+offset*Math.sin(theta)};
  }
  /** 在空闲区间执行校齐、聚集、分派、撤场。重复求值不依赖播放历史。 */
  function point(plan,i,t){
    const count=plan.lanes.length,lane=plan.lanes[i];
    const angle=(i*.61803399%1)*Math.PI*2;
    const entry=[.5+Math.cos(angle)*(.14+.78*noise(i)),.5+Math.sin(angle)*(.14+.78*noise(i))];
    const cluster=[.5+Math.cos(angle)*(.085+.1*noise(i)),.5+Math.sin(angle)*(.085+.1*noise(i))];
    const gather=.034+.023*noise(4*i);
    if(t<gather)return flight(entry,cluster,t/gather,i);
    let a=cluster,start=gather,b=anchor(i,9,count),end=.895;
    for(const job of lane){
      if(t<job.at){end=job.at;b=corner(job,0);break;}
      if(t<job.at+job.span){
        const f=ease((t-job.at)/job.span),[x,y]=corner(job,f);
        return {x,y,job,f};
      }
      a=corner(job,1);start=job.at+job.span;
    }
    if(t>=end){
      const out=[.5+1.6*Math.cos(angle),.5+1.6*Math.sin(angle)];
      return flight(b,out,(t-end)/(.045+.035*noise(i)),i);
    }
    const hops=Math.max(1,Math.round((end-start)/(.11+.061*noise(i))));
    const q=unit((t-start)/(end-start))*hops,j=Math.floor(q);
    const from=j===0?a:anchor(i,j,count);
    const to=j+1===hops?b:anchor(i,j+1,count);
    return flight(from,to,q-j,i);
  }
  return {palette,relay,limit,defaults,duration,defaultSize,pointerSize,divide,schedule,point,ease,unit,flight};
})();
if(typeof module!=='undefined')module.exports=Swarm;
