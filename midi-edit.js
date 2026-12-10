/* Explicit edits of existing MIDI notes. No pattern generation. */
(function(root){
 'use strict';
 const limits={transpose:[-24,24],nudge:[-16,16],velocity:[1,100],gate:[10,200]};
 function plan(refs,operation,amount){
  if(!Object.hasOwn(limits,operation)||!Number.isFinite(amount))throw Error('Réglage MIDI invalide');
  const [min,max]=limits[operation];if(amount<min||amount>max||!Number.isInteger(amount))throw Error('Valeur hors limites');
  const result=[];
  for(const {track,clip} of refs){
   if(track.type!=='synth'||!clip.notes?.length)continue;
   const steps=clip.bars*16;
   const notes=clip.notes.map(n=>{
    const v={...n};
    if(operation==='transpose')v.pitch+=amount;
    if(operation==='nudge')v.step+=amount;
    if(operation==='velocity')v.velocity=amount/100;
    if(operation==='gate')v.length=Math.max(1,Math.min(steps-v.step,Math.round(v.length*amount/100)));
    if(v.pitch<24||v.pitch>83||v.step<0||v.step+v.length>steps)throw Error('Une note sortirait du piano roll : aucune modification appliquée.');
    return v;
   });
   result.push({clip,notes});
  }
  return result;
 }
 const api=Object.freeze({limits,plan});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyMidiEdit=api;
})(typeof window!=='undefined'?window:globalThis);
