'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
function dependency(name){for(const root of [__dirname,'E:/astra_test/CitrusRush/node_modules']){try{return require(require.resolve(name,{paths:[root]}))}catch{}}throw Error(name+' is unavailable; restore local workspace dependencies')}
const esbuild=dependency('esbuild');
const {chromium}=dependency('playwright-core');
const HERE=__dirname,FPS=60,FRAMES=2016;
const mode=process.argv[2]||'preview';
async function build(entry='entry.js',output='bundle.js'){
  const wf=path.join(HERE,'audio','wave.json');
  if(!fs.existsSync(wf)){fs.mkdirSync(path.dirname(wf),{recursive:true});fs.writeFileSync(wf,'[]\n');}
  await esbuild.build({entryPoints:[path.join(HERE,entry)],outfile:path.join(HERE,output),bundle:true,platform:'browser',format:'iife',target:'es2022',loader:{'.glb':'binary'},nodePaths:[path.join(HERE,'node_modules'),'E:/astra_test/CitrusRush/node_modules'],logLevel:'warning'});
}
async function main(){
  if(mode==='gallery')await build('workflow/gallery_entry.js','qa/pipeline/gallery.bundle.js');else await build();
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=d3d11']});
  try{
    const page=await browser.newPage({viewport:mode==='gallery'?{width:2060,height:1740}:{width:1940,height:1160},deviceScaleFactor:1});
    await page.context().setOffline(true);
    let pageError=null;
    page.on('pageerror',e=>{pageError=e;process.stderr.write('Page error '+e.message+'\n');});
    await page.goto(pathToFileURL(path.join(HERE,mode==='gallery'?'workflow/gallery.html':'index.html')).href,{waitUntil:'load'});
    if(pageError)throw pageError;
    const crash=new Promise((_,reject)=>page.once('pageerror',reject));
    if(mode==='gallery'){
      await Promise.race([page.waitForFunction(()=>window.galleryReady===true||window.galleryError,null,{timeout:120000}),crash]);
      const failed=await page.evaluate(()=>window.galleryError);
      if(failed||pageError)throw Error(failed||pageError.message);
      const raw=await page.evaluate(()=>document.getElementById('gallery').toDataURL('image/png').split(',')[1]);
      if(!raw)throw Error('Gallery canvas is empty');
      const output=path.join(HERE,'delivery','蓝色教学人偶_模型细节.png');
      fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,Buffer.from(raw,'base64'));
      process.stdout.write(`saved ${output}\n`);return;
    }
    await Promise.race([page.waitForFunction(()=>typeof window.drawFrame==='function'||window.actorInitError,null,{timeout:120000}),crash]);
    const initError=await page.evaluate(()=>window.actorInitError);
    if(initError||pageError)throw Error(initError||pageError.message);
    if(mode==='preview'){
      const seconds=process.argv.slice(3).length?process.argv.slice(3).map(Number):[0,3.2,6.3,9.7,11.4,18.3,26.8,33.4];
      const dir=path.join(HERE,'qa','preview');fs.mkdirSync(dir,{recursive:true});
      for(const t of seconds){if(!Number.isFinite(t)||t<0||t>=33.6)throw Error('Invalid preview time');const data=await page.evaluate(t=>{window.drawFrame(t);return document.getElementById('film').toDataURL('image/jpeg',.93).split(',')[1]},t);if(pageError)throw pageError;const file=path.join(dir,`frame_${String(Math.round(t*1000)).padStart(5,'0')}.jpg`);fs.writeFileSync(file,Buffer.from(data,'base64'));process.stdout.write(file+'\n');}return;
    }
    if(mode!=='render')throw Error('Use preview [seconds...], render [--start-frame N --end-frame M], or gallery');
    const args=process.argv.slice(3);let start=0,end=FRAMES;
    for(let i=0;i<args.length;i+=2){if(args[i]==='--start-frame')start=Number(args[i+1]);else if(args[i]==='--end-frame')end=Number(args[i+1]);else throw Error('Unknown option '+args[i]);}
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>FRAMES||end<=start)throw Error('Invalid frame interval');
    const out=path.join(HERE,start===0&&end===FRAMES?'silent.mp4':`silent_${start}_${end}.mp4`);
    // Canvas JPEG arrives as full-range BT.601 YCbCr. Convert its samples to limited BT.709.
    const colorFilter='scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709';
    const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','60','-i','pipe:0','-an','-vf',colorFilter,'-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
    const close=new Promise((resolve,reject)=>{ff.on('error',reject);ff.on('close',code=>code===0?resolve():reject(Error('ffmpeg exit '+code)));});
    try{for(let i=start;i<end;i++){const encoded=await page.evaluate(t=>{window.drawFrame(t);return document.getElementById('film').toDataURL('image/jpeg',.94).split(',')[1]},i/FPS);if(pageError)throw pageError;if(!encoded)throw Error('Missing frame '+i);if(!ff.stdin.write(Buffer.from(encoded,'base64')))await new Promise(resolve=>ff.stdin.once('drain',resolve));if((i-start)%120===0)process.stdout.write(`frame ${i}/${end}\n`);}ff.stdin.end();await close;}catch(e){ff.kill();throw e;}
    process.stdout.write(`saved ${out}, ${end-start} frames\n`);
  }finally{await browser.close();}
}
main().catch(e=>{process.stderr.write(String(e.stack||e)+'\n');process.exitCode=1;});
