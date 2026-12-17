/* Reusable single clips plus their complete track sound, separate from project storage. */
(function(root){
'use strict';
const LIMIT=10*1048576,TOTAL=100*1048576,COUNT=200,copy=x=>JSON.parse(JSON.stringify(x));
function check(item,validate){
 if(!item||item.version!==1||typeof item.name!=='string'||!item.name.trim()||item.name.length>100||!Number.isFinite(item.bpm)||item.bpm<50||item.bpm>240)throw Error('Modèle de clip invalide');
 const t=item.track,c=t?.clips?.[0];
 if(!t||!['synth','drum','audio'].includes(t.type)||t.clips.length!==1||!c||c.start!==0||!Number.isInteger(c.bars)||c.bars<1||c.bars>256)throw Error('Un seul clip valide est requis');
 if(t.type==='synth'&&!Array.isArray(c.notes))throw Error('Notes MIDI invalides');
 if(t.type==='drum'&&(!c.hits||typeof c.hits!=='object'))throw Error('Batterie invalide');
 if(t.type==='audio'&&(!t.sampleDataUrl||typeof t.sampleDataUrl!=='string'))throw Error('Audio source manquant');
 if(t.sidechain?.enabled&&t.sidechain.source&&t.sidechain.source!=='any')throw Error('Source sidechain externe non portable');
 if(validate)validate({version:1,name:item.name,bpm:item.bpm,bars:c.bars,tracks:[t]});
 const size=new TextEncoder().encode(JSON.stringify(item)).length;if(size>LIMIT)throw Error('Modèle supérieur à 10 Mio');
 return size;
}
function capture(track,clip,bpm,name,validate){
 if(!track||!clip)throw Error('Sélectionne un clip');
 const {buffer,waveform,sampleId,clips,...raw}=track;
 const t=copy(raw);t.id='template-track';t.mute=false;t.solo=false;
 const c=copy(clip);c.id='template-clip';c.start=0;t.clips=[c];
 const sidechainDisabled=t.sidechain?.enabled&&t.sidechain.source&&t.sidechain.source!=='any';
 if(sidechainDisabled)t.sidechain={...t.sidechain,enabled:false,source:'any'};
 const item={version:1,name:String(name||'').trim().slice(0,100),bpm,track:t};
 check(item,validate);return {item,sidechainDisabled:!!sidechainDisabled};
}
function instantiate(item,start,id,validate){
 check(item,validate);if(!Number.isInteger(start)||start<0||start+item.track.clips[0].bars>256)throw Error('Destination au-delà de 256 mesures');
 const t=copy(item.track);t.id=id();t.clips[0].id=id();t.clips[0].start=start;t.mute=false;t.solo=false;delete t.sampleId;return t;
}
function create(idb){
 let connection;
 function open(){if(connection)return connection;if(!idb)return Promise.reject(Error('Stockage local indisponible'));connection=new Promise((resolve,reject)=>{const r=idb.open('boomify-reusable-clips',1);r.onupgradeneeded=()=>r.result.createObjectStore('clips',{keyPath:'id'});r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();connection=null;};resolve(db);};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Bibliothèque bloquée dans un autre onglet'));}).catch(e=>{connection=null;throw e;});return connection;}
 async function tx(mode,work){const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction('clips',mode),store=t.objectStore('clips');let value,error;const set=v=>value=v,fail=e=>{error=e;t.abort();};t.oncomplete=()=>resolve(value);t.onabort=()=>reject(error||t.error||Error('Transaction annulée'));try{work(store,set,fail);}catch(e){fail(e);}});}
 return {list:()=>tx('readonly',(s,set)=>{const r=s.getAll();r.onsuccess=()=>set(r.result);}),add:(item,id,validate)=>{const size=check(item,validate),record={id,item:copy(item),size,createdAt:Date.now()};return tx('readwrite',(s,set,fail)=>{const r=s.getAll();r.onsuccess=()=>{try{if(r.result.length>=COUNT||r.result.reduce((n,x)=>n+x.size,0)+size>TOTAL)throw Error('Bibliothèque pleine : 200 clips ou 100 Mio');s.add(record);set(record);}catch(e){fail(e);}};});},remove:id=>tx('readwrite',s=>s.delete(id))};
}
const api={LIMIT,COUNT,TOTAL,check,capture,instantiate,create};if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyClipLibrary=api;
})(typeof window==='undefined'?globalThis:window);
