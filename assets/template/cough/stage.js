import {createActor} from './actor.js';

// Deterministic frames. All timings are in seconds on the final 33.6 s timeline.
const W=1920,H=1080,T=33.6,TAU=Math.PI*2;
const navy='#061420',panel='#0a1e2e',cyan='#67d5dc',teal='#61e6c7',gold='#ffc363',red='#ff6f68',white='#e9f4f3';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=(t,a,b)=>{const q=clamp((t-a)/(b-a));return q*q*(3-2*q)};
const lerp=(a,b,u)=>a+(b-a)*u;
const hash=n=>{let x=Math.sin(n*127.1+31.71)*43758.5453;return x-Math.floor(x)};
const events=[0,4.1,8.4,12.1,25,29.2,33.6];
const inhale=(t,bursts)=>Math.max(0,...bursts.map(at=>{const lead=(t-(at-.31))/.22,release=(at-t)/.09;return clamp(lead)*clamp(release)}));

export function createFilm(canvas,wave=[]){
  const c=canvas.getContext('2d',{alpha:false});
  const renderActor=createActor();
  const particleCanvas=document.createElement('canvas');particleCanvas.width=640;particleCanvas.height=360;
  const gl=particleCanvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true});
  let particleProgram,particleBuffer,particleLoc;
  if(gl){
    const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
    const vs=compile(gl.VERTEX_SHADER,`#version 300 es\nprecision highp float; in vec4 aParticle; out float vAlpha; void main(){vec2 uv=aParticle.xy/vec2(640.0,360.0);gl_Position=vec4(uv.x*2.0-1.0,1.0-uv.y*2.0,0,1);gl_PointSize=aParticle.z;vAlpha=aParticle.w;}`);
    const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es\nprecision mediump float; in float vAlpha; out vec4 outColor; void main(){float d=length(gl_PointCoord-vec2(.5))*2.0;float core=1.0-smoothstep(.22,.54,d);float halo=(1.0-smoothstep(.4,1.0,d))*.36;float a=(core+halo)*vAlpha;outColor=vec4(mix(vec3(1.0,.57,.11),vec3(1.0,.91,.61),core*.78)*a,a);}`);
    particleProgram=gl.createProgram();gl.attachShader(particleProgram,vs);gl.attachShader(particleProgram,fs);gl.linkProgram(particleProgram);
    if(!gl.getProgramParameter(particleProgram,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(particleProgram));
    particleBuffer=gl.createBuffer();particleLoc=gl.getAttribLocation(particleProgram,'aParticle');
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.viewport(0,0,640,360);gl.useProgram(particleProgram);gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);gl.enableVertexAttribArray(particleLoc);gl.vertexAttribPointer(particleLoc,4,gl.FLOAT,false,0,0);
  }
  function path(points,color,width=1){c.beginPath();points(c);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  function box(x,y,w,h,r=8,fill,stroke='#24465a',lw=1){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke()}}
  function label(s,x,y,size=21,color=white,weight=600,align='left'){c.fillStyle=color;c.font=`${weight} ${size}px "Microsoft YaHei", "Noto Sans SC", Arial, sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y)}
  function orb(x,y,r,color,blur=0){c.save();c.shadowColor=color;c.shadowBlur=blur;c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.restore()}
  function line(x,y,X,Y,color=cyan,lw=2){path(g=>{g.moveTo(x,y);g.lineTo(X,Y)},color,lw)}
  function panelRect(x,y,w,h,num,title,right='MODEL'){
    const g=c.createLinearGradient(x,y,x,y+h);g.addColorStop(0,'#102d3c');g.addColorStop(1,'#071a29');box(x,y,w,h,8,g,'#23475b',2);
    c.save();c.beginPath();c.rect(x+2,y+2,w-4,h-4);c.clip();c.strokeStyle='rgba(81,173,190,.055)';c.lineWidth=1;
    for(let gx=x+18;gx<x+w;gx+=32){c.beginPath();c.moveTo(gx,y+2);c.lineTo(gx,y+h);c.stroke()}
    for(let gy=y+16;gy<y+h;gy+=32){c.beginPath();c.moveTo(x+2,gy);c.lineTo(x+w,gy);c.stroke()}
    c.restore();line(x+1,y+44,x+w-1,y+44,'#30566a',1);
    label(num,x+16,y+22,16,cyan,700);label(title,x+48,y+22,18,'#d9ebea',650);label(right,x+w-16,y+22,13,'#7e9cab',500,'right');
  }
  function scene(x,y,w,h,opts){
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
    const a=renderActor(c,x,y,w,h,opts)||{};c.restore();
    return {mouth:a.mouth||[x+w*.39,y+h*.42],palm:a.palm||[x+w*.45,y+h*.43],elbow:a.elbow||[x+w*.41,y+h*.48],pole:a.pole||[x+w*.75,y+h*.48],contact:a.contact||[x+w*.75,y+h*.50],airOrigin:a.airOrigin||a.mouth||[x+w*.39,y+h*.42],tissue:a.tissue||a.palm||[x+w*.45,y+h*.43]};
  }
  function reticle(x,y,r=29,color=gold,alpha=1){c.save();c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=2;c.shadowColor=color;c.shadowBlur=13;c.beginPath();c.arc(x,y,r,-2.15,-.75);c.moveTo(x+Math.cos(.95)*r,y+Math.sin(.95)*r);c.arc(x,y,r,.95,2.36);c.stroke();c.shadowBlur=0;line(x-r-8,y,x-r+3,y,color,1);line(x+r-3,y,x+r+8,y,color,1);line(x,y-r-8,x,y-r+3,color,1);line(x,y+r-3,x,y+r+8,color,1);c.restore()}
  function leader(x,y,tx,ty,textValue,color=gold){c.save();c.strokeStyle=color;c.lineWidth=1.5;c.beginPath();c.moveTo(x,y);c.lineTo(tx,ty);c.lineTo(tx+Math.sign(tx-x)*46,ty);c.stroke();orb(x,y,3,color,7);label(textValue,tx+Math.sign(tx-x)*52,ty,17,color,700,tx>x?'left':'right');c.restore()}
  function particleCloud(x,y,t,mode,scale=1,opacity=1,clipRect){
    const p=clamp(t),n=mode==='bare'?135:mode==='palm'?62:mode==='elbow'?46:35;
    const data=new Float32Array(n*4);let count=0;
    for(let i=0;i<n;i++){
      const q=hash(i+1),v=hash(i+201),v2=hash(i+404),lead=i%17===0;
      const spread=mode==='bare'?1:mode==='palm'?.43:mode==='elbow'?.29:.23;
      const travel=(15+q*370)*p*scale*spread;
      const bend=mode==='elbow'?.85:mode==='palm'?1.15:.75;
      const dx=travel,dy=(v-.48)*travel*bend-Math.sin(p*Math.PI)*11*scale;
      const xx=80+dx,yy=180+dy;
      if(xx<0||xx>638||yy<0||yy>358)continue;
      data[count*4]=xx;data[count*4+1]=yy;data[count*4+2]=(lead?23:7+v2*6)*scale;data[count*4+3]=opacity*(lead?.98:.52+.35*v2)*(1-p*.22);count++;
    }
    c.save();if(clipRect){c.beginPath();c.rect(...clipRect);c.clip()}
    if(gl){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,count*4),gl.DYNAMIC_DRAW);gl.drawArrays(gl.POINTS,0,count);c.drawImage(particleCanvas,x-80,y-180)}
    else{for(let i=0;i<count;i++){let j=i*4;orb(x-80+data[j],y-180+data[j+1],data[j+2]*.34,'#ffc363')}}
    c.restore();
  }
  function contactDots(x,y,t,mode,scale=1){if(t<0)return;let n=mode==='palm'?9:mode==='elbow'?7:5;c.save();for(let i=0;i<n;i++){let xx=x+(hash(i+401)-.5)*42*scale,yy=y+(hash(i+532)-.5)*35*scale;orb(xx,yy,(i%3===0?3.8:2.5)*scale,'#ffc16b')}c.restore()}
  function status(x,y,s,color=cyan){orb(x,y,3,color,6);label(s,x+12,y,15,color,700)}
  function top(section,title,step){
    c.fillStyle=navy;c.fillRect(0,0,W,H);
    const g=c.createRadialGradient(780,510,50,780,510,1030);g.addColorStop(0,'rgba(30,100,125,.15)');g.addColorStop(1,'rgba(2,8,16,0)');c.fillStyle=g;c.fillRect(0,0,W,H);
    label('THE COUGH LAB',30,38,24,'#eef8fa',700);line(244,20,244,53,'#446478',1);label(title,266,38,22,'#bfcfd8',650);
    label(`0${section} / 06`,1554,38,17,teal,700);line(1660,22,1660,52,'#416073',1);label(['THE PROBLEM','THE TRACE','COMPARISON','THE METHOD','SIDE BY SIDE','REPLAY'][section-1],1680,38,16,'#bed9db',600);
    line(26,66,1894,66,'#315167',1);
  }
  function footer(t,subtitle,detail='橙色颗粒为原理示意，不代表病毒量'){
    line(30,994,1890,994,'#24485a',1);
    label(subtitle,960,1034,34,subtitle.includes('？')?white:teal,700,'center');
    label(detail,1888,1070,15,'#829eaa',500,'right');
    let total=0;for(let i=0;i<events.length-1;i++){const v=events[i];if(t>=v){total=i;}}
    for(let i=0;i<6;i++){let sx=30+i*53;box(sx,1060,39,5,2,i<=total?teal:'#284456',null)}
  }
  function captionBar(x,y,w,textValue,color=cyan){box(x,y,w,35,5,'rgba(4,18,29,.78)',color,1);orb(x+18,y+17,3,color,7);label(textValue,x+31,y+18,16,color,700)}
  function waveform(x,y,w,h,t,offset=0){
    line(x,y+h*.5,x+w,y+h*.5,'#305268',1);for(let k=0;k<=8;k++){let xx=x+w*k/8;line(xx,y+3,xx,y+h-3,'rgba(88,148,170,.13)',1)}if(!wave.length)return;
    const now=Math.floor(t*240),span=Math.floor(w/3),back=now-span;
    for(let sign of [-1,1]){c.beginPath();for(let px=0;px<w;px+=3){let ix=back+Math.floor(px/3);let a=wave[Math.max(0,Math.min(wave.length-1,ix))]||0;let yy=y+h*.5+sign*a*h*.43;if(px===0)c.moveTo(x+px,yy);else c.lineTo(x+px,yy)}c.strokeStyle=cyan;c.lineWidth=1.5;c.shadowColor=cyan;c.shadowBlur=6;c.stroke();c.shadowBlur=0}orb(x+w-3,y+h*.5,3,cyan,5);
  }
  function transition(t,start){let q=(t-start);if(q<0||q>.32)return;const a=Math.sin(Math.PI*q/.32)*.24;c.save();c.fillStyle=`rgba(181,235,233,${a})`;c.fillRect(0,0,W,H);c.restore()}
  function metroBackdrop(x,y,w,h,t){
    c.save();c.strokeStyle='rgba(126,190,201,.27)';c.lineWidth=5;c.beginPath();c.roundRect(x+46,y+80,w-92,h*.51,18);c.stroke();
    c.fillStyle='rgba(82,132,149,.11)';c.fillRect(x+55,y+90,w-110,h*.49);
    for(let i=0;i<11;i++){let sx=x+75+i*(w-150)/10+Math.sin(t*.45+i)*2;line(sx,y+99,sx,y+99+h*.46,'rgba(123,176,193,.13)',6)}
    for(let i=0;i<5;i++){let sx=x+105+i*(w-210)/4;line(sx,y+66,sx,y+157,'rgba(145,198,202,.3)',3);c.beginPath();c.ellipse(sx,y+170,14,20,0,0,TAU);c.strokeStyle='rgba(164,219,220,.4)';c.lineWidth=4;c.stroke()}
    c.restore();
  }

  function four(t,replay=false){
    const a=replay?29.2:0,l=t-a,mode=replay?'elbow':'palm';
    top(replay?6:1,replay?'再来一次，结果会变吗？':'你以为，用手捂住嘴就够了吗？',replay?'REPLAY':'01  /  THE PROBLEM');
    const left={x:26,y:82,w:614,h:896},main={x:655,y:82,w:1239,h:607},micro={x:655,y:701,w:609,h:277},meter={x:1278,y:701,w:616,h:277};
    panelRect(left.x,left.y,left.w,left.h,'01','习惯动作','3D MODEL');
    panelRect(main.x,main.y,main.w,main.h,'02','Respiratory particles','SLOW MOTION');
    panelRect(micro.x,micro.y,micro.w,micro.h,'03',replay?'Elbow contact':'Palm surface','MACRO');
    panelRect(meter.x,meter.y,meter.w,meter.h,'04','Motion tracker','MODEL');
    const pulse=Math.max(0,1-Math.abs(l-.8)/.14,1-Math.abs(l-1.28)/.15);
    const raise=ease(l,.32,.66),grab=ease(l,replay?2.28:2.32,replay?2.95:2.9);
    const breath=inhale(l,[.8,1.28]);
    const pr=scene(left.x+12,left.y+58,left.w-24,left.h-91,{view:'body',mode,t,raise,cough:pulse,breath,grab,thumb:replay?ease(l,3.05,3.5):0,mood:replay?'happy':l>3.2?'oops':'neutral'});
    let an=scene(main.x+18,main.y+53,main.w-36,main.h-69,{view:'side',mode,t,raise,cough:pulse,breath,grab});
    for(const burst of [.8,1.28])if(l>=burst){const age=l-burst;particleCloud(an.mouth[0],an.mouth[1],ease(age,0,.95),mode,1.28,.9*(1-ease(age,.45,1.8)),[main.x+5,main.y+47,main.w-10,main.h-52])}
    if(l>.8&&l<2.5)reticle(an.mouth[0],an.mouth[1],42,gold,.7);
    const contactPoint=replay?an.elbow:an.palm;
    if(l>1.56){contactDots(contactPoint[0],contactPoint[1],l-1.56,mode,.88);leader(contactPoint[0],contactPoint[1],replay?contactPoint[0]-82:contactPoint[0]+110,replay?contactPoint[1]+100:contactPoint[1]-65,replay?'肘窝遮挡':'手掌接触')}
    if(l>2.9&&!replay){contactDots(an.contact[0],an.contact[1],l-2.9,'palm',1.2);if(l>3.18)captionBar(main.x+main.w-285,main.y+72,236,'CONTACT MARK',red)}
    if(l>3.15){captionBar(left.x+308,left.y+440,230,replay?'GOOD COVER':'HAND CONTACT',replay?teal:red);let xx=main.x+main.w-180,yy=main.y+205;c.save();c.strokeStyle=replay?teal:red;c.lineWidth=7;c.shadowColor=replay?teal:red;c.shadowBlur=25;c.beginPath();c.arc(xx,yy,46,0,TAU);c.stroke();c.beginPath();if(replay){c.moveTo(xx-22,yy);c.lineTo(xx-5,yy+18);c.lineTo(xx+28,yy-18)}else{c.moveTo(xx-19,yy-19);c.lineTo(xx+19,yy+19);c.moveTo(xx+19,yy-19);c.lineTo(xx-19,yy+19)}c.stroke();c.restore()}
    const ma=scene(micro.x+13,micro.y+52,micro.w-26,micro.h-63,{view:replay?'close':'hand',mode,t,raise,cough:pulse,breath,grab});
    if(l>1.6){const pp=replay?ma.elbow:ma.palm;contactDots(pp[0],pp[1],l-1.6,mode,1.2)}
    if(l>1.56)label(replay?'COVERED':'CONTACT',micro.x+31,micro.y+micro.h-28,22,replay?teal:red,700);
    line(left.x+24,left.y+left.h-105,left.x+left.w-24,left.y+left.h-105,'#31546a',1);
    label('遮挡',left.x+28,left.y+left.h-73,16,'#87a4ae',500);label(replay?'肘窝':'手掌',left.x+28,left.y+left.h-38,21,white,700);
    label('接下来',left.x+left.w*.56,left.y+left.h-73,16,'#87a4ae',500);label(l<2.25?'准备抓杆':'触碰扶杆',left.x+left.w*.56,left.y+left.h-38,21,l<2.25?cyan:gold,700);
    label('COUGHS',meter.x+28,meter.y+84,16,'#8baab6',500);label(l<.8?'00':l<1.28?'01':'02',meter.x+30,meter.y+133,68,white,700);
    waveform(meter.x+28,meter.y+166,meter.w-56,61,t);
    status(meter.x+32,meter.y+meter.h-25,l>3.2?(replay?'ELBOW COVER':'CONTACT POSSIBLE'):'TRACKING',l>3.2?(replay?teal:red):cyan);
    footer(t,replay?'用纸巾或肘窝遮住口鼻。  COVER YOUR COUGH':l<2.2?'你以为，用手捂住嘴就够了吗？':'看看这只手，接下来碰了什么？');
    transition(t,a)
  }

  function trace(t){
    let l=t-4.1;top(2,'一声咳嗽，飞沫去了哪里？','02  /  THE TRACE');
    let A={x:26,y:82,w:906,h:896},B={x:944,y:82,w:950,h:896};
    panelRect(A.x,A.y,A.w,A.h,'01','Side view','SLOW MOTION');panelRect(B.x,B.y,B.w,B.h,'02','Particle tracking','CLOSE-UP');
    const pulse=Math.max(0,1-Math.abs(l-.70)/.22),raise=ease(l,.25,.62);
    const breath=inhale(l,[.70]);
    let aa=scene(A.x+20,A.y+58,A.w-40,A.h-92,{view:'side',mode:'bare',t,raise,cough:pulse,breath});
    let bb=scene(B.x+16,B.y+57,B.w-32,B.h-84,{view:'close',mode:'bare',t,raise,cough:pulse,breath});
    const p=ease(l,.67,3.5);if(l>.67)particleCloud(aa.mouth[0],aa.mouth[1],p,'bare',1.5,.94,[A.x+5,A.y+46,A.w-10,A.h-50]);
    const ox=bb.mouth[0],oy=bb.mouth[1];if(l>.67)particleCloud(ox,oy,p,'bare',2.5,.97,[B.x+5,B.y+46,B.w-10,B.h-50]);
    if(l>2.2){reticle(ox+170*p,oy-31,54,gold,ease(l,2.2,2.6));leader(ox+170*p,oy-31,B.x+B.w*.65,B.y+B.h*.29,'TRACKING')}
    status(A.x+28,A.y+A.h-30,l<.7?'READY':'AIRFLOW OBSERVED');status(B.x+30,B.y+B.h-30,'ILLUSTRATIVE PARTICLES',gold);
    footer(t,l<2.15?'让时间慢下来，看看咳嗽时的颗粒。':'下一步，换一种姿势试试。');transition(t,4.1)
  }

  function comparison(t){
    const l=t-8.4;top(3,'同样咳嗽一声，结果有何不同？','03  /  COMPARISON');
    const modes=['bare','palm','elbow'],titles=['直接咳嗽','手掌遮挡','肘窝遮挡'],eng=['UNCOVERED','HAND','ELBOW'];
    const gap=14,pw=(1868-2*gap)/3,base=26;
    for(let i=0;i<3;i++){
      const x=base+i*(pw+gap),y=82,w=pw,h=896,mode=modes[i];
      panelRect(x,y,w,h,`0${i+1}`,titles[i],eng[i]);
      label('ELAPSED TIME',x+w-22,y+78,13,'#8fb4bf',500,'right');label(l<.8?'00.000':`${Math.min(1.8,l-.8).toFixed(3).padStart(6,'0')}`,x+w-20,y+120,52,white,700,'right');
      const lockedL=Math.min(l,2.6),raise=mode==='bare'?0:ease(lockedL,.24,.48),pulse=Math.max(0,1-Math.abs(lockedL-.8)/.16),flight=ease(lockedL,.8,2.6);
      let a=scene(x+14,y+57,w-28,655,{view:'side',mode,t:Math.min(t,11),raise,cough:pulse,breath:inhale(lockedL,[.8]),zoom:1.10});
      const dim=ease(l,2.8,3.18)*.52;if(dim){c.fillStyle=`rgba(4,16,27,${dim})`;c.fillRect(x+4,y+49,w-8,659)}
      if(l>.8){particleCloud(a.mouth[0],a.mouth[1],flight,mode,.9+i*.01,1,[x+5,y+50,w-10,655]);if(mode!=='bare')contactDots(mode==='palm'?a.palm[0]:a.elbow[0],mode==='palm'?a.palm[1]:a.elbow[1],flight,mode,.66)}
      if(l>1.4){let target=mode==='bare'?[a.mouth[0]+95,a.mouth[1]]:mode==='palm'?a.palm:a.elbow;reticle(target[0],target[1],30,gold,ease(l,1.4,1.68));leader(target[0],target[1],target[0]+26,target[1]-78,mode==='bare'?'AIR':mode==='palm'?'PALM':'ELBOW')}
      line(x+16,y+707,x+w-16,y+707,'#31536a',1);
      label(l<.8?'COUGH  00':'COUGH  01',x+25,y+745,24,white,700);status(x+w-127,y+745,l<.8?'READY':l<2.6?'TRACKING':'FROZEN',l>2.6?gold:cyan);
      waveform(x+24,y+782,w-48,69,Math.min(t,11.0));
      label(l<2.6?'↑  同步记录':i===0?'向前散开':i===1?'手心留下了颗粒':'颗粒留在肘窝',x+25,y+871,22,l<2.6?'#9bbcc6':gold,650);
      if(l>2.6){box(x+6,y+51,w-12,653,6,null,mode==='bare'?red:mode==='palm'?gold:teal,2)}
    }
    footer(t,l<.8?'同样咳嗽一声，区别有多大？':l<2.65?'注意看这些橙色颗粒。':'手挡住了飞沫，手上也沾到了。');transition(t,8.4)
  }

  const steps=[
    {a:12.1,b:15.1,n:'01',title:'等待咳嗽',en:'GET READY',cap:'准备好纸巾。'},
    {a:15.1,b:17.2,n:'02',title:'转身避让',en:'TURN AWAY',cap:'先转身，避开身边的人。'},
    {a:17.2,b:19.35,n:'03',title:'纸巾遮挡',en:'COVER MOUTH & NOSE',cap:'用纸巾遮住口鼻。'},
    {a:19.35,b:22.23,n:'04',title:'肘窝遮挡',en:'USE ELBOW',cap:'没有纸巾，就用肘窝。'},
    {a:22.23,b:25,n:'05',title:'处理与洗手',en:'CLEAN HANDS',cap:'丢掉纸巾，再清洁双手。'}
  ];
  function tutorial(t){
    let step=steps.find(s=>t>=s.a&&t<s.b)||steps[0],idx=steps.indexOf(step),p=ease(t,step.a,step.b);
    top(4,'如何遮住这声咳嗽？','04  /  THE METHOD');
    let A={x:26,y:82,w:1124,h:896},B={x:1164,y:82,w:730,h:896};
    panelRect(A.x,A.y,A.w,A.h,'01',step.title,'SIDE VIEW');panelRect(B.x,B.y,B.w,B.h,'02',step.en,'ACTION GUIDE');
    const mode=idx===2?'tissue':idx===3?'elbow':'bare';
    const pulse=idx===3?Math.max(0,1-Math.abs(t-20.55)/.25):0;
    const opts={view:'body',mode,t,hidePole:true,raise:idx===2||idx===3?ease(t,step.a,step.a+.5):0,cough:pulse,breath:idx===3?inhale(t,[20.55]):0,turn:idx===1?p:0,mood:'neutral'};
    let a=scene(A.x+32,A.y+56,A.w-64,A.h-92,opts);
    if(idx===1){let rx=a.mouth[0]+85,ry=a.mouth[1]-80;c.save();c.strokeStyle=teal;c.lineWidth=5;c.shadowColor=teal;c.shadowBlur=14;c.beginPath();c.arc(rx,ry,76,-.95,1.62);c.stroke();let hx=rx-4,hy=ry+76;line(hx,hy,hx-18,hy-19,teal,5);line(hx,hy,hx+22,hy-10,teal,5);c.restore();label('TURN AWAY',rx+98,ry,20,teal,700)}
    if(idx===3&&t>=20.55){particleCloud(a.mouth[0],a.mouth[1],ease(t,20.55,21.25),'elbow',1.28,.93,[A.x+5,A.y+50,A.w-10,A.h-55]);contactDots(a.elbow[0],a.elbow[1],ease(t,20.55,21.1),'elbow',.9)}
    if(idx===2){reticle(a.mouth[0],a.mouth[1],50,teal,.95);leader(a.mouth[0],a.mouth[1],A.x+620,A.y+172,'MOUTH + NOSE',teal);leader(a.tissue[0],a.tissue[1],A.x+650,A.y+470,'TISSUE',teal)}
    if(idx===3){reticle(a.elbow[0],a.elbow[1],54,teal,.95);leader(a.elbow[0],a.elbow[1],a.elbow[0]+95,a.elbow[1]-74,'INNER ELBOW',teal)}
    if(idx===4){scene(B.x+20,B.y+60,B.w-40,B.h-145,{view:t<23.45?'bin':'wash',mode:'tissue',t,progress:t<23.45?ease(t,22.23,23.42):ease(t,23.45,24.86)});}
    else if(idx===0){
      const cx=B.x+B.w*.5,cy=B.y+395,pr=clamp((t-12.1)/3);label(String(Math.max(1,3-Math.floor(t-12.1))),cx,cy,230,white,700,'center');c.save();c.lineWidth=3;for(let j=0;j<60;j++){let angle=(j/60)*TAU-Math.PI/2;let r1=185,r2=j%5===0?205:195;line(cx+Math.cos(angle)*r1,cy+Math.sin(angle)*r1,cx+Math.cos(angle)*r2,cy+Math.sin(angle)*r2,j/60<pr?teal:'#2b5b69',j%5===0?3:2)}c.beginPath();c.arc(cx,cy,180,0,TAU);c.strokeStyle='#397c81';c.lineWidth=2;c.stroke();c.restore()
    }else{scene(B.x+28,B.y+60,B.w-56,B.h-137,{view:'close',mode,t,hidePole:true,raise:idx>1?ease(t,step.a,step.a+.5):0,cough:pulse,breath:idx===3?inhale(t,[20.55]):0,turn:idx===1?p:0})}
    if(idx!==0)status(B.x+42,B.y+B.h-72,step.en,teal);
    for(let i=0;i<5;i++){box(B.x+38+i*132,B.y+B.h-39,118,6,3,i<=idx?teal:'#28475b',null)}
    label(`STEP ${step.n} / 05`,A.x+26,A.y+A.h-31,18,teal,700);
    footer(t,step.cap);transition(t,step.a)
  }

  function outcome(t){
    let l=t-25;top(5,'同一起点，两种结果','05  /  SIDE BY SIDE');
    const items=[{x:26,mode:'palm',title:'手掌遮挡',en:'HAND'},{x:966,mode:'elbow',title:'肘窝遮挡',en:'ELBOW'}];
    for(const {x,mode,title,en} of items){
      let y=82,w=928,h=896;panelRect(x,y,w,h,mode==='palm'?'01':'02',title,en);
      let pulse=Math.max(0,1-Math.abs(l-.62)/.22),grab=ease(l,1.40,1.96)*(1-ease(l,2.55,2.75)),exit=ease(l,2.7,3.2),next=ease(l,3.42,4.0);
      metroBackdrop(x+17,y+55,w-34,h-250,t);
      let a=scene(x+17,y+55,w-34,h-250,{view:'rail',mode,t,raise:1-ease(l,1.98,2.54),cough:pulse,breath:inhale(l,[.62]),grab,exit,next});
      if(l>.62){particleCloud(a.airOrigin[0],a.airOrigin[1],ease(l,.62,1.4),mode,1,.9*(1-ease(l,2.25,3.18)*.86),[x+5,y+50,w-10,h-230]);if(l<2.7){const p=mode==='palm'?a.palm:a.elbow;contactDots(p[0],p[1],l-.62,mode,.83)}}
      if(mode==='palm'&&l>1.96){contactDots(a.contact[0],a.contact[1],l-1.96,'palm',1.3);if(l>2.75){reticle(a.contact[0],a.contact[1],43,gold);leader(a.contact[0],a.contact[1],a.contact[0]-80,a.contact[1]-62,'CONTACT',gold)}}
      line(x+18,y+h-182,x+w-18,y+h-182,'#34566a',1);
      let handAnchor=scene(x+18,y+h-168,w-36,138,{view:'hand',mode,t,grab,exit,next});
      if(mode==='palm'&&l>1.96)contactDots(handAnchor.contact[0],handAnchor.contact[1],l-1.96,'palm',.75);
      label(l<1.96?'同样的一声咳嗽':mode==='palm'?'扶杆可能留有分泌物':'这只手没用来捂嘴',x+32,y+h-204,24,mode==='palm'?gold:teal,700);
      if(l>2.85)box(x+4,y+50,w-8,h-56,5,null,mode==='palm'?red:teal,2)
    }
    footer(t,l<1.55?'同样咳了一声。':l<2.85?'两只手，都握上了扶杆。':'下一位乘客伸出了手。');transition(t,25)
  }

  return function drawFrame(t){t=clamp(t,0,T-1/60);if(t<4.1)four(t,false);else if(t<8.4)trace(t);else if(t<12.1)comparison(t);else if(t<25)tutorial(t);else if(t<29.2)outcome(t);else four(t,true);return canvas}
}
