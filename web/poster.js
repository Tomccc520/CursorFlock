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
