import wave from './audio/wave.json';
import { createFilm } from './stage.js';
import { prepareActor } from './actor.js';

async function boot(){
await prepareActor();
const canvas=document.getElementById('film');
const draw=createFilm(canvas,wave);
const scrub=document.getElementById('scrub');
const button=document.getElementById('play');
const counter=document.getElementById('counter');
const sound=document.getElementById('soundtrack');
let playing=false,origin=0,offset=0;
function display(t){ t=Math.max(0,Math.min(33.6,t)); draw(t); scrub.value=String(t); counter.textContent=t.toFixed(2)+' / 33.60'; }
function tick(now){if(!playing)return;const t=sound.readyState>=2?sound.currentTime:offset+(now-origin)/1000;if(t>=33.6){playing=false;sound.pause();button.textContent='播放';display(33.6);return;}display(t);requestAnimationFrame(tick);}
button.onclick=async()=>{if(playing){playing=false;sound.pause();offset=Number(scrub.value);button.textContent='播放';return;}offset=Number(scrub.value);if(offset>=33.6)offset=0;sound.currentTime=offset;origin=performance.now();playing=true;button.textContent='暂停';try{await sound.play()}catch(e){playing=false;button.textContent='播放';console.warn('Local audio unavailable',e)}if(playing)requestAnimationFrame(tick);};
scrub.oninput=()=>{playing=false;sound.pause();button.textContent='播放';offset=Number(scrub.value);sound.currentTime=offset;display(offset);};
window.drawFrame=display;
display(0);
}
boot().catch(error=>{console.error('Actor initialization failed',error);window.actorInitError=String(error?.stack||error);});
