'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
function dependency(name){for(const root of [__dirname,'E:/astra_test/CitrusRush/node_modules']){try{return require(require.resolve(name,{paths:[root]}))}catch{}}throw Error(name+' is unavailable; restore local workspace dependencies')}
const {chromium}=dependency('playwright-core');

const TITLES=['习惯动作','追踪飞沫','三种姿势','遮挡演示','扶手上的痕迹','再来一次'];
const RANGES=['0–4.1 秒','4.1–8.4 秒','8.4–12.1 秒','12.1–25 秒','25–29.2 秒','29.2–33.6 秒'];
const DEFAULT_TIMES=[1.8,7.3,10.85,20.7,28.32,32.95];
function run(binary,args){return new Promise((resolve,reject)=>{
  const child=spawn(binary,args,{stdio:['ignore','pipe','pipe']});
  const chunks=[],errors=[];
  child.stdout.on('data',data=>chunks.push(data));child.stderr.on('data',data=>errors.push(data));
  child.on('error',reject);child.on('close',code=>code===0?resolve(Buffer.concat(chunks)):reject(Error(`${binary} exit ${code}: ${Buffer.concat(errors).toString('utf8').slice(0,500)}`)));
});}
async function main(){
  const source=process.argv[2];if(!source)throw Error('用法 node storyboard.cjs 视频文件名 [输出文件名]');
  const input=path.resolve(source);if(!fs.existsSync(input))throw Error('视频文件不存在: '+input);
  const output=path.resolve(process.argv[3]||'六段分镜.png');
  if(input===output)throw Error('输出文件不能覆盖视频');
  const times=process.env.TIMES?process.env.TIMES.split(',').map(Number):DEFAULT_TIMES;
  if(times.length!==6||times.some(t=>!Number.isFinite(t)||t<0))throw Error('TIMES 必须是六个非负秒数，用逗号分隔');
  const frames=[];
  for(let i=0;i<6;i++){
    const data=await run('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-ss',String(times[i]),'-i',input,'-map','0:v:0','-frames:v','1','-vf','scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2:color=0x081925','-f','image2pipe','-vcodec','png','pipe:1']);
    if(!data.length)throw Error(`第 ${i+1} 帧为空，检查时间是否超过视频时长`);
    frames.push(`data:image/png;base64,${data.toString('base64')}`);
  }
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1958,height:1904},deviceScaleFactor:1});
    await page.context().setOffline(true);
    await page.goto('about:blank');
    const encoded=await page.evaluate(async({frames,titles,ranges})=>{
      const W=960,H=540,BAR=76,GAP=18,OUTER=10;
      const totalW=OUTER*2+W*2+GAP,totalH=OUTER*2+(BAR+H)*3+GAP*2;
      const canvas=document.createElement('canvas');canvas.width=totalW;canvas.height=totalH;
      const c=canvas.getContext('2d');c.fillStyle='#061722';c.fillRect(0,0,totalW,totalH);
      const images=await Promise.all(frames.map(src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;})));
      await document.fonts.load('700 32px Microsoft YaHei');
      for(let i=0;i<6;i++){
        const col=i%2,row=Math.floor(i/2),x=OUTER+col*(W+GAP),y=OUTER+row*(BAR+H+GAP);
        c.fillStyle='#0b2632';c.fillRect(x,y,W,BAR+H);
        c.fillStyle='#123745';c.fillRect(x,y,W,3);
        c.fillStyle='#6ddbd2';c.font='700 24px Consolas,monospace';c.textBaseline='middle';c.fillText(String(i+1).padStart(2,'0'),x+30,y+39);
        c.fillStyle='#f2faf9';c.font='700 32px Microsoft YaHei, Noto Sans SC, sans-serif';c.fillText(titles[i],x+91,y+39);
        c.fillStyle='#91dfd7';c.font='500 23px Microsoft YaHei, Noto Sans SC, sans-serif';c.textAlign='right';c.fillText(ranges[i],x+W-30,y+39);c.textAlign='left';
        c.drawImage(images[i],x,y+BAR,W,H);
      }
      return canvas.toDataURL('image/png').split(',')[1];
    },{frames,titles:TITLES,ranges:RANGES});
    fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,Buffer.from(encoded,'base64'));
    process.stdout.write(JSON.stringify({file:output,width:1958,height:1904,seconds:times})+'\n');
  }finally{await browser.close();}
}
main().catch(e=>{process.stderr.write(String(e.stack||e)+'\n');process.exitCode=1;});
