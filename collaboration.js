/* Three-way merge for Boomify v1 documents. No changes to the on-disk schema. */
(function(root){
 'use strict';
 const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 function canonical(x){
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
  if(object(x))return '{'+Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
  return JSON.stringify(x);
 }
 const equal=(a,b)=>a===b||canonical(a)===canonical(b);
 function normalize(p){
  const n=clone(p);
  for(const t of n.tracks){delete t.sampleId;delete t.buffer;delete t.waveform;}
  return n;
 }
 function validate(p){
  if(!p||p.version!==1||!Array.isArray(p.tracks)||p.tracks.length>70||!Number.isInteger(p.bars)||p.bars<1||p.bars>256)throw Error('Document V1 incompatible avec la collaboration');
  const tracks=new Set(),clips=new Set();
  for(const t of p.tracks){
   if(!t||typeof t.id!=='string'||!t.id||tracks.has(t.id)||!Array.isArray(t.clips))throw Error('Identifiants de pistes invalides');
   tracks.add(t.id);
   if(t.type==='audio'&&t.sampleName&&!t.sampleDataUrl)throw Error('Sample manquant : réimporte le fichier audio');
   for(const c of t.clips){
    if(!c||typeof c.id!=='string'||!c.id||clips.has(c.id))throw Error('Identifiant de clip dupliqué ou absent');
    clips.add(c.id);
    if(!Number.isInteger(c.start)||!Number.isInteger(c.bars)||c.start<0||c.bars<1||c.start+c.bars>p.bars)throw Error('Clip hors arrangement');
   }
  }
  return p;
 }
 function merge(base,local,remote){
  const conflicts=[];
  const fail=(path,l)=>{conflicts.push(path);return clone(l);};
  function value(b,l,r,path,key){
   if(equal(l,r))return clone(l);
   if(equal(b,l))return clone(r);
   if(equal(b,r))return clone(l);
   if(l===undefined||r===undefined||b===undefined)return fail(path,l);
   if((key==='tracks'||key==='clips')&&[b,l,r].every(Array.isArray))return list(b,l,r,path,key);
   if(object(b)&&object(l)&&object(r)){
    const out=Object.create(null);
    for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(r)])){
     if(['__proto__','prototype','constructor'].includes(k)){fail(path+'.'+k,l[k]);continue;}
     const v=value(b[k],l[k],r[k],path+'.'+k,k);
     if(v!==undefined)out[k]=v;
    }
    return out;
   }
   // Notes, hits arrays, sample data and other non-keyed arrays are atomic.
   return fail(path,l);
  }
  function list(b,l,r,path,key){
   const maps=[b,l,r].map(xs=>new Map(xs.map(x=>[x.id,x]))),all=new Set([...maps[0].keys(),...maps[1].keys(),...maps[2].keys()]),out=new Map();
   for(const id of all){
    const v=value(maps[0].get(id),maps[1].get(id),maps[2].get(id),path+'['+id+']','item');
    if(v!==undefined)out.set(id,v);
   }
   const common=b.map(x=>x.id).filter(id=>maps[1].has(id)&&maps[2].has(id)&&out.has(id));
   const order=xs=>xs.map(x=>x.id).filter(id=>common.includes(id));
   const bo=order(b),lo=order(l),ro=order(r);
   if(!equal(bo,lo)&&!equal(bo,ro)&&!equal(lo,ro))fail(path+' (ordre)',l);
   const preferred=equal(bo,lo)?r:l;
   return [...new Set([...preferred.map(x=>x.id),...r.map(x=>x.id),...l.map(x=>x.id)])].filter(id=>out.has(id)).map(id=>out.get(id));
  }
  const doc=value(base,local,remote,'Projet','root');
  try{validate(doc);}catch(e){conflicts.push(e.message);}
  // New overlaps from two independent moves/additions must not silently stack.
  const overlaps=p=>{const out=new Set();for(const t of p.tracks)for(let i=0;i<t.clips.length;i++)for(let j=i+1;j<t.clips.length;j++){const a=t.clips[i],b=t.clips[j];if(a.start<b.start+b.bars&&b.start<a.start+a.bars)out.add(t.id+':'+[a.id,b.id].sort().join(':'));}return out;};
  if(doc?.tracks){const allowed=new Set([...overlaps(local),...overlaps(remote)]);for(const pair of overlaps(doc))if(!allowed.has(pair))conflicts.push('Chevauchement '+pair);}
  return {ok:conflicts.length===0,document:clone(doc),conflicts:[...new Set(conflicts)]};
 }
 // Transport-independent synchronization loop, one in-flight request at a time.
 function create({client,local,report=()=>{},clientId}){
  let session=null,busy=false;
  const snapshot=()=>normalize(local.snapshot());
  function active(){return !!session;}
  function pending(){try{return !!session&&(!equal(snapshot(),session.base)||!!session.conflict||busy);}catch(_){return !!session;}}
  async function join(id){
   if(session||busy)throw Error('Quitte la session actuelle avant de rejoindre');
   busy=true;
   try{
    const account=client.user?.()?.id||null,meta=await client.collabTick(id,clientId),r=await client.open(id);
    const doc=validate(normalize(r.document));
    const before=snapshot();
    if(!await local.apply(doc,before,true))throw Error('Projet local modifié pendant la connexion ; réessaie');
    session={id,account,name:r.name,revision:r.revision,base:doc,conflict:null,people:meta.people||[]};
    report('connected',session);
   }catch(e){try{await client.collabLeave(id,clientId);}catch(_){}throw e;}finally{busy=false;}
  }
  async function tick(){
   if(!session||busy)return;
   const s=session;busy=true;
   try{
    if(s.account&&client.user?.()?.id!==s.account)throw Error('Reconnecte le compte qui a rejoint la session.');
    const meta=await client.collabTick(s.id,clientId);s.people=meta.people||[];
    if(s.conflict){report('conflict',s);return;}
    if(meta.revision!==s.revision){
     const r=await client.open(s.id),remote=validate(normalize(r.document)),current=snapshot();
     const m=merge(s.base,current,remote);
     if(!m.ok){s.conflict={paths:m.conflicts,remote,revision:r.revision};report('conflict',s);return;}
     if(!equal(current,m.document)){
      if(!local.canApply()||!await local.apply(m.document,current,false)){report('waiting',s);return;}
     }
     s.base=remote;s.revision=r.revision;s.name=r.name;
    }
    if(!local.canApply()){report('waiting',s);return;}
    const current=snapshot();
    if(!equal(current,s.base)){
     validate(current);
     const saved=await client.save(current,s.id,s.revision);
     s.base=current;s.revision=saved.revision;s.name=saved.name;
    }
    report(equal(snapshot(),s.base)?'connected':'pending',s);
   }catch(e){report('offline',s,e.message);}finally{busy=false;}
  }
  async function takeRemote(){
   if(!session||busy||!session.conflict)throw Error('Aucun conflit à résoudre');
   const s=session;busy=true;
   try{
    if(s.account&&client.user?.()?.id!==s.account)throw Error('Reconnecte le compte qui a rejoint la session.');
    const r=await client.open(s.id),doc=validate(normalize(r.document)),current=snapshot();
    if(!await local.apply(doc,current,true))throw Error('Projet modifié entre-temps');
    s.base=doc;s.revision=r.revision;s.conflict=null;s.name=r.name;report('connected',s);
   }finally{busy=false;}
  }
  async function leave(){
   if(busy)throw Error('Synchronisation en cours, réessaie');
   const s=session;session=null;busy=true;try{if(s)try{await client.collabLeave(s.id,clientId);}catch(_){}report('idle',null);}finally{busy=false;}
  }
  return {active,pending,join,tick,takeRemote,leave,state:()=>session,busy:()=>busy};
 }
 const api={normalize,validate,merge,equal,create};if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyCollaborationCore=api;
})(typeof window==='undefined'?globalThis:window);
