/* Separate IndexedDB catalog; project snapshots never reference its IDs. */
(function(root){
'use strict';
const categories=['Kick','Basse','Clap / Snare','Hi-hat','Percussion','Lead','Voix','FX','Boucle','Autre'],MAX_FILE=20*1048576,MAX_TOTAL=200*1048576,MAX_COUNT=500;
const clean=(s,n)=>String(s??'').trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,n);
function metadata(raw){const name=clean(raw.name,100);if(!name)throw Error('Nom obligatoire');return {name,category:categories.includes(raw.category)?raw.category:'Autre',tags:[...new Set(clean(raw.tags,200).split(',').map(t=>clean(t,30)).filter(Boolean))].slice(0,10).join(', ')};}
function entry(blob,raw){if(!(blob instanceof Blob)||!blob.size||blob.size>MAX_FILE)throw Error('20 Mio maximum par son');if(!Number.isFinite(raw.duration)||raw.duration<=0||raw.duration>60)throw Error('60 secondes maximum');if(!/^[a-zA-Z0-9_-]{1,100}$/.test(raw.id||''))throw Error('ID invalide');return {id:raw.id,...metadata(raw),filename:clean(raw.filename||'sample.wav',140),size:blob.size,duration:raw.duration,sampleRate:raw.sampleRate,createdAt:Date.now()};}
function capacity(rows,size){if(rows.length>=MAX_COUNT||rows.reduce((n,r)=>n+r.size,0)+size>MAX_TOTAL)throw Error('Bibliothèque pleine : 500 sons ou 200 Mio maximum.');}
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function filter(rows,q='',cat=''){const terms=norm(q).trim().split(/\s+/).filter(Boolean);return rows.filter(r=>(!cat||r.category===cat)&&terms.every(t=>norm([r.name,r.filename,r.category,r.tags].join(' ')).includes(t))).sort((a,b)=>b.createdAt-a.createdAt||a.name.localeCompare(b.name));}
function create(idb){
 let connection;
 function open(){if(connection)return connection;if(!idb)return Promise.reject(Error('IndexedDB indisponible'));connection=new Promise((resolve,reject)=>{const r=idb.open('boomify-personal-samples',1);r.onupgradeneeded=()=>{r.result.createObjectStore('catalog',{keyPath:'id'});r.result.createObjectStore('audio');};r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();connection=null;};resolve(db);};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Bibliothèque bloquée dans un autre onglet'));}).catch(e=>{connection=null;throw e;});return connection;}
 async function tx(stores,mode,work){const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction(stores,mode);let value,error;const set=v=>value=v,fail=e=>{error=e;t.abort();};t.oncomplete=()=>resolve(value);t.onabort=()=>reject(error||t.error||Error('Transaction annulée'));try{work(t,set,fail);}catch(e){fail(e);}});}
 return {
 list:()=>tx(['catalog'],'readonly',(t,set)=>{const r=t.objectStore('catalog').getAll();r.onsuccess=()=>set(r.result);}),
 add:(blob,raw)=>{const m=entry(blob,raw);return tx(['catalog','audio'],'readwrite',(t,set,fail)=>{const c=t.objectStore('catalog'),r=c.getAll();r.onsuccess=()=>{try{capacity(r.result,m.size);c.add(m);t.objectStore('audio').add(blob,m.id);set(m);}catch(e){fail(e);}};});},
 read:id=>tx(['catalog','audio'],'readonly',(t,set,fail)=>{const a=t.objectStore('catalog').get(id),b=t.objectStore('audio').get(id);b.onsuccess=()=>{if(!a.result||!(b.result instanceof Blob)){fail(Error('Son introuvable'));return;}set({meta:a.result,blob:b.result});};}),
 update:(id,raw)=>{const patch=metadata(raw);return tx(['catalog'],'readwrite',(t,set,fail)=>{const c=t.objectStore('catalog'),r=c.get(id);r.onsuccess=()=>{if(!r.result){fail(Error('Son introuvable'));return;}const m={...r.result,...patch};c.put(m);set(m);};});},
 remove:id=>tx(['catalog','audio'],'readwrite',t=>{t.objectStore('catalog').delete(id);t.objectStore('audio').delete(id);})
 };
}
const api={categories,MAX_FILE,MAX_TOTAL,MAX_COUNT,metadata,entry,capacity,filter,create};if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifySampleLibrary=api;
})(typeof window==='undefined'?globalThis:window);
