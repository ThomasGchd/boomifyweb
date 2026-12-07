/* Native drum pattern starters, 16 steps per bar. No samples or project mutation. */
(function(root){
 'use strict';
 const pads=['kick','clap','hat','open','ride','metal','snare','tom'];
 const profiles={
  acid:{label:'Acid techno',kick:[0,4,8,12],clap:[4,12],hat:[2,6,10,14],open:[6,14],fill:{snare:[14,15]}},
  tribe:{label:'Mental tribe',kick:[0,4,8,12],hat:[2,3,6,10,11,14],tom:[3,7,10,15],clap:[12],fill:{tom:[12,13,14,15]}},
  jump:{label:'Jumpstyle',kick:[0,4,8,12],clap:[4,12],hat:[2,6,10,14],open:[2,10],fill:{kick:[14],snare:[13,15]}},
  hardcore:{label:'Hardcore',kick:[0,4,8,12],clap:[4,12],ride:[2,6,10,14],hat:[2,7,10,15],fill:{kick:[14,15]}},
  schranz:{label:'Schranz / indus',kick:[0,4,8,12],metal:[1,3,6,9,11,14],hat:[2,6,10,14],ride:[0,4,8,12],snare:[4,12],fill:{metal:[12,13,14,15],snare:[14,15]}},
  uptempo:{label:'Uptempo',kick:[0,4,8,12],hat:[2,6,10,14],metal:[7,15],fill:{kick:[10,14,15]}},
  break:{label:'Break / montée',hat:[2,6,10,14],snare:[4,12],tom:[7,15],fill:{snare:[8,10,12,13,14,15]}}
 };
 const choices=Object.freeze(Object.entries(profiles).map(([id,p])=>Object.freeze({id,label:p.label})));
 function pattern(id,fill=false){
  if(!Object.prototype.hasOwnProperty.call(profiles,id))throw Error('Pattern inconnu');
  const p=profiles[id],hits=Object.fromEntries(pads.map(pad=>[pad,Array(16).fill(0)]));
  for(const pad of pads){
   for(const i of p[pad]||[])hits[pad][i]=pad==='kick'?1:pad==='clap'||pad==='snare'?.8:pad==='hat'?(i%4===2?.66:.43):.6;
   if(fill)for(const i of p.fill[pad]||[])hits[pad][i]=Math.max(hits[pad][i],pad==='kick'?.9:.72);
  }
  return hits;
 }
 function plan(refs,id,mode='add',fillEvery=4){
  if(!Object.prototype.hasOwnProperty.call(profiles,id)||!['add','replace'].includes(mode))throw Error('Réglage de pattern invalide');
  if(![0,2,4,8].includes(fillEvery))throw Error('Intervalle de fill invalide');
  const groups=new Map(),result=[];
  for(const ref of refs){if(ref.track.type!=='drum')continue;if(!groups.has(ref.track.id))groups.set(ref.track.id,[]);groups.get(ref.track.id).push(ref);}
  for(const group of groups.values()){
   const ordered=[...group].sort((a,b)=>a.clip.start-b.clip.start);let origin=null,previousEnd=null;
   for(const {track,clip} of ordered){
    if(previousEnd!==clip.start)origin=clip.start;
    const fill=fillEvery>0&&(clip.start+clip.bars-origin)%fillEvery===0;
    previousEnd=clip.start+clip.bars;
    const generated=pattern(id,fill),hits={...clip.hits};
    for(const pad of pads)hits[pad]=generated[pad].map((v,i)=>{const old=clip.hits?.[pad]?.[i];return mode==='add'&&Number.isFinite(old)?Math.max(Math.max(0,Math.min(1,old)),v):v;});
    result.push({track,clip,hits,fill});
   }
  }
  return result;
 }
 const api=Object.freeze({choices,pattern,plan});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyDrumPatterns=api;
})(typeof window!=='undefined'?window:globalThis);
