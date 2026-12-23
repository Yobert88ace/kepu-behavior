'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
function dep(name){try{return require(name)}catch(error){if(process.env.BEHAVIOR_NODE_MODULES){return require(require.resolve(name,{paths:[process.env.BEHAVIOR_NODE_MODULES]}))}throw Error(`Missing ${name}. Run npm install in ${root}. ${error.message}`)}}
const esbuild=dep('esbuild'),{chromium}=dep('playwright-core');
const cfg=require('./example_config.json');
const D=Number(cfg.duration),FPS=60;
if(!Number.isFinite(D)||D<3.5||D>12)throw Error('example_config.json duration must be between 3.5 and 12 seconds');
const count=Math.round(D*FPS);
const command=process.argv[2]||'render';
async function main(){
  await esbuild.build({entryPoints:[path.join(__dirname,'example_entry.js')],outfile:path.join(__dirname,'example.bundle.js'),bundle:true,platform:'browser',format:'iife',target:'es2022',loader:{'.glb':'binary'},nodePaths:process.env.BEHAVIOR_NODE_MODULES?[process.env.BEHAVIOR_NODE_MODULES]:[],logLevel:'warning'});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=d3d11']});
  try{
    const page=await browser.newPage({viewport:{width:1940,height:1160},deviceScaleFactor:1});
    await page.context().setOffline(true);
    let error=null;page.on('pageerror',e=>{error=e});
    await page.goto(pathToFileURL(path.join(__dirname,'example.html')).href,{waitUntil:'load'});
    if(error)throw error;
    const crash=new Promise((_,reject)=>page.once('pageerror',reject));
    await Promise.race([page.waitForFunction(()=>window.renderExampleAt||window.exampleInitError,null,{timeout:120000}),crash]);
    const initError=await page.evaluate(()=>window.exampleInitError);if(error||initError)throw Error(initError||error.message);
    const encoded=t=>page.evaluate(t=>{window.renderExampleAt(t);return document.getElementById('film').toDataURL('image/jpeg',.95).split(',')[1]},t);
    if(command==='preview'){
      const t=process.argv[3]===undefined?D*.62:Number(process.argv[3]);if(!Number.isFinite(t)||t<0||t>=D)throw Error('Preview time outside example duration');
      const data=await encoded(t);const output=path.join(__dirname,'example_preview.jpg');fs.writeFileSync(output,Buffer.from(data,'base64'));console.log(output);return;
    }
    if(command!=='render')throw Error('Use render or preview [seconds]');
    const output=path.join(__dirname,'上车先握稳扶杆_示例.mp4');
    const color='scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709';
    const ff=spawn('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(FPS),'-i','pipe:0','-vf',color,'-an','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',output],{stdio:['pipe','inherit','inherit']});
    const closed=new Promise((resolve,reject)=>{ff.on('error',reject);ff.on('close',code=>code===0?resolve():reject(Error('ffmpeg exit '+code)))});
    try{for(let i=0;i<count;i++){const b=await encoded(i/FPS);if(error||!b)throw Error(error?.message||`missing frame ${i}`);if(!ff.stdin.write(Buffer.from(b,'base64')))await new Promise(resolve=>ff.stdin.once('drain',resolve));if(i%60===0)console.log(`${i}/${count}`)}ff.stdin.end();await closed}catch(e){ff.kill();throw e}
    console.log(output);
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1});
