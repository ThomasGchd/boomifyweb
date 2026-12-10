/* Personal presets contain only sound settings, never clips, samples or routing. */
(function(root){
 'use strict';
 const KEY='boomify-sound-presets-v1',MAX=100;
 const bound=(v,min,max)=>Math.max(min,Math.min(max,v));
 const numeric={cutoff:[120,20000],drive:[0,100],eqLow:[-12,12],eqMid:[-12,12],eqHigh:[-12,12],distMix:[0,100],distAmount:[0,100],delayMix:[0,100],delayFeedback:[0,65],reverbMix:[0,100],acidResonance:[0,20],acidPeak:[550,8000],legatoSlideMs:[20,250],bdSub:[0,100],bdAttack:[1,80],bdDecay:[10,500],bdSustain:[0,100],bdRelease:[5,300],bdDrive:[0,100],bdPitch:[0,24],bdPitchTime:[5,200],bdPhase:[0,360]};
 const enums={delayDivision:['eighth','dotted','quarter'],reverbSize:['room','hall'],bdWave:['sine','triangle','sawtooth','square']};
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 function snapshot(t,api){
  if(!['synth','drum','audio'].includes(t?.type))throw Error('Type de piste incompatible');
  const out={};
  for(const [k,[min,max]] of Object.entries(numeric))if(Number.isFinite(t[k]))out[k]=bound(t[k],min,max);
  for(const [k,values] of Object.entries(enums))if(values.includes(t[k]))out[k]=t[k];
  out.parametricEQ=api.channel.eqSettings(t.parametricEQ);out.trackCompressor=api.channel.compSettings(t.trackCompressor);
  if(t.type==='synth'){
   if(!api.instruments.includes(t.inst))throw Error('Instrument inconnu');
   out.inst=t.inst;out.legato=t.legato===true;
   if(api.leads.supports(t.inst))out.leadDesigners={[t.inst]:api.leads.settings(t.inst,t.leadDesigners?.[t.inst])};
  }
  if(t.type==='drum'){
   out.kickStyle=api.kicks.normalize(t.kickStyle);
   const p=api.kicks.settings(out.kickStyle,out.kickStyle==='hardstyle'?t.kickDesigner:t.kickProfileDesigners?.[out.kickStyle]);
   if(p){if(out.kickStyle==='hardstyle')out.kickDesigner=p;else out.kickProfileDesigners={[out.kickStyle]:p};}
   out.rumble=api.rumble.settings(t.rumble);
  }
  return out;
 }
 function create(id,name,track,api){name=String(name||'').trim().slice(0,80);if(!name)throw Error('Donne un nom au preset');return {id:String(id),name,type:track.type,settings:snapshot(track,api)};}
 function apply(track,preset,api){
  if(track.type!==preset?.type)throw Error('Preset incompatible avec cette piste');
  const settings=snapshot({...preset.settings,type:preset.type},api),result={...track};
  for(const k of [...Object.keys(numeric),...Object.keys(enums),'parametricEQ','trackCompressor'])delete result[k];
  if(track.type==='synth'){for(const k of ['legato','leadDesigners'])delete result[k];}
  if(track.type==='drum'){for(const k of ['kickDesigner','kickProfileDesigners','rumble'])delete result[k];}
  Object.assign(result,{cutoff:20000,drive:0},settings);
  return result;
 }
 function read(storage,api){
  const raw=JSON.parse(storage.getItem(KEY)||'[]');
  if(!Array.isArray(raw))throw Error('Bibliothèque invalide');
  const result=[],seen=new Set();
  for(const p of raw.slice(0,MAX)){try{if(!p||typeof p.id!=='string'||seen.has(p.id))continue;const clean=create(p.id,p.name,{...p.settings,type:p.type},api);seen.add(p.id);result.push(clean);}catch(_){}}
  return result;
 }
 function write(storage,items){if(items.length>MAX)throw Error('Bibliothèque pleine (100 presets)');storage.setItem(KEY,JSON.stringify(items));}
 const api=Object.freeze({KEY,MAX,snapshot,create,apply,read,write});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifySoundPresets=api;
})(typeof window!=='undefined'?window:globalThis);
