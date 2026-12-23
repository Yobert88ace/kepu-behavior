// Independent action timing for behavior examples. Inputs are timeline seconds.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=(v,a,b)=>{const q=clamp((v-a)/(b-a));return q*q*(3-2*q)};
const baseline={raise:0,breath:0,cough:0,grab:0,exit:0,next:0,turn:0,thumb:0,progress:0,mood:'neutral',mode:'bare'};

const presets={
  stand_reach_grip_settle(u){
    const phase=u<.14?'站立':u<.51?'伸手':u<.73?'抓握':'站稳';
    return {phase,usesProp:true,actor:{...baseline,grab:ease(u,.14,.51)}};
  },
  turn_away(u){return {phase:u<.18?'站立':u<.70?'转身':'避开',usesProp:false,actor:{...baseline,turn:ease(u,.18,.70)}}},
  cover_palm(u){return {phase:u<.20?'站立':u<.70?'抬手':'遮挡',usesProp:false,actor:{...baseline,mode:'palm',raise:ease(u,.20,.70)}}},
  cover_elbow(u){return {phase:u<.20?'站立':u<.70?'抬肘':'遮挡',usesProp:false,actor:{...baseline,mode:'elbow',raise:ease(u,.20,.70)}}},
  interact(u){return {phase:u<.20?'准备':u<.58?'接触':'交互',usesProp:true,actor:{...baseline,grab:ease(u,.20,.58),next:ease(u,.68,.93)}}},
  expression(u){return {phase:u<.25?'观察':u<.68?'回应':'完成',usesProp:false,actor:{...baseline,thumb:ease(u,.25,.70),mood:u<.25?'neutral':'happy'}}},
};

export const actionPresetNames=Object.freeze(Object.keys(presets));
export function sampleAction(name,seconds,duration){
  if(!Object.prototype.hasOwnProperty.call(presets,name))throw Error(`Unknown action preset ${name}. Available: ${actionPresetNames.join(', ')}`);
  if(!Number.isFinite(duration)||duration<=0)throw Error('Action duration must be positive');
  return presets[name](clamp(seconds/duration));
}
