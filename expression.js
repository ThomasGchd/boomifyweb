/* Clip expression: manual envelopes, continuous oscillator detune and saturation mix. */
(function(root){
 'use strict';
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const ranges={pitch:[-24,24],saturation:[0,100]};
 function settings(kind,start,end,shape){
  if(!Object.hasOwn(ranges,kind)||!['up','down','updown','constant'].includes(shape))throw Error('Automation invalide');
  if(!Number.isFinite(start)||!Number.isFinite(end))throw Error('Valeurs invalides');
  const [min,max]=ranges[kind];start=clamp(start,min,max);end=clamp(end,min,max);
  if(shape==='up'||shape==='updown')[start,end]=[Math.min(start,end),Math.max(start,end)];
  if(shape==='down')[start,end]=[Math.max(start,end),Math.min(start,end)];
  if(shape==='constant')end=start;
  return {start,end,shape};
 }
 function plan(refs,kind,start,end,shape){
  const s=settings(kind,start,end,shape),valid=refs.filter(r=>kind!=='pitch'||r.track.type==='synth');
  if(!valid.length)return [];
  const first=Math.min(...valid.map(r=>r.clip.start)),last=Math.max(...valid.map(r=>r.clip.start+r.clip.bars));
  return valid.map(({clip})=>({clip,automation:{...s,from:(clip.start-first)/(last-first),to:(clip.start+clip.bars-first)/(last-first)}}));
 }
 function value(a,p){const u=clamp((a.from??0)+((a.to??1)-(a.from??0))*clamp(p,0,1),0,1);const f=a.shape==='updown'?1-Math.abs(2*u-1):u;return a.start+(a.end-a.start)*f;}
 function points(a,p,q){
  p=clamp(p,0,1);q=clamp(q,p,1);
  const out=[{p,value:value(a,p)}],from=a.from??0,to=a.to??1,apex=(.5-from)/(to-from);
  if(a.shape==='updown'&&apex>p&&apex<q)out.push({p:apex,value:value(a,apex)});
  if(q>p)out.push({p:q,value:value(a,q)});
  return out;
 }
 // Only oscillator creation is intercepted. Native methods remain bound to the real context.
 function pitchContext(ac,a,when,step,steps,dt,duration){
  const oscs=[],p=clamp(step/steps,0,1),q=clamp((step+duration/dt)/steps,p,1),curve=points(a,p,q);
  const context=new Proxy(ac,{get(target,key){if(key==='createOscillator')return ()=>{const osc=target.createOscillator();oscs.push(osc);return osc;};const v=Reflect.get(target,key,target);return typeof v==='function'?v.bind(target):v;}});
  function finish(){for(const osc of oscs){const param=osc.detune;if(!param)continue;const base=Number(param.value)||0;for(let i=0;i<curve.length;i++){const pt=curve[i],time=when+(pt.p-p)*steps*dt;param[i?'linearRampToValueAtTime':'setValueAtTime'](base+pt.value*100,time);}}}
  return {context,finish};
 }
 function createSaturation(ac,dest){
  const input=ac.createGain(),dry=ac.createGain(),wet=ac.createGain(),shape=ac.createWaveShaper();
  const curve=new Float32Array(4097);for(let i=0;i<curve.length;i++)curve[i]=Math.tanh((i/2048-1)*6)/Math.tanh(6);
  shape.curve=curve;shape.oversample='2x';dry.gain.value=1;wet.gain.value=0;
  input.connect(dry);dry.connect(dest);input.connect(shape);shape.connect(wet);wet.connect(dest);
  return {input,dry,wet};
 }
 function scheduleSaturation(node,a,p,q,time,dt){
  const curve=points(a,p,q);
  for(let i=0;i<curve.length;i++){const pt=curve[i],mix=clamp(pt.value/100,0,1),at=time+(q>p?(pt.p-p)/(q-p)*dt:0);
   node.dry.gain[i?'linearRampToValueAtTime':'setValueAtTime'](1-mix,at);
   node.wet.gain[i?'linearRampToValueAtTime':'setValueAtTime'](mix,at);
  }
 }
 const api=Object.freeze({settings,plan,value,points,pitchContext,createSaturation,scheduleSaturation});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyExpression=api;
})(typeof window!=='undefined'?window:globalThis);
