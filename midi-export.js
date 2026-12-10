/* Standard MIDI File format 1, 480 PPQN, tempo + named musical tracks. */
(function(root){
 'use strict';
 const PPQN=480,STEP=120,DRUM={kick:36,clap:39,hat:42,open:46,ride:51,metal:49,snare:38,tom:45};
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const be=(n,count)=>Array.from({length:count},(_,i)=>Math.floor(n/256**(count-1-i))&255);
 const ascii=s=>Array.from(s,c=>c.charCodeAt(0));
 function vlq(n){
  if(!Number.isInteger(n)||n<0||n>0xfffffff)throw Error('Delta MIDI invalide');
  const bytes=[n&127];while((n=Math.floor(n/128))>0)bytes.unshift((n&127)|128);return bytes;
 }
 const meta=(type,data)=>[255,type,...vlq(data.length),...data];
 const title=name=>meta(3,Array.from(new TextEncoder().encode(String(name||'Piste').slice(0,120))));
 const velocity=v=>clamp(Math.round((Number.isFinite(v)?v:.8)*127),1,127);
 function noteList(track,bars){
  const notes=[];
  for(const c of track.clips||[]){
   if(!Number.isInteger(c.start)||!Number.isInteger(c.bars)||c.start<0||c.bars<1||c.start>=bars)continue;
   const start=c.start*16,length=Math.min(c.bars,bars-c.start)*16;
   if(track.type==='synth'){
    for(const n of c.notes||[]){if(!Number.isInteger(n.pitch)||n.pitch<0||n.pitch>127||!Number.isInteger(n.step)||n.step<0||n.step>=length||!Number.isInteger(n.length)||n.length<1)continue;
     notes.push({pitch:n.pitch,start:(start+n.step)*STEP,end:(start+Math.min(length,n.step+n.length))*STEP,velocity:velocity(n.velocity)});
    }
   }else if(track.type==='drum'){
    for(let i=0;i<length;i++)for(const [kind,pitch] of Object.entries(DRUM)){const v=c.hits?.[kind]?.[i%16];if(Number.isFinite(v)&&v>0)notes.push({pitch,start:(start+i)*STEP,end:(start+i)*STEP+STEP/2,velocity:velocity(v)});}
   }
  }
  return notes;
 }
 // Equal-pitch collisions: merge simultaneous attacks, shorten overlaps before retrigger.
 function resolve(notes){
  const groups=new Map();
  for(const n of notes){if(!groups.has(n.pitch))groups.set(n.pitch,[]);groups.get(n.pitch).push({...n});}
  const out=[];
  for(const group of groups.values()){
   group.sort((a,b)=>a.start-b.start||b.end-a.end);
   const merged=[];for(const n of group){const last=merged.at(-1);if(last&&last.start===n.start){last.end=Math.max(last.end,n.end);last.velocity=Math.max(last.velocity,n.velocity);}else{if(last&&last.end>n.start)last.end=n.start;merged.push(n);}}
   out.push(...merged);
  }
  return out;
 }
 function trackChunk(events,end){
  events.sort((a,b)=>a.tick-b.tick||a.order-b.order);
  let prev=0;const data=[];
  for(const e of events){data.push(...vlq(e.tick-prev),...e.bytes);prev=e.tick;}
  data.push(...vlq(Math.max(0,end-prev)),255,47,0);
  return new Uint8Array([...ascii('MTrk'),...be(data.length,4),...data]);
 }
 function musicalTrack(name,channel,notes,end){
  const events=[{tick:0,order:-1,bytes:title(name)}];
  for(const n of resolve(notes)){events.push({tick:n.start,order:1,bytes:[144|channel,n.pitch,n.velocity]},{tick:n.end,order:0,bytes:[128|channel,n.pitch,0]});}
  return trackChunk(events,end);
 }
 function encode(project){
  if(!Number.isInteger(project.bars)||project.bars<1||project.bars>256||!Number.isFinite(project.bpm)||project.bpm<50||project.bpm>240)throw Error('Projet MIDI invalide');
  const tracks=project.tracks||[],end=project.bars*16*STEP;
  const synth=tracks.filter(t=>t.type==='synth').map(t=>({name:t.name,notes:noteList(t,project.bars)})).filter(t=>t.notes.length);
  const drum=tracks.filter(t=>t.type==='drum').flatMap(t=>noteList(t,project.bars));
  if(!synth.length&&!drum.length)throw Error('Aucune note MIDI à exporter');
  if(synth.length>15)throw Error('Export MIDI : maximum 15 pistes de synthé non vides (canal 10 réservé aux drums).');
  const tempo=Math.round(60000000/project.bpm);
  const chunks=[trackChunk([{tick:0,order:0,bytes:title(project.name||'Boomify')},{tick:0,order:1,bytes:meta(81,be(tempo,3))},{tick:0,order:2,bytes:meta(88,[4,2,24,8])}],end)];
  const channels=Array.from({length:16},(_,i)=>i).filter(i=>i!==9);
  synth.forEach((t,i)=>chunks.push(musicalTrack(t.name,channels[i],t.notes,end)));
  if(drum.length)chunks.push(musicalTrack('Drums / GM',9,drum,end));
  const header=new Uint8Array([...ascii('MThd'),...be(6,4),0,1,...be(chunks.length,2),...be(PPQN,2)]);
  const result=new Uint8Array(header.length+chunks.reduce((n,c)=>n+c.length,0));result.set(header);let offset=header.length;for(const c of chunks){result.set(c,offset);offset+=c.length;}
  return result;
 }
 const api=Object.freeze({encode,vlq,noteList,resolve});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyMidiExport=api;
})(typeof window!=='undefined'?window:globalThis);
