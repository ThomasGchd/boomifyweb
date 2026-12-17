/* Portable editable patterns, using the existing V1 project schema. */
(function(root){
 'use strict';
 const clone=x=>JSON.parse(JSON.stringify(x)),LIMIT=10*1048576,PREFIX='[Pattern] ';
 function validate(p,guard){
  if(!p||p.pattern!==1||p.version!==1||typeof p.name!=='string'||!p.name.trim()||p.name.length>100||!Number.isFinite(p.bpm)||p.bpm<50||p.bpm>240||!Number.isInteger(p.bars)||p.bars<1||p.bars>256||!Array.isArray(p.tracks)||!p.tracks.length||p.tracks.length>70)throw Error('Pattern Boomify invalide');
  if(new TextEncoder().encode(JSON.stringify(p)).length>LIMIT)throw Error('Pattern supérieur à 10 Mio');
  if(guard)guard(p);
  const ids=new Set();
  for(const t of p.tracks){
   if(!t||!['audio','drum','synth'].includes(t.type)||typeof t.id!=='string'||!t.id||ids.has(t.id)||!Array.isArray(t.clips)||!t.clips.length)throw Error('Piste de pattern invalide');
   ids.add(t.id);if(t.type==='audio'&&t.sampleName&&!t.sampleDataUrl)throw Error('Sample audio manquant');
   const sorted=[...t.clips].sort((a,b)=>a.start-b.start);let end=0;
   for(const c of sorted){if(!c||typeof c.id!=='string'||!c.id||ids.has(c.id)||!Number.isInteger(c.start)||!Number.isInteger(c.bars)||c.start<end||c.bars<1||c.start+c.bars>p.bars)throw Error('Clip invalide ou chevauchement');ids.add(c.id);end=c.start+c.bars;}
  }
  return p;
 }
 function capture(p,ids,name,guard){
  const wanted=new Set(ids),tracks=p.tracks.filter(t=>t.clips.some(c=>wanted.has(c.id))).map(t=>{const n=clone(t);delete n.buffer;delete n.waveform;delete n.sampleId;n.clips=n.clips.filter(c=>wanted.has(c.id));n.solo=false;return n;});
  if(!tracks.length)throw Error('Sélectionne au moins une case');
  const clips=tracks.flatMap(t=>t.clips),first=Math.min(...clips.map(c=>c.start)),last=Math.max(...clips.map(c=>c.start+c.bars));
  for(const c of clips)c.start-=first;
  return validate({version:1,pattern:1,name:String(name).trim().slice(0,100),bpm:p.bpm,bars:last-first,master:p.master,tracks},guard);
 }
 function plan(p,start,trackCount,newId,guard){
  validate(p,guard);if(!Number.isInteger(start)||start<0||start+p.bars>256||trackCount+p.tracks.length>70)throw Error('Limite de 256 mesures ou 70 pistes dépassée');
  const tracks=clone(p.tracks),map=new Map(tracks.map(t=>[t.id,newId()])),warnings=[];
  for(const t of tracks){
   const old=t.id;t.id=map.get(old);delete t.sampleId;t.solo=false;
   for(const c of t.clips){c.id=newId();c.start+=start;}
   const source=t.sidechain?.source;
   if(source&&source!=='any'){if(map.has(source))t.sidechain={...t.sidechain,source:map.get(source)};else{t.sidechain={...t.sidechain,enabled:false,source:'any'};warnings.push(t.name+' : sidechain externe désactivé');}}
  }
  return {tracks,end:start+p.bars,warnings};
 }
 function create(idb){
  let connection;
  const open=()=>connection||(connection=new Promise((resolve,reject)=>{if(!idb){reject(Error('Stockage local indisponible'));return;}const r=idb.open('boomify-personal-patterns',1);r.onupgradeneeded=()=>r.result.createObjectStore('patterns',{keyPath:'id'});r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();connection=null;};resolve(db);};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Stockage bloqué'));}).catch(e=>{connection=null;throw e;}));
  async function run(mode,fn){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('patterns',mode),store=tx.objectStore('patterns');let value;tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error||Error('Transaction annulée'));try{const r=fn(store);r.onsuccess=()=>value=r.result;}catch(e){reject(e);tx.abort();}});}
  return {list:()=>run('readonly',s=>s.getAll()),put:(id,document)=>run('readwrite',s=>s.put({id,document,updated:Date.now()})),remove:id=>run('readwrite',s=>s.delete(id))};
 }
 const api={validate,capture,plan,create,LIMIT,PREFIX};if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyPatterns=api;
})(typeof window==='undefined'?globalThis:window);
