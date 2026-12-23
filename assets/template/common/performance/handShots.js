import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

// Close camera studies of the same skinned Blender hands used by the full actor.
// The stage can request any time in any order without carrying pose state over.
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(x)=>Math.max(0,Math.min(1,Number(x)||0));
const smooth=(x)=>{x=clamp(x);return x*x*(3-2*x)};
const lerp=(a,b,k)=>a+(b-a)*k;
const world=o=>o.getWorldPosition(V());
const canon=s=>s.replace(/[_\.]?([RL])$/,'.$1');
function mapBones(root){const out={};root.traverse(o=>{if(o.isBone)out[canon(o.name)]=o});return out}
function find(root,name){return root.getObjectByName(name)||root.getObjectByName(name.replace(/\.([RL])$/,'_$1'))||root.getObjectByName(name.replace(/\.([RL])$/,'$1'))}
function segment(o,a,b){const d=b.clone().sub(a);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),d.clone().normalize());o.scale.set(1,d.length(),1)}

export function createHandShots(loadedScene){
  if(!loadedScene)throw Error('Hand studies require a loaded Blender GLB');
  const canvas=document.createElement('canvas');
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.94;renderer.setClearColor(0,0);
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,30);
  camera.position.set(0,0,4);camera.lookAt(0,0,0);
  scene.add(new THREE.HemisphereLight('#d4f2ff','#102f43',1.35));
  const key=new THREE.DirectionalLight('#eaf8ff',1.75);key.position.set(-1.8,3.2,4);scene.add(key);
  const fill=new THREE.DirectionalLight('#78bde1',.54);fill.position.set(2,1.1,3);scene.add(fill);
  const rim=new THREE.DirectionalLight('#66d7eb',.72);rim.position.set(1.5,2,-2);scene.add(rim);
  const steel=new THREE.MeshStandardMaterial({color:'#9bbfc8',metalness:.68,roughness:.28});
  const sideSteel=new THREE.MeshStandardMaterial({color:'#54727e',metalness:.61,roughness:.35});
  const cylinder=(r,mat)=>new THREE.Mesh(new THREE.CylinderGeometry(r,r,1,28),mat);
  const pole=new THREE.Group();scene.add(pole);
  const poleX=.14,poleY=0,poleZ=0;
  const tube=cylinder(.025,steel);segment(tube,V(poleX,-1,poleZ),V(poleX,1,poleZ));pole.add(tube);
  const edge=cylinder(.003,sideSteel);segment(edge,V(poleX-.021,-1,.008),V(poleX-.021,1,.008));pole.add(edge);
  function instance(side,tint=false){
    const pivot=new THREE.Group();scene.add(pivot);
    const model=cloneSkeleton(loadedScene);pivot.add(model);
    const bones=mapBones(model);
    const hand=bones[`hand.${side}`],forearm=bones[`forearm.${side}`];
    if(!hand||!forearm)throw Error(`Missing ${side} skinned hand or forearm`);
    const marker=find(model,`Palm_Target.${side}`);
    const rest={};for(const [name,b] of Object.entries(bones))rest[name]=b.quaternion.clone();
    let armMaterial;
    model.traverse(o=>{if(o.isMesh){
      const n=o.name.toLowerCase();
      o.visible=o.name.endsWith(side)&&/elbow|forearm|wrist|palm|thumb|index|middle|ring|pinky/.test(n);
      o.frustumCulled=false;
      if(o.material){
        o.material=o.material.clone();o.material.side=THREE.FrontSide;
        if(tint){if(o.material.color)o.material.color.set('#b2c2d0');o.material.roughness=.61;o.material.metalness=.08}
        if(n.includes('forearm')&&o.name.endsWith(side))armMaterial=o.material;
      }
    }});
    const extension=new THREE.Mesh(new THREE.CylinderGeometry(.058,.053,1,28),armMaterial||new THREE.MeshStandardMaterial({color:'#2198ba',roughness:.63}));
    extension.visible=false;scene.add(extension);
    return {pivot,model,bones,rest,hand,forearm,marker:marker||hand,extension};
  }
  const first=instance('R'),later=instance('L',true),washing=instance('L');
  const inst=[first,later,washing];
  function restPose(a){for(const [n,b]of Object.entries(a.bones))b.quaternion.copy(a.rest[n]);a.pivot.position.set(0,0,0);a.pivot.rotation.set(0,0,0);a.pivot.scale.setScalar(1)}
  function fingers(a,side,curl,flip=0){
    const sign=Math.cos(Math.PI*flip);
    for(const finger of ['index','middle','ring','pinky'])for(let i=1;i<=3;i++){
      const b=a.bones[`${finger}_0${i}.${side}`];if(!b)continue;
      b.rotateX(sign*curl*(i===1?.56:i===2?.82:.75));
      if(i===1)b.rotateZ((side==='R'?1:-1)*(finger==='pinky'?.10:finger==='index'?.05:0)*curl);
    }
    for(let i=1;i<=3;i++){
      const b=a.bones[`thumb_0${i}.${side}`];if(!b)continue;
      b.rotateX(-sign*curl*(i===1?.60:i===2?.40:.25));
      if(i===1)b.rotateZ((side==='R'?-1:1)*curl*.58);
    }
  }
  function pose(a,side,{goal,angle,handAngle=0,curl=0,roll=0,flip=0}){
    restPose(a);
    a.pivot.rotation.z=angle;
    a.pivot.rotation.y=roll;
    a.hand.rotateY(Math.PI*flip);
    a.hand.rotateZ(handAngle);
    fingers(a,side,curl,flip);
    a.pivot.updateMatrixWorld(true);
    const now=world(a.marker);
    a.pivot.position.copy(goal).sub(now);
    a.pivot.updateMatrixWorld(true);
  }
  function extend(a,visible,cameraWidth){
    a.extension.visible=visible;
    if(!visible)return;
    const palm=world(a.marker),elbow=world(a.forearm);
    const direction=elbow.clone().sub(palm).normalize();
    segment(a.extension,elbow.clone().addScaledVector(direction,-.067),elbow.clone().addScaledVector(direction,Math.max(1.2,cameraWidth*1.2)));
  }
  const washWater=new THREE.Group();scene.add(washWater);
  const water=new THREE.MeshBasicMaterial({color:'#25d7ff',transparent:true,opacity:.36,depthWrite:false,blending:THREE.AdditiveBlending});
  const streamMaterial=new THREE.MeshBasicMaterial({color:'#25d7ff',transparent:true,opacity:.42,depthWrite:false,blending:THREE.AdditiveBlending});
  const streams=[];
  for(let i=0;i<5;i++){
    const line=cylinder(.0009+(i%3)*.00025,streamMaterial);
    line.renderOrder=1;washWater.add(line);streams.push(line);
  }
  const droplets=[];
  for(let i=0;i<18;i++){
    const d=new THREE.Mesh(new THREE.SphereGeometry(.0018+(i%4)*.0008,8,6),water);
    washWater.add(d);droplets.push(d);
  }
  function project(v,x,y,w,h){const p=v.clone().project(camera);return [x+(p.x+1)*w/2,y+(1-p.y)*h/2]}
  function frame(ctx,x,y,w,h,o={}){
    const view=o.view;
    if(!['detail','hand','wash'].includes(view))throw Error(`Unsupported close study ${view}`);
    const W=Math.max(4,Math.round(w)),H=Math.max(4,Math.round(h));
    if(canvas.width!==W||canvas.height!==H)renderer.setSize(W,H,false);
    const aspect=W/H;
    const grab=smooth(o.grab),exit=smooth(o.exit),next=smooth(o.next),progress=smooth(o.progress),t=Number(o.t)||0;
    let height,centerX=0,centerY=0;
    if(view==='detail'){height=.43;centerX=.045;centerY=.04}
    else if(view==='wash'){height=.43;centerX=0;centerY=.055}
    else{height=aspect>4?.30:aspect>1.6?.38:.46;centerX=.045;centerY=0}
    camera.left=centerX-height*aspect/2;camera.right=centerX+height*aspect/2;
    camera.top=centerY+height/2;camera.bottom=centerY-height/2;camera.updateProjectionMatrix();
    pole.visible=view==='hand'&&!o.hidePole;
    first.pivot.visible=view!=='hand'||exit<.995;
    later.pivot.visible=view==='hand'&&next>.001;
    washing.pivot.visible=view==='wash';
    washWater.visible=view==='wash'&&progress>.01;
    if(view==='detail'){
      pose(first,'R',{goal:V(-.045,.02,.12),angle:Math.PI,handAngle:0,curl:.18,roll:-.10});
    }else if(view==='hand'){
      const palmX=lerp(-.20,poleX-.010,grab)-exit*.40;
      const angle=lerp(Math.PI,Math.PI*.5,grab);
      pose(first,'R',{goal:V(palmX,0,.06),angle,handAngle:0,curl:.16+grab*1.30,roll:lerp(-.08,-.19,grab),flip:1});
      if(later.pivot.visible){
        pose(later,'L',{goal:V(lerp(.50,poleX+.010,next),-.005,.09),angle:-Math.PI*.5,handAngle:0,curl:.12+next*1.45,roll:.18,flip:1});
      }
    }else{
      const sway=Math.sin(t*8)*.010*progress;
      pose(first,'R',{goal:V(-.038+sway,.045+sway,.10),angle:Math.PI+.40,handAngle:0,curl:.20,roll:-1.18});
      pose(washing,'L',{goal:V(.038-sway,.030-sway,.13),angle:Math.PI-.40,handAngle:0,curl:.20,roll:1.18});
      streams.forEach((line,i)=>{
        const x0=(i-2)*.0030+Math.sin(t*5.2+i*.7)*.0013;
        const x1=(i-2)*.0030+Math.sin(t*5.2+i*.7+1.1)*.0020;
        segment(line,V(x0,.31,.19),V(x1,.035,.19));
      });
      droplets.forEach((d,i)=>{const phase=(t*.91+i*.131)%1;d.position.set((i%5-2)*.005+Math.sin(i*4.3)*phase*.009,.025-phase*.22,.195+(i%3)*.009)});
    }
    extend(first,first.pivot.visible,height*aspect);
    extend(later,later.pivot.visible,height*aspect);
    extend(washing,washing.pivot.visible,height*aspect);
    renderer.render(scene,camera);ctx.drawImage(canvas,x,y,w,h);
    const active=view==='wash'?washing:view==='hand'&&later.pivot.visible?later:first;
    const palm=world(active.marker);
    const e=world(active.forearm),contact=V(poleX,poleY,.06),fallback=project(palm,x,y,w,h);
    return {mouth:fallback,palm:fallback,elbow:project(e,x,y,w,h),pole:project(contact,x,y,w,h),contact:project(contact,x,y,w,h),tissue:fallback,airOrigin:fallback};
  }
  frame.dispose=()=>{renderer.dispose();for(const a of inst){a.extension.geometry.dispose();a.model.traverse(o=>{if(o.isMesh&&o.material)o.material.dispose()})}for(const o of [tube,edge,...streams,...droplets])o.geometry.dispose();for(const m of [steel,sideSteel,water,streamMaterial])m.dispose()};
  return frame;
}
