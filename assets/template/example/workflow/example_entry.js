import {prepareActor} from '../actor.js';
import {createExample,exampleDuration} from './example_stage.js';
const canvas=document.getElementById('film');
const scrub=document.getElementById('scrub');
const display=document.getElementById('time');
prepareActor().then(()=>{
  const draw=createExample(canvas);
  window.renderExampleAt=t=>{const v=Math.max(0,Math.min(exampleDuration,Number(t)||0));draw(v);scrub.value=String(v);display.textContent=`${v.toFixed(2)} / ${exampleDuration.toFixed(2)}`;return true};
  scrub.max=String(exampleDuration);scrub.oninput=()=>window.renderExampleAt(scrub.value);
  window.renderExampleAt(0);
}).catch(error=>{console.error(error);window.exampleInitError=String(error?.stack||error)});
