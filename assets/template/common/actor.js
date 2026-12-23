import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createHandShots } from './performance/handShots.js';
import actorBytes from './model/actor.glb';

// All positions are metres. The character faces +Z, stands on Y=0 and its right
// hand is at negative X. Pose sampling is stateless so frames can be rendered
// in any order by the offline renderer and the interactive timeline.
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const Q = ()=>new THREE.Quaternion();
const clamp=(x)=>Math.max(0,Math.min(1,Number(x)||0));
const smooth=(x)=>{x=clamp(x);return x*x*(3-2*x)};
const lerp=(a,b,t)=>a+(b-a)*t;
const MOUTH='Mouth_Target';
let assetPromise,loadedScene;

export async function prepareActor(){
  if(!assetPromise){
    const loader=new GLTFLoader();
    assetPromise=new Promise((resolve,reject)=>loader.parse(actorBytes.buffer,'',gltf=>{
      const names=[];gltf.scene.traverse(o=>{if(o.isBone)names.push(o.name.replace(/[_\.]?([RL])$/,'.$1'))});
      for(const needed of ['root','pelvis','spine_upper','neck','head','upper_arm.R','forearm.R','hand.R','index_01.R'])
        if(!names.includes(needed))throw Error(`Missing V3 rig bone ${needed}. Available: ${names.join(',')}`);
      loadedScene=gltf.scene;
      resolve(gltf.scene);
    },reject));
  }
  return assetPromise;
}

function boneMap(root){const map={};root.traverse(o=>{if(o.isBone)map[o.name.replace(/[_\.]?([RL])$/,'.$1')]=o});return map}
function node(root,name){return root.getObjectByName(name)||root.getObjectByName(name.replace(/\.([RL])$/,'_$1'))||root.getObjectByName(name.replace(/\.([RL])$/,'$1'))||null}
function world(o){return o.getWorldPosition(V())}
function setSegment(mesh,a,b){
  const vec=b.clone().sub(a);mesh.position.copy(a).add(b).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(V(0,1,0),vec.clone().normalize());
  mesh.scale.y=vec.length();
}
function cylinder(radius,mat,segments=22){const o=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,1,segments),mat);o.castShadow=true;return o}
function xy(canvas,x,y,w,h,o){const p=o.clone().project(canvas);return [x+(p.x+1)*w/2,y+(1-p.y)*h/2]}
function fineSurface(mat){
  const previous=mat.onBeforeCompile;
  mat.onBeforeCompile=shader=>{
    previous?.(shader);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSurfaceLocal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvSurfaceLocal=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vSurfaceLocal;')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nfloat surfaceGrain=sin(vSurfaceLocal.x*211.0)*sin(vSurfaceLocal.y*193.0)*sin(vSurfaceLocal.z*171.0);\nroughnessFactor=clamp(roughnessFactor+surfaceGrain*0.018,0.27,1.0);\ndiffuseColor.rgb*=1.0+surfaceGrain*0.005;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat softRim=pow(1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0),4.0);\ntotalEmissiveRadiance+=vec3(0.05,0.17,0.23)*softRim;');
  };
}

export function createActor(){
  if(!loadedScene)throw Error('Call await prepareActor() before createActor()');
  const source=loadedScene;
  const handShots=createHandShots(source);
  const canvas=document.createElement('canvas');
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.88;
  renderer.setClearColor(0,0);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,50);
  camera.position.set(0,0,8);camera.lookAt(0,0,0);
  scene.add(new THREE.HemisphereLight('#d4e8ff','#0a2136',.7));
  const key=new THREE.DirectionalLight('#eef5ff',1.75);key.position.set(-2.4,5.0,4.4);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-2;key.shadow.camera.right=2;
  key.shadow.camera.top=3;key.shadow.camera.bottom=-1;key.shadow.bias=-.00025;key.shadow.radius=3;scene.add(key,key.target);
  const rim=new THREE.DirectionalLight('#83d8ff',1.38);rim.position.set(2.5,3.0,-3);scene.add(rim);
  const rimWhite=new THREE.DirectionalLight('#d4edff',.54);rimWhite.position.set(-3.2,3.7,-2.6);scene.add(rimWhite);
  const fill=new THREE.DirectionalLight('#b5d5f4',.68);fill.position.set(3,2,4);scene.add(fill);
  const accent=new THREE.PointLight('#d7ebff',1.55,3.4,2);accent.position.set(-.55,2.18,1.55);scene.add(accent);
  const faceFill=new THREE.PointLight('#afceea',.43,2.8,2);faceFill.position.set(1.0,1.30,2.0);scene.add(faceFill);
  const pmrem=new THREE.PMREMGenerator(renderer);const room=pmrem.fromScene(new RoomEnvironment(),.03);scene.environment=room.texture;scene.environmentIntensity=.18;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(10,10),new THREE.ShadowMaterial({opacity:.23}));floor.rotation.x=-Math.PI/2;floor.position.y=-.007;floor.receiveShadow=true;scene.add(floor);
  const floorGuide=new THREE.Group();scene.add(floorGuide);
  for(const [rx,ry,alpha] of [[.63,.052,.16],[.43,.033,.09]]){
    const points=[];for(let i=0;i<80;i++){const a=i*Math.PI*2/80;points.push(V(-.10+rx*Math.cos(a),-.012+ry*Math.sin(a),-.11))}
    const ring=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#85bed4',transparent:true,opacity:alpha,depthWrite:false}));floorGuide.add(ring);
  }
  const steel=new THREE.MeshStandardMaterial({color:'#b6d5dc',metalness:.73,roughness:.24});
  const steelDark=new THREE.MeshStandardMaterial({color:'#325c72',metalness:.67,roughness:.30});
  const pole=new THREE.Group();scene.add(pole);
  const shaft=cylinder(.027,steel,32);setSegment(shaft,V(.27,-.2,0),V(.27,3,0));pole.add(shaft);
  const stripe=cylinder(.006,steelDark,16);setSegment(stripe,V(.244,-.2,.003),V(.244,3,.003));pole.add(stripe);
  const paperMat=new THREE.MeshStandardMaterial({color:'#fafdfb',side:THREE.DoubleSide,roughness:.92});
  const paperGeom=new THREE.PlaneGeometry(.18,.16,16,12);const pp=paperGeom.attributes.position;
  for(let i=0;i<pp.count;i++){
    const px=pp.getX(i),py=pp.getY(i),edgeX=Math.abs(px)/.09,edgeY=Math.abs(py)/.08;
    pp.setXYZ(i,px+.004*edgeY*edgeY*Math.sin(py*35),py+.004*edgeX*edgeX*Math.sin(px*42),
      .003*Math.sin(px*53+py*17)+.003*Math.sin(py*74)+.018*(edgeX**3+edgeY**3));
  }paperGeom.computeVertexNormals();
  const tissue=new THREE.Mesh(paperGeom,paperMat);tissue.castShadow=true;scene.add(tissue);
  const tissueFold=new THREE.Mesh(new THREE.PlaneGeometry(.17,.015),new THREE.MeshBasicMaterial({color:'#dce9e7',transparent:true,opacity:.46,side:THREE.DoubleSide}));
  tissueFold.position.set(0,-.07,.006);tissue.add(tissueFold);
  const bin=new THREE.Group();scene.add(bin);
  const binBody=new THREE.Mesh(new THREE.CylinderGeometry(.12,.10,.22,30,1,true),new THREE.MeshStandardMaterial({color:'#527d8d',metalness:.34,roughness:.43,side:THREE.DoubleSide}));
  binBody.position.set(0,.20,0);bin.add(binBody);
  const binRim=new THREE.Mesh(new THREE.TorusGeometry(.12,.007,8,32),steel);binRim.position.y=.31;binRim.rotation.x=Math.PI/2;bin.add(binRim);
  const waterMat=new THREE.MeshBasicMaterial({color:'#58dfff',transparent:true,opacity:.61,depthWrite:false});
  const stream=cylinder(.008,waterMat,12);scene.add(stream);
  const drops=new THREE.Group();scene.add(drops);
  for(let i=0;i<24;i++){const d=new THREE.Mesh(new THREE.SphereGeometry(.005+(i%4)*.0015,8,6),waterMat);drops.add(d)}
  const passengerMat=new THREE.MeshStandardMaterial({color:'#a9b9c7',metalness:.12,roughness:.63});
  const passengerSleeve=cylinder(.064,passengerMat,28);scene.add(passengerSleeve);passengerSleeve.visible=false;
  let pivot=null,rig=null,markers=null,rest=null,face=null,faceRest=null,second=null,secondRig=null,modelMeshes=null;
  function init(){
    if(pivot)return;
    if(!source)throw Error('V3 GLB not ready; await prepareActor() first');
    pivot=new THREE.Group();scene.add(pivot);pivot.add(cloneSkeleton(source));
    rig=boneMap(pivot);markers={mouth:node(pivot,MOUTH),palm:node(pivot,'Palm_Target.R'),elbow:node(pivot,'Elbow_Target.R'),grip:node(pivot,'Grip_Target.R')};
    pivot.updateMatrixWorld(true);
    rest={};for(const [name,b] of Object.entries(rig))rest[name]={q:b.quaternion.clone(),p:b.position.clone(),s:b.scale.clone()};
    face={lidR:node(pivot,'Eye_Lid.R'),lidL:node(pivot,'Eye_Lid.L'),browR:node(pivot,'Brow.R'),browL:node(pivot,'Brow.L'),neutral:node(pivot,'Mouth_Neutral'),smile:node(pivot,'Mouth_Smile'),cough:node(pivot,'Mouth_Cough')};
    faceRest={};for(const [name,o] of Object.entries(face))if(o)faceRest[name]={p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone(),visible:o.visible};
    modelMeshes=[];pivot.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;
      if(o.material){o.material=o.material.clone();const c=o.material.color;
        if(c&&c.b>c.r*1.15&&c.b>.18){c.lerp(new THREE.Color('#276ba9'),.16);fineSurface(o.material);
          if(/^(Head_|Chest_)/.test(o.name))o.material.roughness=Math.min(o.material.roughness,.35)
        }
      }
      modelMeshes.push([o,o.visible])}});
    second=new THREE.Group();scene.add(second);second.add(cloneSkeleton(source));secondRig=boneMap(second);
    second.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;
      if(o.material){o.material=o.material.clone();if(o.material.color)o.material.color.set('#b2c2d0');o.material.roughness=.61;o.material.metalness=.08}
    }});
  }
  function resetRig(map){for(const [name,b] of Object.entries(map)){const r=rest[name];if(!r)continue;b.position.copy(r.p);b.quaternion.copy(r.q);b.scale.copy(r.s)}}
  function aim(b,child,target){
    if(!b||!child)return;
    b.updateWorldMatrix(true,true);
    const start=world(b),toward=world(child).sub(start).normalize(),goal=target.clone().sub(start).normalize();
    if(toward.lengthSq()<.5||goal.lengthSq()<.5)return;
    const delta=Q().setFromUnitVectors(toward,goal),parentQ=b.parent.getWorldQuaternion(Q());
    b.quaternion.premultiply(parentQ.clone().invert().multiply(delta).multiply(parentQ));b.updateWorldMatrix(true,true);
  }
  function armIK(map,side,target,poleDir){
    const upper=map[`upper_arm.${side}`],fore=map[`forearm.${side}`],hand=map[`hand.${side}`];
    if(!upper||!fore||!hand)return;
    upper.updateWorldMatrix(true,true);
    const a=world(upper),el=world(fore),wrist=world(hand);
    const L1=a.distanceTo(el),L2=el.distanceTo(wrist),delta=target.clone().sub(a);
    const maxD=Math.max(.01,L1+L2-.004),D=Math.min(maxD,Math.max(Math.abs(L1-L2)+.004,delta.length()));
    const u=delta.normalize(),hAlong=(L1*L1-L2*L2+D*D)/(2*D);
    const hAcross=Math.sqrt(Math.max(0,L1*L1-hAlong*hAlong));
    const bend=poleDir.clone().addScaledVector(u,-poleDir.dot(u)).normalize();
    const elbow=a.clone().addScaledVector(u,hAlong).addScaledVector(bend,hAcross);
    aim(upper,fore,elbow);aim(fore,hand,target);
  }
  function setBend(map,side,v,thumbUp=false){for(const f of ['thumb','index','middle','ring','pinky']){
    if(thumbUp&&f==='thumb')continue;
    for(let i=1;i<=3;i++){let b=map[`${f}_0${i}.${side}`];if(!b)continue;
      const factor=f==='thumb'?(.85+i*.18):(i===1?.64:i===2?1:.75);
      b.rotateX(-v*factor);if(f==='thumb')b.rotateZ(side==='R'?-v*.25:v*.25);
    }
  }}
  function orientHand(map,side,longGoal,normalGoal,weight=1){
    const hand=map[`hand.${side}`],mid=map[`middle_01.${side}`],index=map[`index_01.${side}`],pinky=map[`pinky_01.${side}`];
    if(!hand||!mid||!index||!pinky)return;
    hand.updateWorldMatrix(true,true);
    const long=world(mid).sub(world(hand)).normalize();
    const across=world(pinky).sub(world(index)).multiplyScalar(side==='R'?1:-1).normalize();
    const normal=long.clone().cross(across).normalize();
    const desiredLong=longGoal.clone().normalize();
    const desiredNormal=normalGoal.clone().addScaledVector(desiredLong,-normalGoal.dot(desiredLong)).normalize();
    if(normal.lengthSq()<.5||desiredNormal.lengthSq()<.5)return;
    const from=new THREE.Matrix4().makeBasis(long.clone().cross(normal).normalize(),long,normal);
    const to=new THREE.Matrix4().makeBasis(desiredLong.clone().cross(desiredNormal).normalize(),desiredLong,desiredNormal);
    const delta=Q().setFromRotationMatrix(to).multiply(Q().setFromRotationMatrix(from).invert());
    delta.slerpQuaternions(Q(),delta,clamp(weight));
    const parentQ=hand.parent.getWorldQuaternion(Q());
    hand.quaternion.premultiply(parentQ.clone().invert().multiply(delta).multiply(parentQ));
    hand.updateWorldMatrix(true,true);
  }
  function posePalm(map,side,palmMarker,palmGoal,longGoal,normalGoal,bend,weight=1){
    const hand=map[`hand.${side}`];if(!hand)return;
    let now=world(palmMarker||hand);
    let wrist=world(hand);
    armIK(map,side,wrist.add(palmGoal.clone().sub(now).multiplyScalar(weight)),bend);
    orientHand(map,side,longGoal,normalGoal,weight);
    for(let i=0;i<2;i++){
      const palmNow=world(palmMarker||hand),wristNow=world(hand);
      armIK(map,side,wristNow.add(palmGoal.clone().sub(palmNow).multiplyScalar(weight)),bend);
      orientHand(map,side,longGoal,normalGoal,weight);
    }
  }
  function morph(o,key,value){if(!o?.morphTargetDictionary||!o.morphTargetInfluences)return;const i=o.morphTargetDictionary[key];if(i!==undefined)o.morphTargetInfluences[i]=value}
  function facePose(blink,happy,cough){
    for(const [name,o] of Object.entries(face))if(o&&faceRest[name]){o.position.copy(faceRest[name].p);o.quaternion.copy(faceRest[name].q);o.scale.copy(faceRest[name].s);o.visible=faceRest[name].visible}
    const closed=blink>.28||cough>.38,smiling=happy>=.35,coughing=cough>=.33;
    for(const lid of [face.lidR,face.lidL])if(lid){lid.visible=closed;morph(lid,'Hide',closed?0:1)}
    if(face.neutral){face.neutral.visible=!smiling&&!coughing;morph(face.neutral,'Hide',smiling||coughing?1:0)}
    if(face.smile){face.smile.visible=smiling&&!coughing;morph(face.smile,'Hide',smiling&&!coughing?0:1)}
    if(face.cough){face.cough.visible=coughing;morph(face.cough,'Hide',coughing?0:1)}
    for(const brow of [face.browR,face.browL])if(brow){brow.rotation.x=-.1*cough;brow.position.y+=(cough-happy)*.004;morph(brow,'Concern',cough*.7)}
    for(const eye of [node(pivot,'Eye_•_dark_inset.R'),node(pivot,'Eye_•_dark_inset.L')])morph(eye,'Blink',closed?1:0);
  }
  function frame(ctx,x,y,w,h,o={}){
    if(['detail','hand','wash'].includes(o.view))return handShots(ctx,x,y,w,h,o);
    init();const view=o.view||'side',mode=o.mode||'bare',t=Number(o.t)||0;
    const raise=smooth(o.raise),grab=smooth(o.grab),exit=smooth(o.exit),next=smooth(o.next),cough=clamp(o.cough),breath=clamp(o.breath),thumb=smooth(o.thumb),turn=smooth(o.turn),progress=smooth(o.progress);
    const fittedW=Math.max(4,Math.round(w)),fittedH=Math.max(4,Math.round(h));
    if(canvas.width!==fittedW||canvas.height!==fittedH)renderer.setSize(fittedW,fittedH,false);
    const aspect=fittedW/fittedH;
    let height=1.18,cx=-.02,cy=1.35;
    if(view==='body'||view==='portrait'){height=2.16;cx=0;cy=view==='body'?.84:.91}
    else if(view==='rail'){height=1.63;cx=.06;cy=1.13}
    else if(view==='close'){height=aspect<1.1?.92:.83;cx=aspect<1.1?-.09:-.10;cy=1.48}
    else if(view==='detail'){height=.49;cx=-.21;cy=1.14}
    else if(view==='hand'){height=aspect<1.2?.43:.23;cx=lerp(-.10,.27,Math.max(grab,next,exit));cy=1.14}
    else if(view==='bin'){height=.90;cx=0;cy=.36}
    else if(view==='wash'){height=.66;cx=-.02;cy=1.08}
    const zoom=Math.max(.5,Math.min(2.0,Number(o.zoom)||1));height/=zoom;
    camera.left=cx-height*aspect/2;camera.right=cx+height*aspect/2;
    camera.top=cy+height/2;camera.bottom=cy-height/2;camera.updateProjectionMatrix();
    setSegment(shaft,V(.27,view==='body'?0:-.2,0),V(.27,3,0));
    setSegment(stripe,V(.244,view==='body'?0:-.2,.003),V(.244,3,.003));
    pole.visible=!o.hidePole&&['body','rail','hand'].includes(view)||(!o.hidePole&&['side','close'].includes(view)&&grab+exit+next>.03);
    bin.visible=view==='bin';stream.visible=view==='wash'&&progress>.03;drops.visible=stream.visible;
    tissue.visible=(mode==='tissue'&&!['bin','wash'].includes(view))||(view==='bin'&&progress<.84);
    floor.visible=['body','portrait','rail'].includes(view);
    floorGuide.visible=view==='body';
    pivot.visible=!['bin','wash'].includes(view);second.visible=next>.01&&['rail','hand','body'].includes(view);
    for(const [mesh,was] of modelMeshes)mesh.visible=was;
    if(view==='detail')for(const [mesh] of modelMeshes){const n=mesh.name.toLowerCase();mesh.visible=/arm|hand|finger|thumb|index|middle|ring|pinky|wrist|palm|nail|joint|knuckle/.test(n)}
    resetRig(rig);resetRig(secondRig);
    pivot.position.set(-.28+grab*.11-exit*2.7,Math.sin(t*1.8)*.002,0);
    pivot.rotation.set(0,view==='portrait'||view==='detail'?(Number(o.yaw)||0):view==='body'?.63+turn*.55-thumb*.40:Math.PI/2-.43-turn*.7-thumb*.65,0);
    pivot.updateMatrixWorld(true);
    const mouthNode=markers.mouth||rig.head;
    let mouth=world(mouthNode);
    if(rig.spine_upper){rig.spine_upper.rotateX(-.030*breath+.17*cough);rig.spine_upper.rotateZ(-.018*cough)}
    if(rig.head){rig.head.rotateX(.055*breath+.19*cough);rig.head.rotateZ(.015*cough)}
    if(rig['shoulder.R'])rig['shoulder.R'].rotateZ(-.08*breath+.075*cough);
    if(rig['shoulder.L'])rig['shoulder.L'].rotateZ(.08*breath-.075*cough);
    if(mode==='elbow'&&raise>.001){const lifted=rig[`shoulder.${view==='body'?'L':'R'}`];if(lifted)lifted.position.y+=.035*raise}
    pivot.updateMatrixWorld(true);mouth=world(mouthNode);
    const activeSide=view==='body'?'L':'R',hand=rig[`hand.${activeSide}`];
    const baseCover=mouth.clone().add(V(activeSide==='L'?.015:-.015,.01,.075));
    const elbowCover=mouth.clone().add(V(activeSide==='L'?.03:.03,.03,.245));
    const gripWorld=V(.27,1.14,.045);
    const gripBend=view==='body'?V(.25,-1,.14):V(0,-.38,.66);
    const grabbing=grab*(1-thumb);
    const reach=grabbing>.001;
    if(raise>.001||reach||thumb>.001||view==='detail'||view==='hand'){
      const palmMarker=node(pivot,`Palm_Target.${activeSide}`);
      if(mode==='elbow'&&raise>.001&&thumb<.08&&view!=='detail'&&view!=='hand'){
        const fore=rig[`forearm.${activeSide}`],upper=rig[`upper_arm.${activeSide}`];
        const qUpper=upper.quaternion.clone();aim(upper,fore,elbowCover);
        const aimedUpper=upper.quaternion.clone();upper.quaternion.copy(qUpper).slerp(aimedUpper,raise);upper.updateWorldMatrix(true,true);
        const handTarget=elbowCover.clone().add(V(activeSide==='L'?.12:-.12,-.085,.13));
        const qFore=fore.quaternion.clone();aim(fore,hand,handTarget);
        const aimedFore=fore.quaternion.clone();fore.quaternion.copy(qFore).slerp(aimedFore,raise);
        if(grabbing>.001){
          armIK(rig,activeSide,world(hand).lerp(gripWorld,grabbing),gripBend);
          posePalm(rig,activeSide,palmMarker,gripWorld.clone().add(V(.015,0,.015)),V(1,.16,0),V(0,0,-1),gripBend,grabbing);
        }
      }else{
        let target=baseCover;
        if(mode==='elbow')target=elbowCover.clone().add(V(activeSide==='L'?.12:-.12,-.085,.13));
        if(mode==='tissue')target=mouth.clone().add(V(activeSide==='L'?.03:-.035,-.052,.078));
        if(mode==='bare')target=world(hand);
        if(thumb>.001)target=V(activeSide==='L'?.07:-.07,1.43,.14);
        if(view==='detail')target=V(-.20,1.13,.25);
        if(view==='hand'&&grabbing<.01)target=V(-.13,1.14,.25);
        target=world(hand).lerp(target,view==='detail'||view==='hand'?1:Math.max(raise,thumb));
        if(reach)target.lerp(gripWorld.clone().add(V(view==='body'?-.045:0,0,0)),grabbing);
        armIK(rig,activeSide,target,thumb>.01?V(activeSide==='L'?.65:-.65,-.80,.22):grabbing>.01?gripBend:V(0,mode==='elbow'?.8:-.35,.7));
      }
      if(grabbing>.001&&(mode!=='elbow'||thumb>.001||raise<=.001)){
        const palmGoal=gripWorld.clone().add(V(.015,0,.015));
        posePalm(rig,activeSide,palmMarker,palmGoal,V(1,.16,0),V(0,0,-1),gripBend,grabbing);
      }else if(raise>.001&&(mode==='palm'||mode==='tissue')){
        const coverGoal=mode==='tissue'?mouth.clone().add(V(0,0,.075)):baseCover;
        posePalm(rig,activeSide,palmMarker,coverGoal,V(0,1,.12),V(1,0,-.4),V(0,-.34,.64),raise);
      }else if(view==='detail'||view==='hand'){
        const palmGoal=view==='detail'?V(-.20,1.16,.25):V(-.09,1.18,.25);
        posePalm(rig,activeSide,palmMarker,palmGoal,V(0,1,0),V(0,0,1),V(0,-.3,.6));
      }
      if(thumb>.001)orientHand(rig,activeSide,V(0,-1,0),V(activeSide==='L'?-.55:.55,0,1),thumb);
      setBend(rig,activeSide,grabbing*1.12+thumb*1.78+raise*(mode==='palm'?.14:.08),thumb>.3);
      if(thumb<.1)hand.rotateY((activeSide==='L'?.12:-.12)*grabbing);
    }
    if(thumb>.001){
      const a=rig[`thumb_01.${activeSide}`],b=rig[`thumb_02.${activeSide}`],c=rig[`thumb_03.${activeSide}`];
      if(a&&b){a.updateWorldMatrix(true,true);aim(a,b,world(a).add(V(0,.11,.02)))}
      if(b&&c){b.updateWorldMatrix(true,true);aim(b,c,world(b).add(V(0,.10,.015)))}
    }
    const blink=Math.max(cough,Math.sin(t*1.73+1.1)>.995?.7:0);
    facePose(blink,o.mood==='happy'?1:thumb,o.mood==='oops'?Math.max(cough,.2):cough);
    pivot.updateMatrixWorld(true);
    const palm=world(node(pivot,`Palm_Target.${activeSide}`)||hand),elbow=world(node(pivot,`Elbow_Target.${activeSide}`)||rig[`forearm.${activeSide}`]);
    if(view==='hand'||view==='detail'){
      const pc=view==='hand'?palm.clone().lerp(V(.27,palm.y,palm.z),.36):palm;
      const shotHeight=view==='hand'?(aspect<1.2?.43:.31):.49;
      const hh=shotHeight/zoom;
      camera.left=pc.x-hh*aspect/2;camera.right=pc.x+hh*aspect/2;
      camera.top=pc.y+hh/2;camera.bottom=pc.y-hh/2;camera.updateProjectionMatrix();
    }
    if(tissue.visible){if(view==='bin'){
        const folded=lerp(.88,.30,progress);
        tissue.position.set(lerp(-.015,0,progress),lerp(.77,.19,progress),.05);
        tissue.scale.set(folded,folded*lerp(1,.72,progress),folded);
        tissue.rotation.set(.06+progress*.24,progress*.55,progress*.82);
      }else{
        const carry=palm.clone().add(V(activeSide==='L'?.045:-.045,.028,.085));
        const cover=mouth.clone().add(V(0,-.012,.10));
        tissue.position.copy(carry).lerp(cover,smooth((raise-.72)/.28));
        tissue.scale.setScalar(lerp(.56,1,raise));
        tissue.rotation.set(.08*Math.sin(t*3),.16*Math.sin(t*2),lerp(.22,-.05,raise));
      }
    }
    if(view==='wash'){
      // Same Blender hands, brought to the sink. The torso stays outside the crop.
      pivot.visible=true;for(const [mesh] of modelMeshes){const n=mesh.name.toLowerCase();mesh.visible=/hand|finger|thumb|index|middle|ring|pinky|palm|knuckle|wrist/.test(n)}
      pivot.rotation.y=0;pivot.position.set(-.15,0,0);pivot.updateMatrixWorld(true);
      armIK(rig,'R',V(-.095,1.05,.22),V(0,-.3,.5));armIK(rig,'L',V(.075,1.02,.27),V(0,-.3,.5));
      setBend(rig,'R',.3);setBend(rig,'L',.3);
      if(rig['hand.R'])rig['hand.R'].rotateZ(Math.sin(t*9)*.16);
      if(rig['hand.L'])rig['hand.L'].rotateZ(-Math.sin(t*9)*.16);
      pivot.updateMatrixWorld(true);
      const right=world(rig['hand.R']),left=world(rig['hand.L']);
      const mid=right.add(left).multiplyScalar(.5).add(V(0,.2,.03));setSegment(stream,mid,mid.clone().add(V(0,-.30,0)));
      drops.children.forEach((d,i)=>{const phase=(t*.92+i*.161)%1;d.position.set(mid.x+(i%5-2)*.014,mid.y-.14-phase*.28,mid.z+.02+(i%3)*.01)});
    }
    passengerSleeve.visible=second.visible;
    if(second.visible){
      second.position.set(lerp(1.45,.58,next),0,0);second.rotation.y=-Math.PI/2;
      second.updateMatrixWorld(true);
      const target=V(lerp(1.19,.25,next),1.14,.045);
      armIK(secondRig,'R',target,V(0,-.5,.5));
      posePalm(secondRig,'R',node(second,'Palm_Target.R'),target,V(-1,.12,0),V(0,0,-1),V(0,-.5,.5),1);
      setBend(secondRig,'R',.72*next);
      second.traverse(o=>{if(o.isMesh){const n=o.name.toLowerCase();o.visible=n.endsWith('r')&&/hand|thumb|index|middle|ring|pinky|wrist|palm/.test(n)}});
      const wrist=world(secondRig['hand.R']);
      setSegment(passengerSleeve,wrist.clone().add(V(.018,0,0)),V(1.52,1.19,.055));
    }
    renderer.render(scene,camera);ctx.drawImage(canvas,x,y,w,h);
    const out={mouth:xy(camera,x,y,w,h,mouth),palm:xy(camera,x,y,w,h,palm),elbow:xy(camera,x,y,w,h,elbow),
      pole:xy(camera,x,y,w,h,V(.27,1.14,0)),contact:xy(camera,x,y,w,h,V(.27,1.14,.07)),
      airOrigin:xy(camera,x,y,w,h,mouth.clone().add(V(exit*2.7,0,0))),
      tissue:xy(camera,x,y,w,h,tissue.visible?world(tissue):palm)};
    return out;
  }
  frame.dispose=()=>{handShots.dispose?.();renderer.dispose();pmrem.dispose();room.dispose();scene.traverse(o=>{if(o.geometry)o.geometry.dispose()})};
  return frame;
}
