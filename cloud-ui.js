/* Explicit manual cloud operations. Session stays in memory; no credentials on disk. */
(()=>{
 const $=id=>document.getElementById(id),dialog=$('cloudDialog'),client=window.BoomifyCloud.create({url:'https://gevlwysdmladsvkdcxin.supabase.co',key:'sb_publishable_Wp6k9jXriHVEMKaE34LMVw_U49ng7O9'}),local=window.BoomifyCloudLocal;
 let busy=false,linked=null,shareTarget=null;
 const status=s=>$('cloudStatus').textContent=s;
 const element=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 function button(label,fn,cls='btn small'){const b=element('button',label,cls);b.type='button';b.addEventListener('click',()=>run(fn));return b;}
 function authView(){const u=client.user();$('cloudLogin').hidden=!!u;$('cloudLibrary').hidden=!u;$('cloudAccount').textContent=u?.email||'';if(!u){linked=null;shareTarget=null;$('cloudList').replaceChildren();$('cloudMembers').replaceChildren();$('cloudSharePanel').hidden=true;}}
 async function run(fn){if(busy)return;busy=true;dialog.setAttribute('aria-busy','true');status('Opération en cours…');try{await fn();if($('cloudStatus').textContent==='Opération en cours…')status('');}catch(e){status(e.message||'Erreur cloud');}finally{busy=false;dialog.removeAttribute('aria-busy');authView();}}
 function snapshot(){const p=local.snapshot();if(p.tracks.some(t=>t.type==='audio'&&t.sampleName&&!t.sampleDataUrl))throw Error('Un sample manque : réimporte-le avant de sauvegarder dans le cloud.');window.BoomifyCloud.validate(p);return p;}
 async function list(){
  const rows=await client.list(),container=$('cloudList');container.replaceChildren();
  if(!rows.length)container.append(element('p','Aucun projet cloud.','help'));
  for(const p of rows){
   if(p.name.startsWith(window.BoomifyPatterns.PREFIX)){const row=element('div',null,'cloud-row'),actions=element('div',null,'cloud-row-actions');row.append(element('strong',p.name),element('small','Pattern · à insérer depuis Projet → Mes patterns'));if(p.role==='owner')actions.append(button('Supprimer',async()=>{if(!confirm('Supprimer ce pattern cloud ?'))return;await client.remove(p.id,p.revision);await list();}));row.append(actions);container.append(row);continue;}
   const row=element('div',null,'cloud-row'),actions=element('div',null,'cloud-row-actions');
   row.append(element('strong',p.name),element('small',({owner:'Propriétaire',editor:'Modification',reader:'Lecture'}[p.role]||p.role)+' · V'+p.revision+' · '+new Date(p.updated_at).toLocaleString('fr-FR')));
   actions.append(button('Ouvrir',async()=>{if(window.BoomifyCollaboration?.active())throw Error('Quitte la session avant d’ouvrir un autre projet.');if(!confirm('Ouvrir « '+p.name+' » ? Le projet local courant sera remplacé. Annule pour exporter une sauvegarde JSON si nécessaire.'))return;const r=await client.open(p.id);window.BoomifyCloud.validate(r.document);if(!await local.open(r.document))throw Error('Ouverture du projet impossible');linked={id:r.id,revision:r.revision};dialog.close();status('Projet ouvert.');}));
   actions.append(button('JSON ↓',async()=>{const r=await client.open(p.id);window.BoomifyCloud.validate(r.document);local.download(r.document);status('JSON téléchargé.');}));
   if(p.role==='owner'||p.role==='editor')actions.append(button('Collaborer',async()=>{if(window.BoomifyCollaboration?.active())throw Error('Quitte la session actuelle avant d’en rejoindre une autre.');if(!confirm('Rejoindre « '+p.name+' » ? Exporte une copie du projet local avant de le remplacer.'))return;local.download(local.snapshot());await window.BoomifyCollaboration.join(p.id);dialog.close();local.showCollaboration();}));
   if(p.role==='owner'||p.role==='editor')actions.append(button('Écraser',async()=>{if(window.BoomifyCollaboration?.active())throw Error('Quitte la session avant une sauvegarde manuelle distante.');const rev=linked?.id===p.id?linked.revision:p.revision;if(!confirm('Remplacer « '+p.name+' » (version '+rev+') par le projet actuellement ouvert ?'))return;const r=await client.save(snapshot(),p.id,rev);linked={id:r.id,revision:r.revision};await list();status('Sauvegarde cloud V'+r.revision+' réussie.');}));
   if(p.role==='owner'){
    actions.append(button('Renommer',async()=>{const name=prompt('Nom dans la bibliothèque cloud',p.name)?.trim();if(!name)return;await client.rename(p.id,p.revision,name);if(linked?.id===p.id&&linked.revision===p.revision)linked.revision++;await list();status('Projet renommé.');}));
    actions.append(button('Partager',async()=>{shareTarget=p.id;$('cloudSharePanel').hidden=false;await members();}));
    actions.append(button('Supprimer',async()=>{if(window.BoomifyCollaboration?.active())throw Error('Quitte la session avant de supprimer un projet.');if(!confirm('Supprimer définitivement « '+p.name+' » du cloud ?'))return;await client.remove(p.id,p.revision);if(linked?.id===p.id)linked=null;if(shareTarget===p.id){shareTarget=null;$('cloudSharePanel').hidden=true;}await list();status('Projet cloud supprimé.');},'btn small danger'));
   }
   row.append(actions);container.append(row);
  }
 }
 async function members(){const rows=await client.members(shareTarget),box=$('cloudMembers');box.replaceChildren();if(!rows.length)box.append(element('p','Aucun accès partagé.','help'));for(const m of rows)box.append(element('p',m.email+' — '+(m.role==='editor'?'Modification':'Lecture')));}
 $('cloudOpenBtn').addEventListener('click',()=>{if(!dialog.open)dialog.showModal();authView();if(client.user())run(list);});
 window.BoomifyCloudSession=Object.freeze({client,show(){if(!dialog.open)dialog.showModal();authView();if(client.user())run(list);}});
 window.addEventListener('boomify-local-ready',()=>$('cloudOpenBtn').disabled=false);
 $('cloudClose').addEventListener('click',()=>{if(!busy)dialog.close();});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 $('cloudLogin').addEventListener('submit',e=>{e.preventDefault();if(busy)return;const email=$('cloudEmail').value.trim(),password=$('cloudPassword').value;$('cloudPassword').value='';run(async()=>{await client.login(email,password);authView();await list();status('Connecté.');});});
 $('cloudLogout').addEventListener('click',()=>run(async()=>{if(window.BoomifyCollaboration?.active())throw Error('Quitte la session avant de te déconnecter.');await client.logout();authView();status('Déconnecté.');}));
 $('cloudRefresh').addEventListener('click',()=>run(list));
 $('cloudNewSave').addEventListener('click',()=>run(async()=>{if(window.BoomifyCollaboration?.active())throw Error('Quitte la session pour créer une copie cloud.');const p=snapshot(),name=prompt('Nom de la sauvegarde cloud',p.name)?.trim();if(!name)return;const r=await client.save(p,null,null,name);linked={id:r.id,revision:r.revision};await list();status('Nouveau projet sauvegardé.');}));
 $('cloudShareForm').addEventListener('submit',e=>{e.preventDefault();run(async()=>{if(!shareTarget)return;await client.share(shareTarget,$('cloudShareEmail').value.trim(),$('cloudRole').value);await members();status('Droits mis à jour.');});});
})();
