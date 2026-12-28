/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

'use strict';
/** 用矢量形状绘制原创橙味汽水示例，无外部图片、字体或网络请求。 */
function makePoster() {
  const canvas=document.createElement('canvas');
  canvas.width=1200;canvas.height=1280;
  const c=canvas.getContext('2d');
  let seed=78;
  /** 固定装饰物和颗粒位置，保证回放一致。 */
  function rand(){seed=seed*16807%2147483647;return seed/2147483647;}
  /** 绘制带透明度的圆。 */
  function circle(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
  /** 绘制文字与角标。 */
  function text(s,x,y,size,color,weight=800,font='Arial',align='center'){
    c.fillStyle=color;c.font=weight+' '+size+'px '+font+', sans-serif';c.textAlign=align;c.fillText(s,x,y);
  }
  /** 水平金属或塑料反光。 */
  function shine(x1,x2,colors){
    const g=c.createLinearGradient(x1,0,x2,0);colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
  }
  /** 绘制一片带果粒的鲜橙切片。 */
  function orange(x,y,r,angle,ratio){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(1,ratio);
    circle(0,20,r+3,'#ef6500');circle(0,8,r+3,'#ff9415');circle(0,0,r,'#ffae1b');circle(0,0,r*.946,'#fff1ba');
    const g=c.createRadialGradient(0,0,12,0,0,r);g.addColorStop(0,'#ffb316');g.addColorStop(.7,'#ff8500');g.addColorStop(1,'#ffb000');
    for(let i=0;i<10;i++){
      c.rotate(Math.PI/5);c.beginPath();c.moveTo(r*.065,0);c.arc(0,0,r*.872,-.291,.291);c.closePath();c.fillStyle=g;c.fill();
      for(let j=0;j<130;j++){
        c.save();c.rotate((rand()-.5)*.55);c.fillStyle=j%3?'#fff6bb52':'#e0440029';
        c.beginPath();c.ellipse((.12+Math.sqrt(rand())*.7)*r,0,r*rand()*.07,r*.008,0,0,7);c.fill();c.restore();
      }
    }
    circle(0,0,r*.075,'#fff0ac');c.restore();
  }
  /** 绘制卷曲叶片及叶脉。 */
  function leaf(x,y,angle,s){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
    c.fillStyle=shine(0,230,['#0d5140','#167044','#99bd20']);
    c.fill(new Path2D('M0 0Q60 -145 230 -82Q164 20 0 0'));
    c.fillStyle='#003c3660';c.fill(new Path2D('M0 0Q104 -65 230 -82Q164 20 0 0'));
    c.strokeStyle='#d3e45598';c.lineWidth=2;c.stroke(new Path2D('M0 0Q104 -65 230 -82'));c.restore();
  }
  /** 绘制圆柱状罐体、压边、渐变高光和凝露。 */
  function can(){
    c.save();c.translate(598,680);c.rotate(.225);
    const metal=shine(-175,175,['#787074','#fffee5','#a09c95','#f3ecd8','#fffdec','#aea9a0','#736866','#fcf2d9']);
    c.shadowColor='#83270060';c.shadowBlur=40;c.shadowOffsetX=24;c.shadowOffsetY=24;
    const body=new Path2D('M-166 -369 Q-168 -346 -193 -311 Q-201 -299 -201 -261 L-201 289 Q-200 320 -170 348 L-160 363 H160 L170 348 Q200 320 201 289 L201 -261 Q201 -299 193 -311 Q168 -346 166 -369Z');
    c.fillStyle='#ff6125';c.fill(body);c.shadowColor='transparent';
    c.save();c.clip(body);
    c.fillStyle=shine(-200,200,['#db3409','#ff5d15','#ff7723','#ff5416','#fc4f07','#dc3405']);c.fillRect(-210,-380,420,760);
    c.fillStyle='#ffb319';c.fill(new Path2D('M-210 24 Q-51 -85 215 -126 L225 268 Q106 188 -209 282Z'));
    c.fillStyle='#ffde55';c.fill(new Path2D('M-213 206 Q-136 91 214 43 L224 252 Q112 194 -210 292Z'));
    text('S U N   C L U B',0,-249,22,'#fff5c4',900);
    c.save();c.rotate(-.17);c.scale(.84,1.08);
    text('ZEST',0,-27,153,'#b33211',900,'Impact, Arial Black');
    text('ZEST',-3,-36,153,'#fff4cb',900,'Impact, Arial Black');
    c.restore();
    text('ORANGE',0,17,32,'#872d14',900,'Arial Black');
    leaf(-5,113,-.11,.57);orange(-25,135,91,.16,.91);
    text('SPARKLING  •  CITRUS',0,277,20,'#fff5cf',900);text('330 mL',0,316,21,'#fff5cf');
    c.fillStyle=shine(-202,202,['#4400004f','#ffc77630','#ffffff50','#ffffff12','#ffffff00','#79050019','#45000050','#fffbda38']);c.fillRect(-204,-370,408,740);
    for(let i=0;i<220;i++){
      const x=rand()*384-192,y=rand()*630-311,r=1+rand()**4*8;
      circle(x,y+1,r,'#6018003a');circle(x,y+1,r*.8,'#ffdd9c55');circle(x-r*.3,y-r*.4,r*.37,'#ffffffae');
    }
    c.restore();
    for(const y of [-374,356]){
      c.fillStyle=metal;c.beginPath();c.roundRect(-174,y,348,19,9);c.fill();
      c.fillStyle='#fffbe4';c.fillRect(-167,y+2,334,2);c.fillStyle='#59381266';c.fillRect(-164,y+15,328,3);
    }
    c.restore();
  }
  // 只在载入时绘制一次独立素材，用于重建演示。合成后的海报仍用于识别与导出。
  canvas.parts=[];
  /** 从透明画布裁出本次实际绘制的像素，记录图层范围和入场时刻。 */
  function layer(bounds,at,span,kind,paint){
    const [x,y,w,h]=bounds;
    c.save();c.clearRect(0,0,1200,1280);paint();c.restore();
    const piece=document.createElement('canvas');piece.width=w;piece.height=h;
    piece.getContext('2d').drawImage(canvas,-x,-y);
    canvas.parts.push({image:piece,box:[x/1200,y/1280,w/1200,h/1280],at,span,kind});
  }
  layer([0, 0, 1200, 1280],0.105,0.123,'box',()=>{
    const bg=c.createLinearGradient(0,0,260,1280);bg.addColorStop(0,'#ff882a');bg.addColorStop(.56,'#ffc132');bg.addColorStop(1,'#ff8920');
    c.fillStyle=bg;c.fillRect(0,0,1200,1280);
  });
  layer([137, 247, 914, 914],0.185,0.099,'box',()=>{
    circle(594,704,457,'#ffdd54');
  });
  layer([0, 922, 1200, 358],0.215,0.077,'box',()=>{
    c.fillStyle='#fa7423';c.fill(new Path2D('M0 1001Q700 890 1200 966V1280H0'));
  });
  layer([124, 955, 952, 134],0.294,0.081,'box',()=>{
    c.save();c.translate(600,710);c.scale(1,.14);const ground=c.createRadialGradient(0,2230,0,0,2230,476);ground.addColorStop(0,'#8c2212cc');ground.addColorStop(1,'#8c220000');circle(0,2230,475,ground);c.restore();
  });
  layer([40, 28, 245, 56],0.309,0.076,'line',()=>{
    text('SUN CLUB®',56,68,27,'#fff6d9',900,'Arial Black','left');
  });
  layer([841, 35, 320, 50],0.32,0.089,'line',()=>{
    text('01   /   CITRUS SERIES',1142,68,22,'#fff6d9',800,'Arial','right');
  });
  layer([40, 85, 1120, 290],0.364,0.144,'line',()=>{
    c.save();c.translate(600,56);c.scale(1,1.00);c.font='900 302px Impact, "Arial Black", sans-serif';c.textAlign='center';c.fillStyle='#fff4d3';c.fillText('FRESH!',0,286,1090);c.restore();
  });
  layer([602, 420, 587, 589],0.429,0.102,'box',()=>{
    orange(884,704,258,-.58,.89);
  });
  layer([863, 365, 320, 218],0.459,0.108,'box',()=>{
    leaf(887,561,-.3,1.14);
  });
  layer([28, 465, 323, 255],0.49,0.102,'box',()=>{
    leaf(336,607,3.72,1.18);
  });
  layer([0, 328, 1200, 729],0.52,0.13,'box',()=>{
    for(let i=0;i<62;i++){
      const x=rand()*1170,y=365+rand()*625,r=3+rand()**3*21;
      circle(x,y,r,'#ff700032');circle(x-2,y-3,r*.91,'#fffce335');circle(x-r*.36,y-r*.48,r*.28,'#fffee0d9');
    }
  });
  layer([259, 230, 682, 889],0.56,0.142,'box',()=>{
    can();
  });
  layer([4, 954, 348, 234],0.609,0.081,'box',()=>{
    leaf(327,1038,3.31,1.24);
  });
  layer([87, 700, 485, 470],0.65,0.108,'box',()=>{
    orange(318,924,203,.53,.88);
  });
  layer([809, 859, 245, 245],0.709,0.071,'box',()=>{
    c.save();c.translate(932,981);c.rotate(-.21);c.beginPath();
    for(let i=0;i<40;i++){const r=i%2?96:115;c.lineTo(Math.cos(i*Math.PI/20)*r,Math.sin(i*Math.PI/20)*r);}
    c.fillStyle='#214e37';c.fill();text('100%',0,3,49,'#fff3c9',900,'Arial Black');text('ZESTY',0,37,23,'#fff3c9');c.restore();
  });
  layer([39, 1150, 390, 86],0.729,0.077,'line',()=>{
    text('鲜 橙 气 泡 水',60,1211,44,'#fff6d9',900,'sans-serif','left');
  });
  layer([670, 1162, 488, 79],0.741,0.103,'line',()=>{
    text('ORANGE   /   SPARKLING WATER',1140,1207,25,'#fff4d3',900,'Arial','right');
  });
  c.clearRect(0,0,1200,1280);
  for(const part of canvas.parts)c.drawImage(part.image,Math.round(part.box[0]*1200),Math.round(part.box[1]*1280));
  const pixels=c.getImageData(0,0,1200,1280);
  for(let i=0;i<pixels.data.length;i+=4) {
    const noise=(rand()-.5)*13;
    for(let j=0;j<3;j++)pixels.data[i+j]+=noise;
  }
  c.putImageData(pixels,0,0);
  return canvas;
}

/** 按真实绘图顺序保留透明素材与各自的边界。合成图仅用于识别、概览和导出。 */
function createSheet(width,height){
  const sheet=document.createElement('canvas');sheet.width=width;sheet.height=height;
  sheet.elements=[];
  /** 每个图层使用独立的局部像素，显隐不会在底下留下整张成图。 */
  sheet.add=(label,bounds,screen,paint)=>{
    const [x,y,w,h]=bounds;
    const sprite=document.createElement('canvas');sprite.width=w;sprite.height=h;
    const c=sprite.getContext('2d');
    c.translate(-x,-y);paint(c);
    sheet.getContext('2d').drawImage(sprite,x,y);
    sheet.elements.push({label,screen,sprite,box:[x/width,y/height,w/width,h/height]});
  };
  return sheet;
}

/** 将海报的原始透明绘图素材按用途组合，不从成品海报上截取矩形代替图层。 */
function posterElements(poster){
  const groups=[
    ['渐变底色',[0]],['光影与地面',[1,2,3]],['系列标识',[4,5]],['主标题 · FRESH!',[6]],
    ['右侧橙片',[7]],['装饰叶片',[8,9]],['气泡纹理',[10]],['商品主体 · ZEST',[11]],
    ['前景橙片',[12,13]],['圆形贴标',[14]],['底部文案',[15,16]]
  ];
  const sheet=createSheet(poster.width,poster.height);
  for(const [name,indices] of groups){
    const items=indices.map(i=>poster.parts[i]);
    const x=Math.min(...items.map(p=>Math.round(p.box[0]*poster.width)));
    const y=Math.min(...items.map(p=>Math.round(p.box[1]*poster.height)));
    const w=Math.max(...items.map(p=>Math.round(p.box[0]*poster.width)+p.image.width))-x;
    const h=Math.max(...items.map(p=>Math.round(p.box[1]*poster.height)+p.image.height))-y;
    sheet.add(name,[x,y,w,h],0,c=>{
      for(const part of items)c.drawImage(part.image,Math.round(part.box[0]*poster.width),Math.round(part.box[1]*poster.height));
    });
  }
  poster.elements=sheet.elements;
  return sheet.elements;
}

/** 将内置商品详情绘成透明图层，底色、文字、装饰、罐身均可分别生成和隐藏。 */
function makeLongPoster(poster){
  const sheet=createSheet(900,4640);
  const cream='#fff6da',ink='#144d38',orange='#ff6c1b',yellow='#ffda45';
  let c,screen=0,offset=0;
  /** 按画面局部坐标绘制矩形色块。 */
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  /** 以指定字重和最大宽度绘制中英文标题。 */
  function type(value,x,y,size,color,max=800,font='Arial Black, PingFang SC'){
    c.fillStyle=color;c.font='900 '+size+'px '+font+',sans-serif';c.fillText(value,x,y,max);
  }
  /** 复用原画布的矢量图层栅格，以中心点控制缩放和角度。 */
  function art(index,x,y,w,rotation=0){
    const item=poster.parts[index].image,h=w*item.height/item.width;
    c.save();c.translate(x,y);c.rotate(rotation);c.drawImage(item,-w/2,-h/2,w,h);c.restore();
  }
  /** 将当前屏的局部位置映射到整张画布，保存独立的透明素材。 */
  function layer(name,x,y,w,h,paint){
    sheet.add(name,[x,y+offset,w,h],screen,ctx=>{c=ctx;c.translate(0,offset);paint();});
  }
  /** 每屏开始时单独生成色块底图和品牌信息。 */
  function section(y,h,bg,color,section){
    offset=y;screen++;
    layer('第 '+(screen+1)+' 屏底色',0,0,900,h,()=>rect(0,0,900,h,bg));
    layer('系列标识 0'+screen,40,21,820,80,()=>{
      type('SUN CLUB®',46,65,26,color);type(section,613,65,19,color,238,'Arial');rect(46,89,808,2,color);
    });
  }
  const source=poster.parts;
  /** 用原始海报素材构造首屏，按预先定义的堆叠顺序合成。 */
  function hero(name,indices){
    const parts=indices.map(i=>source[i]);
    const x=Math.floor(Math.min(...parts.map(p=>p.box[0]*900)));
    const y=Math.floor(Math.min(...parts.map(p=>p.box[1]*960)));
    const w=Math.ceil(Math.max(...parts.map(p=>(p.box[0]+p.box[2])*900)))-x;
    const h=Math.ceil(Math.max(...parts.map(p=>(p.box[1]+p.box[3])*960)))-y;
    layer(name,x,y,w,h,()=>{
      for(const part of parts){
        const [l,t,bw,bh]=part.box;c.drawImage(part.image,l*900,t*960,bw*900,bh*960);
      }
    });
  }
  hero('首屏底色',[0]);hero('光影与地面',[1,2,3]);hero('主标题 · FRESH!',[4,5,6]);
  hero('鲜橙与叶片',[7,8,9,10]);hero('商品主体 · ZEST',[11]);hero('前景橙片',[12,13]);hero('圆形贴标',[14]);
  layer('产品规格',0,855,900,213,()=>{
    for(const i of [15,16]){
      const p=source[i],[l,t,w,h]=p.box;c.drawImage(p.image,l*900,t*960,w*900,h*960);
    }
    rect(0,960,900,108,orange);type('ZEST   /   橙味气泡水      •      330 mL',46,1030,34,cream);
  });
  section(1068,890,cream,ink,'01     /     CITRUS');
  layer('标题 · 一口鲜橙',28,112,778,310,()=>{
    type('一口鲜橙',41,247,132,ink);type('满口阳光。',41,398,132,orange);
  });
  layer('大字 · CITRUS',21,495,860,320,()=>type('CITRUS',37,774,255,'#ffdc55',835,'Impact'));
  layer('鲜橙切面',270,250,630,640,()=>art(7,655,649,700,.18));
  layer('装饰叶片',409,206,491,342,()=>{art(8,614,397,336,-.35);art(9,793,384,225,1.37);});
  layer('风味说明',36,460,338,128,()=>{type('01',43,528,59,ink);type('ORANGE   /   鲜橙风味',48,575,23,ink,300,'Arial');});
  section(1958,890,ink,cream,'02     /     SPARKLING');
  layer('气泡纹理',0,0,900,890,()=>{c.globalAlpha=.61;art(10,478,492,1220,.18);});
  layer('标题 · POP!',20,101,865,398,()=>type('POP!',26,464,377,yellow,832,'Impact'));
  layer('点缀叶片',585,35,302,245,()=>art(8,730,150,240,.1));
  layer('商品罐身',270,130,630,760,()=>art(11,628,549,520,-.5));
  layer('文案 · 清爽绽放',35,559,427,288,()=>{
    type('气泡升起',48,653,79,cream,390);type('清爽绽放',48,744,79,cream,390);
    type('OPEN   •   SIP   •   ENJOY',51,823,24,yellow,402,'Arial');
  });
  section(2848,890,yellow,ink,'03     /     DETAILS');
  layer('细节放大看',29,120,670,150,()=>type('细节放大看',41,245,115,ink));
  const panels=[[11,543,485,1430,-.22],[13,193,516,511,.1],[14,670,501,260,0]];
  for(const [i,args] of panels.entries()){
    const x=44+i*276;
    layer(['包装细节','橙子切片','鲜橙标记'][i],x,308,258,379,()=>{
      c.save();c.beginPath();c.roundRect(x,308,258,379,28);c.clip();
      rect(x,308,258,379,[orange,cream,'#ff9845'][i]);
      if(i===0)c.translate(-340,70);
      else if(i===1)c.translate(242,-20);
      else c.translate(55,0);
      art(...args);c.restore();
    });
  }
  layer('规格文案',43,700,812,125,()=>{
    for(let i=0;i<3;i++){
      const x=44+i*276;
      type(['易拉罐装','橙子切片','鲜橙标记'][i],x+10,756,40,ink);
      type(['330 mL','ORANGE','SUN CLUB®'][i],x+10,802,22,ink,220,'Arial');
    }
  });
  section(3738,902,orange,cream,'04     /     SUN CLUB');
  layer('标题 · CHEERS!',20,98,860,407,()=>type('CHEERS!',28,475,385,cream,843,'Impact'));
  layer('气泡装饰',0,211,900,610,()=>art(10,450,580,924));
  layer('左侧罐体',0,219,655,683,()=>art(11,308,552,422,-.42));
  layer('右侧罐体',330,235,569,665,()=>art(11,591,559,427,.09));
  layer('点缀橙片',0,594,900,308,()=>{art(13,158,765,330,.25);art(8,739,726,270,.2);});
  layer('页脚 · SUN CLUB',0,816,900,86,()=>{
    rect(0,816,900,86,ink);type('SUN CLUB®     /     FRESH ORANGE',36,873,30,cream);type('概念设计示例',686,872,23,cream);
  });
  return sheet;
}
