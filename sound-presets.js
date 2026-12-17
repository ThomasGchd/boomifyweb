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
 // Portable JSON is a partial patch: only explicitly supplied fields change.
 const object=(v,path)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error(path+' : objet attendu');return v;};
 function keys(v,allowed,path){object(v,path);for(const k of Object.keys(v))if(!allowed.includes(k))throw Error(path+' : paramètre inconnu '+k);}
 function number(v,min,max,path){if(!Number.isFinite(v)||v<min||v>max)throw Error(path+' : nombre entre '+min+' et '+max+' attendu');return v;}
 function boolean(v,path){if(typeof v!=='boolean')throw Error(path+' : booléen attendu');return v;}
 function choice(v,values,path){if(!values.includes(v))throw Error(path+' : valeur inconnue');return v;}
 const leadKeys=api=>['wave',...Object.keys(api.leads.controls)];
 const kickLimits={hz:[20,180],decay:[80,900],punch:[0,100],drive:[0,100],sweep:[0,36]};
 const rumbleLimits={mix:[0,100],decay:[100,1500],delay:[0,250],low:[20,90],high:[95,350],drive:[0,100]};
 const compLimits={threshold:[-60,0],ratio:[1,20],attack:[1,100],release:[10,1000],knee:[0,40],makeup:[-12,18]};
 function numericPatch(raw,limits,path,withEnabled=false){
  keys(raw,[...Object.keys(limits),...(withEnabled?['enabled']:[])],path);
  return Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,k==='enabled'?boolean(v,path+'.'+k):number(v,...limits[k].slice(0,2),path+'.'+k)]));
 }
 function decode(text,track,api){
  if(typeof text!=='string'||text.length>65536)throw Error('JSON : 64 Kio maximum');
  let doc;try{doc=JSON.parse(text);}catch(_){throw Error('JSON invalide : colle uniquement le contenu du preset.');}
  keys(doc,['version','name','type','settings'],'Preset');
  if(doc.version!==1||doc.type!==track.type||typeof doc.name!=='string'||!doc.name.trim()||doc.name.length>80)throw Error('Version, nom ou type de piste incompatible');
  const raw=object(doc.settings,'settings'),common=[...Object.keys(numeric),...Object.keys(enums),'parametricEQ','trackCompressor'];
  const synth=['inst','legato','leadDesigners'],drum=['kickStyle','kickDesigner','kickProfileDesigners','rumble'];
  keys(raw,[...common,...(track.type==='synth'?synth:track.type==='drum'?drum:[])],'settings');
  if(!Object.keys(raw).length)throw Error('Aucun réglage fourni');
  const patch={};
  for(const [k,v] of Object.entries(raw)){
   if(own(numeric,k))patch[k]=number(v,...numeric[k],k);
   else if(own(enums,k))patch[k]=choice(v,enums[k],k);
   else if(k==='inst')patch[k]=choice(v,api.instruments,k);
   else if(k==='legato')patch[k]=boolean(v,k);
   else if(k==='kickStyle')patch[k]=choice(v,api.kicks.STYLES,k);
   else if(k==='leadDesigners'){
    object(v,k);const next={...track.leadDesigners};
    for(const [id,p] of Object.entries(v)){
     if(!api.leads.supports(id))throw Error('Lead inconnu : '+id);
     keys(p,leadKeys(api),id);const s={...api.leads.settings(id,track.leadDesigners?.[id])};
     for(const [f,x] of Object.entries(p))s[f]=f==='wave'?choice(x,api.leads.waves,f):number(x,...api.leads.controls[f].slice(0,2),f);
     next[id]=api.leads.settings(id,s);
    }patch[k]=next;
   }else if(k==='kickDesigner')patch[k]=api.kicks.settings('hardstyle',{...track.kickDesigner,...numericPatch(v,kickLimits,k)});
   else if(k==='kickProfileDesigners'){
    object(v,k);const next={...track.kickProfileDesigners};
    for(const [id,p] of Object.entries(v)){if(!api.kicks.STYLES.includes(id)||id==='hardstyle'||!api.kicks.settings(id))throw Error('Kick inconnu : '+id);next[id]=api.kicks.settings(id,{...track.kickProfileDesigners?.[id],...numericPatch(p,kickLimits,id)});}patch[k]=next;
   }else if(k==='rumble')patch[k]=api.rumble.settings({...track.rumble,...numericPatch(v,rumbleLimits,k,true)});
   else if(k==='trackCompressor')patch[k]=api.channel.compSettings({...track.trackCompressor,...numericPatch(v,compLimits,k,true)});
   else if(k==='parametricEQ'){
    keys(v,['enabled','bands'],k);const eq=api.channel.eqSettings(track.parametricEQ);
    if(own(v,'enabled'))eq.enabled=boolean(v.enabled,k+'.enabled');
    if(own(v,'bands')){if(!Array.isArray(v.bands)||v.bands.length!==5)throw Error('EQ : exactement cinq bandes');eq.bands=v.bands.map((b,i)=>({...eq.bands[i],...numericPatch(b,{frequency:[20,20000],gain:[-18,18],q:[.2,12]},'EQ '+(i+1))}));}
    patch[k]=eq;
   }
  }
  return {name:doc.name.trim(),type:doc.type,patch};
 }
 function encode(track,api){return JSON.stringify({version:1,name:String(track.name||'Preset').slice(0,80),type:track.type,settings:snapshot(track,api)},null,2);}
 const api=Object.freeze({KEY,MAX,snapshot,create,apply,read,write,decode,encode});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifySoundPresets=api;
})(typeof window!=='undefined'?window:globalThis);
