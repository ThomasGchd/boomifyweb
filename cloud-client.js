/* Supabase REST client, no server secret, no third-party JS dependency. */
(function(root){
 const LIMIT=10*1024*1024;
 function validate(p){
  if(!p||p.version!==1||!Array.isArray(p.tracks)||p.tracks.length>70)throw Error('Projet Boomify V1 invalide');
  if(p.tracks.some(t=>!t||!Array.isArray(t.clips)))throw Error('Pistes invalides');
  const raw=JSON.stringify(p);
  if(new TextEncoder().encode(raw).length>LIMIT)throw Error('JSON trop volumineux (10 Mio maximum). Conserve le fichier local.');
  // Reject remote sample sources: the cloud never needs to retrieve external audio.
  function visit(o,depth=0){
   if(!o||typeof o!=='object')return;
   if(depth>40)throw Error('Structure JSON trop profonde');
   for(const [k,v] of Object.entries(o)){
    if(['__proto__','constructor','prototype'].includes(k))throw Error('Clé de projet non autorisée');
    if(['sampleDataUrl','dataUrl'].includes(k)&&v!=null&&v!==''){
     if(typeof v!=='string'||(!/^data:audio\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]+$/i.test(v)&&!/^data:application\/octet-stream;base64,[A-Za-z0-9+/=\r\n]+$/i.test(v)))throw Error('Sample non intégré ou format de données non reconnu');
    }else if(typeof v==='string'&&!['name','sampleName'].includes(k)&&/[<>"'&`]/.test(v))throw Error('Valeur de projet non autorisée');
    if(v&&typeof v==='object')visit(v,depth+1);
   }
  }
  for(const t of p.tracks){
   if(!['synth','audio','drum'].includes(t.type))throw Error('Type de piste invalide');
   for(const item of [t,...t.clips])if(!item||typeof item!=='object'||(item.id!==undefined&&(typeof item.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(item.id))))throw Error('Identifiant de piste ou clip invalide');
  }
  visit(p);return raw;
 }
 function create({url,key,fetcher=fetch,now=()=>Date.now()}){
  let session=null,refreshing=null;
  async function request(path,body,token){
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
   try{
    const response=await fetcher(url+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),cache:'no-store',signal:controller.signal});
    const raw=await response.text();let data=null;try{data=raw?JSON.parse(raw):null;}catch(_){}
    if(!response.ok){const e=Error(data?.message||data?.msg||data?.error_description||('Erreur cloud HTTP '+response.status));e.status=response.status;throw e;}
    return data;
   }finally{clearTimeout(timeout);}
  }
  function accept(data){if(!data?.access_token||!data?.refresh_token)throw Error('Session invalide');session={...data,expires:now()+Number(data.expires_in||3600)*1000};return session.user;}
  async function login(email,password){session=null;return accept(await request('/auth/v1/token?grant_type=password',{email,password}));}
  async function token(){
   if(!session)throw Error('Connexion requise');
   if(now()<session.expires-30000)return session.access_token;
   if(!refreshing){const old=session;refreshing=request('/auth/v1/token?grant_type=refresh_token',{refresh_token:old.refresh_token}).then(data=>{if(session!==old)throw Error('Session fermée');accept(data);return session.access_token;}).catch(e=>{if(session===old&&[400,401,403].includes(e.status))session=null;throw e;}).finally(()=>refreshing=null);}
   return refreshing;
  }
  async function rpc(name,args={}){return request('/rest/v1/rpc/boomify_'+name,args,await token());}
  return {login,user:()=>session?.user||null,logout:async()=>{const old=session;session=null;if(old)try{await request('/auth/v1/logout',{},old.access_token);}catch(_){}},list:()=>rpc('list'),open:id=>rpc('open',{p_id:id}),save:(p,id=null,revision=null,name=p.name)=>{validate(p);return rpc('save',{p_id:id,p_revision:revision,p_name:name,p_document:p});},rename:(id,revision,name)=>rpc('rename',{p_id:id,p_revision:revision,p_name:name}),remove:(id,revision)=>rpc('delete',{p_id:id,p_revision:revision}),share:(id,email,role)=>rpc('share',{p_id:id,p_email:email,p_role:role}),members:id=>rpc('members',{p_id:id}),collabTick:(id,clientId)=>rpc('collab_tick',{p_id:id,p_client:clientId}),collabLeave:(id,clientId)=>rpc('collab_leave',{p_id:id,p_client:clientId})};
 }
 const api={create,validate,LIMIT};if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyCloud=api;
})(typeof window==='undefined'?globalThis:window);
