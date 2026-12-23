import {prepareActor,createActor} from '../actor.js';

const W=2048,H=1720;
const canvas=document.getElementById('gallery');
canvas.width=W;canvas.height=H;
const c=canvas.getContext('2d',{alpha:false});
let drawActor;
const blue='#53d6e1',mint='#70e5c5';
function text(s,x,y,size=30,color='#e8f6f8',weight=600,align='left'){c.fillStyle=color;c.font=`${weight} ${size}px Microsoft YaHei,Arial,sans-serif`;c.textAlign=align;c.fillText(s,x,y);c.textAlign='left'}
function panel(x,y,w,h,kicker,title,opts){
  c.fillStyle='#102b3c';c.fillRect(x,y,w,h);
  c.strokeStyle='#315970';c.lineWidth=2;c.strokeRect(x+.5,y+.5,w-1,h-1);
  c.strokeStyle='#224a5f';c.lineWidth=1;
  for(let xx=x+24;xx<x+w;xx+=36){c.beginPath();c.moveTo(xx,y+4);c.lineTo(xx,y+h-4);c.stroke()}
  for(let yy=y+24;yy<y+h;yy+=36){c.beginPath();c.moveTo(x+4,yy);c.lineTo(x+w-4,yy);c.stroke()}
  text(kicker,x+24,y+38,17,blue,700);text(title,x+24,y+78,28);
  c.save();c.beginPath();c.rect(x+8,y+98,w-16,h-110);c.clip();
  drawActor(c,x+10,y+102,w-20,h-116,opts);
  c.restore();
}
function draw(){
  c.fillStyle='#061622';c.fillRect(0,0,W,H);
  text('蓝色教学人偶',54,72,51,'#f1faf9',700);text('BEHAVIOR SCIENCE  /  CHARACTER STUDY',56,117,21,blue,600);
  c.strokeStyle='#2b5667';c.beginPath();c.moveTo(52,147);c.lineTo(W-52,147);c.stroke();
  const py=180,pw=478,ph=886,gap=14;
  for(const [i,kicker,title,yaw] of [[0,'VIEW 01','正面',0],[1,'VIEW 02','侧面',Math.PI/2],[2,'VIEW 03','背面',Math.PI],[3,'VIEW 04','四分之三',Math.PI/4]]){
    panel(54+i*(pw+gap),py,pw,ph,kicker,title,{view:'portrait',mode:'bare',t:0,yaw});
  }
  const sy=1080,sw=636,sh=540;
  panel(54,sy,sw,sh,'DETAIL 01','手掌与分节手指',{view:'detail',mode:'palm',t:1,raise:1,yaw:0});
  panel(54+sw+13,sy,sw,sh,'DETAIL 02','扶杆抓握',{view:'hand',mode:'palm',t:2.95,raise:1,grab:1,yaw:0});
  panel(54+(sw+13)*2,sy,sw,sh,'DETAIL 03','眉眼与点赞',{view:'close',mode:'bare',t:32.9,raise:0,thumb:1,mood:'happy',yaw:Math.PI/4});
  text('蓝色教学人偶  /  BLENDER GLB  /  THREE.JS',56,1670,20,'#a8c0c7');
  text('人物结构 · 手部精度 · 多机位统一',W-56,1670,20,mint,600,'right');
}
prepareActor().then(()=>{drawActor=createActor();draw();window.galleryReady=true}).catch(error=>{console.error(error);window.galleryError=String(error)});
