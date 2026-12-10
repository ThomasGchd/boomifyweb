/* USB MIDI input: parse channel voice messages and quantize recorded notes. */
(function(root){
 'use strict';
 function parse(data){
  if(!data||data.length<3)return null;
  const [status,pitch,velocity]=data;
  if(!Number.isInteger(status)||status<0x80||status>0xef||!Number.isInteger(pitch)||pitch<0||pitch>127||!Number.isInteger(velocity)||velocity<0||velocity>127)return null;
  const type=status&0xf0,channel=(status&15)+1;
  if(type===0x90&&velocity>0)return {type:'on',channel,pitch,velocity:velocity/127};
  if(type===0x80||type===0x90)return {type:'off',channel,pitch};
  if(type===0xb0&&(pitch===120||pitch===123))return {type:'panic',channel};
  return null;
 }
 function begin(clip,pitch,velocity,songStep,absoluteStep){
  if(!clip||!Number.isInteger(clip.start)||!Number.isInteger(clip.bars)||clip.bars<1||!Number.isInteger(pitch)||pitch<24||pitch>83||!Number.isFinite(songStep)||!Number.isFinite(absoluteStep)||!(velocity>0))return null;
  const local=songStep-clip.start*16,total=clip.bars*16;
  if(local<0||local>=total)return null;
  return {step:Math.min(total-1,Math.round(local)),pitch,velocity:Math.min(1,velocity),absoluteStep,total};
 }
 function finish(note,absoluteStep){
  if(!note||!Number.isFinite(absoluteStep))return null;
  return {pitch:note.pitch,step:note.step,length:Math.max(1,Math.min(note.total-note.step,Math.round(Math.max(0,absoluteStep-note.absoluteStep)))),velocity:note.velocity};
 }
 function addNote(notes,n){
  const out=(notes||[]).filter(old=>!(old.pitch===n.pitch&&old.step===n.step));
  out.push(n);return out.sort((a,b)=>a.step-b.step||a.pitch-b.pitch);
 }
 const api=Object.freeze({parse,begin,finish,addNote});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyMidiInput=api;
})(typeof window!=='undefined'?window:globalThis);
