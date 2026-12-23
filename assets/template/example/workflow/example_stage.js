import {createActor} from '../actor.js';
import {sampleAction} from './action_presets.js';
import config from './example_config.json';

const W=1920,H=1080;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const hex=/^#[0-9a-fA-F]{6}$/;
const duration=Number.isFinite(config.duration)?clamp(config.duration,3.5,12):4.2;
const accent=hex.test(config.accent)?config.accent:'#f5c36b';
const propColor=hex.test(config.propColor)?config.propColor:accent;
const safe=s=>String(s??'').slice(0,36);
const preset=config.preset||'stand_reach_grip_settle';
const propType=['door_grip','plain_rail'].includes(config.propType)?config.propType:'door_grip';
export const exampleDuration=duration;

function railWithGrip(c,anchor,rect,detail){
  const [x,y]=anchor,diameter=detail?43:14,gripWidth=detail?64:22,gripHeight=detail?340:206;
  c.save();c.beginPath();c.rect(rect.x,rect.y,rect.w,rect.h);c.clip();
  const steel=c.createLinearGradient(x-diameter/2,0,x+diameter/2,0);
  steel.addColorStop(0,'#314c5b');steel.addColorStop(.25,'#87b0ba');steel.addColorStop(.55,'#e1f1f1');steel.addColorStop(.8,'#719eaa');steel.addColorStop(1,'#294a59');
  c.fillStyle=steel;c.fillRect(x-diameter/2,rect.y,diameter,rect.h);
  c.strokeStyle='rgba(235,251,250,.55)';c.lineWidth=detail?3:1;c.beginPath();c.moveTo(x-diameter*.12,rect.y);c.lineTo(x-diameter*.12,rect.y+rect.h);c.stroke();
  if(propType==='door_grip'){
    const gy=y-gripHeight/2,gx=x-gripWidth/2;
    c.shadowColor=propColor;c.shadowBlur=detail?26:11;
    const rubber=c.createLinearGradient(gx,gy,gx+gripWidth,gy);
    rubber.addColorStop(0,'#755c25');rubber.addColorStop(.17,propColor);rubber.addColorStop(.50,'#fff2bd');rubber.addColorStop(.84,propColor);rubber.addColorStop(1,'#765a23');
    c.fillStyle=rubber;c.beginPath();c.roundRect(gx,gy,gripWidth,gripHeight,gripWidth*.35);c.fill();c.shadowBlur=0;
    c.save();c.beginPath();c.roundRect(gx,gy,gripWidth,gripHeight,gripWidth*.35);c.clip();
    c.strokeStyle='rgba(54,44,27,.56)';c.lineWidth=detail?5:2.4;
    for(let yy=gy+14;yy<gy+gripHeight+25;yy+=detail?22:13){c.beginPath();c.moveTo(gx-7,yy);c.lineTo(gx+gripWidth+7,yy-14);c.stroke()}
    c.restore();
    for(const edge of [gy-11,gy+gripHeight-11]){
      c.fillStyle='#304a57';c.beginPath();c.roundRect(gx-(detail?11:7),edge,gripWidth+(detail?22:14),detail?23:22,8);c.fill();
      c.strokeStyle=propColor;c.lineWidth=detail?5:3;c.beginPath();c.moveTo(gx-2,edge+5);c.lineTo(gx+gripWidth+2,edge+5);c.stroke();
      c.fillStyle='#d1e2e2';for(const boltX of [gx+gripWidth*.13,gx+gripWidth*.87]){c.beginPath();c.arc(boltX,edge+(detail?12:11),detail?3:2,0,Math.PI*2);c.fill()}
    }
  }
  c.restore();
}

export function createExample(canvas){
  const c=canvas.getContext('2d',{alpha:false}),off=document.createElement('canvas');off.width=W;off.height=H;
  const oc=off.getContext('2d'),actor=createActor();
  const text=(s,x,y,size,color='#edf7f4',weight=600,align='left')=>{c.fillStyle=color;c.font=`${weight} ${size}px Microsoft YaHei,Arial,sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y)};
  const line=(x,y,X,Y,color=accent,width=2)=>{c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=width;c.stroke()};
  const box=(x,y,w,h,fill,stroke='#375366')=>{c.fillStyle=fill;c.fillRect(x,y,w,h);if(stroke){c.lineWidth=2;c.strokeStyle=stroke;c.strokeRect(x+.5,y+.5,w-1,h-1)}};
  function layeredActor(rect,opts,detail,usesProp){
    oc.clearRect(0,0,W,H);
    const anchors=actor(oc,rect.x,rect.y,rect.w,rect.h,{...opts,hidePole:true});
    if(usesProp)railWithGrip(c,anchors.contact||anchors.pole||[rect.x+rect.w*.65,rect.y+rect.h*.5],rect,detail);
    c.drawImage(off,0,0);
    return anchors;
  }
  return function drawFrame(seconds){
    const t=clamp(Number(seconds)||0,0,duration-1/60),u=t/duration;
    const action=sampleAction(preset,t,duration),props={...action.actor,t};
    c.fillStyle='#061823';c.fillRect(0,0,W,H);
    const glow=c.createRadialGradient(1080,480,40,1080,480,1000);glow.addColorStop(0,'rgba(37,86,105,.28)');glow.addColorStop(1,'rgba(6,24,35,0)');c.fillStyle=glow;c.fillRect(0,0,W,H);
    text('BEHAVIOR LAB',38,43,25,'#f2faf7',700);line(255,23,255,64,'#4a6770',2);text(safe(config.title),278,43,30,accent,700);text(`${Math.round(u*100)}%  /  ACTION STUDY`,1868,43,19,'#8ab3b9',600,'right');
    line(35,77,1885,77,'#345466',1);
    box(34,103,1120,862,'#102b39');box(1169,103,717,862,'#0d2735');
    // Train door and side safety handrail stay visible through the action.
    c.fillStyle='rgba(88,143,160,.075)';c.fillRect(110,170,952,580);
    c.strokeStyle='#365e6e';c.lineWidth=5;c.strokeRect(116,178,940,570);
    line(116+420,178,116+420,748,'#2b5161',3);
    text('01',58,137,19,accent,700);text(action.usesProp?'车门侧安全扶手':'人物行为演示',105,137,22);
    const a=layeredActor({x:81,y:174,w:1028,h:654},{view:'body',...props},false,action.usesProp);
    if(action.usesProp&&u>.48){const point=a.contact||a.pole||[886,480];c.beginPath();c.arc(point[0],point[1],44,0,Math.PI*2);c.strokeStyle=accent;c.lineWidth=3;c.stroke();line(point[0]+34,point[1]-27,point[0]+105,point[1]-82,accent,2);text(safe(config.labelGrip),point[0]+112,point[1]-82,23,accent,700)}
    text('02',1192,137,19,accent,700);text(action.usesProp?'抓握特写':'动作特写',1244,137,22);
    layeredActor({x:1210,y:193,w:625,h:581},{view:action.usesProp?'hand':'close',...props},true,action.usesProp);
    line(1215,797,1830,797,'#355e6d',1);
    const state=preset==='stand_reach_grip_settle'?(u<.14?safe(config.labelReady):u<.51?safe(config.labelReach):u<.73?safe(config.labelGrip):safe(config.labelResult)):action.phase;
    text(state||action.phase,1230,848,34,accent,700);
    text(action.usesProp?'HOLD THE RAIL  /  舒适站稳':'BEHAVIOR STUDY  /  动作观察',1230,906,18,'#9fc4c7',600);
    line(34,991,1886,991,'#31515c',1);text(safe(config.subtitle),960,1034,35,'#e7f4f2',700,'center');
    for(let i=0;i<5;i++)box(37+i*55,1055,38,5,i/5<u?accent:'#294553',null);
    return canvas;
  };
}
