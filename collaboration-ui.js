/* Opt-in collaboration; existing cloud auth and local editor remain independent. */
(()=>{
 const $=id=>document.getElementById(id),local=window.BoomifyCloudLocal,cloud=window.BoomifyCloudSession,core=window.BoomifyCollaborationCore;
 const live=$('collabLiveStatus'),panel=$('collabPanelStatus');
 let timer=null,ready=false;
 function report(kind,s,error=''){
  const messages={idle:'Mode solo',connected:'Synchronisé · V'+(s?.revision||''),pending:'Modifications en attente',waiting:'En attente de pause / fin d’édition',offline:'Synchronisation interrompue : '+error,conflict:'Conflit — synchronisation suspendue'};
  const message=messages[kind]||kind;panel.textContent=(s?s.name+' · ':'')+message;live.textContent='Collaboration · '+message;live.hidden=!s;
  $('collabChoose').hidden=!!s&&!!cloud.client.user();$('collabChoose').textContent=s?'Reconnecter le compte':'Choisir un projet partagé';$('collabLeave').hidden=!s;$('collabBackup').hidden=!s;$('collabConflict').hidden=!s?.conflict;
  const people=$('collabPeople');people.replaceChildren();for(const p of s?.people||[]){const e=document.createElement('span');e.textContent=p.email+(p.connections>1?' ('+p.connections+' onglets)':'');people.append(e);}
  $('collabConflictPaths').textContent=s?.conflict?.paths.join(' · ')||'';
 }
 const clientId=globalThis.crypto?.randomUUID?.();if(!clientId){panel.textContent='Collaboration nécessite un navigateur récent en HTTPS.';return;}
 const controller=core.create({client:cloud.client,local,clientId,report});
 async function run(fn){try{await fn();}catch(e){panel.textContent=e.message;}}
 const api={active:controller.active,pending:controller.pending,async join(id){if(!ready)throw Error('Studio en cours de chargement');await controller.join(id);if(timer===null)timer=setInterval(()=>controller.tick(),2500);},async leave(){await controller.leave();if(timer!==null){clearInterval(timer);timer=null;}}};
 window.BoomifyCollaboration=Object.freeze(api);
 $('collabChoose').disabled=true;window.addEventListener('boomify-local-ready',()=>{ready=true;$('collabChoose').disabled=false;});
 $('collabChoose').addEventListener('click',()=>cloud.show());
 live.addEventListener('click',()=>local.showCollaboration());
 $('collabBackup').addEventListener('click',()=>local.download(local.snapshot()));
 $('collabLeave').addEventListener('click',()=>run(async()=>{if(controller.pending()){if(!confirm('Des modifications peuvent ne pas être synchronisées. Télécharger une copie locale et quitter ?'))return;local.download(local.snapshot());}await api.leave();}));
 $('collabRemote').addEventListener('click',()=>run(async()=>{const s=controller.state();if(s?.conflict){const r=await cloud.client.open(s.id);local.download(r.document);}}));
 $('collabTakeRemote').addEventListener('click',()=>run(async()=>{if(!confirm('Télécharger une sauvegarde de tes modifications puis ouvrir la version distante ?'))return;local.download(local.snapshot());await controller.takeRemote();}));
 window.addEventListener('online',()=>controller.tick());
})();
