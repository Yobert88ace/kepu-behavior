'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const args=process.argv.slice(2);
if(args.length!==4)throw Error('Usage: node workflow/compare.cjs <reference MP4> <V2 MP4> <V3 MP4> <output PNG>');
const [reference,v2,v3,output]=args.map((x,i)=>i<3?path.resolve(x):path.resolve(x));
for(const file of [reference,v2,v3])if(!fs.statSync(file).isFile())throw Error(`Video not found: ${file}`);
function dep(name){try{return require(name)}catch{if(process.env.BEHAVIOR_NODE_MODULES)return require(require.resolve(name,{paths:[process.env.BEHAVIOR_NODE_MODULES]}));throw Error(`Missing ${name}; install project dependencies or set BEHAVIOR_NODE_MODULES`)}}
const {chromium}=dep('playwright-core');
function frame(file,seconds,crop){return new Promise((resolve,reject)=>{
 const ff=spawn('ffmpeg',['-nostdin','-v','error','-ss',String(seconds),'-i',file,'-vf',`crop=${crop},scale=520:705:force_original_aspect_ratio=decrease,pad=520:705:(ow-iw)/2:(oh-ih)/2:color=0x0b2130`,'-frames:v','1','-f','image2pipe','-vcodec','png','pipe:1'],{stdio:['ignore','pipe','pipe']});
 const buffers=[],errors=[];ff.stdout.on('data',b=>buffers.push(b));ff.stderr.on('data',b=>errors.push(b));ff.on('error',reject);ff.on('close',code=>code===0&&buffers.length?resolve(`data:image/png;base64,${Buffer.concat(buffers).toString('base64')}`):reject(Error(`ffmpeg exit ${code}: ${Buffer.concat(errors).toString().slice(0,400)}`)));
})}
async function main(){
 const crops=['460:845:20:130','570:845:30:130','570:845:30:130'];
 const files=[reference,v2,v3],images=[];
 for(let row=0;row<2;row++)for(let col=0;col<3;col++)images.push(await frame(files[col],row?33.15:0,crops[col]));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1760,height:1770},deviceScaleFactor:1});await page.context().setOffline(true);await page.goto('about:blank');
  const raw=await page.evaluate(async(images)=>{
    const W=1760,H=1770,c=document.createElement('canvas');c.width=W;c.height=H;const p=c.getContext('2d');
    p.fillStyle='#061824';p.fillRect(0,0,W,H);p.fillStyle='#effaf8';p.font='700 49px Microsoft YaHei, sans-serif';p.fillText('教学人偶 · 造型与动作对照',55,78);p.fillStyle='#64d9dc';p.font='600 21px Arial';p.fillText('CHARACTER DESIGN  /  MOTION COMPARISON',58,116);
    p.strokeStyle='#2c5669';p.beginPath();p.moveTo(55,139);p.lineTo(1705,139);p.stroke();
    const headers=['参考原片','V2 初版','V3 精修'],rowLabels=['全身初始站姿  ·  0.00 秒','片尾点赞姿态  ·  33.15 秒'];
    const loaded=await Promise.all(images.map(src=>new Promise((res,rej)=>{const img=new Image();img.onload=()=>res(img);img.onerror=rej;img.src=src})));
    for(let row=0;row<2;row++){
      const y=177+row*764;p.fillStyle='#7eaeb7';p.font='600 18px Microsoft YaHei';p.fillText(rowLabels[row],58,y);
      for(let col=0;col<3;col++){
        const x=55+col*552,by=y+17;p.fillStyle='#102d3d';p.fillRect(x,by,532,722);p.strokeStyle=col===2?'#62daba':'#315970';p.lineWidth=2;p.strokeRect(x+.5,by+.5,531,721);p.drawImage(loaded[row*3+col],x+6,by+7,520,705);
        if(row===0){p.fillStyle=col===2?'#65e5c2':'#d8eaf0';p.font='700 25px Microsoft YaHei';p.fillText(headers[col],x+19,by+44)}
      }
    }
    p.strokeStyle='#2c5669';p.beginPath();p.moveTo(55,1712);p.lineTo(1705,1712);p.stroke();
    p.fillStyle='#a8c0c6';p.font='19px Microsoft YaHei';p.fillText('参考片主题不同，此图只对照人物造型、比例、表情和姿态。',56,1749);
    return c.toDataURL('image/png').split(',')[1]
  },images);
  fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,Buffer.from(raw,'base64'));console.log(output);
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1});
