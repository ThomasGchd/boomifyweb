(()=>{'use strict';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MIDI={C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11};
const NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const INSTRUMENT_CHOICES=[['bass','Bass / Rave'],['bassdesigner','Bass Designer'],['acid','Acid 303'],['lead','Lead / Supersaw'],['pluck','Pluck'],['pad','Pad / Atmosphère'],["sub","Sub sine"],["reese","Reese Bass"],["tribe","Tribe Bass"],["hoover","Hoover Rave"],["stab","Rave Stab"],["organ","Organ / House"],["bell","FM Bell"],["metal","FM Metallic"],["fmBass","FM Bass"],["piano","Electric Keys"],["strings","Dark Strings"],["choir","Synthetic Choir"],["arp","Trance Pluck"],["industrial","Industrial Drone"],["chip","Chiptune"],["brass","Synth Brass"],["jumpBass","Jumpstyle Bass"],["hardcoreBass","Hardcore Bass"],["frenchBass","Frenchcore Bass"],["uptempoBass","Uptempo Piep Bass"],["mentalBass","Mental Tribe Bass"],["schranzBass","Schranz Rumble"],["reverseBass","Reverse Bass"],["industrialBass","Industrial FM Bass"],["hardLead","Hardstyle Lead"],["hardcoreLead","Hardcore Scream"],["industrialLead","Industrial FM Lead"],["tranceLead","Trance Wide Lead"],["acidNeedle","Acid Needle"],["acidPulse","Acid Pulse"],["psyBass","Psy Rolling Bass"],["neuroBass","Neuro FM Bass"],["technoStab","Techno Stab"],["rawLead","Rawstyle Buzz"],["metallicPluck","Metallic FM Pluck"],["darkPad","Dark Cinematic Pad"],["fxRise","FX / Noise Riser"],["fxDown","FX / Downlifter"],["fxImpact","FX / Impact"],["fxReverse","FX / Reverse Cymbal"],["fxLaser","FX / Laser"],["fxSiren","FX / Rave Siren"],["fxMetal","FX / Metallic Hit"],["fxSpin","FX / Spin-down"]];
const instrumentOptions=current=>INSTRUMENT_CHOICES.map(([value,label])=>`<option value="${value}" ${current===value?'selected':''}>${label}</option>`).join('');
const DRUMS=['kick','clap','hat','open','ride','metal','snare','tom'];const DRUM_LABEL={kick:'Kick',clap:'Clap / Snare',hat:'Hi-hat',open:'Open hat',ride:'Ride',metal:'Metal',snare:'Snare',tom:'Tom'};
let pianoViewKey=null,pianoSweepBar=0;let editorVisible=true;
let clipSelection=new Set(),clipClipboard=null,pasteMode=false;let serial=0;const uid=()=>window.BoomifyCollaboration?.active()&&globalThis.crypto?.randomUUID?'id'+crypto.randomUUID():`id${Date.now().toString(36)}${(++serial).toString(36)}`;
let project={name:'Mon premier track',bpm:150,bars:8,master:.78,tracks:[]},selection={trackId:null,clipId:null},noteLength=2;
let live=null,loadTrackId=null,projectModified=false;let toastTimer=0,saveTimer=0,rafId=0,dragState=null,playing=false,metronome=false,looping=true,playInterval=null,ctx=null,liveNetwork=null,nextNoteTime=0,stepCounter=0,transportStep=0,loopRange=null,loopAnchor=null,playOrigin=0,playStart=0,scopeRead=new Uint8Array(512);
let midiAccess=null,midiMonitor=null,midiMonitorBus=null,midiPort='all',midiArmed=false,midiConnecting=false;const midiVoices=new Map(),midiCaptures=new Map(),midiBoundPorts=new Set();
const TYPE_ICON={drum:'▦',synth:'♫',audio:'◉'};const trackColor=t=>t.type==='drum'?'drums':t.type==='audio'?'audio':(t.inst==='bassdesigner'?'bass':t.inst||'lead');
const stepSec=()=>60/project.bpm/4;const barSec=()=>stepSec()*16;const totalSec=()=>project.bars*barSec();
const trackById=id=>project.tracks.find(t=>t.id===id);const selectedTrack=()=>trackById(selection.trackId);const selectedClip=()=>selectedTrack()?.clips.find(c=>c.id===selection.clipId);
function cloneEntireTrack(source,newId){
 const copyValue=v=>{if(Array.isArray(v))return v.map(copyValue);if(v&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copyValue(x)]));return v;};
 const copy=copyValue(source);copy.id=newId();copy.name=source.name.slice(0,19)+' (copie)';copy.clips=copy.clips.map(c=>({...c,id:newId()}));return copy;
}
function duplicateEntireTrack(){
 const t=selectedTrack();if(!t)return;const copy=cloneEntireTrack(t,uid);if(playing)stop();project.tracks.splice(project.tracks.indexOf(t)+1,0,copy);selection={trackId:copy.id,clipId:copy.clips[0]?.id||null};clipSelection.clear();markChange();renderAll();toast('Piste dupliquée.');
}
function makeTrack(type,name,inst){return {id:uid(),type,name:name||({drum:'Drum Rack',synth:'Synthé',audio:'Audio'}[type]),inst:inst||'lead',kickStyle:type==='drum'?'classic':undefined,vol:type==='drum'?.73:.55,pan:0,cutoff:20000,drive:0,mute:false,solo:false,clips:[],sampleName:'',sampleDataUrl:null,buffer:null,waveform:null};}
const freshHits=()=>Object.fromEntries(DRUMS.map(x=>[x,Array(16).fill(0)]));
function makeClip(t,start,copy=null){let clip={id:uid(),start,bars:1};if(copy?.fxOverrides)clip.fxOverrides={...copy.fxOverrides};if(copy?.volumeAutomation)clip.volumeAutomation=JSON.parse(JSON.stringify(copy.volumeAutomation));if(copy?.filterAutomation)clip.filterAutomation=JSON.parse(JSON.stringify(copy.filterAutomation));if(copy?.djAutomation)clip.djAutomation={...copy.djAutomation};if(copy?.pitchAutomation)clip.pitchAutomation={...copy.pitchAutomation};if(copy?.saturationAutomation)clip.saturationAutomation={...copy.saturationAutomation};if(copy?.audioEnvelope)clip.audioEnvelope={...copy.audioEnvelope};if(t.type==='drum'){clip.hits=copy?.hits?JSON.parse(JSON.stringify(copy.hits)):freshHits();if(copy?.kickPitches)clip.kickPitches=[...copy.kickPitches];}if(t.type==='synth'){clip.notes=copy?.notes?JSON.parse(JSON.stringify(copy.notes)):[];if(copy?.acidSweep)clip.acidSweep={...copy.acidSweep};if(copy?.acidSweeps)clip.acidSweeps=JSON.parse(JSON.stringify(copy.acidSweeps));}if(t.type==='audio')clip.bars=Math.max(1,Math.min(project.bars-start,Math.ceil((t.buffer?.duration||barSec())/barSec())));return clip;}
function addClip(t,start,copy=null){if(start<0||start>=project.bars)return null;let len=t.type==='audio'?Math.max(1,Math.min(project.bars-start,Math.ceil((t.buffer?.duration||barSec())/barSec()))):1;if(t.clips.some(c=>start<c.start+c.bars&&start+len>c.start)){toast('Cette mesure contient déjà un clip.');return null;}const c=makeClip(t,start,copy);t.clips.push(c);markChange();return c;}
function demo(){const drums=makeTrack('drum','DRUM RACK');drums.kickStyle='punch';drums.vol=.68;let bass=makeTrack('synth','DISTORTED BASS','bass');bass.vol=.5;bass.drive=15;bass.cutoff=2200;let lead=makeTrack('synth','RAVE LEAD','lead');lead.vol=.35;lead.cutoff=6500;let pad=makeTrack('synth','ATMOSPHÈRE','pad');pad.vol=.2;let audio=makeTrack('audio','SAMPLE / VOCAL');project.tracks=[drums,bass,lead,pad,audio];
 for(let i=0;i<8;i++){let c=addClip(drums,i);[0,4,8,12].forEach(x=>c.hits.kick[x]=1);[4,12].forEach(x=>c.hits.clap[x]=.8);[2,6,10,14].forEach(x=>c.hits.hat[x]=.7);if(i%2===1)c.hits.open[15]=.65;const b=addClip(bass,i);b.notes=[{pitch:36,step:0,length:3,velocity:.9},{pitch:36,step:4,length:3,velocity:.85},{pitch:39,step:8,length:3,velocity:.85},{pitch:34,step:12,length:3,velocity:.82}];if(i>=4){const l=addClip(lead,i);const keys=[60,63,67,70];l.notes=[{pitch:keys[(i-4)%4],step:0,length:4,velocity:.73},{pitch:keys[(i-3)%4],step:8,length:3,velocity:.7}];}if(i%2===0){const p=addClip(pad,i);p.notes=[{pitch:48+(i%4?3:0),step:0,length:16,velocity:.6},{pitch:55+(i%4?3:0),step:0,length:16,velocity:.45}];}}
 selection.trackId=drums.id;selection.clipId=drums.clips[0].id;projectModified=false;}
function freshDrumTrack(name='DRUM RACK'){const track=makeTrack('drum',name);track.kickStyle='punch';return track;}
function emptyProject(){if(window.BoomifyCollaboration?.active()){toast('Quitte la collaboration avant de créer un projet.');return;}stop();loopRange=null;loopAnchor=null;clipSelection.clear();clipClipboard=null;pasteMode=false;project={name:'Nouveau morceau',bpm:150,bars:8,master:.78,tracks:[freshDrumTrack('DRUM RACK'),makeTrack('synth','SYNTHÉ','lead'),makeTrack('audio','AUDIO')]};selection={trackId:project.tracks[0].id,clipId:null};syncHeader();renderAll();markChange();toast('Projet vide créé.');}
function syncHeader(){ $('#projectName').value=project.name;$('#bpm').value=project.bpm;$('#bars').value=project.bars;$('#masterVol').value=Math.round(project.master*100);}
// Undo/redo history: keep AudioBuffer references, copy mutable clip contents.
const HISTORY_LIMIT=60;
let undoStack=[],redoStack=[],historyPresent=null,lastHistoryKey=null,lastHistoryTime=0;
function historySnapshot(){return {project:{...project,tracks:project.tracks.map(t=>({...t,clips:t.clips.map(c=>JSON.parse(JSON.stringify(c)))}))},selection:{...selection}};}
function historyControls(){const u=$('#undoBtn'),r=$('#redoBtn');if(u)u.disabled=!undoStack.length;if(r)r.disabled=!redoStack.length;}
function showStorageWarning(message){const el=$('#storageWarning');if(!el)return;el.textContent='⚠ '+message;el.hidden=false;}
function clearMissingSampleWarning(){const el=$('#storageWarning');if(el&&!el.hidden&&el.textContent.includes('samples manquent')&&project.tracks.every(t=>t.type!=='audio'||!t.sampleName||t.buffer)){el.hidden=true;el.textContent='';}}
async function writeAutosave(){
 const snapshot=serialize(false);
 try {await window.BoomifyStorage.saveProject(snapshot);}
 catch(e){console.error('Autosave IndexedDB:',e);showStorageWarning('Sauvegarde automatique indisponible. Utilise « ⇩ Projet » pour conserver ton travail et les samples.');}
 // Keep a tiny backward-compatible fallback; it does not include audio files.
 try{localStorage.setItem('boomify-browser-v1',JSON.stringify(snapshot));}catch(e){console.warn('LocalStorage indisponible:',e);}
}
function persistProject(){projectModified=true;clearTimeout(saveTimer);saveTimer=setTimeout(()=>{writeAutosave().catch(e=>{console.error(e);showStorageWarning('La sauvegarde automatique a échoué : exporte ton projet manuellement.');});},650);}

function markChange(coalesceKey=null){
 if(playing&&!coalesceKey&&(project.tracks.some(t=>t.type==='synth'&&t.legato===true||t.clips?.some(hasClipFx))||[...(liveNetwork?.nodes?.values()||[])].some(n=>n.clipFx?.size)))stop();
 if(historyPresent){const now=Date.now(),merge=coalesceKey&&lastHistoryKey===coalesceKey&&now-lastHistoryTime<650;
  if(!merge){undoStack.push(historyPresent);if(undoStack.length>HISTORY_LIMIT)undoStack.shift();}
  historyPresent=historySnapshot();redoStack=[];lastHistoryKey=coalesceKey;lastHistoryTime=now;
  historyControls();}
 persistProject();
}
function applyHistory(snapshot){stop();const preferredSelection={...selection};project={...snapshot.project,tracks:snapshot.project.tracks.map(t=>({...t,clips:t.clips.map(c=>JSON.parse(JSON.stringify(c)))}))};selection=preferredSelection;
 if(!selectedTrack())selection={trackId:project.tracks[0]?.id||null,clipId:null};if(!selectedClip())selection.clipId=null;
 syncHeader();renderAll();persistProject();historyControls();}
function undoEdit(){if(!undoStack.length)return;redoStack.push(historyPresent);const prior=undoStack.pop();historyPresent=prior;lastHistoryKey=null;applyHistory(prior);toast('Modification annulée.');}
function redoEdit(){if(!redoStack.length)return;undoStack.push(historyPresent);const next=redoStack.pop();historyPresent=next;lastHistoryKey=null;applyHistory(next);toast('Modification rétablie.');}

function serialize(withAudio=true){return {version:1,name:project.name,bpm:project.bpm,bars:project.bars,master:project.master,mastering:masterSettings(),tracks:project.tracks.map(({buffer,waveform,...t})=>({...t,sampleDataUrl:withAudio?t.sampleDataUrl:null,clips:t.clips.map(c=>JSON.parse(JSON.stringify(c)))}))};}
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),3500);}
function download(name,data,mime){let blob=data instanceof Blob?data:new Blob([data],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);}
const slug=s=>(s||'boomify').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60)||'boomify';
function selectedKind(){const t=selectedTrack();return t?.type||null;}
function syncTimelineSelection(){
 const timeline=$('#timeline');
 for(const row of timeline.querySelectorAll('.track-row'))row.classList.toggle('selected',row.dataset.track===selection.trackId);
 for(const el of timeline.querySelectorAll('.clip'))el.classList.toggle('selected',clipSelection.size?clipSelection.has(el.dataset.clip):el.dataset.clip===selection.clipId);
}
function renderAll(preserveTimeline=false){if(preserveTimeline===true)syncTimelineSelection();else renderTimeline();renderEditor();renderFx();renderSelectionActions();renderMastering();syncWorkspaceTabs();}
function renderTimeline(){const el=$('#timeline');el.style.setProperty('--bars',project.bars);let out=`<div class="ruler"><div class="ruler-label">PISTES / MESURES</div><div class="ruler-bars" title="Clic : lecture • Shift+clic : début puis fin de boucle • Alt+clic : effacer la boucle" style="cursor:crosshair">${Array.from({length:project.bars},(_,i)=>`<div class="ruler-bar">${String(i+1).padStart(2,'0')}</div>`).join('')}</div></div>`;
for(let t of project.tracks){const isSelected=t.id===selection.trackId;out+=`<div class="track-row ${isSelected?'selected':''}" data-track="${t.id}"><div class="track-head"><div class="track-info"><span class="track-icon">${TYPE_ICON[t.type]}</span><input class="track-title" aria-label="Nom de la piste" data-name="${t.id}" value="${esc(t.name)}" maxlength="26"/><button title="Sélectionner la piste" class="mini" data-selecttrack="${t.id}">↳</button></div><div class="track-sub">${t.type==='synth'?`<select class="track-instrument" data-inst="${t.id}" aria-label="Instrument de la piste ${esc(t.name)}" title="Choisir le synthétiseur de cette piste">${instrumentOptions(t.inst)}</select>`:t.type==='audio'?(t.sampleName?esc(t.sampleName):'Aucun audio importé'):'KICK • CLAP • HAT'}</div><div class="track-controls"><button class="mini ${t.mute?'active m':''}" data-mute="${t.id}" title="Mute">M</button><button class="mini ${t.solo?'active s':''}" data-solo="${t.id}" title="Solo">S</button><span style="font-size:10px;color:#8ea0b3">VOL</span><input class="vol" data-vol="${t.id}" type="range" min="0" max="100" value="${Math.round(t.vol*100)}" title="Volume de la piste"/></div></div><div class="track-lane" data-lane="${t.id}" style="width:calc(var(--barw) * ${project.bars})">${Array.from({length:project.bars},(_,i)=>`<div class="lane-bar" data-bar="${i}"></div>`).join('')}${t.clips.map(c=>renderClip(t,c)).join('')}<div class="playhead"></div></div></div>`;}
el.innerHTML=out;
renderLoopRange();if(playing)updatePlayhead();else renderTransportCursor();
}
function isVocalTrack(t){return t.type==='audio'&&(t.vocalTrack===true||/^VOCAL(?:\s|$)/i.test(t.name)||/^vocal-/i.test(t.sampleName||''));}
function vocalWaveView(t,c){const total=c.audioStretchSteps||t.buffer?.duration/stepSec()||1,start=c.audioTrimStartSteps||0,len=c.audioTrimSteps||total-start;return isVocalTrack(t)?[200*start/total,0,Math.max(.001,200*Math.min(len,total-start)/total),46].join(' '):'0 0 200 46';}
function renderClip(t,c){const cls=trackColor(t);let info=t.type==='drum'?'BEAT':t.type==='audio'?'AUDIO':t.inst.toUpperCase();let preview='';if(t.type==='drum'){const hs=Array.from({length:16},(_,i)=>DRUMS.filter(d=>c.hits?.[d]?.[i]).length);preview=`<div class="clip-preview"><div class="clip-steps">${hs.map(n=>`<i style="height:${Math.max(2,n*8)}px;opacity:${n?.9:.15}"></i>`).join('')}</div></div>`;}else if(t.type==='synth'){let ns=c.notes||[];let ymin=Math.min(...ns.map(n=>n.pitch),48),ymax=Math.max(...ns.map(n=>n.pitch),60);let span=Math.max(12,ymax-ymin+2);preview=`<div class="clip-preview"><svg class="clip-svg" preserveAspectRatio="none" viewBox="0 0 ${midiClipSteps(c)*10} 38">${ns.map(n=>`<rect x="${n.step*10+1}" y="${Math.max(1,36-((n.pitch-ymin)/span)*32)}" width="${Math.max(5,(Math.min(midiClipSteps(c)-n.step,n.length))*10-2)}" height="4" rx="1" fill="currentColor" opacity=".8"/>`).join('')}</svg></div>`;}else{preview=t.waveform?`<svg class="wave" viewBox="${vocalWaveView(t,c)}" preserveAspectRatio="none"><path d="${t.waveform}" stroke="currentColor" fill="none" stroke-width="1.1" opacity=".65"/></svg>`:'<div class="clip-preview" style="font-size:10px;opacity:.7">♪ '+esc(t.sampleName||'Importer un son')+'</div>';}
return `<div class="clip ${cls} ${clipSelection.size?clipSelection.has(c.id)?'selected':'':c.id===selection.clipId?'selected':''}" draggable="true" data-clip="${c.id}" data-track="${t.id}" title="${esc(t.name)} • mesure ${c.start+1} • double-clic pour éditer" style="left:calc(var(--barw) * ${c.start+(t.type==='audio'?(c.audioOffsetSteps||0)/16:0)} + 3px);width:calc(var(--barw) * ${t.type==='audio'&&t.buffer?Math.min(c.bars-(c.audioOffsetSteps||0)/16,(c.audioTrimSteps||c.audioStretchSteps||t.buffer.duration/stepSec())/16):c.bars} - 6px)"><div class="clip-top"><span>${info}${hasClipFx(c)?' · FX':''}</span><span class="clip-sub">${String(c.start+1).padStart(2,'0')}${c.bars>1?' → '+(c.start+c.bars):''}</span></div>${preview}${t.type==='audio'&&t.buffer?'<span data-audio-edge="left" title="Rogner le début sans déplacer le clip" style="position:absolute;left:0;top:0;bottom:0;width:min(8px,25%);cursor:ew-resize;background:#ffffff25;touch-action:none"></span><span data-audio-edge="right" title="Rogner la fin • Maj : stretch" style="position:absolute;right:0;top:0;bottom:0;width:min(8px,25%);cursor:ew-resize;background:#ffffff25;touch-action:none"></span>':''}</div>`;}
function renderSelectionActions(){
 const refs=selectedClipRefs(),count=refs.length;
 $('#mergeMidi').disabled=!mergeMidiClips(refs);const canSplit=count===1&&refs[0].track.type==='synth'&&refs[0].clip.bars>1;$('#splitMidi').disabled=!canSplit;$('#splitMidiAll').disabled=!canSplit;
 $('#duplicateClip').disabled=!count;
 $('#duplicateClip').textContent=count>1?'⧉ Dupliquer '+count+' clips':'⧉ Dupliquer →';
 $('#clearClip').disabled=count!==1||selectedKind()==='audio';
 $('#deleteClip').disabled=!count;
 $('#deleteClip').textContent=count>1?'✕ '+count+' clips':'✕ Clip';
 $('#copyClip').disabled=!count;
 $('#copyClips').disabled=!count;$('#savePatternBtn').disabled=!count;
 for(const id of ['pasteClip','pasteClips']){
  const btn=$('#'+id);
  btn.disabled=!clipClipboard;btn.classList.toggle('paste-active',pasteMode);
  btn.setAttribute('aria-pressed',String(pasteMode));
  btn.textContent=pasteMode?'⤵ Choisir une mesure':'⎘ Coller';
 }
 const status=$('#clipSelectionCount');
 status.textContent=count>1?count+' clips sélectionnés':'';
 status.hidden=count<=1;
 document.body.classList.toggle('paste-mode',pasteMode);
}
function renderEditor(){const t=selectedTrack(),c=selectedClip();const editor=$('#editor');$('#editorSubtitle').textContent=t?(t.name+' • '+(c?'mesure '+(c.start+1):'sélectionne ou crée un clip')):'Sélectionne une piste';if(!t){editor.innerHTML='<div class="no-selection">Ajoute une piste pour commencer.</div>';return;}if(t.type==='audio'){renderAudioEditor(t,c);return;}if(!c){editor.innerHTML=`<div class="no-selection">${esc(t.name)} : clique sur une mesure vide dans l'arrangement pour créer un clip ${t.type==='drum'?'de batterie':'MIDI'}.</div>`;return;}if(t.type==='drum')renderDrumEditor(c);else renderPianoEditor(t,c);}
let activeDrumPad='kick';
function renderDrumPadControls(t){
 const d=activeDrumPad,p=drumPadSettings(t,d);
 const range=(key,label,min,max,unit)=>`<div class="control-group"><label for="drumPad_${key}">${label}</label><input id="drumPad_${key}" data-pad-param="${key}" type="range" min="${min}" max="${max}" value="${p[key]}"><span id="drumPad_${key}Val" class="val">${p[key]}${unit}</span></div>`;
 return `<div style="padding:8px 16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:#202b39"><b style="color:#e5aa71">${DRUM_LABEL[d]}</b><button class="btn small" id="previewDrumPad">▶ Écouter</button>${range('volume','Volume',0,100,'%')}${range('pitch','Pitch',-12,12,' st')}${range('drive','Drive',0,100,'%')}<button class="btn small" id="importDrumPad">↥ Sample</button><button class="btn small accent" id="sampleLabPad">Sample Lab</button><button class="btn small" id="sampleLibraryPad">Mes samples</button>${p.sample?`<span class="help">${esc(p.sample.name)}</span><button class="btn small" id="resetDrumSample">Son natif</button>`:''}</div>`;
}
const KICK_DESIGNER_FIELDS=[['hz','Fondamentale Hz',55,20,180],['decay','Tail ms',350,80,900],['punch','Punch %',65,0,100],['drive','Saturation %',65,0,100],['sweep','Pitch envelope st',12,0,36]];
function kickStepPitch(c,i){const v=c?.kickPitches?.[i];return Number.isFinite(v)?Math.max(-24,Math.min(24,Math.round(v))):0;}
function kickDesignerFor(t){return t.kickStyle==='hardstyle'?t.kickDesigner:t.kickProfileDesigners?.[t.kickStyle];}
function renderRumble(t){
 const s=window.BoomifyRumble.settings(t.rumble),num=(key,label,min,max)=>'<label>'+label+' <input id="rumble_'+key+'" type="number" min="'+min+'" max="'+max+'" value="'+s[key]+'" style="width:65px"></label>';
 return '<details '+(s.enabled?'open':'')+' class="editor-actions" style="flex-wrap:wrap"><summary>Rumble techno — '+(s.enabled?'ON':'OFF')+'</summary><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><label><input id="rumbleEnabled" type="checkbox" '+(s.enabled?'checked':'')+'> Activer</label>'+num('mix','Mix %',0,100)+num('decay','Decay ms',100,1500)+num('delay','Pré-delay ms',0,250)+num('low','Coupe-bas Hz',20,90)+num('high','Coupe-haut Hz',95,350)+num('drive','Drive %',0,100)+'<button class="btn small" id="applyRumble">Appliquer</button><button class="btn small" id="previewRumble">▶ Écouter kick</button></div><p class="help">Signal du kick → réverbération filtrée et saturée. Aucun autre pad ni note supplémentaire.</p></details>';
}
function applyRumble(previewOnly=false){
 const t=selectedTrack();if(t?.type!=='drum')return;
 const prev=window.BoomifyRumble.settings(t.rumble),next={enabled:$('#rumbleEnabled').checked};for(const key of ['mix','decay','delay','low','high','drive']){const el=$('#rumble_'+key);next[key]=el.value===''?prev[key]:Number(el.value);}
 const s=window.BoomifyRumble.settings(next);
 if(previewOnly){previewDrumPad({...t,rumble:s},'kick');return;}
 const resume=playing,pos=currentPlayStep();if(resume)stop();t.rumble=s;markChange();renderDrumEditor(selectedClip());if(resume){transportStep=clampTransportStep(pos);start();}toast(s.enabled?'Rumble activé.':'Rumble désactivé.');
}
function renderKickDesigner(t,c){
 const style=window.BoomifyKicks.normalize(t.kickStyle),settings=window.BoomifyKicks.settings(style,kickDesignerFor(t));
 const controls=settings?KICK_DESIGNER_FIELDS.map(([key,label,def,min,max])=>'<label>'+label+' <input type="number" data-kick-design="'+key+'" min="'+min+'" max="'+max+'" value="'+settings[key]+'" style="width:65px"></label>').join('')+'<button class="btn small" id="resetKickDesign">Réglages d’origine</button> <button class="btn small" id="previewKickDesign">▶ Kick</button>':'<span class="help">Classic et Punch : son fixe • choisir un autre modèle pour éditer le timbre.</span>';
 const notes=Array.from({length:16},(_,i)=>'<label style="display:inline-flex;flex-direction:column;align-items:center">'+(i+1)+'<select data-kick-pitch="'+i+'" aria-label="Note du kick pas '+(i+1)+'">'+Array.from({length:49},(_,j)=>{const v=j-24;return '<option value="'+v+'" '+(v===kickStepPitch(c,i)?'selected':'')+'>'+(v>0?'+':'')+v+' st</option>';}).join('')+'</select></label>').join('');
 return '<div class="editor-actions" style="flex-wrap:wrap"><strong>Kick Designer · '+style+'</strong>'+controls+'</div><div class="editor-actions" style="flex-wrap:wrap"><strong>Notes du kick (demi-tons)</strong>'+notes+'</div>';
}
let drumPatternChoice='hardcore',drumPatternMode='add',drumPatternFill=4;
function renderDrumPatterns(){
 const options=window.BoomifyDrumPatterns.choices.map(({id,label})=>'<option value="'+id+'" '+(id===drumPatternChoice?'selected':'')+'>'+label+'</option>').join('');
 const fills=[0,2,4,8].map(n=>'<option value="'+n+'" '+(n===drumPatternFill?'selected':'')+'>'+(n?'Toutes les '+n+' mesures':'Sans fill')+'</option>').join('');
 return '<div class="editor-actions" style="flex-wrap:wrap"><strong>Patterns de batterie</strong><select id="drumPatternChoice">'+options+'</select><select id="drumPatternMode"><option value="add" '+(drumPatternMode==='add'?'selected':'')+'>Ajouter aux hits</option><option value="replace" '+(drumPatternMode==='replace'?'selected':'')+'>Remplacer les hits</option></select><select id="drumPatternFill">'+fills+'</select><button class="btn small" id="applyDrumPattern">Appliquer aux clips sélectionnés</button><span class="help">Kick, samples et réglages de piste conservés • Annuler possible.</span></div>';
}
function applyDrumPattern(){
 const refs=selectedClipRefs();const changes=window.BoomifyDrumPatterns.plan(refs,drumPatternChoice,drumPatternMode,drumPatternFill);
 if(!changes.length){toast('Sélectionne un clip de batterie.');return;}
 if(playing)stop();
 for(const {clip,hits} of changes)clip.hits=hits;
 markChange();renderAll();toast(changes.length+' clip(s) de batterie mis à jour.');
}
function renderDrumEditor(c){const t=selectedTrack();let out=`<div class="editor-top"><div class="editor-meta">▦ DRUM SEQUENCER <span style="color:#93a6bd">/ 16 pas</span></div><div class="editor-actions"><label class="smalllabel" for="kickStyleSelect">Son du kick</label><select id="kickStyleSelect" aria-label="Son du kick"><option value="classic">Classic (original)</option><option value="punch">Punch (nouveau)</option><option value="hardstyle">Hardstyle Designer</option><option value="jump">Jump Kick</option><option value="hardcore">Hardcore Kick</option><option value="frenchcore">Frenchcore Kick</option><option value="uptempo">Uptempo Kick</option><option value="tribe">Tribe Kick</option><option value="schranz">Schranz Kick</option><option value="industrial">Industrial Kick</option><option value="reverse">Reverse Kick</option></select></div><div class="help">Clic : activer/désactiver • Maj + clic : accent fort</div></div><div class="grid-drums"><div class="drum-head"><div></div>${Array.from({length:16},(_,i)=>`<div class="step-num ${i%4===0?'beat':''}">${i+1}</div>`).join('')}</div>`;
for(const d of DRUMS){out+=`<div class="drum-row"><button class="drum-name" data-drum-pad="${d}" style="cursor:pointer;${activeDrumPad===d?'outline:1px solid #e5aa71':''}" title="Sélectionner le pad">${DRUM_LABEL[d]}${drumPadSettings(t,d).sample?' ♪':''}</button>${Array.from({length:16},(_,i)=>{let v=c.hits?.[d]?.[i]||0;return `<button aria-label="${DRUM_LABEL[d]} pas ${i+1}" class="drum-cell ${i%4===0?'beat':''} ${v?'on':''} ${v>=.95?'accent-hit':''}" data-hit="${d}" data-step="${i}" title="${DRUM_LABEL[d]} / ${i+1}"></button>`}).join('')}</div>`;}out+='</div>'+renderDrumPadControls(t)+workspaceDetail('drum-patterns','Patterns de batterie',renderDrumPatterns())+workspaceDetail('kick-designer','Kick Designer et notes du kick',renderKickDesigner(t,c))+workspaceDetail('rumble','Rumble techno',renderRumble(t))+'<div class="hint">Sélectionne un pad pour régler son volume, pitch et drive. Importe un sample court (max. 2 Mo, 5 s) ou utilise les sons natifs.</div>';$('#editor').innerHTML=out;$('#kickStyleSelect').value=window.BoomifyKicks.normalize(t?.kickStyle);}
const midiName=p=>NAMES[p%12]+(Math.floor(p/12)-1);
const RANDOM_SCALES={minor:[0,2,3,5,7,8,10],major:[0,2,4,5,7,9,11],phrygian:[0,1,3,5,7,8,10],pentatonic:[0,3,5,7,10],chromatic:[0,1,2,3,4,5,6,7,8,9,10,11]};
const RANDOM_MODES=['melody','bass','arp','acid'];
function randomInt(v,fallback,min,max){return Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):fallback;}
function randomOptions(o={}){
 return {root:randomInt(o.root,0,0,11),scale:Object.hasOwn(RANDOM_SCALES,o.scale)?o.scale:'minor',mode:RANDOM_MODES.includes(o.mode)?o.mode:'melody',octave:randomInt(o.octave,2,1,4),span:randomInt(o.span,2,1,2),density:randomInt(o.density,65,10,100),length:[0,1,2,4,8].includes(o.length)?o.length:0,variation:randomInt(o.variation,35,0,100),seed:randomInt(o.seed,1,0,4294967295)};
}
function seededRandom(seed){let state=seed>>>0;return ()=>{state=(state+0x6D2B79F5)>>>0;let x=state;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};}
function randomPitchPool(o){const base=(o.octave+1)*12+o.root,scale=RANDOM_SCALES[o.scale];return Array.from({length:24},(_,i)=>base+i).filter(p=>p<=83&&p<base+o.span*12&&scale.includes((p-base)%12));}
function generateMidiPattern(steps,options){
 const o=randomOptions(options),rng=seededRandom(o.seed),pool=randomPitchPool(o),pick=a=>a[Math.floor(rng()*a.length)],notes=[];
 const root=pool[0],chord=pool.filter(p=>[0,RANDOM_SCALES[o.scale][2],7].includes((p-root)%12));
 const pulse=o.mode==='arp'?2:o.mode==='bass'?2:1, motif=[];
 for(let step=0;step<16;step+=pulse){
  if(step!==0&&rng()>=o.density/100)continue;
  const previous=motif.at(-1)?.pitch??root;
  const nearby=pool.filter(p=>Math.abs(p-previous)<=7);
  const pitch=step===0?root:o.mode==='arp'?chord[motif.length%chord.length]:o.mode==='bass'&&rng()<.65?root:o.mode==='acid'&&rng()<.45?root:pick(nearby.length?nearby:pool);
  motif.push({step,pitch});
 }
 for(let bar=0;bar<Math.ceil(steps/16);bar++){
  const phrase=motif.map(n=>({...n,step:n.step+bar*16,pitch:bar>0&&rng()<o.variation/100?pick(pool.filter(p=>Math.abs(p-n.pitch)<=7)):n.pitch})).filter(n=>n.step<steps);
  for(let i=0;i<phrase.length;i++){
   const n=phrase[i],next=phrase[i+1]?.step??Math.min(steps,(bar+1)*16),gap=next-n.step;
   const length=Math.max(1,Math.min(gap,o.length|| (o.mode==='acid'?gap:o.mode==='bass'?2:o.mode==='arp'?1:pick([1,2,4]))));
   const previous=notes.at(-1);
   notes.push({...n,length,velocity:n.step%4===0?.95:.78,...(o.mode==='acid'?{accent:rng()<.25,slide:!!previous&&previous.step+previous.length===n.step&&previous.pitch!==n.pitch&&rng()<.35}:{})});
  }
 }
 return notes;
}
function varyMidiPattern(notes,options){
 const o=randomOptions(options),rng=seededRandom(o.seed),pool=randomPitchPool(o),out=notes.map(n=>({...n}));
 for(let i=0;i<out.length;i++){
  const n=out[i];if(rng()>=o.variation/100)continue;
  const available=pool.filter(p=>p!==n.pitch&&!out.some((other,j)=>j!==i&&other.pitch===p&&n.step<other.step+other.length&&other.step<n.step+n.length));
  if(!available.length)continue;
  const close=available.filter(p=>Math.abs(p-n.pitch)<=7),choices=close.length?close:available;
  n.pitch=choices[Math.floor(rng()*choices.length)];
 }
 return out;
}
let randomizerOpen=false,randomizerPrefs={};
function randomizerDefaults(t){return {root:0,scale:'minor',mode:t.inst==='acid'?'acid':['bass','bassdesigner'].includes(t.inst)?'bass':t.inst==='pluck'?'arp':'melody',octave:['bass','bassdesigner'].includes(t.inst)?1:t.inst==='acid'?2:3,span:2,density:65,length:0,variation:35,seed:''};}
function renderRandomizer(t){
 const o={...randomizerDefaults(t),...randomizerPrefs[t.inst]};
 const select=(id,label,items,val)=>`<label for="${id}">${label}</label><select id="${id}">${items.map(([v,l])=>`<option value="${v}" ${String(v)===String(val)?'selected':''}>${l}</option>`).join('')}</select>`;
 const number=(id,label,min,max,val)=>`<label for="${id}">${label}</label><input id="${id}" type="number" min="${min}" max="${max}" value="${val}" style="width:72px">`;
 return `<details id="randomizer" ${randomizerOpen?'open':''} style="padding:6px 10px"><summary style="cursor:pointer;color:#cfc1ff">✦ Randomizer MIDI</summary><div class="editor-actions" style="flex-wrap:wrap;gap:8px;margin:6px 0">${select('randMode','Mode',[['melody','Mélodie'],['bass','Basse'],['arp','Arpège'],['acid','Acid / Rave']],o.mode)}${select('randRoot','Tonalité',NAMES.map((n,i)=>[i,n]),o.root)}${select('randScale','Gamme',[['minor','Mineure'],['major','Majeure'],['phrygian','Phrygienne'],['pentatonic','Pentatonique mineure'],['chromatic','Chromatique']],o.scale)}${select('randOctave','Octave',[[1,'1'],[2,'2'],[3,'3'],[4,'4']],o.octave)}${select('randSpan','Plage',[[1,'1 octave'],[2,'2 octaves']],o.span)}${number('randDensity','Densité %',10,100,o.density)}${select('randLength','Longueur',[[0,'Auto'],[1,'1/16'],[2,'1/8'],[4,'1/4'],[8,'1/2']],o.length)}${number('randVariation','Variation %',0,100,o.variation)}${number('randSeed','Seed (facultatif)',0,4294967295,o.seed)}<button class="btn small accent" id="randGenerate">Générer</button><button class="btn small" id="randVary">Variation</button></div><div class="help">Générer remplace les notes après confirmation. Variation conserve le rythme et change certaines hauteurs. Seed vide = nouvelle idée ; même seed = même motif. Annuler restaure les notes précédentes.</div></details>`;
}
function readRandomizer(t){
 const seed=$('#randSeed').value.trim(),o={mode:$('#randMode').value,root:+$('#randRoot').value,scale:$('#randScale').value,octave:+$('#randOctave').value,span:+$('#randSpan').value,density:+$('#randDensity').value,length:+$('#randLength').value,variation:+$('#randVariation').value,seed:seed===''?'':randomInt(Number(seed),1,0,4294967295)};
 randomizerPrefs[t.inst]=o;return {...o,seed:o.seed===''?Math.floor(Math.random()*4294967296):o.seed};
}
function applyRandomizer(variation){
 const t=selectedTrack(),c=selectedClip();if(t?.type!=='synth'||!c)return;
 if(variation&&!(c.notes||[]).length){toast('Génère ou dessine des notes avant une variation.');return;}
 const options=readRandomizer(t);
 if(!variation&&(c.notes||[]).length&&!confirm('Remplacer les notes de ce clip ? Annuler permettra de les restaurer.'))return;
 const notes=variation?varyMidiPattern(c.notes,options):generateMidiPattern(midiClipSteps(c),options);
 if(JSON.stringify(notes)===JSON.stringify(c.notes)){toast('Motif inchangé. Modifie le seed ou le taux de variation.');return;}
 if(playing)stop();c.notes=notes;randomizerOpen=true;markChange();renderAll();toast((variation?'Variation':'Motif généré')+' • '+notes.length+' notes • seed '+options.seed+' — Écoute avec Lire.');
}
function acidGroupRefs(){return selectedClipRefs().filter(ref=>ref.track.type==='synth'&&acidSweepSupported(ref.track.inst));}
function renderAcidGroupControls(){
 const refs=acidGroupRefs();if(!refs.length)return '';
 const max=acidGroupMax(refs);
 return '<div class="editor-actions" style="flex-wrap:wrap"><strong>Auto filtre multibloc · '+refs.length+' clips Acid</strong><label for="groupSweepShape">Forme</label><select id="groupSweepShape"><option value="up">Ascendant</option><option value="updown">Ascendant + descendant</option></select><label for="groupSweepStart">Début Hz</label><input id="groupSweepStart" type="number" min="550" max="'+max+'" value="550" style="width:80px"><label for="groupSweepEnd">Cible / pic Hz</label><input id="groupSweepEnd" type="number" min="550" max="'+max+'" value="'+max+'" style="width:80px"><button id="applyGroupSweep">Appliquer à la sélection</button></div>';
}
function planAcidGroupSweep(refs,start,end,shape='up'){
 if(!refs.length)return [];
 const first=Math.min(...refs.map(r=>r.clip.start)),last=Math.max(...refs.map(r=>r.clip.start+r.clip.bars));
 const total=(last-first)*16,peak=Math.floor((total-1)/2);
 const hz=step=>{const p=shape==='updown'?(step<=peak?step/Math.max(1,peak):(total-1-step)/Math.max(1,total-1-peak)):step/Math.max(1,total-1);return start*(end/start)**p;};
 return refs.map(({clip})=>({clip,sweeps:Array.from({length:clip.bars},(_,i)=>{
 const offset=(clip.start-first+i)*16;
 return {enabled:true,start:hz(offset),end:hz(offset+15),...(shape==='updown'&&peak>offset&&peak<offset+15?{peak:end,peakStep:peak-offset}:{})};
 })}));
}
function applyAcidGroupSweep(){
 const refs=acidGroupRefs();if(!refs.length)return;
 const max=acidGroupMax(refs),start=acidParam(Number($('#groupSweepStart').value),550,550,max),end=acidParam(Number($('#groupSweepEnd').value),max,550,max);
 const plan=planAcidGroupSweep(refs,start,end,$('#groupSweepShape').value);
 if(playing)stop();
 for(const {clip,sweeps} of plan){clip.acidSweeps=sweeps;delete clip.acidSweep;}
 markChange();renderAll();toast('Auto filtre appliqué à '+refs.length+' clips Acid.');
}
let midiEditOperation='transpose';
function renderMidiEdit(){
 const op=midiEditOperation,[min,max]=window.BoomifyMidiEdit.limits[op],defaults={transpose:12,nudge:1,velocity:80,gate:50};
 const count=selectedClipRefs().filter(r=>r.track.type==='synth').reduce((n,r)=>n+(r.clip.notes?.length||0),0);
 return '<details class="editor-actions" style="flex-wrap:wrap"><summary>Édition MIDI groupée · '+count+' notes</summary><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="midiEditOperation">'+[['transpose','Transposer (demi-tons)'],['nudge','Décaler (pas de 1/16)'],['velocity','Vélocité (%)'],['gate','Longueur (% de la durée actuelle)']].map(([v,l])=>'<option value="'+v+'" '+(v===op?'selected':'')+'>'+l+'</option>').join('')+'</select><input id="midiEditAmount" type="number" min="'+min+'" max="'+max+'" step="1" value="'+defaults[op]+'" style="width:76px"><button class="btn small" id="applyMidiEdit" '+(count?'':'disabled')+'>Appliquer aux clips MIDI sélectionnés</button><span class="help">Les notes restent les tiennes. Transposition et décalage sont refusés si une note sort de la grille. Annulable.</span></div></details>';
}
function applyMidiEdit(){
 try{const raw=$('#midiEditAmount').value,changes=window.BoomifyMidiEdit.plan(selectedClipRefs(),midiEditOperation,raw===''?NaN:Number(raw));if(!changes.length)return;if(playing)stop();for(const {clip,notes} of changes)clip.notes=notes;markChange();renderAll();toast(changes.reduce((n,r)=>n+r.notes.length,0)+' notes modifiées.');}catch(e){toast(e.message);}
}
let velocityNote=null,newNoteVelocity=.85;
function selectedVelocityNote(c){return c?.notes?.includes(velocityNote)?velocityNote:null;}
function noteVelocity(n){return Math.max(1,Math.min(100,Math.round((Number.isFinite(n?.velocity)?n.velocity:.8)*100)));}
function renderVelocityControl(c){const n=selectedVelocityNote(c),v=n?noteVelocity(n):Math.round(newNoteVelocity*100);return '<div class="velocity-control"><label for="noteVelocity">'+(n?midiName(n.pitch)+' · pas '+(n.step+1):'Nouvelles notes')+' — vélocité</label><input id="noteVelocity" type="range" min="1" max="100" value="'+v+'" aria-label="Vélocité"><output id="noteVelocityVal">'+v+'%</output>'+(n?'<button class="btn small" id="velocityDeselect" title="Modifier la vélocité des nouvelles notes">Désélectionner</button>':'')+'<span class="help">Clique une note pour régler sa force.</span></div>';}
function renderPianoEditor(t,c){const steps=midiClipSteps(c);const prevScroll=$('#pianoScroll');const viewKey=t.id+'|'+c.id;const scrollTop=(prevScroll&&pianoViewKey===viewKey)?prevScroll.scrollTop:null;const scrollLeft=scrollTop===null?0:prevScroll.scrollLeft;if(pianoViewKey!==viewKey)pianoSweepBar=0;pianoSweepBar=Math.min(pianoSweepBar,c.bars-1);const sweep=c.acidSweeps?c.acidSweeps[pianoSweepBar]:c.acidSweep,sweepMax=acidSweepMax(t.inst);$('#editor').innerHTML=`<div class="editor-top"><div class="editor-meta">♫ PIANO ROLL <span style="color:#93a6bd">/ ${esc(t.name)} • ${c.bars} mesure(s)</span></div><div class="editor-actions"><label class="smalllabel" for="instSelect">Instrument</label><select id="instSelect">${instrumentOptions(t.inst)}</select><button class="btn small accent" id="sampleLabSynth" title="Transformer une note du synthé en sample">Sample Lab</button><label class="smalllabel" for="noteLen">Longueur</label><select id="noteLen"><option value="1">1/16</option><option value="2">1/8</option><option value="4">1/4</option><option value="8">1/2</option><option value="16">1 mesure</option></select>${legatoSupported(t.inst)?`<label for="legatoMode"><input id="legatoMode" type="checkbox" ${t.legato===true?'checked':''}/> Legato</label>${t.inst==='acid'&&t.legato===true?`<label for="legatoSlideMs">Slide ms</label><input id="legatoSlideMs" type="number" min="20" max="250" step="10" value="${acidParam(t.legatoSlideMs,140,20,250)}" style="width:65px">`:''}`:''}</div>${acidSweepSupported(t.inst)?`<div class="editor-actions" style="flex-wrap:wrap">${c.bars>1?`<label for="acidSweepBar">Mesure filtre</label><select id="acidSweepBar">${Array.from({length:c.bars},(_,i)=>`<option value="${i}" ${i===pianoSweepBar?'selected':''}>${i+1}</option>`).join('')}</select>`:''}<label><input id="acidSweepEnabled" type="checkbox" ${sweep?.enabled===true?'checked':''}/> Auto filtre Acid</label><label for="acidSweepStart">Début Hz</label><input id="acidSweepStart" type="number" min="550" max="${sweepMax}" step="50" value="${acidParam(sweep?.start,550,550,sweepMax)}" style="width:75px"><label for="acidSweepEnd">Fin Hz</label><input id="acidSweepEnd" type="number" min="550" max="${sweepMax}" step="50" value="${acidParam(sweep?.end,sweepMax,550,sweepMax)}" style="width:75px"></div>`:''}${acidSweepSupported(t.inst)?workspaceDetail('acid-group','Auto filtre Acid multibloc',renderAcidGroupControls()):''}</div>${renderVelocityControl(c)}${renderRandomizer(t)}${renderMidiEdit()}<div class="piano-wrap"><div class="piano-scroll" id="pianoScroll"><div class="piano-inner" style="min-width:${70+steps*46}px"><div class="piano-header"><div class="key-cap">NOTES</div><div class="beat-guides" style="grid-template-columns:repeat(${steps},minmax(0,1fr))">${Array.from({length:steps},(_,i)=>`<div>${i%16===0?Math.floor(i/16)+1+'·1':i%4===0?Math.floor((i%16)/4)+1:'.'}</div>`).join('')}</div></div><div class="piano-line" id="pianoLine"></div>${Array.from({length:60},(_,i)=>{let pitch=83-i;let isSharp=NAMES[pitch%12].includes('#');let root=pitch%12===0;return `<div class="piano-row ${isSharp?'sharp':''} ${root?'root':''}" data-row="${pitch}"><div class="piano-key" data-key="${pitch}">${midiName(pitch)}</div><div class="piano-gridrow" style="grid-template-columns:repeat(${steps},minmax(0,1fr))" data-pitch="${pitch}">${Array.from({length:steps},(_,s)=>`<div class="piano-cell" data-step="${s}"></div>`).join('')}${(c.notes||[]).filter(n=>n.pitch===pitch).map(n=>`<div class="piano-note ${n===selectedVelocityNote(c)?'velocity-selected':''}" data-note="${c.notes.indexOf(n)}" title="${midiName(pitch)} • ${n.length} pas • Vélocité ${noteVelocity(n)}%${n.accent===true?' • Accent':''}" style="left:${n.step/steps*100}%;width:${Math.min(n.length,steps-n.step)/steps*100}%">${n.accent===true?'★ ':''}${n.slide===true?'↗ ':''}${n.length>=3?midiName(pitch):''}<i class="note-resize" title="Redimensionner la note"></i></div>`).join('')}</div></div>`}).join('')}</div></div></div><div class="hint">Clique ou glisse pour dessiner une note. Déplace une note pour changer sa hauteur ou sa position. Tire sa poignée droite pour l'allonger. Maj + clic sur une note Acid : accent (★). Alt + clic : glissement depuis la note précédente contiguë (↗). Legato : relie les notes contiguës du même clip monophonique sans nouvelle attaque. Relance la lecture après édition. Clic droit sur une note pour la supprimer. Clique sur les touches à gauche pour l'écouter.</div>`;
$('#instSelect').value=t.inst;$('#noteLen').value=String(noteLength);const sc=$('#pianoScroll');const desired=['bass','bassdesigner','acid'].includes(t.inst)?42:t.inst==='pad'?54:62;const desiredIndex=83-desired;sc.scrollTop=scrollTop!==null?scrollTop:Math.max(0,desiredIndex*23-160);sc.scrollLeft=scrollLeft;pianoViewKey=viewKey;if(playing)updatePlayhead();}
let vocalModelPromise=null,vocalDraft=null,vocalBusy=false,vocalPreviewUrl=null,vocalOriginal=null,vocalEdit={};const vocalBank=window.BoomifyVocalBank.create();let vocalForm={phrase:'This is level zero',voice:'af_heart',style:'clean',speed:1,bpm:null,beats:0};
function renderVocalBank(){
 const current=vocalBank.current(),items=vocalBank.list();
 return '<div class="editor-actions" style="flex-wrap:wrap"><strong>Prises vocales ('+items.length+'/8)</strong><select id="vocalTake" aria-label="Prise vocale"><option value="">Choisir une prise</option>'+items.map(t=>'<option value="'+t.id+'" '+(current?.id===t.id?'selected':'')+'>'+esc(t.name)+' · '+t.seconds.toFixed(2)+' s</option>').join('')+'</select><button class="btn small" id="importVocalTake">Importer une voix</button><button class="btn small" id="downloadVocalTake" '+(current?'':'disabled')+'>Exporter le WAV</button><button class="btn small" id="deleteVocalTake" '+(current?'':'disabled')+'>Supprimer la prise</button><input id="vocalTakeFile" type="file" accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a" hidden><span class="help">8 prises maximum, 60 s chacune. Banque temporaire de session ; insère ou exporte tes prises pour les conserver.</span></div>';
}
function readVocalForm(){
 const text=$('#vocalText');if(!text)return;
 vocalForm={phrase:text.value,voice:$('#vocalVoice').value,style:$('#vocalStyle').value,speed:$('#vocalSpeed').value,bpm:$('#vocalBpm').value,beats:$('#vocalBeats').value};
}
function syncVocalForm(){
 if(!$('#vocalText'))return;
 for(const [id,key] of [['vocalVoice','voice'],['vocalStyle','style'],['vocalSpeed','speed'],['vocalBpm','bpm'],['vocalBeats','beats']])if(vocalForm[key]!==null)$('#'+id).value=vocalForm[key];
}
function loadVocalTake(take){
 if(take){vocalOriginal={pcm:take.original,rate:take.rate,name:take.name};vocalEdit={...take.edit};setVocalDraft(take.processed,take.rate,take.name);}
 else{const preview=$('#vocalPreview');if(preview)preview.pause();if(vocalPreviewUrl)URL.revokeObjectURL(vocalPreviewUrl);vocalPreviewUrl=null;vocalDraft=null;vocalOriginal=null;vocalEdit={};}
}
function selectVocalTake(id){
 if(vocalBusy)return;
 const take=vocalBank.select(id);if(!take)return;readVocalForm();loadVocalTake(take);renderEditor();
}
async function importVocalTake(file){
 if(!file||vocalBusy)return;
 if(vocalBank.full()){toast('Banque de prises pleine.');return;}
 if(file.size>30*1024*1024){toast('Voix : fichier limité à 30 Mo.');return;}
 readVocalForm();vocalBusy=true;
 try{const buffer=await decodeAudio(await file.arrayBuffer());if(buffer.duration>60)throw Error('Voix limitée à 60 secondes.');
 const pcm=window.BoomifyVocalBank.downmix(buffer),take=vocalBank.add({name:file.name.replace(/\.[^.]+$/,'')+'.wav',rate:buffer.sampleRate,pcm});loadVocalTake(take);renderEditor();toast('Prise importée en mono.');}
 catch(e){toast('Import vocal : '+e.message);}finally{vocalBusy=false;}
}
function renderVocalTreatment(){
 const s=window.BoomifyVocalTools.settings(vocalEdit),pos=selectedClip()?.start??Math.floor(transportStep/16);
 const num=(key,label,min,max,step)=>'<label>'+label+' <input id="vocalEdit_'+key+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+s[key]+'" style="width:72px"></label>';
 return '<details '+(vocalOriginal?'open':'')+'><summary>Retoucher la voix générée</summary><div class="editor-actions" style="flex-wrap:wrap">'+num('pitch','Pitch (st)',-12,12,1)+num('gain','Gain dB',-12,12,1)+num('drive','Drive %',0,100,1)+num('highpass','Coupe-bas Hz (0 = off)',0,1000,10)+num('lowpass','Coupe-haut Hz (0 = off)',0,16000,100)+'<label><input id="vocalEdit_trim" type="checkbox" '+(s.trim?'checked':'')+'> Rogner les silences</label><button class="btn small" id="processVocal" '+(vocalOriginal?'':'disabled')+'>Appliquer au brouillon</button><button class="btn small" id="resetVocalEdit" '+(vocalOriginal?'':'disabled')+'>Revenir à la voix originale</button></div><p class="help">Pitch à durée conservée (expérimental), traitement non cumulatif, aucun nouveau téléchargement du modèle.</p></details><div class="editor-actions" style="flex-wrap:wrap"><label>Insérer à la mesure <input id="vocalInsertMeasure" type="number" min="1" max="'+project.bars+'" value="'+Math.max(1,Math.min(project.bars,pos+1))+'" style="width:65px"></label><label>Pas (1–16) <input id="vocalInsertStep" type="number" min="1" max="16" value="1" style="width:65px"></label><span class="help">Nouvelle piste, placement au 1/16.</span></div>';
}
function renderVocalLab(){
 return `<div class="sample-details"><b>Créer une voix · anglais</b>${renderVocalBank()}<label>Texte <input id="vocalText" maxlength="240" value="${esc(vocalForm.phrase)}" style="width:100%;max-width:560px"></label><label>Voix <select id="vocalVoice"><optgroup label="Féminines"><option value="af_heart">Heart</option><option value="af_bella">Bella</option><option value="bf_emma">Emma</option></optgroup><optgroup label="Masculines"><option value="am_michael">Michael</option><option value="am_fenrir">Fenrir</option><option value="bm_fable">Fable</option></optgroup></select></label><label>Style <select id="vocalStyle"><option value="clean">Naturel</option><option value="dark">Sombre</option><option value="hard">Industrial</option></select></label><details><summary>Réglages avancés</summary><label>Vitesse <input id="vocalSpeed" type="number" min=".5" max="2" step=".1" value="1"></label><label>BPM <input id="vocalBpm" type="number" min="50" max="240" value="${project.bpm}"></label><label>Time-stretch (pitch conservé) <select id="vocalBeats"><option value="0">Libre</option><option value="1">1 temps</option><option value="2">2 temps</option><option value="4">1 mesure</option><option value="8">2 mesures</option><option value="16">4 mesures</option></select></label><p>Premier lancement : téléchargement du modèle local Kokoro.</p></details><button class="btn small accent" id="speakVocal">Générer la voix</button>${renderVocalTreatment()}<button class="btn small" id="insertNeuralVocal" ${vocalDraft?'':'disabled'}>Ajouter au morceau</button><p id="vocalStatus" aria-live="polite">${vocalDraft?'Dernière voix prête à insérer.':'Prêt'}</p><audio id="vocalPreview" controls ${vocalPreviewUrl?'src="'+vocalPreviewUrl+'"':''}></audio><details style="opacity:.8"><summary>Topline expérimentale</summary><label>Notes <input id="vocalNotes" value="F3 Ab3 C4 F3"></label><label>Voyelle <select id="vocalVowel"><option>a</option><option>o</option><option>e</option><option>u</option></select></label><label>Durée <select id="vocalLength"><option value="2">1/8</option><option value="4" selected>1/4</option><option value="8">1/2</option></select></label><button id="generateVocal">Générer une piste WAV</button></details></div>`;
}
// Waveform-similarity overlap-add: change duration without resampling pitch.
function stretchVocalPCM(input,rate,targetSeconds){
 const size=Math.max(1,Math.round(targetSeconds*rate)),ratio=size/input.length;
 if(Math.abs(ratio-1)<.001)return input;
 if(ratio<.25||ratio>4)throw Error('Stretch limité à 25–400 % : ajuste la vitesse ou la durée cible.');
 const frame=Math.min(input.length,Math.max(32,Math.round(rate*.04))),hop=Math.max(1,Math.floor(frame/2)),search=Math.round(rate*.012);
 if(input.length<64)throw Error('Voix trop courte pour le stretch.');
 const out=new Float32Array(size+frame),weights=new Float32Array(size+frame);
 for(let pos=0;pos<size;pos+=hop){
 const expected=Math.min(input.length-frame,Math.max(0,Math.round(pos/ratio)));let best=expected,bestScore=-Infinity;
 if(pos>0){
 const lo=Math.max(0,expected-search),hi=Math.min(input.length-frame,expected+search);
 for(let p=lo;p<=hi;p+=4){let cross=0,aa=0,bb=0;for(let j=0;j<hop;j+=4){const x=weights[pos+j]>1e-6?out[pos+j]/weights[pos+j]:0,y=input[p+j];cross+=x*y;aa+=x*x;bb+=y*y;}const score=cross/Math.sqrt(aa*bb+1e-12)-.015*Math.abs(p-expected)/Math.max(1,search);if(score>bestScore){bestScore=score;best=p;}}
 }
 for(let j=0;j<frame;j++){const w=pos===0&&j<hop?1:Math.max(.0001,.5-.5*Math.cos(2*Math.PI*j/(frame-1)));out[pos+j]+=input[best+j]*w;weights[pos+j]+=w;}
 }
 const result=new Float32Array(size);for(let i=0;i<size;i++){const fade=Math.min(1,(size-i)/Math.max(1,Math.round(rate*.005)));result[i]=(weights[i]>1e-6?out[i]/weights[i]:0)*fade;}return result;
}
async function generateNeuralVocal(){
 if(vocalBusy)return;
 const phrase=$('#vocalText').value.trim(),voice=$('#vocalVoice').value,style=$('#vocalStyle').value,speed=Math.max(.5,Math.min(2,+$('#vocalSpeed').value||1)),bpm=Math.max(50,Math.min(240,+$('#vocalBpm').value||project.bpm)),beats=+$('#vocalBeats').value;
 if(!phrase){toast('Saisis un texte.');return;}
 if(vocalBank.full()){toast('Banque de prises pleine : supprime une prise.');return;}readVocalForm();vocalBusy=true;
 const status=msg=>{if($('#vocalStatus'))$('#vocalStatus').textContent=msg;};
 try{
 status('Chargement du moteur vocal…');
 if(!vocalModelPromise)vocalModelPromise=import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm').then(m=>m.KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:'q8',device:'wasm'})).catch(e=>{vocalModelPromise=null;throw e;});
 const model=await vocalModelPromise;status('Génération de la voix…');
 const raw=await model.generate(phrase,{voice,speed});
 if(!raw.audio?.length||!raw.sampling_rate)throw Error('Audio vide');
 const A=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=44100,original=raw.audio.length/raw.sampling_rate,target=beats?beats*60/bpm:original;
 const pcm=beats?stretchVocalPCM(raw.audio,raw.sampling_rate,target):raw.audio;
 const ac=new A(1,Math.ceil(target*rate),rate),buffer=ac.createBuffer(1,pcm.length,raw.sampling_rate);buffer.copyToChannel(pcm,0);
 const src=ac.createBufferSource();src.buffer=buffer;
 const gain=ac.createGain();gain.gain.value=.8;
 if(style==='clean')src.connect(gain);else{const filter=ac.createBiquadFilter();filter.type='lowpass';filter.frequency.value=style==='dark'?1400:3500;const shaper=ac.createWaveShaper();shaper.curve=Float32Array.from({length:2048},(_,i)=>Math.tanh((i/1023.5-1)*(style==='dark'?1.5:5)));src.connect(filter);filter.connect(shaper);shaper.connect(gain);}
 gain.connect(ac.destination);src.start();const rendered=await ac.startRendering();
 const take=vocalBank.add({pcm:rendered.getChannelData(0),rate:rendered.sampleRate,name:'vocal-'+voice+'-'+(vocalBank.list().length+1)+'.wav'});loadVocalTake(take);renderEditor();
 status('Voix prête : '+target.toFixed(2)+' s. Écoute puis insère le WAV.');
 }catch(e){status('Erreur : '+e.message);toast('Vocal Lab : '+e.message);}finally{vocalBusy=false;}
}
function setVocalDraft(pcm,rate,name){
 const buffer={length:pcm.length,numberOfChannels:1,sampleRate:rate,getChannelData:()=>pcm};
 const file=new File([audioBufferToWav(buffer)],name,{type:'audio/wav'});
 const preview=$('#vocalPreview');if(preview)preview.pause();
 if(vocalPreviewUrl)URL.revokeObjectURL(vocalPreviewUrl);
 vocalDraft=file;vocalPreviewUrl=URL.createObjectURL(file);
 if(preview)preview.src=vocalPreviewUrl;if($('#insertNeuralVocal'))$('#insertNeuralVocal').disabled=false;
}
function processVocalDraft(reset=false){
 if(!vocalOriginal||vocalBusy)return;
 const status=msg=>{if($('#vocalStatus'))$('#vocalStatus').textContent=msg;};
 try{
  const read=key=>{const el=$('#vocalEdit_'+key);return el?.value===''?0:Number(el?.value);};
  const next=window.BoomifyVocalTools.settings(reset?{}:{pitch:read('pitch'),gain:read('gain'),drive:read('drive'),highpass:read('highpass'),lowpass:read('lowpass'),trim:$('#vocalEdit_trim')?.checked});
  const pcm=reset?vocalOriginal.pcm:window.BoomifyVocalTools.process(vocalOriginal.pcm,vocalOriginal.rate,next,stretchVocalPCM);
  setVocalDraft(pcm,vocalOriginal.rate,vocalOriginal.name);vocalEdit=next;vocalBank.update(pcm,next);
  if(reset){for(const key of ['pitch','gain','drive','highpass','lowpass'])if($('#vocalEdit_'+key))$('#vocalEdit_'+key).value=next[key];if($('#vocalEdit_trim'))$('#vocalEdit_trim').checked=false;}
  status('Brouillon : '+(pcm.length/vocalOriginal.rate).toFixed(2)+' s. Écoute avant insertion.');
 }catch(e){status('Retouche impossible : '+e.message);toast(e.message);}
}
async function insertNeuralVocal(){
 if(!vocalDraft||vocalBusy)return;
 const file=vocalDraft,owner=project,measure=Number($('#vocalInsertMeasure')?.value),step=Number($('#vocalInsertStep')?.value);
 vocalBusy=true;
 try{
  const decoded=await decodeAudio(await file.arrayBuffer()),dataUrl=await audioBlobToDataUrl(file);
  if(project!==owner)throw Error('Le projet a changé.');
  const placement=window.BoomifyVocalTools.placement(project.bars,project.bpm,measure,step,decoded.duration);
  if(!placement)throw Error('Position invalide ou voix trop longue pour l’arrangement.');
  const sampleId=uid();let saved=true;
  try{await window.BoomifyStorage.saveSample(sampleId,file);}catch(e){saved=false;console.error(e);}
  if(project!==owner)throw Error('Le projet a changé.');
  const finalPlacement=window.BoomifyVocalTools.placement(project.bars,project.bpm,measure,step,decoded.duration);
  if(!finalPlacement)throw Error('La voix ne tient plus dans l’arrangement.');
  const t=makeTrack('audio','VOCAL');t.vocalTrack=true;t.sampleName=file.name;t.sampleId=saved?sampleId:null;t.sampleDataUrl=dataUrl;t.buffer=decoded;t.waveform=waveformPath(decoded);
  const c={id:uid(),...finalPlacement};t.clips=[c];if(playing)stop();project.tracks.push(t);selection={trackId:t.id,clipId:c.id};clipSelection.clear();markChange();renderAll();if(!saved)showStorageWarning('Voix importée mais NON sauvegardée automatiquement. Exporte le projet manuellement.');toast('Voix insérée à la mesure '+measure+', pas '+step+'.');
 }catch(e){toast('Vocal Lab : '+e.message);}finally{vocalBusy=false;}
}
function parseVocalNotes(value){
 const names={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
 return value.trim().split(/\\s+/).slice(0,32).map(token=>{
 if(token==='-')return null;
 const m=/^([A-Ga-g])([#b]?)([2-5])$/.exec(token);if(!m)throw Error('Note invalide : '+token);
 return 12*(Number(m[3])+1)+names[m[1].toUpperCase()]+(m[2]==='#'?1:m[2]==='b'?-1:0);
 });
}
async function generateVocal(){
 try{
 const notes=parseVocalNotes($('#vocalNotes').value),vowel=$('#vocalVowel').value,dt=stepSec()*Number($('#vocalLength').value);
 const rate=44100,duration=notes.length*dt+.12;
 const start=selectedClip()?.start??Math.floor(transportStep/16);
 if(duration>(project.bars-start)*barSec())throw Error('Topline trop longue pour la position choisie.');
 const A=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!A)throw Error('Rendu audio indisponible');
 const ac=new A(1,Math.ceil(duration*rate),rate),formants={a:[800,1150,2900],o:[450,800,2830],e:[500,1900,2600],u:[300,870,2250]}[vowel]||[800,1150,2900];
 notes.forEach((note,i)=>{
 if(note===null)return;
 const time=i*dt,hz=440*2**((note-69)/12),osc=ac.createOscillator(),env=ac.createGain(),vib=ac.createOscillator(),vg=ac.createGain();
 osc.type='sawtooth';osc.frequency.value=hz;vib.frequency.value=5.3;vg.gain.value=16;vib.connect(vg);vg.connect(osc.detune);
 env.gain.setValueAtTime(.0001,time);env.gain.linearRampToValueAtTime(.25,time+Math.min(.035,dt/4));env.gain.setValueAtTime(.25,time+dt*.75);env.gain.exponentialRampToValueAtTime(.0001,time+dt);
 formants.forEach((f,j)=>{const bp=ac.createBiquadFilter(),g=ac.createGain();bp.type='bandpass';bp.frequency.value=f;bp.Q.value=5+j*2;g.gain.value=[1,.65,.25][j];osc.connect(bp);bp.connect(g);g.connect(env);});
 env.connect(ac.destination);osc.start(time);vib.start(time);osc.stop(time+dt);vib.stop(time+dt);
 });
 const buffer=await ac.startRendering(),file=new File([audioBufferToWav(buffer)],'vocal-topline.wav',{type:'audio/wav'});
 const t=makeTrack('audio','VOCAL TOPLINE');project.tracks.push(t);selection={trackId:t.id,clipId:null};clipSelection.clear();await useAudioFile(file,t.id,start);
 }catch(e){toast('Vocal Lab : '+e.message);}
}
const audioStretchCache=new WeakMap();
function stretchedClipBuffer(ac,t,c){
 if(!c.audioStretchSteps)return t.buffer;
 const seconds=c.audioStretchSteps*stepSec(),key=seconds.toFixed(7);let cache=audioStretchCache.get(t.buffer);
 if(!cache){cache=new Map();audioStretchCache.set(t.buffer,cache);}
 if(cache.has(key))return cache.get(key);
 const channels=Array.from({length:t.buffer.numberOfChannels},(_,i)=>stretchVocalPCM(t.buffer.getChannelData(i),t.buffer.sampleRate,seconds));
 const b=ac.createBuffer(channels.length,channels[0].length,t.buffer.sampleRate);channels.forEach((v,i)=>b.copyToChannel(v,i));if(cache.size>=8)cache.clear();cache.set(key,b);return b;
}
function applyAudioStretch(reset=false){
 const t=selectedTrack(),c=selectedClip();if(!t?.buffer||!c||t.type!=='audio')return;
 const steps=reset?0:Math.max(1,Math.round(+$('#audioStretchSteps').value||1)),offset=reset?0:Math.max(0,Math.min(15,Math.round(+$('#audioOffsetSteps').value||0)));
 const seconds=steps?steps*stepSec():t.buffer.duration,bars=Math.ceil((seconds/stepSec()+offset)/16);
 if(c.start+bars>project.bars||t.clips.some(x=>x!==c&&x.start<c.start+bars&&x.start+x.bars>c.start)){toast('Place insuffisante : déplace le clip ou agrandis l’arrangement.');return;}
 try{if(steps){const A=window.OfflineAudioContext||window.webkitOfflineAudioContext;stretchedClipBuffer(new A(1,1,t.buffer.sampleRate),t,{audioStretchSteps:steps});}}catch(e){toast('Stretch : '+e.message);return;}
 if(playing)stop();c.bars=bars;c.audioStretchSteps=steps;c.audioOffsetSteps=offset;delete c.audioTrimSteps;delete c.audioTrimStartSteps;markChange();renderAll();toast('Synchronisation audio appliquée.');
}
function trimVocalSilence(){
 const t=selectedTrack(),c=selectedClip();if(!t?.buffer||!c||!isVocalTrack(t))return;
 const b=t.buffer,rate=b.sampleRate,channels=Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i));let peak=0;for(const ch of channels)for(const v of ch)peak=Math.max(peak,Math.abs(v));const threshold=Math.max(.001,peak*.025),active=i=>channels.some(ch=>Math.abs(ch[i])>=threshold);let first=0,last=b.length-1;while(first<last&&!active(first))first++;while(last>first&&!active(last))last--;if(first===last){toast('Aucune voix détectée.');return;}const ratio=(c.audioStretchSteps?c.audioStretchSteps*stepSec():b.duration)/b.duration,unit=ratio/(rate*stepSec());const begin=Math.max(0,first-Math.round(rate*.015))*unit,end=Math.min(b.length,last+Math.round(rate*.025))*unit;const oldStart=c.audioTrimStartSteps||0,oldEnd=oldStart+(c.audioTrimSteps||b.duration*ratio/stepSec());const a=Math.max(oldStart,begin),z=Math.min(oldEnd,end);if(z<=a){toast('Aucun signal dans la sélection.');return;}if(playing)stop();c.audioTrimStartSteps=a;c.audioTrimSteps=z-a;c.bars=Math.ceil(((c.audioOffsetSteps||0)+c.audioTrimSteps)/16);markChange();renderAll();toast('Silences de début et de fin rognés.');
}
function vocalTrimBounds(total,start,end,side,position){
 const min=Math.min(total,.05),p=Math.max(0,Math.min(total,position));
 return side==='left'?[Math.min(p,end-min),end]:[start,Math.max(start+min,p)];
}
let vocalAudition=null;
function previewTrimmedVocal(){
 const t=selectedTrack(),c=selectedClip();if(!t?.buffer||!c)return;
 if(vocalAudition){try{vocalAudition.stop();}catch{}vocalAudition=null;return;}
 const A=window.AudioContext||window.webkitAudioContext,ac=new A();
 try{const source=ac.createBufferSource();source.buffer=stretchedClipBuffer(ac,t,c)||t.buffer;const offset=Math.min(source.buffer.duration-.0001,(c.audioTrimStartSteps||0)*stepSec()),duration=Math.min(source.buffer.duration-offset,(c.audioTrimSteps||Infinity)*stepSec());if(c.audioEnvelope){const timing=window.BoomifyAudioEnvelope.timing(c,stepSec(),source.buffer.duration,c.start*16+(c.audioOffsetSteps||0));source.connect(window.BoomifyAudioEnvelope.route(ac,ac.destination,c.audioEnvelope,timing.total,0,Math.min(duration,timing.total),0));}else source.connect(ac.destination);vocalAudition=source;source.onended=()=>{if(vocalAudition===source)vocalAudition=null;ac.close();};ac.resume().then(()=>{if(vocalAudition===source)source.start(0,offset,duration);else ac.close();}).catch(err=>{vocalAudition=null;ac.close();toast(err.message);});}catch(err){vocalAudition=null;ac.close();toast(err.message);}
}
function renderVocalTrim(t,c){
 const total=c.audioStretchSteps||t.buffer.duration/stepSec(),a=c.audioTrimStartSteps||0,b=Math.min(total,a+(c.audioTrimSteps||total-a));
 return '<div id="vocalTrimEditor" style="position:relative;height:100px;background:#172331;border:1px solid #536078;border-radius:6px;touch-action:none;overflow:hidden"><svg viewBox="0 0 200 46" preserveAspectRatio="none" style="width:100%;height:100%;color:#e3a5ce"><path d="'+t.waveform+'" stroke="currentColor" fill="none" stroke-width=".7"/></svg><div id="vocalTrimSelection" style="position:absolute;top:0;bottom:0;left:'+100*a/total+'%;width:'+100*(b-a)/total+'%;border:2px solid #c9baff;background:#c9baff18;box-shadow:0 0 0 1000px #080d1680;pointer-events:none"><span data-vocal-trim="left" style="position:absolute;left:0;top:0;bottom:0;width:12px;background:#c9baff;cursor:ew-resize;pointer-events:auto"></span><span data-vocal-trim="right" style="position:absolute;right:0;top:0;bottom:0;width:12px;background:#c9baff;cursor:ew-resize;pointer-events:auto"></span></div></div><p id="vocalTrimDuration">'+((b-a)*stepSec()).toFixed(2)+' s · Glisse les poignées pour conserver la partie utile.</p>';
}
let vocalTrimDrag=null;
$('#editor').addEventListener('pointerdown',e=>{
 const h=e.target.closest('[data-vocal-trim]');if(!h||e.button!==0)return;
 const t=selectedTrack(),c=selectedClip();if(!t?.buffer||!c)return;
 const total=c.audioStretchSteps||t.buffer.duration/stepSec(),a=c.audioTrimStartSteps||0,b=Math.min(total,a+(c.audioTrimSteps||total-a));
 vocalTrimDrag={t,c,total,a,b,side:h.dataset.vocalTrim,pointer:e.pointerId,x:e.clientX,rect:$('#vocalTrimEditor').getBoundingClientRect()};h.setPointerCapture(e.pointerId);e.preventDefault();
});
$('#editor').addEventListener('pointermove',e=>{
 const d=vocalTrimDrag;if(!d||d.pointer!==e.pointerId)return;
 const p=(d.side==='left'?d.a:d.b)+(e.clientX-d.x)/d.rect.width*d.total;
 const [a,b]=vocalTrimBounds(d.total,d.a,d.b,d.side,p);d.next=[a,b];const el=$('#vocalTrimSelection');el.style.left=100*a/d.total+'%';el.style.width=100*(b-a)/d.total+'%';$('#vocalTrimDuration').textContent=((b-a)*stepSec()).toFixed(2)+' s';
});
function finishVocalTrim(e,cancel=false){
 const d=vocalTrimDrag;if(!d||d.pointer!==e.pointerId)return;vocalTrimDrag=null;if(cancel||!d.next){renderAudioEditor(d.t,d.c);return;}
 const [a,b]=d.next,bars=Math.ceil(((d.c.audioOffsetSteps||0)+b-a)/16);
 if(d.c.start+bars>project.bars||d.t.clips.some(x=>x!==d.c&&x.start<d.c.start+bars&&x.start+x.bars>d.c.start)){toast('Espace insuffisant.');renderAudioEditor(d.t,d.c);return;}
 if(playing)stop();d.c.audioTrimStartSteps=a;d.c.audioTrimSteps=b-a;d.c.bars=bars;markChange();renderAll();
}
$('#editor').addEventListener('pointerup',e=>finishVocalTrim(e));
$('#editor').addEventListener('pointercancel',e=>finishVocalTrim(e,true));
function renderAudioEnvelope(c){
 const s=window.BoomifyAudioEnvelope.settings(c.audioEnvelope);
 return '<details class="sample-details" '+(window.BoomifyAudioEnvelope.active(s)?'open':'')+'><summary>Gain et fondus du clip</summary><div class="editor-actions" style="flex-wrap:wrap"><label>Gain dB <input id="audioClipGain" type="number" min="-24" max="12" step=".5" value="'+s.gain+'" style="width:72px"></label><label>Fade-in ms <input id="audioFadeIn" type="number" min="0" max="5000" step="10" value="'+s.fadeIn+'" style="width:76px"></label><label>Fade-out ms <input id="audioFadeOut" type="number" min="0" max="5000" step="10" value="'+s.fadeOut+'" style="width:76px"></label><button class="btn small" id="applyAudioEnvelope">Appliquer</button><button class="btn small" id="resetAudioEnvelope">Réinitialiser</button><span class="help">Non destructif. Si les fondus dépassent la durée du clip, ils sont réduits proportionnellement.</span></div></details>';
}
function applyAudioEnvelope(reset){
 const refs=selectedClipRefs().filter(r=>r.track.type==='audio');if(!refs.length)return;
 const s=window.BoomifyAudioEnvelope.settings({gain:Number($('#audioClipGain').value),fadeIn:Number($('#audioFadeIn').value),fadeOut:Number($('#audioFadeOut').value)});
 if(playing)stop();for(const {clip} of refs){if(reset)delete clip.audioEnvelope;else clip.audioEnvelope={...s};}markChange();renderAll();toast(refs.length+' clip(s) audio mis à jour.');
}
function renderAudioSync(t,c){
 if(!t.buffer||!c)return '';
 return `<div class="sample-details"><b>Éditer le clip</b>${renderAudioEnvelope(c)}${isVocalTrack(t)?renderVocalTrim(t,c):''}<p>Glisse le clip pour le placer. Bords : rogner. Maj + bord droit : stretch.</p>${isVocalTrack(t)?'<button class="btn small" id="previewTrimmedVocal">▶ / ■ Écouter la voix</button> <button class="btn small" id="trimVocalSilence">Rogner les silences</button>':''} <button class="btn small" id="resetAudioStretch">Original</button><details><summary>Réglages précis</summary><label>Durée (pas) <input id="audioStretchSteps" type="number" min="1" max="${project.bars*16}" value="${c.audioStretchSteps||Math.max(1,Math.round(t.buffer.duration/stepSec()))}"></label><label>Décalage départ (pas) <input id="audioOffsetSteps" type="number" min="0" max="15" value="${c.audioOffsetSteps||0}"></label><button id="applyAudioStretch">Appliquer</button></details></div>`;
}
function renderAudioEditor(t,c){$('#editor').innerHTML=`<div class="editor-top"><div class="editor-meta">◉ PISTE AUDIO <span style="color:#93a6bd">/ Lecture de samples et stems</span></div><div class="editor-actions"><button class="btn small accent" id="chooseSample">↥ ${t.sampleName?'Remplacer le son':'Importer un WAV / MP3'}</button><button class="btn small accent" id="sampleLabAudio" ${t.buffer?'':'disabled'}>Sample Lab</button><button class="btn small" id="sampleLibraryAudio">Mes samples</button></div></div><div class="sample-area"><div class="sample-box"><div class="sample-drop" id="sampleDrop"><div><span style="font-size:34px;color:#d3b7ff">♫</span><br><b>${t.sampleName?esc(t.sampleName):'Glisse un fichier audio ici'}</b><br><span class="help">ou clique pour choisir un fichier (WAV, MP3, OGG, FLAC… selon navigateur)</span></div></div>${t.buffer?'<canvas class="sample-wave" id="sampleWave" width="850" height="105"></canvas>':''}</div><div class="sample-details"><b style="color:#c9baff">${t.buffer?'Audio prêt à être placé':'Aucun audio chargé'}</b><p>${t.buffer?'Durée : '+t.buffer.duration.toFixed(2)+' s • '+(t.buffer.sampleRate/1000).toFixed(1)+' kHz':'Importe un fichier, puis clique sur une mesure libre de cette piste pour le placer dans le morceau.'}</p><p>${c?'Clip sélectionné, mesure '+(c.start+1)+', durée '+c.bars+' mesure(s).':'Aucun clip sélectionné.'}</p></div></div>`;$('#editor').insertAdjacentHTML('beforeend',renderAudioSync(t,c)+workspaceDetail('vocal-lab','Vocal Lab — créer et retoucher des voix',renderVocalLab()));if(t.buffer)drawWaveform(t);syncVocalForm();}
let pluginsOpen=false;
function renderPlugins(t){
 const range=(key,label)=>`<div class="control-group"><label for="${key}">${label}</label><input id="${key}" type="range" min="${FX_CONTROLS[key][1]}" max="${FX_CONTROLS[key][2]}" value="${fxValue(t,key)}"><span class="val" id="${key}Val">${fxValue(t,key)}%</span></div>`;
 const select=(key,label,opts,value)=>`<div class="control-group"><label for="${key}">${label}</label><select id="${key}">${opts.map(([v,l])=>`<option value="${v}" ${v===value?'selected':''}>${l}</option>`).join('')}</select></div>`;
 return `<details id="nativePlugins" ${pluginsOpen?'open':''} style="flex-basis:100%"><summary style="cursor:pointer;color:#cfc1ff">◆ Plugins natifs — Distorsion / Delay / Reverb</summary><div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px"><fieldset style="border:1px solid #405268;border-radius:8px"><legend>01 / Industrial Distortion</legend>${range('distMix','Mix')}${range('distAmount','Drive')}</fieldset><fieldset style="border:1px solid #405268;border-radius:8px"><legend>02 / Tempo Delay</legend>${range('delayMix','Mix')}${range('delayFeedback','Feedback')}${select('delayDivision','Synchro',[['eighth','1/8'],['dotted','1/8 pointée'],['quarter','1/4']],delayDivision(t))}</fieldset><fieldset style="border:1px solid #405268;border-radius:8px"><legend>03 / Space Reverb</legend>${range('reverbMix','Mix')}${select('reverbSize','Espace',[['room','Room (0,7 s)'],['hall','Hall (2,5 s)']],reverbSize(t))}</fieldset></div><div class="help">Mix à 0 % = bypass. Effets indépendants par piste, inclus dans l’export WAV.</div></details>`;
}
let bassDesignerOpen=true;
const BASS_PRESETS={
 layer:{bdWave:'triangle',bdSub:35,bdAttack:3,bdDecay:100,bdSustain:65,bdRelease:45,bdDrive:55,bdPitch:7,bdPitchTime:45,bdPhase:0},
 sub:{bdWave:'sine',bdSub:15,bdAttack:5,bdDecay:150,bdSustain:85,bdRelease:60,bdDrive:15,bdPitch:0,bdPitchTime:30,bdPhase:0},
 industrial:{bdWave:'sawtooth',bdSub:45,bdAttack:2,bdDecay:80,bdSustain:55,bdRelease:35,bdDrive:85,bdPitch:12,bdPitchTime:35,bdPhase:0}
};
function renderBassDesigner(t){
 if(t.type!=='synth'||t.inst!=='bassdesigner')return '';
 const labels={bdSub:'Sub -1 octave',bdAttack:'Attack',bdDecay:'Decay',bdSustain:'Sustain',bdRelease:'Release',bdDrive:'Saturation',bdPitch:'Pitch attaque',bdPitchTime:'Pitch decay',bdPhase:'Phase'};
 return `<details id="bassDesigner" ${bassDesignerOpen?'open':''} style="flex-basis:100%"><summary style="cursor:pointer;color:#f0bb83">◆ Bass Designer — Sound Design</summary><div style="display:flex;flex-wrap:wrap;gap:12px;margin:8px 0"><div class="control-group"><label for="bdWave">Oscillateur</label><select id="bdWave">${[['sine','Sine'],['triangle','Triangle'],['sawtooth','Saw'],['square','Square']].map(([v,l])=>`<option value="${v}" ${bassWave(t)===v?'selected':''}>${l}</option>`).join('')}</select></div>${Object.keys(BASS_CONTROLS).map(key=>`<div class="control-group"><label for="${key}">${labels[key]}</label><input id="${key}" type="range" min="${BASS_CONTROLS[key][1]}" max="${BASS_CONTROLS[key][2]}" value="${bassValue(t,key)}"><span class="val" id="${key}Val">${bassValue(t,key)}${BASS_CONTROLS[key][3]}</span></div>`).join('')}</div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn small" data-bass-preset="layer">Kick Layer</button><button class="btn small" data-bass-preset="sub">Deep Sub</button><button class="btn small" data-bass-preset="industrial">Industrial Bass</button></div><div class="help">Place les notes sur les kicks. Le sub est une octave sous la note MIDI. La phase change l’alignement de départ ; ajuste à l’oreille. Les réglages s’appliquent aux prochaines notes.</div></details>`;
}
let fxScope='track';
function fxSelectedClip(){return selectedClipRefs().length===1?selectedClip():null;}
function renderFxScope(c){
 if(!c)fxScope='track';
 const active=fxScope==='clip'&&c;
 return `<div style="flex-basis:100%;display:flex;align-items:center;gap:8px;flex-wrap:wrap"><label for="fxScope">Appliquer les effets à</label><select id="fxScope"><option value="track" ${!active?'selected':''}>Piste entière</option><option value="clip" ${active?'selected':''} ${!c?'disabled':''}>Clip sélectionné${c?' (mesure '+(c.start+1)+')':''}</option></select><span id="fxScopeInfo" class="help">${active?'Paramètres hérités sauf ceux modifiés localement • '+Object.keys(clipFxOverrides(c)).length+' réglage(s) local(aux)':'Réglages par défaut de la piste ; les exceptions locales sont conservées.'}</span>${active?'<button class="btn small" id="resetClipFx">Hériter de la piste</button>':''}</div>`;
}
function saveScopedFx(t,key,value){
 const c=fxScope==='clip'?fxSelectedClip():null;
 if(!c){t[key]=value;return 'track';}
 const overrides=clipFxOverrides(c);
 if(!hasClipFx(c)&&playing){stop();toast('Effet local créé. Relance la lecture.');}
 c.fxOverrides={...overrides,[key]:value};
 const info=$('#fxScopeInfo');if(info)info.textContent='Paramètres hérités sauf ceux modifiés localement • '+Object.keys(c.fxOverrides).length+' réglage(s) local(aux)';
 return c.id;
}
function volumeAutomationValue(a,p){
 p=Math.max(0,Math.min(1,p));return a.shape==='updown'?(p<=.5?a.start+(a.end-a.start)*p*2:a.end+(a.start-a.end)*(p-.5)*2):a.start+(a.end-a.start)*p;
}
function planVolumeAutomation(refs,start,end,shape){
 if(!refs.length)return [];
 const first=Math.min(...refs.map(r=>r.clip.start)),last=Math.max(...refs.map(r=>r.clip.start+r.clip.bars));
 return refs.map(({clip})=>({clip,automation:{start,end,shape,from:(clip.start-first)/(last-first),to:(clip.start+clip.bars-first)/(last-first)}}));
}
let curveKind='volume',curveDraft=null,curveSignature='',curvePoint=0,curveDrag=null,curveOpen=true,curveDirty=false;
const curveKey=()=>curveKind==='filter'?'filterAutomation':'volumeAutomation';
function curveSelection(){return selectedClipRefs().map(r=>r.clip.id).sort().join('|');}
function loadCurveDraft(force=false){
 const refs=selectedClipRefs(),signature=curveKind+'|'+curveSelection()+'|'+JSON.stringify(refs.map(r=>r.clip[curveKey()]||null));
 if(!force&&curveDraft&&signature===curveSignature)return;
 curveSignature=signature;curvePoint=0;curveDirty=false;
 const existing=refs[0]?.clip[curveKey()];
 try{curveDraft=refs.length===1&&existing?.shape==='custom'?window.BoomifyCurves.slice(existing):[{x:0,y:1},{x:1,y:1}];
 if(refs.length===1&&existing&&existing.shape!=='custom'&&curveKind==='volume'){
  const lo=existing.from??0,hi=existing.to??1,at=x=>volumeAutomationValue(existing,lo+(hi-lo)*x);
  curveDraft=[{x:0,y:at(0)},...(existing.shape==='updown'&&lo<.5&&hi>.5?[{x:(.5-lo)/(hi-lo),y:at((.5-lo)/(hi-lo))}]:[]),{x:1,y:at(1)}];
 }
 }catch(e){curveDraft=[{x:0,y:1},{x:1,y:1}];}
}
function renderFreeCurves(){
 const refs=selectedClipRefs();if(!refs.length)return '';
 loadCurveDraft();
 return '<details class="free-curves" id="freeCurves" '+(curveOpen?'open':'')+'><summary>Courbes libres · '+refs.length+' clip(s)</summary><div class="curve-controls"><label>Paramètre <select id="curveKind"><option value="volume" '+(curveKind==='volume'?'selected':'')+'>Volume</option><option value="filter" '+(curveKind==='filter'?'selected':'')+'>Filtre passe-bas</option></select></label><span id="curveStatus" role="status">'+(curveDirty?'Brouillon non appliqué':'Courbe à éditer')+'</span></div><svg id="curveGraph" viewBox="0 0 640 200" role="img" aria-label="Courbe d automation. Cliquer pour créer un point, glisser pour le déplacer."></svg><div class="curve-controls"><label>Position % <input id="curveX" type="number" min="0" max="100" step=".1"></label><label>Valeur % <input id="curveY" type="number" min="0" max="100" step="1"></label><button class="btn small" id="curveRemovePoint">Retirer le point</button><button class="btn small" id="curveFlat">À plat</button><button class="btn accent" id="curveApply">Appliquer</button><button class="btn small" id="curveClear">Retirer l’automation</button></div><p class="help">Clique dans le graphique pour ajouter un point, glisse-le pour le déplacer. Courbe sur toute la sélection, y compris les espaces entre clips. Le filtre ajoute un passe-bas au filtre existant, de 120 Hz à 20 kHz (échelle logarithmique). Les anciennes courbes rapides restent disponibles.</p></details>';
}
function drawFreeCurve(){
 const svg=$('#curveGraph');if(!svg||!curveDraft)return;
 const x=p=>42+580*p,y=v=>172-156*v;
 const refs=selectedClipRefs(),first=Math.min(...refs.map(r=>r.clip.start)),last=Math.max(...refs.map(r=>r.clip.start+r.clip.bars)),span=last-first;
 let out='';
 for(let i=0;i<=4;i++){const v=i/4;out+='<path d="M42 '+y(v)+'H622" stroke="#516174" opacity=".45"/><text x="36" y="'+(y(v)+4)+'" text-anchor="end" fill="#b9c6d6" font-size="10">'+(curveKind==='volume'?Math.round(v*100)+'%':Math.round(window.BoomifyCurves.hz(v)))+'</text>';}
 for(let i=0;i<=Math.min(span,16);i++){const pos=i/Math.min(span,16);out+='<path d="M'+x(pos)+' 16V172" stroke="#516174" opacity=".3"/><text x="'+x(pos)+'" y="188" text-anchor="middle" fill="#b9c6d6" font-size="10">'+(first+1+Math.round(pos*span))+'</text>';}
 const d=curveDraft.map((p,i)=>(i?'L':'M')+x(p.x)+' '+y(p.y)).join(' ');
 out+='<path d="'+d+' L622 172 L42 172Z" fill="#a78bfa" opacity=".12"/><path d="'+d+'" stroke="#b6a3ff" stroke-width="2.5" fill="none"/>';
 for(const [i,p] of curveDraft.entries())out+='<circle data-curve-point="'+i+'" cx="'+x(p.x)+'" cy="'+y(p.y)+'" r="'+(i===curvePoint?7:5)+'" fill="'+(i===curvePoint?'#f0ddff':'#a78bfa')+'" stroke="#fff" stroke-width=".8"/>';
 svg.innerHTML=out;const p=curveDraft[curvePoint];if(!p)return;
 $('#curveX').value=Math.round(p.x*1000)/10;$('#curveY').value=Math.round(p.y*100);$('#curveX').disabled=curvePoint===0||curvePoint===curveDraft.length-1;$('#curveRemovePoint').disabled=$('#curveX').disabled;$('#curveStatus').textContent=curveDirty?'Brouillon non appliqué':'Courbe à éditer';
}
function editCurvePoint(x,y){
 const p=curveDraft[curvePoint],lo=curveDraft[curvePoint-1]?.x??0,hi=curveDraft[curvePoint+1]?.x??1;
 const margin=Math.min(.0001,(hi-lo)/3);p.x=curvePoint===0?0:curvePoint===curveDraft.length-1?1:Math.max(lo+margin,Math.min(hi-margin,x));p.y=Math.max(0,Math.min(1,y));curveDirty=true;drawFreeCurve();
}
function curveCoordinates(e){const svg=$('#curveGraph'),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());return {x:Math.max(0,Math.min(1,(p.x-42)/580)),y:Math.max(0,Math.min(1,(172-p.y)/156))};}
function applyFreeCurve(clear=false){
 try{const refs=selectedClipRefs();if(!refs.length)return;const key=curveKey(),changes=clear?refs:window.BoomifyCurves.plan(refs,curveDraft);if(playing)stop();
 for(const {clip,automation} of changes){if(clear)delete clip[key];else clip[key]=automation;}
 curveDraft=null;curveDirty=false;markChange();renderAll();toast(clear?'Automation retirée.':'Courbe libre appliquée.');
 }catch(e){toast(e.message);}
}
function renderVolumeAutomation(){
 const refs=selectedClipRefs();if(!refs.length)return '';
 return '<div class="editor-actions" style="flex-basis:100%;flex-wrap:wrap"><strong>Auto volume · '+refs.length+' clip(s)</strong><select id="volumeShape" aria-label="Forme"><option value="up">Ascendant</option><option value="down">Descendant</option><option value="updown">Ascendant + descendant</option><option value="constant">Constant</option></select><label for="volumeStart">Départ %</label><input id="volumeStart" type="number" min="0" max="100" value="0" style="width:65px"><label for="volumeEnd">Cible / pic %</label><input id="volumeEnd" type="number" min="0" max="100" value="100" style="width:65px"><button id="applyVolumeAutomation">Appliquer</button><button id="resetVolumeAutomation">Retirer auto volume</button></div>';
}
function applyVolumeAutomation(reset=false){
 const refs=selectedClipRefs();if(!refs.length)return;
 if(playing)stop();
 if(reset){for(const {clip} of refs)delete clip.volumeAutomation;}
 else{const shape=$('#volumeShape').value;let start=acidParam(Number($('#volumeStart').value),0,0,100)/100,end=acidParam(Number($('#volumeEnd').value),100,0,100)/100;
 if(shape==='up'||shape==='updown'){[start,end]=[Math.min(start,end),Math.max(start,end)];}
 if(shape==='down'){[start,end]=[Math.max(start,end),Math.min(start,end)];}
 if(shape==='constant')end=start;
 for(const {clip,automation} of planVolumeAutomation(refs,start,end,shape))clip.volumeAutomation=automation;}
 markChange();renderAll();toast(reset?'Auto volume retiré.':'Auto volume appliqué.');
}
document.addEventListener('click',e=>{if(e.target.id==='applyDjFx')applyDjAutomation(false);if(e.target.id==='resetDjFx')applyDjAutomation(true);});
function syncDjAutomationControls(){const a=selectedClipRefs()[0]?.clip.djAutomation;if(!a||!$('#djKind'))return;$('#djKind').value=a.kind;$('#djShape').value=a.shape;$('#djStart').value=Math.round(a.start*100);$('#djEnd').value=Math.round(a.end*100);}
let leadDesignerOpen=true;
function leadCustom(t){return t.leadDesigners?.[t.inst]||{};}
function renderLeadDesigner(t){
 if(t.type!=='synth'||!window.BoomifyLeads.supports(t.inst))return '';
 const s=window.BoomifyLeads.settings(t.inst,leadCustom(t));
 const wave=window.BoomifyLeads.waves.map(v=>'<option value="'+v+'" '+(v===s.wave?'selected':'')+'>'+v+'</option>').join('');
 const controls=Object.entries(window.BoomifyLeads.controls).map(([key,[min,max,step,label]])=>'<div class="control-group"><label for="lead_'+key+'">'+label+'</label><input id="lead_'+key+'" data-lead-param="'+key+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+s[key]+'"><span class="val" id="lead_'+key+'Val">'+s[key]+'</span></div>').join('');
 return '<details id="leadDesigner" '+(leadDesignerOpen?'open':'')+' style="flex-basis:100%"><summary>◆ Lead Designer — '+esc(t.inst)+'</summary><div style="display:flex;flex-wrap:wrap;gap:12px;margin:8px 0"><label>Onde <select id="leadWave">'+wave+'</select></label>'+controls+'</div><button class="btn small" id="previewLead">▶ Écouter C4</button> <button class="btn small" id="resetLead">Réglages d’origine</button><p class="help">Pitch attaque : montée ou descente vers la note MIDI. Réglages indépendants par modèle. À toi de composer les notes.</p></details>';
}
function setLeadParam(t,key,value){
 if(!t||t.type!=='synth'||!window.BoomifyLeads.supports(t.inst))return;
 const s=window.BoomifyLeads.settings(t.inst,{...leadCustom(t),[key]:value});
 t.leadDesigners={...t.leadDesigners,[t.inst]:{...leadCustom(t),[key]:s[key]}};
 return s[key];
}
function renderSidechain(t){
 if(t.type==='drum')return '';
 const s=window.BoomifySidechain.settings(t.sidechain),drums=project.tracks.filter(p=>p.type==='drum');
 const options='<option value="any" '+(s.source==='any'?'selected':'')+'>Tous les kicks audibles</option>'+drums.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===s.source?'selected':'')+'>'+esc(p.name)+'</option>').join('')+((s.source!=='any'&&!drums.some(p=>p.id===s.source))?'<option value="'+esc(s.source)+'" selected>Piste source absente</option>':'');
 return '<details id="sidechainPanel" style="flex-basis:100%" '+(s.enabled?'open':'')+'><summary>Sidechain kick → '+(s.enabled?'ON':'OFF')+'</summary><div class="editor-actions" style="flex-wrap:wrap"><label><input id="scEnabled" type="checkbox" '+(s.enabled?'checked':'')+'> Activer</label><label>Source <select id="scSource">'+options+'</select></label><label>Réduction % <input id="scDepth" type="number" min="0" max="100" value="'+s.depth+'" style="width:65px"></label><label>Retour ms <input id="scRelease" type="number" min="20" max="800" value="'+s.release+'" style="width:65px"></label><button class="btn small" id="applySidechain">Appliquer</button><span class="help">Déclenché par les notes kick, pas par détection audio.</span></div></details>';
}
function applySidechain(){
 const t=selectedTrack();if(!t||t.type==='drum')return;
 const prev=window.BoomifySidechain.settings(t.sidechain),resume=playing,pos=currentPlayStep();
 const read=(id,fallback)=>$('#'+id).value===''?fallback:Number($('#'+id).value);
 const next=window.BoomifySidechain.settings({enabled:$('#scEnabled').checked,source:$('#scSource').value,depth:read('scDepth',prev.depth),release:read('scRelease',prev.release)});
 if(resume)stop();t.sidechain=next;markChange();renderFx();if(resume){transportStep=clampTransportStep(pos);start();}toast(next.enabled?'Sidechain activé.':'Sidechain désactivé.');
}
let expressionKind='pitch';
function renderExpression(){
 const refs=selectedClipRefs();if(!refs.length)return '';
 const kind=expressionKind,a=refs.find(r=>kind!=='pitch'||r.track.type==='synth')?.clip[kind+'Automation'],pitch=kind==='pitch',shape=a?.shape||'up';
 return '<details style="flex-basis:100%" open><summary>Automation expressive — '+refs.length+' clip(s)</summary><div class="editor-actions" style="flex-wrap:wrap"><select id="expressionKind"><option value="pitch" '+(pitch?'selected':'')+'>Pitch MIDI (demi-tons)</option><option value="saturation" '+(!pitch?'selected':'')+'>Mix saturation (%)</option></select><select id="expressionShape">'+[['up','Ascendant'],['down','Descendant'],['updown','Montée + descente'],['constant','Constant']].map(([v,l])=>'<option value="'+v+'" '+(v===shape?'selected':'')+'>'+l+'</option>').join('')+'</select><label>Départ <input id="expressionStart" type="number" min="'+(pitch?-24:0)+'" max="'+(pitch?24:100)+'" step="1" value="'+(a?.start??0)+'" style="width:65px"></label><label>Cible / pic <input id="expressionEnd" type="number" min="'+(pitch?-24:0)+'" max="'+(pitch?24:100)+'" step="1" value="'+(a?.end??(pitch?12:100))+'" style="width:65px"></label><button class="btn small" id="applyExpression">Appliquer</button><button class="btn small" id="resetExpression">Retirer</button><span class="help">'+(pitch?'Synthés MIDI uniquement. Courbe continue sur les notes tenues.':'Dosage d’un étage de saturation parallèle supplémentaire, tous types de pistes.')+'</span></div></details>';
}
function applyExpression(reset){
 const kind=expressionKind,refs=selectedClipRefs().filter(r=>kind!=='pitch'||r.track.type==='synth');
 if(!refs.length){toast('Sélectionne un clip compatible.');return;}
 try{
 const start=$('#expressionStart').value,end=$('#expressionEnd').value;
 const changes=reset?refs:window.BoomifyExpression.plan(refs,kind,start===''?NaN:Number(start),end===''?NaN:Number(end),$('#expressionShape').value);
 if(playing)stop();
 for(const {clip,automation} of changes){if(reset)delete clip[kind+'Automation'];else clip[kind+'Automation']=automation;}
 markChange();renderAll();toast(reset?'Automation retirée.':'Automation appliquée.');
 }catch(e){toast(e.message);}
}
let mixBand=0,mixPanelOpen=false,mixerOpen=false,mixDrawTime=0,mixDrag=null;
const mixX=f=>34+530*Math.log10(f/20)/3,mixY=db=>110-Math.max(-24,Math.min(24,db))*4;
function renderChannelStrip(t){
 const e=window.BoomifyChannelStrip.eqSettings(t.parametricEQ),c=window.BoomifyChannelStrip.compSettings(t.trackCompressor),b=e.bands[mixBand];
 const num=(id,label,min,max,step,value)=>'<label>'+label+' <input id="'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" style="width:74px"></label>';
 return '<details id="channelStrip" '+(mixPanelOpen?'open':'')+' style="flex-basis:100%"><summary>◆ EQ paramétrique & compression — piste entière</summary><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start"><div style="flex:1;min-width:260px;max-width:680px"><label><input id="peqEnabled" type="checkbox" '+(e.enabled?'checked':'')+'> EQ 5 bandes</label><svg id="peqGraph" viewBox="0 0 580 224" style="width:100%;display:block;background:#111b26;touch-action:none;border-radius:6px" aria-label="Courbe EQ paramétrique"></svg><div class="editor-actions" style="flex-wrap:wrap"><label>Bande <select id="peqBand">'+e.bands.map((v,i)=>'<option value="'+i+'" '+(i===mixBand?'selected':'')+'>'+(i+1)+'</option>').join('')+'</select></label>'+num('peqFrequency','Hz',20,20000,1,b.frequency)+num('peqGain','Gain dB',-18,18,.1,b.gain)+num('peqQ','Q',.2,12,.1,b.q)+'<button class="btn small" id="peqReset">Remettre à plat</button></div><p class="help">Déplace les points pour régler fréquence et gain. Spectre gris : signal de piste après fader. EQ indépendant des trois bandes rapides.</p></div><fieldset style="border:1px solid #405268;border-radius:8px;max-width:360px"><legend>Compresseur</legend><label><input id="tcEnabled" type="checkbox" '+(c.enabled?'checked':'')+'> Activer</label><div class="editor-actions" style="flex-wrap:wrap">'+num('tcThreshold','Seuil dB',-60,0,1,c.threshold)+num('tcRatio','Ratio',1,20,.1,c.ratio)+num('tcAttack','Attack ms',1,100,1,c.attack)+num('tcRelease','Release ms',10,1000,5,c.release)+num('tcKnee','Knee dB',0,40,1,c.knee)+num('tcMakeup','Make-up dB',-12,18,.5,c.makeup)+'</div><p>Réduction : <span id="tcReduction">— dB</span></p><p class="help">Après les effets de clip et de piste, avant pan/sidechain/fader.</p></fieldset></div></details>';
}
function drawChannelEQ(t=selectedTrack(),node=liveNetwork?.nodes.get(t?.id)){
 const svg=$('#peqGraph');if(!svg||!t)return;
 const e=window.BoomifyChannelStrip.eqSettings(t.parametricEQ),rate=ctx?.sampleRate||44100;
 let out='';
 for(const f of [20,50,100,200,500,1000,2000,5000,10000,20000]){const x=mixX(f);out+='<path d="M'+x+' 14V206" stroke="#304050" opacity=".8"/><text x="'+x+'" y="220" font-size="9" text-anchor="middle" fill="#a5b4c5">'+(f>=1000?f/1000+'k':f)+'</text>';}
 for(const db of [-24,-12,0,12,24]){const y=mixY(db);out+='<path d="M34 '+y+'H564" stroke="#415366" opacity="'+(db===0?1:.5)+'"/><text x="29" y="'+(y+3)+'" font-size="9" text-anchor="end" fill="#a5b4c5">'+db+'</text>';}
 if(node?.trackAnalyser&&ctx){const an=node.trackAnalyser,values=node.spectrum||(node.spectrum=new Float32Array(an.frequencyBinCount));an.getFloatFrequencyData(values);let path='M34 206';for(let i=0;i<=180;i++){const f=20*1000**(i/180),bin=Math.min(values.length-1,Math.max(0,Math.round(f*an.fftSize/rate))),v=values[bin],db=Number.isFinite(v)?Math.max(-90,Math.min(0,v)):-90;path+=' L'+mixX(f).toFixed(2)+' '+(206-(db+90)/90*192).toFixed(2);}out+='<path d="'+path+' L564 206Z" fill="#8293a8" opacity=".25"/>';}
 let curve='';for(let i=0;i<=180;i++){const f=20*1000**(i/180);curve+=(i?'L':'M')+mixX(f).toFixed(2)+' '+mixY(window.BoomifyChannelStrip.response(e,f,rate)).toFixed(2)+' ';}
 out+='<path d="'+curve+'" fill="none" stroke="#b6a3ff" stroke-width="2.5"/>';
 e.bands.forEach((b,i)=>{out+='<circle data-peq-point="'+i+'" cx="'+mixX(b.frequency)+'" cy="'+mixY(b.gain)+'" r="'+(i===mixBand?7:5)+'" fill="'+(e.enabled?'#b6a3ff':'#708094')+'" stroke="#fff" stroke-width="1" style="cursor:grab"/>';});
 svg.innerHTML=out;
 const reduction=$('#tcReduction');if(reduction)reduction.textContent=node?.channelStrip?.enabled?Number(node.channelStrip.compressor.reduction||0).toFixed(1)+' dB':'— dB';
}
function renderMixerOverview(){
 const rows=project.tracks.map(t=>'<div style="display:flex;gap:8px;align-items:center;min-height:30px"><button class="btn small" data-mix-select="'+esc(t.id)+'" style="width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'+(t.id===selection.trackId?'outline:1px solid #b6a3ff':'')+'">'+esc(t.name)+'</button><button class="mini '+(t.mute?'active m':'')+'" data-mix-mute="'+esc(t.id)+'">M</button><button class="mini '+(t.solo?'active s':'')+'" data-mix-solo="'+esc(t.id)+'">S</button><input type="range" min="0" max="100" value="'+Math.round(t.vol*100)+'" data-mix-vol="'+esc(t.id)+'" aria-label="Volume '+esc(t.name)+'" style="width:90px"><span data-mix-pct="'+esc(t.id)+'" style="width:38px">'+Math.round(t.vol*100)+'%</span><div style="height:8px;background:#1a2532;flex:1;min-width:45px;max-width:150px;border-radius:3px;overflow:hidden"><div data-mix-meter="'+esc(t.id)+'" style="height:100%;width:0%;background:#71c5a1"></div></div><span data-mix-db="'+esc(t.id)+'" style="width:66px">— dBFS</span></div>').join('');
 return '<details id="mixerOverview" '+(mixerOpen?'open':'')+' style="flex-basis:100%"><summary>◆ Console — toutes les pistes</summary><div style="max-height:300px;overflow:auto">'+rows+'</div><p class="help">Crête instantanée après fader (analyse mono du signal stéréo).</p></details>';
}
function syncMixerOverview(){
 for(const t of project.tracks){const id=CSS.escape(t.id),vol=document.querySelector('[data-mix-vol="'+id+'"]'),pct=document.querySelector('[data-mix-pct="'+id+'"]');if(vol)vol.value=Math.round(t.vol*100);if(pct)pct.textContent=Math.round(t.vol*100)+'%';for(const key of ['mute','solo']){const el=document.querySelector('[data-mix-'+key+'="'+id+'"]');if(el){el.classList.toggle('active',!!t[key]);el.classList.toggle(key==='mute'?'m':'s',!!t[key]);}}}
}
function updateMixerMeters(force=false){
 const now=performance.now();if(!force&&now-mixDrawTime<85)return;mixDrawTime=now;
 if(viewPrefs.workspaceTab==='mix'&&editorVisible&&$('#channelStrip')?.open)drawChannelEQ();
 if((viewPrefs.workspaceTab!=='mix'||!editorVisible||!$('#mixerOverview')?.open)&&!force)return;
 for(const t of project.tracks){const node=liveNetwork?.nodes.get(t.id),meter=node?.trackAnalyser?window.BoomifyChannelStrip.meter(node.trackAnalyser,node.trackMeter):null,id=CSS.escape(t.id),fill=document.querySelector('[data-mix-meter="'+id+'"]'),label=document.querySelector('[data-mix-db="'+id+'"]');if(meter)node.trackMeter=meter.buffer;const peak=meter?.peak||0,db=peak>0?20*Math.log10(peak):-Infinity;if(fill){fill.style.width=Math.max(0,Math.min(100,(db+60)/60*100))+'%';fill.style.background=peak>=1?'#e26f69':peak>.7?'#e2af62':'#71c5a1';}if(label)label.textContent=(Number.isFinite(db)?db.toFixed(1):'−∞')+' dBFS';}
}
function updateChannelSettings(t,key,value){
 const m=window.BoomifyChannelStrip;
 if(key.startsWith('peq')){const e=m.eqSettings(t.parametricEQ);if(key==='peqEnabled')e.enabled=value;else{const field={peqFrequency:'frequency',peqGain:'gain',peqQ:'q'}[key];if(!field)return;e.bands[mixBand][field]=value;}t.parametricEQ=m.eqSettings(e);}
 else{const c=m.compSettings(t.trackCompressor),field={tcEnabled:'enabled',tcThreshold:'threshold',tcRatio:'ratio',tcAttack:'attack',tcRelease:'release',tcKnee:'knee',tcMakeup:'makeup'}[key];if(!field)return;c[field]=value;t.trackCompressor=m.compSettings(c);}
 const node=liveNetwork?.nodes.get(t.id);if(node?.channelStrip)m.sync(node.channelStrip,t);
 markChange('channel-'+t.id+'-'+key);drawChannelEQ(t);
}
let personalPresetOpen=false,personalPresetId='',personalPresets=null;
function presetAPI(){return {channel:window.BoomifyChannelStrip,leads:window.BoomifyLeads,kicks:window.BoomifyKicks,rumble:window.BoomifyRumble,instruments:INSTRUMENT_CHOICES.map(([id])=>id)};}
function loadPersonalPresets(){if(personalPresets!==null)return personalPresets;try{personalPresets=window.BoomifySoundPresets.read(localStorage,presetAPI());}catch(e){personalPresets=[];toast('Bibliothèque de presets indisponible : '+e.message);}return personalPresets;}
function renderPersonalPresets(t){
 const list=loadPersonalPresets().filter(p=>p.type===t.type);if(!list.some(p=>p.id===personalPresetId))personalPresetId=list[0]?.id||'';
 return '<details id="personalPresets" '+(personalPresetOpen?'open':'')+' style="flex-basis:100%"><summary>◆ Mes presets — '+list.length+' compatible(s)</summary><div class="editor-actions" style="flex-wrap:wrap"><label>Nom <input id="personalPresetName" maxlength="80" placeholder="Mon kick, ma basse…" style="width:160px"></label><button class="btn small" id="savePersonalPreset">Sauver les réglages</button><select id="personalPresetSelect" aria-label="Preset personnel" '+(!list.length?'disabled':'')+'>'+list.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===personalPresetId?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select><button class="btn small" id="applyPersonalPreset" '+(!list.length?'disabled':'')+'>Charger</button><button class="btn small danger" id="deletePersonalPreset" '+(!list.length?'disabled':'')+'>Supprimer</button></div><p class="help">Bibliothèque locale, commune aux projets. Sauve le timbre natif, EQ, compresseur et effets de piste ; jamais les notes, samples, volume, pan ou routage. Les effets locaux aux clips restent inchangés.</p></details>';
}
function changePersonalPreset(action){
 const t=selectedTrack();if(!t)return;
 const m=window.BoomifySoundPresets,list=loadPersonalPresets(),api=presetAPI(),id=$('#personalPresetSelect')?.value||personalPresetId;
 try{
  if(action==='save'){const p=m.create(uid(),$('#personalPresetName').value,t,api),next=[...list,p];m.write(localStorage,next);personalPresets=next;personalPresetId=p.id;renderFx();toast('Preset sauvegardé : '+p.name);}
  else{const p=list.find(p=>p.id===id);if(!p)return;
   if(action==='delete'){if(!confirm('Supprimer le preset « '+p.name+' » ?'))return;const next=list.filter(x=>x.id!==id);m.write(localStorage,next);personalPresets=next;personalPresetId='';renderFx();toast('Preset supprimé.');}
   else{const replacement=m.apply(t,p,api);if(playing)stop();for(const key of Object.keys(t))if(!Object.hasOwn(replacement,key))delete t[key];Object.assign(t,replacement);markChange();renderAll();toast('Preset chargé : '+p.name);}
  }
 }catch(e){toast('Preset : '+e.message);}
}
function renderFx(){const track=selectedTrack();if(!track){$('#fxStrip').innerHTML='<div class="no-selection">Ajoute ou sélectionne une piste.</div>';syncWorkspaceTabs();return;}const c=fxSelectedClip(),scope=renderFxScope(c),t=fxScope==='clip'&&c?effectiveClipFx(track,c):track;$('#fxStrip').innerHTML=`<div class="workspace-pane" data-workspace-pane="automation"><h3>Automations de clips</h3>${!selectedClipRefs().length?'<p class="help">Sélectionne un ou plusieurs clips dans l’arrangement pour appliquer une courbe.</p>':''}${renderFreeCurves()}${renderVolumeAutomation()}${renderDjAutomation()}${renderExpression()}</div><div class="workspace-pane" data-workspace-pane="mix"><h3>Mixage de la piste</h3><div class="editor-actions"><button class="btn small accent" id="autoMixBtn">Mix automatique</button></div><div class="control-group"><label for="fxVolume">Volume piste</label><input id="fxVolume" type="range" min="0" max="100" value="${Math.round(t.vol*100)}"/><span class="val" id="fxVolumeVal">${Math.round(t.vol*100)}%</span></div><div class="control-group"><label for="fxPan">Pan piste</label><input id="fxPan" type="range" min="-100" max="100" value="${Math.round(t.pan*100)}"/><span class="val" id="fxPanVal">${Math.round(t.pan*100)}</span></div>${renderChannelStrip(track)}${renderMixerOverview()}${renderSidechain(track)}<button class="btn small" id="exportStemBtn" title="Exporter la piste sélectionnée en WAV aligné au début du projet, avec ses effets, sans mastering ni normalisation ; mute/solo de la piste ignorés">⇩ WAV piste</button></div><div class="workspace-pane" data-workspace-pane="effects"><h3>Effets de piste ou de clip</h3>${scope}<div class="control-group"><label for="fxCutoff">Filter</label><input id="fxCutoff" type="range" min="0" max="100" value="${Math.round(Math.log(t.cutoff/120)/Math.log(20000/120)*100)}"/><span class="val" id="fxCutoffVal">${Math.round(t.cutoff)} Hz</span></div><div class="control-group"><label for="fxDrive">Drive</label><input id="fxDrive" type="range" min="0" max="100" value="${Math.round(t.drive)}"/><span class="val" id="fxDriveVal">${t.drive}%</span></div>${t.type==='synth'&&t.inst==='acid'?`<div class="control-group"><label for="acidResonance">Résonance 303 (piste)</label><input id="acidResonance" type="range" min="0" max="20" step="1" value="${acidParam(t.acidResonance,12,0,20)}"/><span class="val" id="acidResonanceVal">${acidParam(t.acidResonance,12,0,20)}</span></div><div class="control-group"><label for="acidPeak">Pic enveloppe 303 (piste)</label><input id="acidPeak" type="range" min="550" max="8000" step="50" value="${acidParam(t.acidPeak,2800,550,8000)}"/><span class="val" id="acidPeakVal">${acidParam(t.acidPeak,2800,550,8000)} Hz</span></div>`:''}${[['eqLow','Graves'],['eqMid','Médiums'],['eqHigh','Aigus']].map(([key,label])=>`<div class="control-group"><label for="${key}">${label} EQ</label><input id="${key}" type="range" min="-12" max="12" step="1" value="${eqGain(t[key])}"/><span class="val" id="${key}Val">${eqGain(t[key])} dB</span></div>`).join('')}${renderPlugins(t)}</div><div class="workspace-pane" data-workspace-pane="sound"><h3>Instrument & presets</h3>${track.type==='synth'?'<label>Instrument <select id="workspaceInstrument">'+instrumentOptions(track.inst)+'</select></label>':track.type==='drum'?'<p class="help">Le Kick Designer, le rumble et les pads se règlent dans Édition.</p>':'<p class="help">Les samples et le Vocal Lab se trouvent dans Édition.</p>'}<div class="editor-actions"><button class="btn small accent" id="importSoundSettings">Importer réglages JSON</button></div>${renderBassDesigner(track)}${renderLeadDesigner(track)}${renderPersonalPresets(track)}<div class="editor-actions workspace-track-actions"><button class="btn small" id="duplicateTrack">Dupliquer la piste</button><button class="btn small danger" id="removeTrack">Retirer piste</button></div></div>`;syncDjAutomationControls();syncWorkspaceTabs();drawFreeCurve();if(viewPrefs.workspaceTab==='mix')drawChannelEQ(track);}
function drawWaveform(t){const canvas=$('#sampleWave');if(!canvas||!t.buffer)return;const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,ch=t.buffer.getChannelData(0);c.clearRect(0,0,w,h);c.fillStyle='#12212f';c.fillRect(0,0,w,h);c.strokeStyle='#e3a5ce';c.lineWidth=1;for(let x=0;x<w;x++){let a=Math.floor(x/w*ch.length),b=Math.min(ch.length,Math.floor((x+1)/w*ch.length));let min=1,max=-1;let jump=Math.max(1,Math.floor((b-a)/40));for(let k=a;k<b;k+=jump){let v=ch[k];if(v<min)min=v;if(v>max)max=v;}c.beginPath();c.moveTo(x,h/2-min*h*.43);c.lineTo(x,h/2-max*h*.43);c.stroke();}}
function waveformPath(buffer){let ch=buffer.getChannelData(0),s=[];for(let x=0;x<200;x++){let a=Math.floor(x/200*ch.length),b=Math.min(ch.length,Math.floor((x+1)/200*ch.length));let max=0,step=Math.max(1,Math.floor((b-a)/18));for(let i=a;i<b;i+=step)max=Math.max(max,Math.abs(ch[i]));s.push(`M${x} ${23-max*20}L${x} ${23+max*20}`);}return s.join('');}
function midiClipSteps(c){return Math.max(1,Math.min(64,Number(c?.bars)||1))*16;}
const mergeClipAutomation=(clips,key)=>{const a=clips[0][key];if(!a)return clips.every(c=>!c[key])?{ok:true}:{ok:false};const fields=["kind","shape","start","end"];const total=clips.reduce((n,c)=>n+c.bars,0),from=a.from??0,to=clips[clips.length-1][key]?.to??1;let offset=0;for(const c of clips){const v=c[key];if(!v||fields.some(k=>v[k]!==a[k])||JSON.stringify(v.points??null)!==JSON.stringify(a.points??null))return {ok:false};const expectedFrom=from+(to-from)*offset/total;offset+=c.bars;const expectedTo=from+(to-from)*offset/total;if(Math.abs((v.from??0)-expectedFrom)>1e-6||Math.abs((v.to??1)-expectedTo)>1e-6)return {ok:false};}return {ok:true,value:{...JSON.parse(JSON.stringify(a)),from,to}};};
function mergeMidiClips(refs){
 if(refs.length<2||refs.some(r=>r.track.type!=='synth'||r.track.id!==refs[0].track.id))return null;
 const clips=refs.map(r=>r.clip).sort((a,b)=>a.start-b.start);
 const fxKey=c=>JSON.stringify(Object.entries(c.fxOverrides||{}).sort(([a],[b])=>a.localeCompare(b)));if(clips.some(c=>fxKey(c)!==fxKey(clips[0])))return null;
 let end=clips[0].start,notes=[],sweeps=[];
 for(const c of clips){
  if(c.start!==end||!Number.isInteger(c.bars)||c.bars<1)return null;
  const offset=(c.start-clips[0].start)*16;
  for(const n of c.notes||[])if(n.step>=0&&n.step<c.bars*16)notes.push({...n,step:offset+n.step,length:Math.min(n.length,c.bars*16-n.step)});
  for(let i=0;i<c.bars;i++)sweeps.push(JSON.parse(JSON.stringify(c.acidSweeps?c.acidSweeps[i]??null:c.acidSweep??null)));
  end+=c.bars;
 }
 if(end-clips[0].start>8)return null;
 const volume=mergeClipAutomation(clips,'volumeAutomation'),dj=mergeClipAutomation(clips,'djAutomation'),pitch=mergeClipAutomation(clips,'pitchAutomation'),sat=mergeClipAutomation(clips,'saturationAutomation'),filter=mergeClipAutomation(clips,'filterAutomation');if(!volume.ok||!dj.ok||!pitch.ok||!sat.ok||!filter.ok)return null;
 return {id:clips[0].id,start:clips[0].start,bars:end-clips[0].start,notes,acidSweeps:sweeps,...(volume.value?{volumeAutomation:volume.value}:{}),...(dj.value?{djAutomation:dj.value}:{}),...(pitch.value?{pitchAutomation:pitch.value}:{}),...(sat.value?{saturationAutomation:sat.value}:{}),...(filter.value?{filterAutomation:filter.value}:{}),...(clips[0].fxOverrides?{fxOverrides:{...clips[0].fxOverrides}}:{})};
}
const splitMidiClip=(c,cuts,newId)=>{const bounds=[0,...cuts,c.bars];return bounds.slice(0,-1).map((from,i)=>{const to=bounds[i+1],a=from*16,b=to*16;const part=JSON.parse(JSON.stringify(c));part.id=i?newId():c.id;part.start=c.start+from;part.bars=to-from;part.notes=(c.notes||[]).flatMap(n=>{const lo=Math.max(a,n.step),hi=Math.min(b,n.step+n.length);return hi>lo?[{...n,step:lo-a,length:hi-lo}]:[]});if(c.acidSweeps)part.acidSweeps=part.acidSweeps.slice(from,to);if(c.volumeAutomation){const v=c.volumeAutomation,lo=v.from??0,hi=v.to??1;part.volumeAutomation={...part.volumeAutomation,from:lo+(hi-lo)*from/c.bars,to:lo+(hi-lo)*to/c.bars};}if(c.djAutomation){const v=c.djAutomation,lo=v.from??0,hi=v.to??1;part.djAutomation={...v,from:lo+(hi-lo)*from/c.bars,to:lo+(hi-lo)*to/c.bars};}for(const key of ['pitchAutomation','saturationAutomation','filterAutomation'])if(c[key]){const v=c[key],lo=v.from??0,hi=v.to??1;part[key]={...part[key],from:lo+(hi-lo)*from/c.bars,to:lo+(hi-lo)*to/c.bars};}return part;});};
function splitSelectedMidi(all=false){const refs=selectedClipRefs();if(refs.length!==1||refs[0].track.type!=='synth'||refs[0].clip.bars<2)return;const {track,clip}=refs[0];let cuts;if(all)cuts=Array.from({length:clip.bars-1},(_,i)=>i+1);else{const value=prompt('Couper après combien de mesures ? (1 à '+(clip.bars-1)+')','1');if(value===null)return;const cut=Number(value);if(!Number.isInteger(cut)||cut<1||cut>=clip.bars){toast('Mesure de coupe invalide.');return;}cuts=[cut];}const parts=splitMidiClip(clip,cuts,uid);if(playing)stop();track.clips=track.clips.flatMap(c=>c.id===clip.id?parts:[c]);clipSelection=new Set(parts.map(c=>c.id));selection={trackId:track.id,clipId:parts[0].id};markChange();renderAll();toast(parts.length+' blocs MIDI créés.');}
function mergeSelectedMidi(){
 const refs=selectedClipRefs(),merged=mergeMidiClips(refs);
 if(!merged){toast('Sélectionne 2 à 8 mesures MIDI contiguës sur une seule piste avec les mêmes effets locaux et automations compatibles.');return;}
 if(playing)stop();
 const t=refs[0].track,ids=new Set(refs.map(r=>r.clip.id));
 t.clips=t.clips.filter(c=>!ids.has(c.id));t.clips.push(merged);
 clipSelection=new Set([merged.id]);selection={trackId:t.id,clipId:merged.id};
 markChange();renderAll();toast(merged.bars+' mesures fusionnées. Étire les notes entre les mesures.');
}
function selectedClipRefs(){
 const ids=new Set(clipSelection);
 let matches=project.tracks.flatMap(t=>t.clips.filter(c=>ids.has(c.id)).map(c=>({track:t,clip:c})));
 if(!matches.length&&selection.clipId)matches=project.tracks.flatMap(t=>t.clips.filter(c=>c.id===selection.clipId).map(c=>({track:t,clip:c})));
 return matches;
}
function selectClip(tid,cid,mode='single',preserveTimeline=false){
 const refs=selectedClipRefs(),ids=new Set(refs.map(ref=>ref.clip.id));
 if(mode==='toggle'){
  if(ids.has(cid))ids.delete(cid);else ids.add(cid);
 }else if(mode==='range'){
  const anchor=selectedClip(),track=trackById(tid),target=track?.clips.find(c=>c.id===cid);
  if(anchor&&selection.trackId===tid&&target){
   const a=Math.min(anchor.start,target.start),b=Math.max(anchor.start,target.start);
   ids.clear();for(const c of track.clips)if(c.start>=a&&c.start<=b)ids.add(c.id);
  }else ids.add(cid);
 }else{ids.clear();if(cid)ids.add(cid);}
 clipSelection=ids;
 if(ids.has(cid)){selection={trackId:tid,clipId:cid};}
 else{const remaining=project.tracks.flatMap(t=>t.clips.filter(c=>ids.has(c.id)).map(c=>({tid:t.id,cid:c.id})))[0];
  selection=remaining?{trackId:remaining.tid,clipId:remaining.cid}:{trackId:tid,clipId:null};}
 renderAll(preserveTimeline);
}
function copySelectedClips(){
 const refs=selectedClipRefs();clipClipboard=window.BoomifyClipOps.buildClipboard(project.tracks,refs.map(x=>x.clip.id));
 if(!clipClipboard){toast('Sélectionne au moins un clip à copier.');return false;}
 pasteMode=false;renderSelectionActions();
 toast(clipClipboard.items.length+' clip(s) copié(s). Clique sur Coller puis choisis une mesure.');return true;
}
function setPasteMode(open){
 if(open&&!clipClipboard){toast('Commence par copier un ou plusieurs clips.');return;}
 pasteMode=!!open;renderSelectionActions();
 if(pasteMode)toast('Clique sur la mesure et la piste où coller. Échap pour annuler.');
}
function pasteGroupAt(group,row,start){
 const result=window.BoomifyClipOps.planPaste(group,project.tracks,row,start,project.bars);
 if(!result.ok){toast(result.reason);return false;}
 const inserted=[];
 for(const entry of result.insertions){
  const c={...entry.clip,id:uid()};
  trackById(entry.trackId).clips.push(c);
  inserted.push({trackId:entry.trackId,clipId:c.id});
 }
 clipSelection=new Set(inserted.map(x=>x.clipId));
 selection={trackId:inserted[0].trackId,clipId:inserted[0].clipId};
 pasteMode=false;markChange();renderAll();
 toast(inserted.length+' clip(s) collé(s) à partir de la mesure '+(start+1)+'.');return true;
}

function getLaneBar(lane,clientX){const rect=lane.getBoundingClientRect();return Math.max(0,Math.min(project.bars-1,Math.floor((clientX-rect.left)/(rect.width/project.bars))));}
function addTrack(type){const label=type==='drum'?'DRUM RACK':type==='audio'?'SAMPLE AUDIO':'NOUVEAU SYNTHÉ';const t=type==='drum'?freshDrumTrack(label):makeTrack(type,label);project.tracks.push(t);clipSelection.clear();selection={trackId:t.id,clipId:null};renderAll();markChange();toast('Piste ajoutée. Clique sur une mesure pour créer un clip.');}
function duplicateSelected(){const group=window.BoomifyClipOps.buildClipboard(project.tracks,selectedClipRefs().map(x=>x.clip.id));if(!group)return;pasteGroupAt(group,group.anchorRow,group.maxEnd);}
function deleteSelected(){const refs=selectedClipRefs();if(!refs.length)return;if(refs.length>1&&!confirm('Supprimer les '+refs.length+' clips sélectionnés ?'))return;const ids=new Set(refs.map(x=>x.clip.id));for(const t of project.tracks)t.clips=t.clips.filter(c=>!ids.has(c.id));clipSelection.clear();selection.clipId=null;markChange();renderAll();}
function clearSelected(){const t=selectedTrack(),c=selectedClip();if(!c||!t)return;if(t.type==='drum'){c.hits=freshHits();delete c.kickPitches;}else if(t.type==='synth')c.notes=[];markChange();renderAll();}

// Audio: all scheduling uses the AudioContext clock, not setTimeout timing.
function makeDistortion(k){const n=1024,curve=new Float32Array(n),amount=k/100*160;for(let i=0;i<n;i++){let x=i*2/(n-1)-1;curve[i]=amount?(3+amount)*x*20*Math.PI/180/(Math.PI+amount*Math.abs(x)):x;}return curve;}
function eqGain(value){return typeof value==='number'&&Number.isFinite(value)?Math.max(-12,Math.min(12,value)):0;}
function createTrackEQ(ac,t){
 return [['lowshelf',150,'eqLow'],['peaking',1000,'eqMid'],['highshelf',6000,'eqHigh']].map(([type,hz,key])=>{
  const node=ac.createBiquadFilter();node.type=type;node.frequency.value=hz;node.Q.value=.8;node.gain.value=eqGain(t[key]);return node;
 });
}
function syncTrackEQ(nodes,t){['eqLow','eqMid','eqHigh'].forEach((key,i)=>{nodes[i].gain.value=eqGain(t[key]);});}
const FX_CONTROLS={distMix:[0,0,100],distAmount:[55,0,100],delayMix:[0,0,100],delayFeedback:[35,0,65],reverbMix:[0,0,100]};
function fxValue(t,key){const [fallback,min,max]=FX_CONTROLS[key];const v=t[key];return typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;}
function delayDivision(t){return ['eighth','dotted','quarter'].includes(t.delayDivision)?t.delayDivision:'dotted';}
function delaySeconds(t,bpm){return 60/Math.max(50,Math.min(240,bpm||150))*({eighth:.5,dotted:.75,quarter:1}[delayDivision(t)]);}
function reverbSize(t){return t.reverbSize==='hall'?'hall':'room';}
function reverbSeconds(t){return reverbSize(t)==='hall'?2.5:.7;}
function industrialCurve(amount){
 const curve=new Float32Array(2049),drive=1+amount/100*19;
 for(let i=0;i<curve.length;i++){const x=i/(curve.length-1)*2-1;curve[i]=Math.max(-1,Math.min(1,x*drive))/Math.sqrt(drive);}
 return curve;
}
function makeReverbImpulse(ac,seconds){
 const frames=Math.ceil(ac.sampleRate*seconds),buffer=ac.createBuffer(2,frames,ac.sampleRate);
 let state=123456789;
 for(let ch=0;ch<2;ch++){const data=buffer.getChannelData(ch);for(let i=0;i<frames;i++){state=(Math.imul(state,1664525)+1013904223)>>>0;data[i]=(state/4294967296*2-1)*(1-i/frames)**3;}}
 return buffer;
}
function createTrackPlugins(ac,input,output,t,bpm,cache){
 const gain=()=>ac.createGain();
 const distDry=gain(),distWet=gain(),distOut=gain(),dist=ac.createWaveShaper();dist.oversample='4x';
 input.connect(distDry);distDry.connect(distOut);input.connect(dist);dist.connect(distWet);distWet.connect(distOut);
 const delayDry=gain(),delaySend=gain(),delayWet=gain(),delayOut=gain(),delay=ac.createDelay(2),feedback=gain(),damp=ac.createBiquadFilter();damp.type='lowpass';damp.frequency.value=3500;
 distOut.connect(delayDry);delayDry.connect(delayOut);distOut.connect(delaySend);delaySend.connect(delay);delay.connect(delayWet);delayWet.connect(delayOut);delay.connect(damp);damp.connect(feedback);feedback.connect(delay);
 const verbDry=gain(),verbSend=gain(),verbWet=gain(),verb=ac.createConvolver();
 delayOut.connect(verbDry);verbDry.connect(output);delayOut.connect(verbSend);verbSend.connect(verb);verb.connect(verbWet);verbWet.connect(output);
 const fx={ac,cache,bpm,distDry,distWet,dist,delayDry,delaySend,delayWet,delay,feedback,verbDry,verbSend,verbWet,verb,amount:null,size:null};
 syncTrackPlugins(fx,t);return fx;
}
function syncTrackPlugins(fx,t){
 const amount=fxValue(t,'distAmount'),dm=fxValue(t,'distMix')/100,em=fxValue(t,'delayMix')/100,rm=fxValue(t,'reverbMix')/100;
 if(fx.amount!==amount){fx.dist.curve=industrialCurve(amount);fx.amount=amount;}
 fx.distDry.gain.value=1-dm;fx.distWet.gain.value=dm;
 fx.delayDry.gain.value=1-em*.5;fx.delaySend.gain.value=em>0?1:0;fx.delayWet.gain.value=em;fx.feedback.gain.value=em>0?fxValue(t,'delayFeedback')/100:0;fx.delay.delayTime.value=delaySeconds(t,fx.bpm);
 fx.verbDry.gain.value=1-rm*.5;fx.verbSend.gain.value=rm>0?1:0;fx.verbWet.gain.value=rm;
 if(rm>0&&fx.size!==reverbSize(t)){const size=reverbSize(t);if(!fx.cache.has(size))fx.cache.set(size,makeReverbImpulse(fx.ac,reverbSeconds(t)));fx.verb.buffer=fx.cache.get(size);fx.size=size;}
}
const CLIP_FX_KEYS=['cutoff','drive','eqLow','eqMid','eqHigh',...Object.keys(FX_CONTROLS),'delayDivision','reverbSize'];
function clipFxOverrides(c){
 const o=c?.fxOverrides;if(!o||typeof o!=='object')return {};
 const out={};
 for(const k of CLIP_FX_KEYS){if(!Object.hasOwn(o,k))continue;const v=o[k];
  if(k==='delayDivision'){if(['eighth','dotted','quarter'].includes(v))out[k]=v;}
  else if(k==='reverbSize'){if(['room','hall'].includes(v))out[k]=v;}
  else if(typeof v==='number'&&Number.isFinite(v)){out[k]=k==='cutoff'?Math.max(120,Math.min(20000,v)):k==='drive'?Math.max(0,Math.min(100,v)):k.startsWith('eq')?eqGain(v):fxValue(o,k);}
 }
 return out;
}
function effectiveClipFx(t,c){return {...t,...clipFxOverrides(c)};}
function hasClipFx(c){return Object.keys(clipFxOverrides(c)).length>0;}
function createTrackProcessing(ac,t,pan,bpm,cache){
 const input=ac.createGain(),filter=ac.createBiquadFilter(),shaper=ac.createWaveShaper();filter.type='lowpass';filter.frequency.value=Math.min(20000,Math.max(120,t.cutoff));filter.Q.value=.8;shaper.curve=makeDistortion(t.drive);shaper.oversample='2x';
 input.connect(filter);filter.connect(shaper);const eq=createTrackEQ(ac,t);shaper.connect(eq[0]);eq[0].connect(eq[1]);eq[1].connect(eq[2]);const plugins=createTrackPlugins(ac,eq[2],pan,t,bpm,cache);
 return {input,filter,shaper,eq,plugins};
}
function syncTrackProcessing(n,t){n.filter.frequency.value=t.cutoff;n.shaper.curve=makeDistortion(t.drive);syncTrackEQ(n.eq,t);syncTrackPlugins(n.plugins,t);}
function drumSampleTailSeconds(p){
 const end=exportBarCount(p)*16,dt=60/p.bpm/4,solo=p.tracks.some(t=>t.solo);let tail=0;
 for(const t of p.tracks){if(t.type!=='drum'||t.mute||(solo&&!t.solo))continue;
 for(const kind of DRUMS){const pad=drumPadSettings(t,kind),buffer=pad.sample&&drumSampleBuffers.get(pad.sample);if(!buffer||!pad.volume)continue;
 for(const c of t.clips||[])for(let i=0;i<c.bars*16;i++)if(c.hits?.[kind]?.[i%16]>0)tail=Math.max(tail,buffer.duration/drumPitchRatio(pad)-(end-c.start*16-i)*dt);
 }}
 return Math.max(0,tail);
}
function pluginTailSeconds(p){
 const solo=p.tracks.some(t=>t.solo);
 return p.tracks.reduce((max,t)=>{
  if(t.mute||(solo&&!t.solo)||!t.clips?.length)return max;
  for(const c of t.clips){const fxt=effectiveClipFx(t,c);let delay=0,verb=0;const rumble=t.type==='drum'&&t.rumble?.enabled&&c.hits?.kick?.some(v=>v>0)?window.BoomifyRumble.tailSeconds(t.rumble):0;
  if(fxValue(fxt,'delayMix')>0){const f=fxValue(fxt,'delayFeedback')/100;delay=delaySeconds(fxt,p.bpm)*(f>0?1+Math.ceil(Math.log(.001)/Math.log(f)):1);}
  if(fxValue(fxt,'reverbMix')>0)verb=reverbSeconds(fxt);
  if(c.djAutomation?.kind==='echo')delay=Math.max(delay,60/p.bpm*.5*13);if(c.djAutomation?.kind==='roll')delay=Math.max(delay,60/p.bpm*.25*29);
  max=Math.max(max,delay+verb+rumble>0?delay+verb+rumble+.5:0);}
  return max;
 },0);
}
function renderMastering(){let panel=$('#masteringPanel');if(!panel){panel=document.createElement('details');panel.id='masteringPanel';panel.style.cssText='padding:8px 12px;border:1px solid #555;border-radius:6px;margin:6px 0';$('#fxStrip').before(panel);panel.addEventListener('change',e=>{const key=e.target.dataset.master;if(!key)return;const m=masterSettings();m[key]=e.target.type==='checkbox'?e.target.checked:Number(e.target.value);const resume=playing,pos=currentPlayStep();if(resume)stop();project.mastering=masterSettings({mastering:m});markChange('mastering-'+key);renderMastering();if(resume){transportStep=pos;start();}});}const m=masterSettings();panel.innerHTML=`<summary>MASTERING ${m.enabled?'ON':'OFF'} · <span id="masterPeak">— dBFS</span></summary><div style="display:flex;flex-wrap:wrap;gap:12px;padding:8px 0;align-items:center"><label><input type="checkbox" data-master="enabled" ${m.enabled?'checked':''}> Activer</label><label>Gain dB <input type="number" data-master="gain" min="-12" max="18" step="1" value="${m.gain}" style="width:65px"></label><label>Seuil comp. dB <input type="number" data-master="threshold" min="-40" max="0" value="${m.threshold}" style="width:65px"></label><label>Ratio <input type="number" data-master="ratio" min="1" max="20" step=".5" value="${m.ratio}" style="width:65px"></label><label><input type="checkbox" data-master="clip" ${m.clip?'checked':''}> Soft clip</label><label><input type="checkbox" data-master="limit" ${m.limit?'checked':''}> Plafond -1 dBFS</label><span id="masterRms">RMS —</span></div>`;}
function masterSettings(p=project){const m=p.mastering||{};return {enabled:!!m.enabled,gain:Math.max(-12,Math.min(18,Number(m.gain)||0)),threshold:Math.max(-40,Math.min(0,Number(m.threshold??-13)||0)),ratio:Math.max(1,Math.min(20,Number(m.ratio)||4)),clip:!!m.clip,limit:m.limit!==false};}
function masterCurve(soft,limit){const a=new Float32Array(65537),ceiling=Math.pow(10,-1/20);for(let i=0;i<a.length;i++){const x=(i/(a.length-1)*2-1);const y=soft?Math.tanh(x*1.5)/1.5:x;a[i]=limit?Math.max(-ceiling,Math.min(ceiling,y)):y;}return a;}
function createDjFx(ac,dest,a,bpm){
 const input=ac.createGain(),dry=ac.createGain(),wet=ac.createGain();input.connect(dry);dry.connect(dest);wet.connect(dest);dry.gain.value=1;wet.gain.value=0;
 let rate=null;
 if(a.kind==='echo'||a.kind==='roll'||a.kind==='flanger'){const delay=ac.createDelay(2),fb=ac.createGain();delay.delayTime.value=a.kind==='flanger'?.003:60/bpm*(a.kind==='roll'?.25:.5);fb.gain.value=a.kind==='roll'?.78:a.kind==='echo'?.55:.35;input.connect(delay);delay.connect(wet);delay.connect(fb);fb.connect(delay);if(a.kind==='flanger'){const lfo=ac.createOscillator(),depth=ac.createGain();lfo.frequency.value=.35;depth.gain.value=.002;lfo.connect(depth);depth.connect(delay.delayTime);lfo.start();}}
 else if(a.kind==='phaser'){let previous=input;const lfo=ac.createOscillator(),depth=ac.createGain();lfo.frequency.value=.4;depth.gain.value=350;lfo.connect(depth);for(let i=0;i<4;i++){const f=ac.createBiquadFilter();f.type='allpass';f.frequency.value=700+i*200;f.Q.value=.7;depth.connect(f.frequency);previous.connect(f);previous=f;}previous.connect(wet);lfo.start();}
 else if(a.kind==='crush'){const shape=ac.createWaveShaper(),curve=new Float32Array(4097);for(let i=0;i<curve.length;i++)curve[i]=Math.round((2*i/(curve.length-1)-1)*12)/12;shape.curve=curve;input.connect(shape);shape.connect(wet);}
 else if(a.kind==='lowpass'){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=18000;f.Q.value=1.2;input.connect(f);f.connect(wet);rate=f.frequency;}
 else if(a.kind==='sweep'){const f=ac.createBiquadFilter();f.type='highpass';f.frequency.value=120;f.Q.value=1.5;input.connect(f);f.connect(wet);rate=f.frequency;}
 else{const gate=ac.createGain(),lfo=ac.createOscillator(),depth=ac.createGain();gate.gain.value=.5;lfo.type='square';lfo.frequency.value=bpm/60*4;depth.gain.value=.49;lfo.connect(depth);depth.connect(gate.gain);input.connect(gate);gate.connect(wet);lfo.start();}
 return {input,dry,wet,rate,kind:a.kind};
}
function scheduleDjFx(node,a,p,q,time,dt){const at=x=>Math.max(0,Math.min(1,volumeAutomationValue(a,a.from+(a.to-a.from)*x)));const x=at(p),y=at(q);for(const [param,start,end] of [[node.dry.gain,1-x,1-y],[node.wet.gain,x,y]]){param.setValueAtTime(start,time);param.linearRampToValueAtTime(end,time+dt);}if(node.rate){const hz=v=>node.kind==='lowpass'?18000*(180/18000)**v:120*50**v;node.rate.setValueAtTime(hz(x),time);node.rate.exponentialRampToValueAtTime(hz(y),time+dt);}}
function renderDjAutomation(){const refs=selectedClipRefs();if(!refs.length)return '';const current=refs[0].clip.djAutomation;return '<div class="editor-actions" style="flex-basis:100%;flex-wrap:wrap"><strong>Auto DJ FX</strong><select id="djKind"><option value="echo">Echo</option><option value="roll">Roll (delay)</option><option value="flanger">Flanger</option><option value="sweep">Filter sweep</option><option value="stutter">Stutter</option><option value="phaser">Phaser</option><option value="crush">Digital Crush</option><option value="lowpass">Low-pass sweep</option></select><select id="djShape"><option value="up">Ascendant</option><option value="down">Descendant</option><option value="updown">Ascendant + descendant</option><option value="constant">Constant</option></select><label>Départ % <input id="djStart" type="number" min="0" max="100" value="0" style="width:60px"></label><label>Cible % <input id="djEnd" type="number" min="0" max="100" value="100" style="width:60px"></label><button id="applyDjFx">Appliquer DJ FX</button><button id="resetDjFx">Retirer DJ FX</button></div>';}
function applyDjAutomation(reset){const refs=selectedClipRefs();if(!refs.length)return;if(playing)stop();if(reset){for(const {clip} of refs)delete clip.djAutomation;}else{const shape=$('#djShape').value,kind=$('#djKind').value;let a=Math.max(0,Math.min(100,Number($('#djStart').value)||0))/100,b=Math.max(0,Math.min(100,Number($('#djEnd').value)||0))/100;if(shape==='up'||shape==='updown')[a,b]=[Math.min(a,b),Math.max(a,b)];if(shape==='down')[a,b]=[Math.max(a,b),Math.min(a,b)];if(shape==='constant')b=a;for(const {clip,automation} of planVolumeAutomation(refs,a,b,shape))clip.djAutomation={...automation,kind};}markChange();renderAll();}
function createNetwork(ac,options={}){const stem=options.stemTrackId??null;const master=ac.createGain();master.gain.value=stem===null?project.master:1;const compressor=ac.createDynamicsCompressor();compressor.threshold.value=-13;compressor.knee.value=15;compressor.ratio.value=4;compressor.attack.value=.003;compressor.release.value=.18;const m=masterSettings(),makeup=ac.createGain();makeup.gain.value=m.enabled?Math.pow(10,m.gain/20):1;let output=master;if(stem===null){master.connect(compressor);if(m.enabled){compressor.threshold.value=m.threshold;compressor.ratio.value=m.ratio;}compressor.connect(makeup);output=makeup;}if(stem===null&&m.enabled&&(m.clip||m.limit)){const shaper=ac.createWaveShaper();shaper.curve=masterCurve(m.clip,m.limit);shaper.oversample='none';makeup.connect(shaper);output=shaper;}let analyser=null;if(ac.createAnalyser){analyser=ac.createAnalyser();analyser.fftSize=1024;output.connect(analyser);analyser.connect(ac.destination);}else output.connect(ac.destination);
const nodes=new Map(),pluginCache=new Map();const anySolo=project.tracks.some(t=>t.solo);for(const t of project.tracks){if(stem!==null&&t.id!==stem)continue;const pan=ac.createStereoPanner(),gain=ac.createGain(),clipFx=new Map(),volumeNodes=new Map(),djNodes=new Map(),saturationNodes=new Map(),filterNodes=new Map();pan.pan.value=t.pan;gain.gain.value=stem!==null?t.vol:(t.mute||(anySolo&&!t.solo))?0:t.vol;
 const channelStrip=window.BoomifyChannelStrip.create(ac,pan,t);const base=createTrackProcessing(ac,t,channelStrip.input,project.bpm,pluginCache);
 for(const c of t.clips||[])if(hasClipFx(c))clipFx.set(c.id,createTrackProcessing(ac,effectiveClipFx(t,c),channelStrip.input,project.bpm,pluginCache));
 for(const c of t.clips||[])if(c.djAutomation)djNodes.set(c.id,createDjFx(ac,clipFx.get(c.id)?.input||base.input,c.djAutomation,project.bpm));
 for(const c of t.clips||[])if(c.saturationAutomation)saturationNodes.set(c.id,window.BoomifyExpression.createSaturation(ac,djNodes.get(c.id)?.input||clipFx.get(c.id)?.input||base.input));
 for(const c of t.clips||[])if(c.volumeAutomation){const v=ac.createGain();v.gain.value=0;v.connect(saturationNodes.get(c.id)?.input||djNodes.get(c.id)?.input||clipFx.get(c.id)?.input||base.input);volumeNodes.set(c.id,v);}
 for(const c of t.clips||[])if(c.filterAutomation?.shape==='custom'){try{const curve=window.BoomifyCurves.settings(c.filterAutomation),f=ac.createBiquadFilter();f.type='lowpass';f.Q.value=.707;f.frequency.value=window.BoomifyCurves.hz(window.BoomifyCurves.value(curve.points,curve.from),ac.sampleRate);f.connect(volumeNodes.get(c.id)||saturationNodes.get(c.id)?.input||djNodes.get(c.id)?.input||clipFx.get(c.id)?.input||base.input);filterNodes.set(c.id,f);}catch(e){console.warn('Courbe filtre invalide',e);}}
 let duck=null;if(t.type!=='drum'&&t.sidechain?.enabled){duck=ac.createGain();duck.gain.value=1;pan.connect(duck);duck.connect(gain);}else pan.connect(gain);let trackAnalyser=null;if(ac.createAnalyser&&typeof ac.startRendering!=='function'){trackAnalyser=ac.createAnalyser();trackAnalyser.fftSize=2048;trackAnalyser.smoothingTimeConstant=.75;gain.connect(trackAnalyser);trackAnalyser.connect(master);}else gain.connect(master);nodes.set(t.id,{...base,pan,gain,clipFx,volumeNodes,djNodes,saturationNodes,filterNodes,duck,duckEnvelope:null,channelStrip,trackAnalyser});}
return{master,compressor,analyser,nodes,noise:null};}
function makeNoise(ac,network){if(network.noise)return network.noise;let b=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);let d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;network.noise=b;return b;}
function makeEnv(ac,input,t,a,d,s,r,duration,velocity=1){const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0001,velocity),t+Math.max(.001,a));g.gain.exponentialRampToValueAtTime(Math.max(.0001,velocity*s),t+Math.max(.001,a+d));g.gain.setValueAtTime(Math.max(.0001,velocity*s),t+Math.max(a+d,duration));g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(a+d,duration)+r);g.connect(input);return g;}
function acidParam(value,fallback,min,max){return typeof value==='number'&&Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback;}
function acidSweepSupported(inst){return ['acid','acidNeedle','acidPulse'].includes(inst);}
function acidSweepMax(inst){return inst==='acid'?8000:14000;}
function acidGroupMax(refs){return Math.min(...refs.map(({track})=>acidSweepMax(track.inst)));}
function acidClipSettings(track,clip,step){
 const sweep=clip.acidSweeps?clip.acidSweeps[Math.floor(step/16)]:clip.acidSweep;
 if(!acidSweepSupported(track.inst)||sweep?.enabled!==true)return track;
 const max=acidSweepMax(track.inst),start=acidParam(sweep.start,550,550,max),end=acidParam(sweep.end,max,550,max);
 const pos=Math.max(0,Math.min(15,clip.acidSweeps?step%16:step))/15;
 const p=Number(sweep.peakStep)/15,peak=acidParam(sweep.peak,max,550,max);
 const value=Number.isFinite(p)&&p>0&&p<1?(pos<=p?start*(peak/start)**(pos/p):peak*(end/peak)**((pos-p)/(1-p))):start*(end/start)**pos;
 if(track.inst==='acid')return {...track,acidPeak:value};
 // Override only this note's designer cutoff. Keep the preset, resonance and all other controls intact.
 return {...track,leadDesigners:{...track.leadDesigners,[track.inst]:{...track.leadDesigners?.[track.inst],cutoff:value}}};
}
function acidSlideFrom(notes,n){
 if(n.slide!==true)return null;
 const previous=notes.filter(p=>p.step<n.step&&p.step+p.length===n.step&&Number.isFinite(p.pitch));
 return previous.length===1?previous[0].pitch:null;
}
const BASS_CONTROLS={bdSub:[35,0,100,'%'],bdAttack:[3,1,80,' ms'],bdDecay:[100,10,500,' ms'],bdSustain:[65,0,100,'%'],bdRelease:[45,5,300,' ms'],bdDrive:[55,0,100,'%'],bdPitch:[7,0,24,' st'],bdPitchTime:[45,5,200,' ms'],bdPhase:[0,0,360,'°']};
function bassValue(t,key){const [fallback,min,max]=BASS_CONTROLS[key],v=t[key];return typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;}
function bassWave(t){return ['sine','triangle','sawtooth','square'].includes(t.bdWave)?t.bdWave:'triangle';}
function bassPhaseWave(ac,wave,phase,hz){
 const harmonics=Math.max(1,Math.min(96,Math.floor(ac.sampleRate*.45/hz))),real=new Float32Array(harmonics+1),imag=new Float32Array(harmonics+1),angle=phase*Math.PI/180;
 for(let k=1;k<=harmonics;k++){
  const a=wave==='sine'?(k===1?1:0):wave==='triangle'?(k%2?((-1)**((k-1)/2))/k**2:0):wave==='square'?(k%2?1/k:0):((-1)**(k+1))/k;
  real[k]=a*Math.sin(k*angle);imag[k]=a*Math.cos(k*angle);
 }
 return ac.createPeriodicWave(real,imag);
}
function bassSaturation(amount){const curve=new Float32Array(2049),drive=1+amount/100*9;for(let i=0;i<curve.length;i++){const x=i/1024-1;curve[i]=amount===0?x:Math.tanh(x*drive)/Math.tanh(drive);}return curve;}
function playBassDesigner(ac,dest,when,pitch,dur,vel,t){
 const hz=440*2**((pitch-69)/12),duration=Math.max(.012,dur),attack=Math.min(bassValue(t,'bdAttack')/1000,duration*.4),decay=Math.min(bassValue(t,'bdDecay')/1000,duration-attack),release=bassValue(t,'bdRelease')/1000;
 const sustain=bassValue(t,'bdSustain')/100,sub=bassValue(t,'bdSub')/100,drive=bassValue(t,'bdDrive'),pitchLift=bassValue(t,'bdPitch'),pitchTime=Math.min(bassValue(t,'bdPitchTime')/1000,duration*.8),phase=bassValue(t,'bdPhase');
 const amp=ac.createGain(),mix=ac.createGain(),shaper=ac.createWaveShaper();shaper.curve=bassSaturation(drive);shaper.oversample='4x';
 const peak=Math.max(.0001,Math.min(1,vel)*.42),held=Math.max(.0001,peak*sustain);
 amp.gain.setValueAtTime(.0001,when);amp.gain.linearRampToValueAtTime(peak,when+attack);amp.gain.exponentialRampToValueAtTime(held,when+attack+decay);amp.gain.setValueAtTime(held,when+duration);amp.gain.exponentialRampToValueAtTime(.0001,when+duration+release);
 mix.connect(shaper);shaper.connect(amp);amp.connect(dest);
 for(const [wave,freq,level] of [[bassWave(t),hz,1-sub*.65],['sine',hz/2,sub]]){
  if(level===0)continue;
  const osc=ac.createOscillator(),gain=ac.createGain();osc.setPeriodicWave(bassPhaseWave(ac,wave,phase,freq*2**(pitchLift/12)));
  osc.frequency.setValueAtTime(freq*2**(pitchLift/12),when);if(pitchLift>0)osc.frequency.exponentialRampToValueAtTime(freq,when+pitchTime);
  gain.gain.value=level/(1+sub*.35);osc.connect(gain);gain.connect(mix);osc.start(when);osc.stop(when+duration+release+.015);
 }
}
const EXTRA_INSTRUMENTS={"sub":["Sub sine","lowpass",450,0.7,0.008,0.12,0.8,0.08,[["sine",1,0,0.9]]],"reese":["Reese Bass","lowpass",1400,1.2,0.015,0.15,0.8,0.12,[["sawtooth",1,-19,0.42],["sawtooth",1,19,0.42],["sine",0.5,0,0.18]]],"tribe":["Tribe Bass","bandpass",330,2.4,0.004,0.19,0.3,0.06,[["triangle",1,0,0.65],["square",1,0,0.22],["sine",0.5,0,0.3]]],"hoover":["Hoover Rave","lowpass",3600,1.4,0.025,0.18,0.7,0.16,[["sawtooth",1,-24,0.3],["sawtooth",1,24,0.3],["square",0.5,0,0.25]]],"stab":["Rave Stab","lowpass",4200,1.8,0.003,0.12,0.08,0.08,[["sawtooth",1,0,0.4],["sawtooth",1.4983,0,0.3],["square",1.1892,0,0.22]]],"organ":["Organ / House","lowpass",6500,0.7,0.004,0.08,0.85,0.07,[["sine",1,0,0.55],["sine",2,0,0.25],["sine",3,0,0.14],["sine",4,0,0.08]]],"bell":["FM Bell","lowpass",9000,0.7,0.002,0.5,0.08,0.3,[["sine",1,0,0.8]],[2.76,3.2]],"metal":["FM Metallic","bandpass",2300,1.1,0.003,0.24,0.25,0.12,[["sine",1,0,0.8]],[1.414,5]],"fmBass":["FM Bass","lowpass",1800,1,0.003,0.18,0.45,0.08,[["sine",1,0,0.8]],[2,2.5]],"piano":["Electric Keys","lowpass",4500,0.7,0.004,0.4,0.3,0.18,[["sine",1,0,0.8]],[2,1.4]],"strings":["Dark Strings","lowpass",1800,0.9,0.18,0.3,0.8,0.45,[["sawtooth",1,-11,0.3],["sawtooth",1,11,0.3],["triangle",2,0,0.2]]],"choir":["Synthetic Choir","bandpass",900,0.8,0.12,0.25,0.75,0.4,[["triangle",1,-7,0.4],["sawtooth",1,7,0.35],["sine",2,0,0.2]]],"arp":["Trance Pluck","lowpass",5500,1.5,0.002,0.16,0.12,0.15,[["sawtooth",1,-12,0.35],["sawtooth",1,12,0.35],["triangle",2,0,0.2]]],"industrial":["Industrial Drone","bandpass",1200,2,0.08,0.25,0.85,0.3,[["square",1,-9,0.35],["sawtooth",1.414,0,0.35],["sine",0.5,0,0.25]]],"chip":["Chiptune","lowpass",8500,0.7,0.002,0.06,0.7,0.04,[["square",1,0,0.65],["triangle",2,0,0.2]]],"brass":["Synth Brass","lowpass",2600,1.2,0.045,0.18,0.65,0.13,[["sawtooth",1,-6,0.4],["sawtooth",1,6,0.4],["square",1,0,0.15]]],"jumpBass":["Jumpstyle Bass","lowpass",1700,2,0.003,0.13,0.18,0.06,[["square",1,0,0.5],["sawtooth",1,0,0.3],["sine",0.5,0,0.2]]],"hardcoreBass":["Hardcore Bass","lowpass",2900,1.2,0.004,0.22,0.7,0.08,[["square",1,-7,0.45],["sawtooth",1,7,0.4],["sine",0.5,0,0.2]]],"frenchBass":["Frenchcore Bass","bandpass",650,2.2,0.002,0.14,0.35,0.05,[["sine",1,0,0.85]],[2,4]],"uptempoBass":["Uptempo Piep Bass","bandpass",1800,2,0.002,0.12,0.55,0.04,[["sine",1,0,0.85]],[3,7]],"mentalBass":["Mental Tribe Bass","bandpass",220,3.2,0.006,0.22,0.65,0.07,[["triangle",1,0,0.65],["sawtooth",1,0,0.3],["sine",0.5,0,0.2]]],"schranzBass":["Schranz Rumble","lowpass",380,1.4,0.035,0.25,0.7,0.16,[["sawtooth",1,-12,0.4],["square",1,12,0.3],["sine",0.5,0,0.3]]],"reverseBass":["Reverse Bass","lowpass",1500,1.8,0.12,0.07,0.85,0.04,[["sawtooth",1,0,0.6],["square",1,0,0.25]]],"industrialBass":["Industrial FM Bass","bandpass",900,1.6,0.005,0.23,0.7,0.1,[["sine",1,0,0.85]],[1.414,6]]};
function playExtraInstrument(ac,dest,when,pitch,dur,vel,inst){
 const [,filterType,cutoff,q,attack,decay,sustain,release,voices,fm]=EXTRA_INSTRUMENTS[inst];
 const hz=440*2**((pitch-69)/12),d=Math.max(.045,dur*.9),end=when+Math.max(attack+decay,d)+release+.03;
 const filter=ac.createBiquadFilter();filter.type=filterType;filter.Q.value=q;filter.frequency.setValueAtTime(Math.min(cutoff,ac.sampleRate*.45),when);
 if(['stab','arp','tribe','brass'].includes(inst))filter.frequency.exponentialRampToValueAtTime(Math.max(100,cutoff*.35),when+Math.max(.05,decay));
 filter.connect(makeEnv(ac,dest,when,attack,decay,sustain,release,d,Math.max(.0001,vel*.32)));
 for(const [type,multiple,detune,level] of voices){const osc=ac.createOscillator(),gain=ac.createGain();osc.type=type;osc.frequency.value=hz*multiple;osc.detune.value=detune;gain.gain.value=level;osc.connect(gain);gain.connect(filter);
 if(fm){const mod=ac.createOscillator(),depth=ac.createGain();mod.frequency.value=hz*fm[0];depth.gain.setValueAtTime(hz*fm[1],when);depth.gain.exponentialRampToValueAtTime(Math.max(.01,hz*fm[1]*.12),when+Math.max(.05,decay));mod.connect(depth);depth.connect(osc.frequency);mod.start(when);mod.stop(end);}
 osc.start(when);osc.stop(end);}
}
const SOUND_FX={"fxRise":"FX / Noise Riser","fxDown":"FX / Downlifter","fxImpact":"FX / Impact","fxReverse":"FX / Reverse Cymbal","fxLaser":"FX / Laser","fxSiren":"FX / Rave Siren","fxMetal":"FX / Metallic Hit","fxSpin":"FX / Spin-down"};
function playSoundFx(ac,dest,when,pitch,dur,vel,inst){
 const d=Math.max(.08,dur),end=when+d,amp=ac.createGain(),v=Math.max(.0001,.32*vel),hz=440*2**((pitch-69)/12);
 amp.gain.setValueAtTime(.0001,when);amp.connect(dest);
 const rise=inst==='fxRise'||inst==='fxReverse';
 amp.gain.linearRampToValueAtTime(v,when+(rise?d*.94:Math.min(.015,d*.1)));amp.gain.exponentialRampToValueAtTime(.0001,end);
 if(['fxRise','fxDown','fxImpact','fxReverse'].includes(inst)){
 const b=ac.createBuffer(1,Math.ceil(ac.sampleRate*Math.min(d,1)),ac.sampleRate),data=b.getChannelData(0);let seed=12345;for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1;}
 const src=ac.createBufferSource(),f=ac.createBiquadFilter();src.buffer=b;src.loop=true;f.type=inst==='fxReverse'?'highpass':'bandpass';f.Q.value=inst==='fxImpact'?.6:1.2;f.frequency.setValueAtTime(rise?250:6500,when);f.frequency.exponentialRampToValueAtTime(rise?8500:180,end);src.connect(f);f.connect(amp);src.start(when);src.stop(end);
 if(inst!=='fxImpact')return;
 }
 const o=ac.createOscillator(),g=ac.createGain();o.type=inst==='fxSiren'?'sawtooth':inst==='fxMetal'?'triangle':'sine';g.gain.value=inst==='fxImpact'?.7:.8;o.connect(g);g.connect(amp);
 o.frequency.setValueAtTime(inst==='fxImpact'?120:inst==='fxSpin'?hz*4:hz*2,when);o.frequency.exponentialRampToValueAtTime(inst==='fxImpact'?35:inst==='fxSpin'?Math.max(20,hz*.15):inst==='fxLaser'?Math.max(30,hz*.3):hz*2,end);
 if(inst==='fxSiren'||inst==='fxMetal'){const mod=ac.createOscillator(),depth=ac.createGain();mod.frequency.value=inst==='fxSiren'?3:hz*1.414;depth.gain.value=hz*(inst==='fxSiren'?.8:2);mod.connect(depth);depth.connect(o.frequency);mod.start(when);mod.stop(end);}
 o.start(when);o.stop(end);
}
function playSynth(ac,dest,when,pitch,dur,inst='lead',vel=.8,acidSettings={},accent=false,slideFrom=null){if(Object.prototype.hasOwnProperty.call(SOUND_FX,inst)){playSoundFx(ac,dest,when,pitch,dur,vel,inst);return;}if(Object.prototype.hasOwnProperty.call(EXTRA_INSTRUMENTS,inst)){playExtraInstrument(ac,dest,when,pitch,dur,vel,inst);return;}if(inst==='bassdesigner'){playBassDesigner(ac,dest,when,pitch,dur,vel,acidSettings);return;}if(window.BoomifyLeads.supports(inst)){window.BoomifyLeads.play(ac,dest,when,pitch,dur,vel,inst,acidSettings.leadDesigners?.[inst]);return;}const hz=440*2**((pitch-69)/12);const pad=inst==='pad',bass=inst==='bass',acid=inst==='acid',pluck=inst==='pluck';const attack=pad?.14:pluck?.003:.006,decay=pad?.2:pluck?.18:.12,sustain=pluck?.12:pad?.65:acid?.65:.72,release=pad?.35:pluck?.1:.12;const d=Math.max(.045,dur*.9);const filter=ac.createBiquadFilter();filter.type='lowpass';filter.Q.value=acid?acidParam(acidSettings.acidResonance,12,0,20):bass?2:.9;filter.frequency.setValueAtTime(acid?550:bass?1100:pluck?2800:pad?2300:4200,when);if(acid){filter.frequency.exponentialRampToValueAtTime(Math.min(8000,acidParam(acidSettings.acidPeak,2800,550,8000)*(accent?1.35:1)),when+.05);filter.frequency.exponentialRampToValueAtTime(430,when+Math.min(.3,d+.06));}filter.connect(makeEnv(ac,dest,when,attack,decay,sustain,release,d,vel*(pad?.23:bass?.25:acid?.23:.19)*(acid&&accent?1.25:1)));
const oscs=bass?[["sawtooth",-5,.5],["square",5,.34]]:acid?[["sawtooth",0,.8]]:pluck?[["triangle",0,.7],["sawtooth",7,.17]]:pad?[["sawtooth",-8,.3],["sawtooth",9,.3],["triangle",0,.25]]:[["sawtooth",-8,.32],["sawtooth",8,.32],["triangle",0,.22]];
for(let [type,detune,level] of oscs){const osc=ac.createOscillator(),v=ac.createGain();osc.type=type;osc.frequency.setValueAtTime(acid&&Number.isFinite(slideFrom)?440*2**((slideFrom-69)/12):hz,when);if(acid&&Number.isFinite(slideFrom))osc.frequency.exponentialRampToValueAtTime(hz,when+Math.min(.08,d*.6));osc.detune.value=detune;v.gain.value=level;osc.connect(v);v.connect(filter);osc.start(when);osc.stop(when+d+release+.03);}}
function legatoSupported(inst){return ['acid','bass','lead','pad'].includes(inst);}
function planLegato(clip,step,restart=false,end=Infinity){
 const limit=Math.min(midiClipSteps(clip),end);
 const notes=(clip.notes||[]).filter(n=>Number.isInteger(n.step)&&n.step>=0&&n.step<limit&&Number.isFinite(n.length)&&n.length>0&&Number.isFinite(n.pitch)).map(n=>({...n,length:Math.min(n.length,limit-n.step)})).sort((a,b)=>a.step-b.step);
 // Preserve polyphonic clips: never silently drop notes of a chord.
 if(notes.some((n,i)=>i>0&&notes[i-1].step+notes[i-1].length>n.step))return null;
 const i=notes.findIndex(n=>n.step===step||(restart&&n.step<step&&n.step+n.length>step));
 if(i<0)return null;
 if(!restart&&i>0&&notes[i-1].step+notes[i-1].length===step)return {skip:true};
 if(restart&&notes[i].step<step){notes[i].length-=step-notes[i].step;notes[i].step=step;}
 const chain=[notes[i]];
 for(let j=i+1;j<notes.length&&chain.at(-1).step+chain.at(-1).length===notes[j].step;j++)chain.push(notes[j]);
 return {chain};
}
function playLegato(ac,dest,when,chain,dt,track,clip){
 const inst=track.inst,acid=inst==='acid',bass=inst==='bass',pad=inst==='pad';
 const first=chain[0],last=chain.at(-1),end=when+(last.step+last.length-first.step)*dt;
 const release=pad?.35:.12,attack=Math.min(pad?.14:.006,first.length*dt*.3);
 const hz=n=>440*2**((n.pitch-69)/12);
 const level=n=>Math.max(.0001,Math.min(1,Number(n.velocity)||.8)*(pad?.23:bass?.25:acid?.23:.19)*(acid&&n.accent===true?1.25:1));
 const settings=n=>acidClipSettings(track,clip,n.step);
 const peak=n=>Math.min(8000,acidParam(settings(n).acidPeak,2800,550,8000)*(n.accent===true?1.35:1));
 const filter=ac.createBiquadFilter(),amp=ac.createGain();
 filter.type='lowpass';filter.Q.value=acid?acidParam(track.acidResonance,12,0,20):bass?2:.9;
 filter.frequency.setValueAtTime(acid?550:bass?1100:pad?2300:4200,when);
 if(acid)filter.frequency.exponentialRampToValueAtTime(peak(first),when+Math.min(.05,first.length*dt*.5));
 amp.gain.setValueAtTime(.0001,when);
 amp.gain.linearRampToValueAtTime(level(first),when+attack);
 amp.gain.linearRampToValueAtTime(level(first)*(pad?.65:acid?.65:.72),when+Math.min(attack+.12,first.length*dt*.8));
 filter.connect(amp);amp.connect(dest);
 const sustain=pad?.65:acid?.65:.72;
 for(const n of chain.slice(1)){
  const at=when+(n.step-first.step)*dt,transition=Math.min(.025,n.length*dt*.5);
  amp.gain.setValueAtTime(level(chain[chain.indexOf(n)-1])*sustain,at);
  amp.gain.linearRampToValueAtTime(level(n)*sustain,at+transition);
  if(acid){
   filter.frequency.setValueAtTime(peak(chain[chain.indexOf(n)-1]),at);
   filter.frequency.exponentialRampToValueAtTime(peak(n),at+transition);
  }
 }
 amp.gain.setValueAtTime(level(last)*sustain,end);
 amp.gain.exponentialRampToValueAtTime(.0001,end+release);
 const oscs=bass?[['sawtooth',-5,.5],['square',5,.34]]:acid?[['sawtooth',0,.8]]:pad?[['sawtooth',-8,.3],['sawtooth',9,.3],['triangle',0,.25]]:[['sawtooth',-8,.32],['sawtooth',8,.32],['triangle',0,.22]];
 for(const [type,detune,volume] of oscs){
  const osc=ac.createOscillator(),v=ac.createGain();osc.type=type;osc.detune.value=detune;v.gain.value=volume;
  osc.frequency.setValueAtTime(hz(first),when);
  for(let i=1;i<chain.length;i++){
   const n=chain[i],at=when+(n.step-first.step)*dt;
   if(acid&&n.slide===true){osc.frequency.setValueAtTime(hz(chain[i-1]),at);osc.frequency.exponentialRampToValueAtTime(hz(n),at+Math.min(acidParam(track.legatoSlideMs,140,20,250)/1000,n.length*dt*.85));}
   else osc.frequency.setValueAtTime(hz(n),at);
  }
  osc.connect(v);v.connect(filter);osc.start(when);osc.stop(end+release+.02);
 }
}
const drumSampleBuffers=new WeakMap();
function drumPadSettings(t,kind){const p=t?.drumPads?.[kind]||{};const bounded=(v,d,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;return {volume:bounded(p.volume,100,0,100),pitch:bounded(p.pitch,0,-12,12),drive:bounded(p.drive,0,0,100),sample:p.sample&&typeof p.sample==='object'?p.sample:null};}
function editDrumPad(t,kind,patch){if(!DRUMS.includes(kind))return;t.drumPads={...t.drumPads,[kind]:{...drumPadSettings(t,kind),...patch}};}
function drumPitchRatio(p){return 2**(p.pitch/12);}
function drumHitDestination(ac,dest,network,kind,pad){if(pad.drive===0)return dest;if(!network.drumBuses)network.drumBuses=new WeakMap();let map=network.drumBuses.get(dest);if(!map){map=new Map();network.drumBuses.set(dest,map);}let node=map.get(kind);if(!node){node=ac.createWaveShaper();node.oversample='2x';node.connect(dest);map.set(kind,node);}if(node.driveAmount!==pad.drive){node.curve=bassSaturation(pad.drive);node.driveAmount=pad.drive;}return node;}
function playExtraDrum(ac,dest,network,when,kind,vel,ratio){
 const length={ride:.65,metal:.17,snare:.22,tom:.26}[kind];const gain=ac.createGain();gain.gain.setValueAtTime(Math.max(.0001,vel*.24),when);gain.gain.exponentialRampToValueAtTime(.0001,when+length);gain.connect(dest);
 const tone=(freq,end,level,type='sine')=>{const o=ac.createOscillator(),v=ac.createGain();o.type=type;o.frequency.setValueAtTime(freq*ratio,when);if(end!==freq)o.frequency.exponentialRampToValueAtTime(end*ratio,when+Math.min(.10,length*.6));v.gain.value=level;o.connect(v);v.connect(gain);o.start(when);o.stop(when+length+.01);};
 if(kind==='tom'){tone(230,82,1);tone(347,130,.18,'triangle');return;}
 if(kind==='snare')tone(185,110,.48,'triangle');
 if(kind==='metal'||kind==='ride'){for(const [i,f] of [337,509,733,1129,1697,2539].entries())tone(f,f,(kind==='metal'?.19:.10)/(1+i*.12),'square');}
 const noise=ac.createBufferSource(),filter=ac.createBiquadFilter();noise.buffer=makeNoise(ac,network);filter.type=kind==='snare'?'bandpass':'highpass';filter.frequency.value=Math.min(ac.sampleRate*.45,(kind==='snare'?1800:kind==='ride'?6500:2900)*ratio);filter.Q.value=kind==='metal'?2.5:.8;noise.connect(filter);filter.connect(gain);noise.start(when);noise.stop(when+length);
}
function playDrumPad(ac,dest,network,when,kind,velocity,t,pitchOffset=0){
 const p=drumPadSettings(t,kind),vel=Math.min(1,Math.max(0,velocity*p.volume/100));if(!vel)return;
 const ratio=drumPitchRatio(p)*(kind==='kick'?2**(pitchOffset/12):1),padTarget=drumHitDestination(ac,dest,network,kind,p),target=kind==='kick'&&t.rumble?.enabled?window.BoomifyRumble.route(ac,padTarget,network,t.rumble):padTarget,buffer=p.sample&&drumSampleBuffers.get(p.sample);
 if(buffer){const src=ac.createBufferSource(),g=ac.createGain();src.buffer=buffer;src.playbackRate.value=ratio;g.gain.value=vel;src.connect(g);g.connect(target);src.start(when);return;}
 if(['ride','metal','snare','tom'].includes(kind)){playExtraDrum(ac,target,network,when,kind,vel,ratio);return;}
 playDrum(ac,target,network,when,kind,vel,t.kickStyle,ratio,t.kickStyle==='hardstyle'?t.kickDesigner:t.kickProfileDesigners?.[t.kickStyle]);
}
async function restoreDrumSamples(tracks){const missing=[];for(const t of tracks){if(t.type!=='drum')continue;for(const kind of DRUMS){const sample=drumPadSettings(t,kind).sample;if(!sample||drumSampleBuffers.has(sample))continue;try{if(typeof sample.dataUrl!=='string'||!sample.dataUrl.startsWith('data:')||sample.dataUrl.length>3000000)throw Error('Sample invalide');const res=await fetch(sample.dataUrl),buffer=await decodeAudio(await res.arrayBuffer());if(buffer.duration>5)throw Error('Sample trop long');drumSampleBuffers.set(sample,buffer);}catch(e){console.error(e);missing.push(t.name+' / '+DRUM_LABEL[kind]);}}}if(missing.length)showStorageWarning('Samples de batterie non restaurés : '+missing.join(', ')+'. Les sons natifs sont utilisés à la place.');return missing;}
async function importDrumSample(file,trackId,kind){if(!file)return;if(file.size>2*1024*1024){toast('Sample de batterie : maximum 2 Mo.');return;}try{const buffer=await decodeAudio(await file.arrayBuffer());if(buffer.duration>5)throw Error('Choisis un son de 5 secondes maximum.');const dataUrl=await audioBlobToDataUrl(file),t=trackById(trackId);if(!t||t.type!=='drum'||!DRUMS.includes(kind))return;const sample={name:file.name,dataUrl};drumSampleBuffers.set(sample,buffer);editDrumPad(t,kind,{sample});markChange();renderAll();toast('Sample chargé : '+file.name);}catch(e){toast('Import impossible : '+e.message);}}
async function previewDrumPad(t,kind){try{const Audio=window.AudioContext||window.webkitAudioContext,ac=new Audio();await ac.resume();const g=ac.createGain();g.gain.value=.5;g.connect(ac.destination);playDrumPad(ac,g,{noise:null},ac.currentTime+.02,kind,.85,t);setTimeout(()=>ac.close().catch(()=>{}),10500);}catch(e){toast('Préécoute impossible : '+e.message);}}
function playDrum(ac,dest,network,when,kind,vel,kickStyle='classic',ratio=1,designer={}){if(kind==='kick'){window.BoomifyKicks.play(ac,dest,network,when,vel,kickStyle,makeNoise,ratio,designer);return;}

const noise=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),open=kind==='open',clap=kind==='clap';noise.buffer=makeNoise(ac,network);f.type=clap?'bandpass':'highpass';f.frequency.value=Math.min(ac.sampleRate*.45,(clap?1600:open?5000:6500)*ratio);f.Q.value=.7;let length=clap?.23:open?.43:.075;g.gain.setValueAtTime(Math.max(.0001,(clap?.35:.22)*vel),when);if(clap){g.gain.exponentialRampToValueAtTime(.018,when+.035);g.gain.setValueAtTime(.2*vel,when+.06);g.gain.exponentialRampToValueAtTime(.0001,when+.23);}else g.gain.exponentialRampToValueAtTime(.0001,when+length);noise.connect(f);f.connect(g);g.connect(dest);noise.start(when);noise.stop(when+length+.02);}
function playMetro(ac,dest,when,high){let o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=high?1200:850;g.gain.setValueAtTime(.06,when);g.gain.exponentialRampToValueAtTime(.0001,when+.045);o.connect(g);g.connect(dest);o.start(when);o.stop(when+.05);}
function planAudioPlayback(c,songStep,dt,bufferDuration,restart=false,endStep=Infinity){
 const onset=c.start*16+(c.audioOffsetSteps||0),relative=songStep-onset;
 if(relative<0||(!restart&&relative!==0)||!(dt>0)||!(bufferDuration>0))return null;
 const trim=Math.max(0,c.audioTrimStartSteps||0)*dt,offset=trim+relative*dt;
 const length=Math.min(bufferDuration-offset,(c.audioTrimSteps==null?Infinity:c.audioTrimSteps*dt)-relative*dt,(c.start*16+c.bars*16-songStep)*dt,(endStep-songStep)*dt);
 return length>0?{offset,duration:length}:null;
}
function planLiveStep(counter,origin,position,end){
 const songStep=position(counter);
 return {songStep,restart:counter===origin||songStep!==position(counter-1)+1,endStep:end};
}
function scheduleStep(ac,network,absStep,time,withMetro=false,options={}){let songStep=absStep%(project.bars*16),bar=Math.floor(songStep/16),step=songStep%16,dt=stepSec();
if(withMetro&&step%4===0)playMetro(ac,network.master,time,step===0);
for(const t of project.tracks){const node=network.nodes.get(t.id);if(node?.duck&&window.BoomifySidechain.kickAt(project.tracks,songStep,t.sidechain.source||'any'))node.duckEnvelope=window.BoomifySidechain.trigger(node.duck.gain,node.duckEnvelope,time,t.sidechain);}
for(const t of project.tracks){const trackNode=network.nodes.get(t.id);if(!trackNode)continue;const c=t.clips.find(c=>bar>=c.start&&bar<c.start+c.bars);if(!c)continue;const volumeNode=trackNode.volumeNodes?.get(c.id);const djNode=trackNode.djNodes?.get(c.id);if(djNode){const p=((bar-c.start)*16+step)/(c.bars*16);scheduleDjFx(djNode,c.djAutomation,p,p+1/(c.bars*16),time,dt);}const satNode=trackNode.saturationNodes?.get(c.id);if(satNode){const p=((bar-c.start)*16+step)/(c.bars*16);window.BoomifyExpression.scheduleSaturation(satNode,c.saturationAutomation,p,p+1/(c.bars*16),time,dt);}const filterNode=trackNode.filterNodes?.get(c.id);if(filterNode){const p=((bar-c.start)*16+step)/(c.bars*16);window.BoomifyCurves.schedule(filterNode.frequency,c.filterAutomation,p,p+1/(c.bars*16),time,dt,'filter',ac.sampleRate);}
const dest=filterNode||volumeNode||satNode?.input||djNode?.input||trackNode.clipFx?.get(c.id)?.input||trackNode.input;if(!dest)continue;if(volumeNode){const a=c.volumeAutomation,p=((bar-c.start)*16+step)/(c.bars*16),q=p+1/(c.bars*16),at=x=>volumeAutomationValue(a,a.from+(a.to-a.from)*x);if(a.shape==='custom'){try{window.BoomifyCurves.schedule(volumeNode.gain,a,p,q,time,dt);}catch(e){volumeNode.gain.setValueAtTime(1,time);}}else{volumeNode.gain.setValueAtTime(at(p),time);volumeNode.gain.linearRampToValueAtTime(at(q),time+dt);}}if(t.type==='drum'){for(const d of DRUMS){const vel=c.hits?.[d]?.[step]||0;if(vel)playDrumPad(ac,dest,network,time,d,vel,t,d==='kick'?kickStepPitch(c,step):0);}}else if(t.type==='synth'){const step=(bar-c.start)*16+songStep%16,end=Math.min(midiClipSteps(c),(options.endStep??Infinity)-c.start*16);if(t.legato===true&&legatoSupported(t.inst)){const plan=planLegato(c,step,options.restart,end);if(plan?.skip)continue;if(plan?.chain?.length>1){if(c.pitchAutomation){const last=plan.chain.at(-1),pitch=window.BoomifyExpression.pitchContext(ac,c.pitchAutomation,time,step,midiClipSteps(c),dt,(last.step+last.length-step)*dt);playLegato(pitch.context,dest,time,plan.chain,dt,t,c);pitch.finish();}else playLegato(ac,dest,time,plan.chain,dt,t,c);continue;}}for(const n of (c.notes||[])){if((n.step===step||(options.restart&&n.step<step&&n.step+n.length>step))&&step<end){const dur=Math.min(n.step+n.length-step,end-step)*dt,pitch=c.pitchAutomation?window.BoomifyExpression.pitchContext(ac,c.pitchAutomation,time,step,midiClipSteps(c),dt,dur):null;playSynth(pitch?.context||ac,dest,time,n.pitch,dur,t.inst,n.velocity||.8,acidClipSettings(t,c,step),n.accent===true&&t.inst==='acid',t.inst==='acid'?acidSlideFrom(c.notes,n):null);pitch?.finish();}}}else if(t.buffer&&(songStep===c.start*16+(c.audioOffsetSteps||0)||options.restart)){let buffer;try{buffer=stretchedClipBuffer(ac,t,c);}catch(e){console.warn('Stretch indisponible',e);buffer=t.buffer;}const plan=planAudioPlayback(c,songStep,dt,buffer.duration,options.restart,Math.min(options.endStep??Infinity,project.bars*16));if(plan){const source=ac.createBufferSource();source.buffer=buffer;if(c.audioEnvelope){const timing=window.BoomifyAudioEnvelope.timing(c,dt,buffer.duration,songStep);source.connect(window.BoomifyAudioEnvelope.route(ac,dest,c.audioEnvelope,timing.total,timing.elapsed,plan.duration,time));}else source.connect(dest);source.start(time,plan.offset,plan.duration);}}}
}
function start(){if(playing)return;try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio){toast('Ce navigateur ne prend pas en charge Web Audio.');return;}ctx=new Audio({latencyHint:'interactive'});ctx.resume();liveNetwork=createNetwork(ctx);transportStep=clampTransportStep(transportStep);const range=activeLoopRange();if(range&&(transportStep<range.start||transportStep>=range.end))transportStep=range.start;playOrigin=transportStep;stepCounter=playOrigin;nextNoteTime=ctx.currentTime+.11;playStart=nextNoteTime;playing=true;$('#engineStatus').textContent='● LECTURE';$('#playBtn').textContent='❚❚ PAUSE';$('#playBtn').classList.add('is-on');tick();playInterval=setInterval(tick,22);animate();}catch(e){console.error(e);toast('Lecture indisponible : '+e.message);stop();}}
function tick(){if(!playing||!ctx)return;let lookAhead=ctx.currentTime+.14;while(nextNoteTime<lookAhead){if(!looping&&stepCounter>=project.bars*16){if(ctx.currentTime>=nextNoteTime)stop();return;}const plan=planLiveStep(stepCounter,playOrigin,transportPosition,activeLoopRange()?.end??project.bars*16);scheduleStep(ctx,liveNetwork,plan.songStep,nextNoteTime,metronome,plan);nextNoteTime+=stepSec();stepCounter++;}}
function stop(){finishMidiCaptures();playing=false;if(playInterval)clearInterval(playInterval);playInterval=null;if(rafId)cancelAnimationFrame(rafId);rafId=0;const old=ctx;ctx=null;liveNetwork=null;if(old){try{old.close();}catch(e){}}$('#playBtn').textContent='▶ LIRE';$('#playBtn').classList.remove('is-on');$('#engineStatus').textContent='● PRÊT';transportStep=0;$('#meterFill').style.width='0%';document.querySelectorAll('.playhead,.piano-line').forEach(x=>x.style.display='none');document.querySelectorAll('.drum-cell.playstep').forEach(x=>x.classList.remove('playstep'));renderTransportCursor();updateMixerMeters(true);}
function pauseTransport(){if(!playing)return;const pos=currentPlayStep();stop();transportStep=clampTransportStep(pos);renderTransportCursor();}
function currentPlayStep(){if(!ctx)return clampTransportStep(transportStep);const elapsed=Math.max(0,ctx.currentTime-playStart);return Math.floor(transportPosition(playOrigin+elapsed/stepSec()));}
function updatePlayhead(){if(!playing)return;let e=Math.max(0,ctx.currentTime-playStart),step=playOrigin+e/stepSec(),length=project.bars*16;let normalized=transportPosition(step);const bar=Math.floor(normalized/16),s=Math.floor(normalized%16);$('#counter').textContent=String(bar+1).padStart(2,'0')+':'+(Math.floor(s/4)+1);document.querySelectorAll('.track-lane .playhead').forEach(x=>{x.style.display='block';x.style.left=(normalized/length*100)+'%';});let pn=$('#pianoLine');if(pn){const c=selectedClip(),inside=c&&bar>=c.start&&bar<c.start+c.bars;pn.style.display=inside?'block':'none';if(inside)pn.style.left='calc(70px + (100% - 70px) * '+((normalized-c.start*16)/midiClipSteps(c))+')';}document.querySelectorAll('.drum-cell.playstep').forEach(x=>x.classList.remove('playstep'));document.querySelectorAll(`.drum-cell[data-step="${s}"]`).forEach(x=>x.classList.add('playstep'));
if(liveNetwork?.analyser){const a=liveNetwork.meterData||(liveNetwork.meterData=new Float32Array(liveNetwork.analyser.fftSize));liveNetwork.analyser.getFloatTimeDomainData(a);let v=0,p=0;for(const x of a){v+=x*x;p=Math.max(p,Math.abs(x));}const db=x=>x>0?(20*Math.log10(x)).toFixed(1):'−∞';const rms=Math.sqrt(v/a.length);$('#meterFill').style.width=Math.min(100,p*100)+'%';if($('#masterPeak'))$('#masterPeak').textContent=db(p)+' dBFS';if($('#masterRms'))$('#masterRms').textContent='RMS '+db(rms)+' dBFS';}}
function animate(){if(!playing)return;updatePlayhead();updateMixerMeters();rafId=requestAnimationFrame(animate);}
function midiPosition(){
 if(!playing||!ctx)return null;
 const absolute=playOrigin+Math.max(0,ctx.currentTime-playStart)/stepSec();
 return {absolute,song:transportPosition(absolute)};
}
function midiStatus(msg){const el=$('#midiStatus');if(el)el.textContent=msg;}
function renderMidiPorts(){
 const select=$('#midiInputPort');if(!select)return;
 const ports=midiAccess?[...midiAccess.inputs.values()].filter(p=>p.state==='connected'):[];
 select.replaceChildren(new Option('Tous les claviers','all'),...ports.map(p=>new Option(p.name||p.manufacturer||'Entrée MIDI',p.id)));
 if(midiPort!=='all'&&!ports.some(p=>p.id===midiPort))midiPort='all';
 select.value=midiPort;select.disabled=!midiAccess||!ports.length;$('#midiRecord').disabled=!ports.length;
 midiStatus(!midiAccess?'Non connecté':ports.length?ports.length+' entrée(s) MIDI détectée(s)':'Aucun clavier détecté — branche ton clavier USB.');
}
function releaseMidiVoice(key){
 const v=midiVoices.get(key);if(!v)return;midiVoices.delete(key);clearTimeout(v.timer);
 try{const t=v.ac.currentTime;v.gate.gain.cancelScheduledValues(t);v.gate.gain.setTargetAtTime(0,t,.018);setTimeout(()=>{try{v.gate.disconnect();}catch(e){}},120);}catch(e){}
}
function finishMidiCapture(key,pos=midiPosition()){
 const c=midiCaptures.get(key);if(!c)return false;midiCaptures.delete(key);
 if(c.owner!==project||!project.tracks.includes(c.track)||!c.track.clips.includes(c.clip))return false;
 const n=window.BoomifyMidiInput.finish(c.note,pos?.absolute??c.note.absoluteStep+1);if(!n)return false;
 c.clip.notes=window.BoomifyMidiInput.addNote(c.clip.notes,n);return true;
}
function finishMidiCaptures(prefix=''){
 let changed=false;const pos=midiPosition();
 for(const key of [...midiCaptures.keys()])if(key.startsWith(prefix))changed=finishMidiCapture(key,pos)||changed;
 if(changed){markChange('midi-record');renderAll();}
}
function releaseMidiAll(prefix=''){for(const key of [...midiVoices.keys()])if(key.startsWith(prefix))releaseMidiVoice(key);finishMidiCaptures(prefix);}
function bindMidiPorts(){
 if(!midiAccess)return;
 const current=new Set([...midiAccess.inputs.values()].filter(p=>p.state==='connected'));
 for(const p of midiBoundPorts)if(!current.has(p)){p.onmidimessage=null;releaseMidiAll(p.id+'|');midiBoundPorts.delete(p);}
 for(const p of current)if(!midiBoundPorts.has(p)){p.onmidimessage=e=>handleMidi(p,e.data);midiBoundPorts.add(p);}
 renderMidiPorts();
}
async function connectMidi(){
 if(midiConnecting)return;
 if(!navigator.requestMIDIAccess){midiStatus('Web MIDI indisponible : utilise Chrome ou Edge sur HTTPS.');return;}
 midiConnecting=true;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Web Audio indisponible.');
  if(!midiMonitor||midiMonitor.state==='closed'){midiMonitor=new Audio({latencyHint:'interactive'});midiMonitorBus=midiMonitor.createGain();midiMonitorBus.gain.value=.65;midiMonitorBus.connect(midiMonitor.destination);}
  await midiMonitor.resume();
  if(!midiAccess)midiAccess=await navigator.requestMIDIAccess({sysex:false});
  midiAccess.onstatechange=bindMidiPorts;bindMidiPorts();$('#midiConnect').textContent='MIDI connecté';
 }catch(e){midiStatus('Connexion MIDI impossible : '+e.message);}finally{midiConnecting=false;}
}
function handleMidi(port,data){
 if(midiPort!=='all'&&midiPort!==port.id)return;
 const msg=window.BoomifyMidiInput.parse(data);if(!msg)return;
 const prefix=port.id+'|'+msg.channel+'|',key=prefix+msg.pitch;
 if(msg.type==='panic'){releaseMidiAll(prefix);return;}
 if(msg.type==='off'){releaseMidiVoice(key);if(finishMidiCapture(key)){markChange('midi-record');renderAll();}return;}
 releaseMidiVoice(key);if(finishMidiCapture(key)){markChange('midi-record');renderAll();}
 const t=selectedTrack(),c=selectedClip();if(t?.type!=='synth'){midiStatus('Sélectionne une piste synthé pour jouer.');return;}
 if(midiMonitor?.state==='running'){
  if(midiVoices.size>=24)releaseMidiVoice(midiVoices.keys().next().value);
  try{
   const ac=midiMonitor,gate=ac.createGain();gate.gain.value=Math.min(1,Math.max(0,t.vol??.55))*Math.min(1,Math.max(0,project.master??.78));gate.connect(midiMonitorBus);
   const v={ac,gate,timer:null};midiVoices.set(key,v);
   playSynth(ac,gate,ac.currentTime+.006,msg.pitch,8,t.inst,msg.velocity,t);
   v.timer=setTimeout(()=>releaseMidiVoice(key),8100);
  }catch(e){releaseMidiVoice(key);midiStatus('Lecture MIDI impossible : '+e.message);}
 }
 if(midiArmed&&playing&&c){const pos=midiPosition(),note=pos&&window.BoomifyMidiInput.begin(c,msg.pitch,msg.velocity,pos.song,pos.absolute);if(note)midiCaptures.set(key,{owner:project,track:t,clip:c,note});}
}
$('#midiConnect').addEventListener('click',connectMidi);
$('#midiInputPort').addEventListener('change',e=>{releaseMidiAll();midiPort=e.target.value;});
$('#midiRecord').addEventListener('change',e=>{midiArmed=e.target.checked;if(!midiArmed)finishMidiCaptures();midiStatus(midiArmed?'Enregistrement armé : sélectionne un clip MIDI et lance la lecture.':'Enregistrement désarmé.');});
$('#midiPanic').addEventListener('click',()=>releaseMidiAll());
window.addEventListener('blur',()=>releaseMidiAll());
async function preview(pitch,velocity=.85){try{const A=window.AudioContext||window.webkitAudioContext;const ac=new A();await ac.resume();let gain=ac.createGain();gain.gain.value=.8;gain.connect(ac.destination);playSynth(ac,gain,ac.currentTime+.025,pitch,stepSec()*2,selectedTrack()?.inst||'lead',velocity,selectedTrack()||{});setTimeout(()=>ac.close().catch(()=>{}),1300);}catch(e){toast('Préécoute audio impossible.');}}
async function decodeAudio(data){const A=window.AudioContext||window.webkitAudioContext;if(!A)throw Error('Web Audio API non disponible');let ac=new A();try{return await ac.decodeAudioData(data.slice(0));}finally{ac.close().catch(()=>{});}}
async function useAudioFile(file,tid,startAt=null){if(!file)return;if(!file.type.startsWith('audio/')&&!/\.(wav|mp3|ogg|flac|m4a|aac|opus)$/i.test(file.name)){toast('Sélectionne un fichier audio valide.');return;}const t=trackById(tid);if(!t||t.type!=='audio')return;if(file.size>120*1024*1024){toast('Fichier volumineux : limite de 120 Mo pour cette version.');return;}$('#loaderText').textContent='Décodage du fichier audio...';$('#loader').style.display='flex';try{const arr=await file.arrayBuffer();const buffer=await decodeAudio(arr);let reader=new FileReader();const dataUrl=await new Promise((resolve,reject)=>{reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});const newSampleId=uid();
 try{await window.BoomifyStorage.saveSample(newSampleId,file);t.sampleId=newSampleId;}
 catch(e){console.error('Enregistrement du sample:',e);t.sampleId=null;showStorageWarning('Sample importé mais NON sauvegardé automatiquement. Exporte le projet via « ⇩ Projet » pour ne pas perdre cet audio.');}
 t.buffer=buffer;t.sampleDataUrl=dataUrl;t.sampleName=file.name;t.waveform=waveformPath(buffer);if(t.clips.length){for(let c of t.clips)c.bars=Math.max(1,Math.min(project.bars-c.start,Math.ceil(buffer.duration/barSec())));}if(startAt!==null){t.clips=[];let c=addClip(t,startAt);selection={trackId:t.id,clipId:c?.id||null};}markChange();renderAll();clearMissingSampleWarning();toast('Audio chargé : '+file.name);}catch(e){console.error(e);toast('Impossible de décoder : '+e.message);}finally{$('#loader').style.display='none';$('#audioFile').value='';}}
function exportBarCount(p){
 let end=0;
 for(const t of p.tracks){
  for(const c of t.clips||[]){
   const audible=t.type==='audio'?!!t.buffer:t.type==='drum'?Object.values(c.hits||{}).some(h=>Array.isArray(h)&&h.some(v=>v>0)):(c.notes||[]).length>0;
   if(audible)end=Math.max(end,c.start+c.bars);
  }
 }
 return Math.max(1,Math.min(p.bars,end));
}
let exportBusy=false;
function stemRenderPlan(p,rate=44100){const all={...p,tracks:p.tracks.map(t=>({...t,mute:false,solo:false}))};const bars=exportBarCount(p),seconds=bars*240/p.bpm+pluginTailSeconds(all)+drumSampleTailSeconds(all)+2;return {bars,samples:Math.ceil(seconds*rate),rate};}
async function saveStem(){
 if(exportBusy)return;const t=selectedTrack();if(!t||!t.clips?.length){toast('Sélectionne une piste avec des clips.');return;}
 const owner=project,trackId=t.id,bits=Number($('#exportBits')?.value)||16,Audio=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 if(!Audio){toast('Export audio non pris en charge dans ce navigateur.');return;}
 if(playing)stop();exportBusy=true;$('#loaderText').textContent='Export de la piste '+t.name+'…';$('#loader').style.display='flex';
 try{await new Promise(r=>setTimeout(r,25));if(project!==owner||!project.tracks.includes(t))throw Error('Le projet a changé.');const plan=stemRenderPlan(project);if(plan.samples>plan.rate*600)throw Error('Projet trop long pour cette version.');const name=slug(project.name)+'-piste-'+(project.tracks.indexOf(t)+1)+'-'+slug(t.name);const ac=new Audio(2,plan.samples,plan.rate),network=createNetwork(ac,{stemTrackId:trackId});for(let s=0;s<plan.bars*16;s++)scheduleStep(ac,network,s,s*stepSec(),false);const rendered=await ac.startRendering(),stats=window.BoomifyRenderTools.analyze(rendered);download(name+'.wav',audioBufferToWav(rendered,{bits,gain:1}),'audio/wav');toast('Piste WAV '+bits+' bits exportée'+(stats.over?' — attention : '+stats.over+' échantillons ≥ 0 dBFS.':' — sans mastering global.'));}catch(e){console.error(e);toast('Export piste : '+e.message);}finally{exportBusy=false;$('#loader').style.display='none';}
}
function reportRender(stats,gain=1){const fmt=v=>Number.isFinite(v)?v.toFixed(1):'−∞';const status=$('#exportReport');if(status)status.textContent='Rendu : pic '+fmt(stats.peakDb)+' dBFS · RMS '+fmt(stats.rmsDb)+' dBFS · LUFS-I '+(stats.lufs===null?'durée < 400 ms':fmt(stats.lufs))+' · '+stats.over+' échantillons ≥ 0 dBFS'+(stats.invalid?' · '+stats.invalid+' non finis':'')+' · gain fichier '+fmt(window.BoomifyRenderTools.db(gain))+' dB · pic fichier estimé '+fmt(window.BoomifyRenderTools.db(stats.peak*gain))+' dBFS';}
async function saveWav(range=null,analyzeOnly=false){if(exportBusy)return;if(playing)stop();const Audio=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Audio){toast('Export audio non pris en charge dans ce navigateur.');return;}exportBusy=true;const bits=Number($('#exportBits')?.value)||16,normalize=$('#exportNormalize')?.checked===true;$('#loaderText').textContent=analyzeOnly?'Analyse du rendu hors ligne...':'Rendu WAV hors ligne...';$('#loader').style.display='flex';await new Promise(r=>setTimeout(r,75));try{const rate=44100,exportBars=range?(range.end-range.start)/16:exportBarCount(project),duration=exportBars*barSec()+pluginTailSeconds(project)+drumSampleTailSeconds(project),samples=Math.ceil(duration*rate);if(samples>rate*600){throw Error('Projet trop long pour cette version.');}const ac=new Audio(2,samples,rate);const network=createNetwork(ac);if(range){for(let s=range.start;s<range.end;s++)scheduleStep(ac,network,s,(s-range.start)*stepSec(),false,{restart:s===range.start,endStep:range.end});}else{for(let s=0;s<exportBars*16;s++)scheduleStep(ac,network,s,s*stepSec(),false);}const rendered=await ac.startRendering();$('#loaderText').textContent='Mesure du niveau et de la loudness...';await new Promise(r=>setTimeout(r,25));const stats=window.BoomifyRenderTools.analyze(rendered);stats.lufs=window.BoomifyRenderTools.integratedLoudness(rendered);const gain=normalize?window.BoomifyRenderTools.normalizationGain(stats.peak):1;reportRender(stats,gain);if(analyzeOnly){toast('Analyse du rendu terminée.');return;}$('#loaderText').textContent='Encodage du fichier...';await new Promise(r=>setTimeout(r,50));download(slug(project.name)+(range?'-boucle-'+(range.start/16+1)+'-'+(range.end/16):'')+'.wav',audioBufferToWav(rendered,{bits,gain}),'audio/wav');toast('Export WAV '+bits+' bits terminé ('+duration.toFixed(1)+' s).');}catch(e){console.error(e);toast('Erreur export WAV : '+e.message);}finally{exportBusy=false;$('#loader').style.display='none';}}
function audioBufferToWav(b,options={}){return new Blob([window.BoomifyRenderTools.encode(b,options)],{type:'audio/wav'});}
async function openProject(file){if(!file)return;if(window.BoomifyCollaboration?.active()){toast('Quitte la collaboration avant de changer de projet.');return false;}stop();loopRange=null;loopAnchor=null;$('#loaderText').textContent='Ouverture du projet...';$('#loader').style.display='flex';try{let p=JSON.parse(await file.text());if(!p||p.version!==1||!Array.isArray(p.tracks))throw Error('Format de projet non reconnu');if(p.tracks.length>70)throw Error('Trop de pistes');project={name:p.name||'Projet importé',bpm:Math.max(50,Math.min(240,+p.bpm||150)),bars:Math.max(1,Math.min(256,Math.round(+p.bars||8))),master:Math.max(0,Math.min(1,Number(p.master??.78))),mastering:masterSettings(p),tracks:p.tracks.map(t=>({...makeTrack(t.type||'synth',t.name,t.inst),...t,buffer:null,waveform:null,clips:Array.isArray(t.clips)?t.clips:[]}))};for(let t of project.tracks){if(t.type==='audio'&&t.sampleDataUrl){try{let res=await fetch(t.sampleDataUrl);const audioData=await res.blob();t.buffer=await decodeAudio(await audioData.arrayBuffer());t.waveform=waveformPath(t.buffer);
 t.sampleId=uid();try{await window.BoomifyStorage.saveSample(t.sampleId,audioData);}catch(error){console.error(error);t.sampleId=null;showStorageWarning('Impossible de conserver les samples importés pour la restauration automatique. Exporte le projet manuellement.');}}catch(e){console.error(e);toast('Un sample du projet n’a pas pu être restauré.');}}}await restoreDrumSamples(project.tracks);selection={trackId:project.tracks[0]?.id||null,clipId:project.tracks[0]?.clips[0]?.id||null};clipSelection.clear();clipClipboard=null;pasteMode=false;syncHeader();renderAll();markChange();clearMissingSampleWarning();toast('Projet ouvert : '+project.name);return true;}catch(e){console.error(e);toast('Impossible de charger le projet : '+e.message);return false;}finally{$('#loader').style.display='none';$('#projectFile').value='';}}
function audioBlobToDataUrl(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||new Error('Impossible de lire le sample'));reader.readAsDataURL(blob);});}
async function autosaveRestore(){
 let p=null;
 try {p=await window.BoomifyStorage.loadProject();}
 catch(error){console.error('Stockage local:',error);showStorageWarning('Le stockage automatique du navigateur est indisponible. Utilise « ⇩ Projet » pour conserver ton travail.');}
 if(!p){try{p=JSON.parse(localStorage.getItem('boomify-browser-v1')||'null');}catch(e){console.warn('Ancien autosave invalide',e);}}
 if(!p||p.version!==1||!Array.isArray(p.tracks))return false;
 try{
  project={name:p.name||'Projet restauré',bpm:p.bpm||150,bars:Math.max(1,Math.min(256,Math.round(+p.bars||8))),master:p.master??.78,mastering:masterSettings(p),tracks:p.tracks.map(t=>({...makeTrack(t.type,t.name,t.inst),...t,buffer:null,waveform:null,clips:t.clips||[]}))};
  const missing=[];
  for(const t of project.tracks){if(t.type!=='audio'||!t.sampleName)continue;
   try{
    let blob=t.sampleId?await window.BoomifyStorage.loadSample(t.sampleId):null;
    if(!blob&&t.sampleDataUrl){const response=await fetch(t.sampleDataUrl);blob=await response.blob();}
    if(!blob){missing.push(t.name+' ('+t.sampleName+')');continue;}
    t.buffer=await decodeAudio(await blob.arrayBuffer());t.waveform=waveformPath(t.buffer);t.sampleDataUrl=await audioBlobToDataUrl(blob);
   }catch(error){console.error('Restauration du sample:',error);missing.push(t.name+' ('+t.sampleName+')');}
  }
  await restoreDrumSamples(project.tracks);
  selection={trackId:project.tracks[0]?.id||null,clipId:project.tracks[0]?.clips[0]?.id||null};
  if(missing.length)showStorageWarning('Des samples manquent après restauration : '+missing.join(', ')+'. Réimporte ces fichiers, puis utilise « ⇩ Projet » pour créer une sauvegarde complète.');
  return true;
 }catch(e){console.error('Autosave non restaurable:',e);showStorageWarning('Projet automatique illisible. Vérifie tes sauvegardes manuelles.');return false;}
}
// Global events
$('#undoBtn').addEventListener('click',undoEdit);$('#redoBtn').addEventListener('click',redoEdit);
$('#playBtn').addEventListener('click',()=>playing?pauseTransport():start());$('#stopBtn').addEventListener('click',stop);$('#loopBtn').addEventListener('click',()=>{const resume=playing,pos=currentPlayStep();if(resume)stop();looping=!looping;transportStep=clampTransportStep(pos);renderLoopRange();renderTransportCursor();if(resume)start();toast(looping?'Boucle activée':'Lecture unique activée');});$('#metroBtn').addEventListener('click',()=>{metronome=!metronome;const btn=$('#metroBtn');btn.classList.toggle('is-on',metronome);btn.setAttribute('aria-pressed',String(metronome));btn.setAttribute('aria-label',metronome?'Désactiver le métronome':'Activer le métronome');btn.title=metronome?'Désactiver le métronome':'Activer le métronome';toast(metronome?'Métronome activé':'Métronome désactivé');});
$('#bpm').addEventListener('change',e=>{let n=Math.max(50,Math.min(240,Math.round(+e.target.value||150)));if(n===project.bpm){e.target.value=n;return;}if(playing)stop();project.bpm=n;e.target.value=n;renderAll();markChange();});$('#bars').addEventListener('change',e=>{const n=Math.max(1,Math.min(256,Math.round(+e.target.value||project.bars)));e.target.value=n;if(n===project.bars)return;if(n<project.bars&&project.tracks.some(t=>t.clips.some(c=>c.start+c.bars>n))&&!confirm('Réduire l’arrangement supprimera ou raccourcira certains clips. Continuer ?')){e.target.value=project.bars;return;}if(playing)stop();project.bars=n;if(loopRange&&loopRange.end>n*16){loopRange=null;loopAnchor=null;}for(const t of project.tracks)t.clips=t.clips.filter(c=>c.start<n).map(c=>{const bars=Math.min(c.bars,n-c.start);return t.type==='synth'?{...c,bars,notes:(c.notes||[]).filter(n=>n.step<bars*16).map(n=>({...n,length:Math.min(n.length,bars*16-n.step)})),...(c.acidSweeps?{acidSweeps:c.acidSweeps.slice(0,bars)}:{})}:{...c,bars};});if(!selectedClip())selection.clipId=null;renderAll();markChange();});$('#projectName').addEventListener('input',e=>{project.name=e.target.value;markChange('project-name');});$('#masterVol').addEventListener('input',e=>{project.master=+e.target.value/100;if(liveNetwork)liveNetwork.master.gain.value=project.master;markChange('master-volume');});
$('#saveBtn').addEventListener('click',()=>{download(slug(project.name)+'.boomify.json',JSON.stringify(serialize(true),null,2),'application/json');projectModified=false;toast('Projet enregistré (avec les samples).');});$('#loadBtn').addEventListener('click',()=>$('#projectFile').click());$('#projectFile').addEventListener('change',e=>openProject(e.target.files[0]));$('#exportBtn').addEventListener('click',()=>saveWav());$('#exportMidiBtn').addEventListener('click',()=>{try{download(slug(project.name)+'.mid',window.BoomifyMidiExport.encode(project),'audio/midi');toast('MIDI exporté : notes, tempo et drums GM.');}catch(e){toast(e.message);}});$('#analyzeRenderBtn').addEventListener('click',()=>saveWav(null,true));$('#exportLoopBtn').addEventListener('click',()=>{const range=activeLoopRange();if(range)saveWav(range);});$('#newBtn').addEventListener('click',()=>$('#newModal').style.display='flex');$('#cancelNew').addEventListener('click',()=>$('#newModal').style.display='none');$('#confirmNew').addEventListener('click',()=>{$('#newModal').style.display='none';emptyProject();});$('#newModal').addEventListener('click',e=>{if(e.target.id==='newModal')e.currentTarget.style.display='none';});

const VIEW_PREFS_KEY='boomify-ui-prefs-v1';
const DEFAULT_VIEW={scale:100,compact:false,timelineZoom:120,editorVisible:true,workspaceTab:'notes'};
let viewPrefs={...DEFAULT_VIEW};
try{const saved=JSON.parse(localStorage.getItem(VIEW_PREFS_KEY)||'null');if(saved&&typeof saved==='object')viewPrefs={...viewPrefs,...saved};}catch(_){}
function storeViewPrefs(){try{localStorage.setItem(VIEW_PREFS_KEY,JSON.stringify(viewPrefs));}catch(_){}}
function setViewMenu(open){$('#viewMenu').hidden=!open;$('#viewBtn').setAttribute('aria-expanded',String(open));if(open)setLibraryVisible(false);}
function applyViewPrefs(){
 const scale=[80,90,100,110,125].includes(+viewPrefs.scale)?+viewPrefs.scale:100;
 viewPrefs.scale=scale;
 document.body.style.zoom=String(scale/100);
 $('#uiScale').value=String(scale);
 const compact=!!viewPrefs.compact;document.body.classList.toggle('compact-view',compact);
 $('#compactBtn').setAttribute('aria-pressed',String(compact));
 $('#compactBtn').textContent=compact?'◧ Mode compact : activé':'◫ Mode compact : désactivé';
 const timelineZoom=Math.min(220,Math.max(24,Number(viewPrefs.timelineZoom)||120));
 viewPrefs.timelineZoom=timelineZoom;$('#timelineZoom').value=String(timelineZoom);
 document.documentElement.style.setProperty('--barw',timelineZoom+'px');
 setEditorVisible(viewPrefs.editorVisible!==false);syncWorkspaceTabs();
}
function restoreDefaultView(){viewPrefs={...DEFAULT_VIEW};applyViewPrefs();storeViewPrefs();toast('Affichage réinitialisé.');}
function syncFullscreenControl(){const active=!!document.fullscreenElement;$('#fullscreenBtn').setAttribute('aria-pressed',String(active));$('#fullscreenBtn').textContent=active?'⤢ Quitter le plein écran':'⛶ Plein écran';document.body.classList.toggle('fullscreen-view',active);}
async function toggleFullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else toast('Plein écran non disponible dans ce navigateur.');}
 catch(_){toast('Plein écran refusé. Essaie depuis le site en HTTPS.');}
}
$('#viewBtn').addEventListener('click',()=>setViewMenu($('#viewMenu').hidden));
$('#uiScale').addEventListener('change',e=>{viewPrefs.scale=Number(e.target.value);applyViewPrefs();storeViewPrefs();});
$('#compactBtn').addEventListener('click',()=>{viewPrefs.compact=!viewPrefs.compact;applyViewPrefs();storeViewPrefs();});
$('#resetViewBtn').addEventListener('click',restoreDefaultView);
$('#fullscreenBtn').addEventListener('click',toggleFullscreen);
document.addEventListener('fullscreenchange',syncFullscreenControl);
document.addEventListener('click',e=>{if(!e.target.closest('.view-wrap'))setViewMenu(false);});
function setLibraryVisible(open){const menu=$('#libraryMenu');menu.hidden=!open;$('#libraryBtn').setAttribute('aria-expanded',String(open));}
const workspaceTabs=['notes','sound','effects','automation','mix','master','collaboration'];
const workspaceDetails=new Set();
function workspaceDetail(key,label,html){return '<details class="workspace-detail" data-workspace-detail="'+key+'" '+(workspaceDetails.has(key)?'open':'')+'><summary>'+label+'</summary><div class="workspace-detail-body">'+html+'</div></details>';}
function syncWorkspaceTabs(){
 const tab=workspaceTabs.includes(viewPrefs.workspaceTab)?viewPrefs.workspaceTab:'notes';
 const editor=$('#editor'),fx=$('#fxStrip'),master=$('#masteringPanel');
 editor.hidden=tab!=='notes';fx.hidden=tab==='notes'||tab==='master'||tab==='collaboration';const collab=$('#collaborationPane');if(collab)collab.hidden=tab!=='collaboration';if(master){master.hidden=tab!=='master';if(tab==='master')master.open=true;}
 document.querySelectorAll('[data-workspace-pane]').forEach(p=>p.hidden=p.dataset.workspacePane!==tab);
 document.querySelectorAll('[data-workspace-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.workspaceTab===tab)));
}
function setWorkspaceTab(tab){
 if(!workspaceTabs.includes(tab))return;const was=viewPrefs.workspaceTab;viewPrefs.workspaceTab=tab;setEditorVisible(true);viewPrefs.editorVisible=true;syncWorkspaceTabs();
 if(tab==='notes'&&was!==tab){pianoViewKey=null;renderEditor();}
 if(tab==='mix'){mixPanelOpen=true;mixerOpen=true;const e=$('#channelStrip'),m=$('#mixerOverview');if(e)e.open=true;if(m)m.open=true;drawChannelEQ();updateMixerMeters(true);}
 storeViewPrefs();
}
$('#workspaceTabs').addEventListener('click',e=>{const b=e.target.closest('[data-workspace-tab]');if(b)setWorkspaceTab(b.dataset.workspaceTab);});
document.addEventListener('toggle',e=>{const d=e.target;if(d.matches?.('[data-workspace-detail]')){const key=d.dataset.workspaceDetail;if(d.open)workspaceDetails.add(key);else workspaceDetails.delete(key);}},true);
function closeToolbarMenus(except=null){document.querySelectorAll('[data-toolbar-menu][open]').forEach(d=>{if(d!==except)d.open=false;});}
document.addEventListener('pointerdown',e=>closeToolbarMenus(e.target.closest('[data-toolbar-menu]')));
document.addEventListener('click',e=>{const d=e.target.closest('[data-toolbar-menu]');if(d&&e.target.closest('summary')?.parentElement===d)closeToolbarMenus(d);if(d&&e.target.closest('button')&&!e.target.closest('#midiConnect,#midiPanic,#analyzeRenderBtn'))d.open=false;});
window.BoomifyWorkspace=Object.freeze({reveal(target){const pane=target.closest('[data-workspace-pane]');if(pane)setWorkspaceTab(pane.dataset.workspacePane);else if(target.id==='fxStrip')setWorkspaceTab('effects');else if(target.closest('#editorSection'))setWorkspaceTab('notes');const menu=target.closest('[data-toolbar-menu]');if(menu){closeToolbarMenus(menu);menu.open=true;}for(let n=target.parentElement;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;}});
function setEditorVisible(open){editorVisible=open;$('#editorWorkspace').hidden=!open;$('#toggleEditor').textContent=open?'Masquer l’éditeur':'Afficher l’éditeur';$('#toggleEditor').setAttribute('aria-expanded',String(open));}
$('#copyClips').insertAdjacentHTML('afterend','<button class="btn small" id="mergeMidi" title="Fusionner des clips MIDI contigus sur la même piste">Fusionner MIDI</button>');$('#mergeMidi').addEventListener('click',mergeSelectedMidi);$('#mergeMidi').insertAdjacentHTML('afterend','<button class="btn small" id="splitMidi">Diviser MIDI</button><button class="btn small" id="splitMidiAll">Diviser par mesure</button>');$('#splitMidi').addEventListener('click',()=>splitSelectedMidi(false));$('#splitMidiAll').addEventListener('click',()=>splitSelectedMidi(true));for(const id of ['mergeMidi','splitMidi','splitMidiAll'])$('#clipToolsBody').append($('#'+id));
$('#copyClip').addEventListener('click',copySelectedClips);$('#copyClips').addEventListener('click',copySelectedClips);
$('#pasteClip').addEventListener('click',()=>setPasteMode(!pasteMode));$('#pasteClips').addEventListener('click',()=>setPasteMode(!pasteMode));
$('#libraryBtn').addEventListener('click',()=>setLibraryVisible($('#libraryMenu').hidden));
document.addEventListener('click',e=>{if(!e.target.closest('.library-wrap'))setLibraryVisible(false);});
$('#toggleEditor').addEventListener('click',()=>{setEditorVisible(!editorVisible);viewPrefs.editorVisible=editorVisible;storeViewPrefs();});
$('#timelineZoom').addEventListener('input',e=>{viewPrefs.timelineZoom=+e.target.value;document.documentElement.style.setProperty('--barw',`${viewPrefs.timelineZoom}px`);storeViewPrefs();});
$('#addDrum').addEventListener('click',()=>addTrack('drum'));$('#addSynth').addEventListener('click',()=>addTrack('synth'));$('#addAudio').addEventListener('click',()=>addTrack('audio'));$('#libraryMenu').addEventListener('click',e=>{if(e.target.closest('#addDrum,#addSynth,#addAudio'))setLibraryVisible(false);});$('#duplicateClip').addEventListener('click',duplicateSelected);$('#deleteClip').addEventListener('click',deleteSelected);$('#clearClip').addEventListener('click',clearSelected);
function activeLoopRange(){
 if(!looping||!loopRange)return null;
 const start=Math.min(loopRange.start,project.bars*16-16),end=Math.min(loopRange.end,project.bars*16);
 return end>start?{start,end}:null;
}
function transportPosition(step){
 const range=activeLoopRange();
 if(range)return range.start+((step-range.start)%(range.end-range.start)+(range.end-range.start))%(range.end-range.start);
 return looping?step%(project.bars*16):Math.min(project.bars*16,step);
}
function renderLoopRange(){
 const range=activeLoopRange();
 document.querySelectorAll('.ruler-bar').forEach((el,i)=>{
 const active=range&&i*16>=range.start&&i*16<range.end;
 el.style.background=active?'rgba(34,197,94,.24)':loopAnchor===i?'rgba(34,197,94,.12)':'';
 el.style.boxShadow=active?'inset 0 -3px #22c55e':'';
 });
 const from=$('#loopFrom'),to=$('#loopTo');if(from&&to){from.max=to.max=project.bars;if(loopRange){from.value=loopRange.start/16+1;to.value=loopRange.end/16;}else{from.value=Math.min(project.bars,+from.value||1);to.value=Math.min(project.bars,+to.value||4);}}const btn=$('#loopBtn');btn.title='Boucle : Shift+clic sur deux mesures, Alt+clic pour effacer';
 btn.classList.toggle('is-on',looping);const exportLoop=$('#exportLoopBtn');if(exportLoop)exportLoop.disabled=!range;
}
function setLoopRange(bar){
 if(loopAnchor===null){loopAnchor=bar;renderLoopRange();toast('Début de boucle : mesure '+(bar+1)+'. Shift+clic sur la dernière mesure.');return;}
 const resume=playing;if(resume)stop();
 loopRange={start:Math.min(loopAnchor,bar)*16,end:(Math.max(loopAnchor,bar)+1)*16};loopAnchor=null;looping=true;
 transportStep=loopRange.start;renderLoopRange();renderTransportCursor();if(resume)start();
 toast('Boucle : mesures '+(loopRange.start/16+1)+' à '+(loopRange.end/16)+'.');
}
function clearLoopRange(){
 const resume=playing,pos=currentPlayStep();if(resume)stop();
 loopRange=null;loopAnchor=null;transportStep=clampTransportStep(pos);renderLoopRange();renderTransportCursor();if(resume)start();
 toast('Boucle personnalisée effacée.');
}
$('#applyLoopRange').addEventListener('click',()=>{const a=Math.max(1,Math.min(project.bars,Math.round(+$('#loopFrom').value||1))),b=Math.max(1,Math.min(project.bars,Math.round(+$('#loopTo').value||a)));loopAnchor=a-1;setLoopRange(b-1);});
$('#clearLoopRange').addEventListener('click',clearLoopRange);
function clampTransportStep(step){return Math.max(0,Math.min(project.bars*16-1,Math.floor(step)||0));}
function renderTransportCursor(){
 transportStep=clampTransportStep(transportStep);
 const bar=Math.floor(transportStep/16),beat=Math.floor(transportStep%16/4)+1;
 $('#counter').textContent=String(bar+1).padStart(2,'0')+':'+beat;
 document.querySelectorAll('.track-lane .playhead').forEach(x=>{x.style.display='block';x.style.left=(transportStep/(project.bars*16)*100)+'%';});
}
function seekTransport(step){
 const resume=playing;if(resume)stop();
 transportStep=clampTransportStep(step);renderTransportCursor();if(resume)start();
}
$('#timeline').addEventListener('click',e=>{
 const ruler=e.target.closest('.ruler-bars');
 if(ruler){const rect=ruler.getBoundingClientRect();if(rect.width>0){const step=clampTransportStep((e.clientX-rect.left)/rect.width*project.bars*16);if(e.altKey)clearLoopRange();else if(e.shiftKey)setLoopRange(Math.floor(step/16));else seekTransport(step);}return;}

 const target=e.target,lane=target.closest('.track-lane');
 if(pasteMode&&lane){const row=project.tracks.findIndex(t=>t.id===lane.dataset.lane);pasteGroupAt(clipClipboard,row,getLaneBar(lane,e.clientX));return;}
 const mute=target.closest('[data-mute]'),solo=target.closest('[data-solo]'),sel=target.closest('[data-selecttrack]');
 if(mute||solo){const t=trackById((mute||solo).dataset[mute?'mute':'solo']);if(!t)return;if(mute)t.mute=!t.mute;else t.solo=!t.solo;syncNetwork();renderTimeline();markChange();return;}
 if(sel){const t=trackById(sel.dataset.selecttrack);selectClip(t.id,t.clips[0]?.id||null);return;}
 if(target.closest('input'))return;
 const clip=target.closest('.clip');
 if(clip){selectClip(clip.dataset.track,clip.dataset.clip,e.ctrlKey||e.metaKey?'toggle':e.shiftKey?'range':'single',true);return;}
 if(lane){const t=trackById(lane.dataset.lane),bar=getLaneBar(lane,e.clientX);if(!t)return;
  if(e.ctrlKey||e.metaKey||e.shiftKey)return;
  const existing=t.clips.find(c=>bar>=c.start&&bar<c.start+c.bars);
  if(existing){selectClip(t.id,existing.id);return;}
  const c=addClip(t,bar);if(c)selectClip(t.id,c.id);
 }
});
$('#timeline').addEventListener('dblclick',e=>{const clip=e.target.closest('.clip');if(!clip)return;selectClip(clip.dataset.track,clip.dataset.clip,'single',true);setWorkspaceTab('notes');$('#editorSection').scrollIntoView({behavior:'smooth',block:'nearest'});toast('Clip ouvert dans l’éditeur.');});
function changeInstrument(trackId,newInst){
 const t=trackById(trackId);
 if(!t||t.type!=='synth'||!INSTRUMENT_CHOICES.some(([id])=>id===newInst))return;
 if(t.inst===newInst)return;
 t.inst=newInst;markChange();renderAll();
 toast('Instrument de '+t.name+' : '+INSTRUMENT_CHOICES.find(([id])=>id===newInst)[1]);
}
$('#timeline').addEventListener('change',e=>{
 if(e.target.matches('.track-title')){const t=trackById(e.target.dataset.name);if(!t)return;t.name=e.target.value.slice(0,26)||'Piste';markChange();renderAll();return;}
 if(e.target.matches('[data-inst]')){changeInstrument(e.target.dataset.inst,e.target.value);}
});
$('#timeline').addEventListener('input',e=>{if(e.target.matches('[data-vol]')){let t=trackById(e.target.dataset.vol);t.vol=+e.target.value/100;syncNetwork();if(selection.trackId===t.id){let fx=$('#fxVolume');if(fx){fx.value=+e.target.value;$('#fxVolumeVal').textContent=e.target.value+'%';}}markChange('track-volume-'+t.id);}});
function planGroupMove(tracks,ids,delta,bars){
 const moving=new Set(ids),moves=[];
 for(const t of tracks)for(const c of t.clips){
  if(!moving.has(c.id))continue;
  const start=c.start+delta;
  if(start<0||start+c.bars>bars||t.clips.some(x=>!moving.has(x.id)&&start<x.start+x.bars&&start+c.bars>x.start))return null;
  moves.push({clip:c,start});
 }
 return moves.length===moving.size?moves:null;
}
let audioEdgeDrag=null;
$('#timeline').addEventListener('pointerdown',e=>{
 const edge=e.target.closest('[data-audio-edge]'),el=e.target.closest('[data-clip]');if(!el||e.button!==0||pasteMode)return;
 const t=trackById(el.dataset.track),c=t?.clips.find(x=>x.id===el.dataset.clip);if(!t?.buffer||!c||(!edge&&(!isVocalTrack(t)||e.ctrlKey||e.metaKey||e.shiftKey||(clipSelection.size>1&&clipSelection.has(c.id)))))return;
 e.preventDefault();e.stopPropagation();const lane=el.closest('.track-lane'),px=lane.getBoundingClientRect().width/(project.bars*16);
 const total=c.audioStretchSteps||t.buffer.duration/stepSec(),trim=c.audioTrimStartSteps||0,len=c.audioTrimSteps||Math.max(1,Math.ceil(total-trim)),start=c.start*16+(c.audioOffsetSteps||0);
 audioEdgeDrag={edge,el,t,c,px,x:e.clientX,start,len,trim,total,originalLeft:el.style.left,originalWidth:el.style.width,move:!edge,left:edge?.dataset.audioEdge==='left',stretch:!!edge&&e.shiftKey&&edge.dataset.audioEdge!=='left',pointer:e.pointerId};
 (edge||el).setPointerCapture(e.pointerId);el.draggable=false;
});
$('#timeline').addEventListener('pointermove',e=>{
 const d=audioEdgeDrag;if(!d||d.pointer!==e.pointerId)return;
 if(d.move){d.delta=Math.max(-d.start,Math.min(Math.floor(project.bars*16-d.start-d.len),Math.round((e.clientX-d.x)/d.px)));d.el.style.left='calc(var(--barw) * '+(d.start+d.delta)/16+' + 3px)';return;}
 const delta=Math.round((e.clientX-d.x)/d.px),min=d.left?-d.trim:1-d.len,max=d.left?d.len-1:Math.max(0,Math.min(project.bars*16-d.start-d.len,d.stretch?Infinity:Math.ceil(d.total-d.trim)-d.len));
 d.delta=Math.max(min,Math.min(max,delta));const start=d.start,len=d.len+(d.left?-d.delta:d.delta);
 d.el.style.left='calc(var(--barw) * '+start/16+' + 3px)';d.el.style.width='calc(var(--barw) * '+len/16+' - 6px)';
});
function finishAudioEdge(e,cancel=false){
 const d=audioEdgeDrag;if(!d||d.pointer!==e.pointerId)return;audioEdgeDrag=null;d.el.draggable=true;
 // A click on a vocal clip or trim handle is not an edit. Restore its preview
 // in place: replacing the timeline here would remove the pending click target.
 if(cancel||!d.delta){d.el.style.left=d.originalLeft;d.el.style.width=d.originalWidth;return;}
 const start=d.start+(d.move?d.delta:0),len=d.len+(d.move?0:d.left?-d.delta:d.delta),bar=Math.floor(start/16),offset=start%16,bars=Math.ceil((offset+len)/16);
 if(d.t.clips.some(x=>x!==d.c&&x.start<bar+bars&&x.start+x.bars>bar)){toast('Un autre clip occupe cette zone.');renderTimeline();return;}
 if(d.move){}else if(d.stretch){try{const A=window.OfflineAudioContext||window.webkitOfflineAudioContext;stretchedClipBuffer(new A(1,1,d.t.buffer.sampleRate),d.t,{audioStretchSteps:len});}catch(err){toast(err.message);renderTimeline();return;}d.c.audioStretchSteps=len;d.c.audioTrimStartSteps=0;d.c.audioTrimSteps=len;}
 else{d.c.audioTrimStartSteps=d.trim+(d.left?d.delta:0);d.c.audioTrimSteps=len;}
 if(playing)stop();d.c.start=bar;d.c.bars=bars;d.c.audioOffsetSteps=offset;markChange();renderAll();
}
$('#timeline').addEventListener('pointerup',e=>finishAudioEdge(e));
$('#timeline').addEventListener('pointercancel',e=>finishAudioEdge(e,true));
$('#timeline').addEventListener('dragstart',e=>{
 const el=e.target.closest('.clip');if(!el)return;if(audioEdgeDrag||e.target.closest('[data-audio-edge]')){e.preventDefault();return;}
 const t=trackById(el.dataset.track),c=t?.clips.find(x=>x.id===el.dataset.clip);if(!c)return;
 const refs=selectedClipRefs(),ids=refs.some(x=>x.clip.id===c.id)?refs.map(x=>x.clip.id):[c.id];
 const lane=el.closest('.track-lane');
 dragState={tid:t.id,cid:c.id,ids,offset:Math.max(0,Math.min(c.bars-1,getLaneBar(lane,e.clientX)-c.start))};
 e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','boomify-clip');
});
$('#timeline').addEventListener('dragover',e=>{if(e.target.closest('.track-lane')){e.preventDefault();e.dataTransfer.dropEffect='move';}});
$('#timeline').addEventListener('drop',e=>{
 const lane=e.target.closest('.track-lane');if(!lane)return;e.preventDefault();
 if(e.dataTransfer.files?.length){const t=trackById(lane.dataset.lane);if(t?.type==='audio'){loadTrackId=t.id;useAudioFile(e.dataTransfer.files[0],t.id,getLaneBar(lane,e.clientX));}else toast('Dépose ton fichier sur une piste Audio.');dragState=null;return;}
 const d=dragState;dragState=null;if(!d)return;
 const t=trackById(d.tid),c=t?.clips.find(x=>x.id===d.cid);
 if(!t||!c||t.id!==lane.dataset.lane){toast('Déplace la sélection horizontalement sur sa piste.');return;}
 const delta=getLaneBar(lane,e.clientX)-d.offset-c.start;
 const moves=planGroupMove(project.tracks,d.ids,delta,project.bars);
 if(!moves){toast('Déplacement impossible : emplacement occupé ou hors arrangement.');return;}
 if(!delta)return;
 for(const m of moves)m.clip.start=m.start;
 clipSelection=new Set(d.ids);selection={trackId:t.id,clipId:c.id};markChange();renderAll();
 toast(moves.length+' clip(s) déplacé(s).');
});
$('#timeline').addEventListener('dragend',()=>dragState=null);
$('#editor').addEventListener('click',e=>{if(e.target.closest('#sampleLibraryPad,#sampleLibraryAudio')){openSampleLibrary(e.target.closest('#sampleLibraryPad')?'pad':'audio');return;}const lab=e.target.closest('#sampleLabPad,#sampleLabAudio,#sampleLabSynth');if(lab){openSampleLab(lab.id==='sampleLabPad'?'pad':lab.id==='sampleLabSynth'?'synth':'audio');return;}if(e.target.closest('#velocityDeselect')){velocityNote=null;renderEditor();return;}if(e.target.closest('#importVocalTake')){if(!vocalBusy)$('#vocalTakeFile').click();return;}if(e.target.closest('#downloadVocalTake')){if(vocalDraft&&!vocalBusy)download(vocalDraft.name,vocalDraft,'audio/wav');return;}if(e.target.closest('#deleteVocalTake')){if(!vocalBusy&&vocalBank.current()&&confirm('Supprimer cette prise temporaire ?')){readVocalForm();loadVocalTake(vocalBank.remove(vocalBank.current().id));renderEditor();}return;}if(e.target.closest('#applyAudioEnvelope,#resetAudioEnvelope')){applyAudioEnvelope(!!e.target.closest('#resetAudioEnvelope'));return;}if(e.target.closest('#applyMidiEdit')){applyMidiEdit();return;}if(e.target.closest('#applyRumble,#previewRumble')){applyRumble(!!e.target.closest('#previewRumble'));return;}if(e.target.closest('#previewKickDesign')){previewDrumPad(selectedTrack(),'kick');return;}if(e.target.closest('#resetKickDesign')){const t=selectedTrack();if(t?.type!=='drum')return;if(t.kickStyle==='hardstyle')t.kickDesigner={};else{const next={...t.kickProfileDesigners};delete next[t.kickStyle];t.kickProfileDesigners=next;}markChange();renderDrumEditor(selectedClip());return;}if(e.target.closest('#applyDrumPattern')){applyDrumPattern();return;}if(e.target.closest('#previewTrimmedVocal')){previewTrimmedVocal();return;}if(e.target.closest('#trimVocalSilence')){trimVocalSilence();return;}if(e.target.closest('#applyAudioStretch,#resetAudioStretch')){applyAudioStretch(!!e.target.closest('#resetAudioStretch'));return;}if(e.target.closest('#generateVocal')){generateVocal();return;}if(e.target.closest('#processVocal,#resetVocalEdit')){processVocalDraft(!!e.target.closest('#resetVocalEdit'));return;}if(e.target.closest('#speakVocal')){generateNeuralVocal();return;}if(e.target.closest('#insertNeuralVocal')){insertNeuralVocal().catch(e=>toast('Vocal Lab : '+e.message));return;}if(e.target.closest('#applyGroupSweep')){applyAcidGroupSweep();return;}if(e.target.closest('#randomizer summary'))randomizerOpen=!$('#randomizer').open;if(e.target.closest('#randGenerate,#randVary')){applyRandomizer(!!e.target.closest('#randVary'));return;}const pad=e.target.closest('[data-drum-pad]');if(pad){activeDrumPad=pad.dataset.drumPad;renderDrumEditor(selectedClip());return;}if(e.target.id==='previewDrumPad'){previewDrumPad(selectedTrack(),activeDrumPad);return;}if(e.target.id==='importDrumPad'){const t=selectedTrack(),d=activeDrumPad,input=document.createElement('input');input.type='file';input.accept='audio/*,.wav,.mp3,.ogg,.flac';input.onchange=()=>importDrumSample(input.files[0],t.id,d);input.click();return;}if(e.target.id==='resetDrumSample'){editDrumPad(selectedTrack(),activeDrumPad,{sample:null});markChange();renderDrumEditor(selectedClip());return;}const hit=e.target.closest('[data-hit]');if(hit){const c=selectedClip();if(!c)return;let d=hit.dataset.hit,s=+hit.dataset.step;c.hits=c.hits||{};if(!Array.isArray(c.hits[d]))c.hits[d]=Array(16).fill(0);let old=c.hits[d][s];c.hits[d][s]=e.shiftKey?(old>=.95?0:1):(old?0:.75);markChange();renderTimeline();renderDrumEditor(c);return;}const key=e.target.closest('[data-key]');if(key){preview(+key.dataset.key);return;}if(e.target.closest('#chooseSample')||e.target.closest('#sampleDrop')){loadTrackId=selection.trackId;$('#audioFile').click();return;}});
$('#editor').addEventListener('input',e=>{if(e.target.id==='noteVelocity'){const c=selectedClip(),n=selectedVelocityNote(c),v=Math.max(1,Math.min(100,Number(e.target.value)))/100;if(n){n.velocity=v;markChange('velocity-'+c.id+'-'+c.notes.indexOf(n));const el=$('#editor [data-note="'+c.notes.indexOf(n)+'"]');if(el)el.title=midiName(n.pitch)+' • '+n.length+' pas • Vélocité '+Math.round(v*100)+'%'+(n.accent?' • Accent':'');}else newNoteVelocity=v;$('#noteVelocityVal').textContent=Math.round(v*100)+'%';return;}const key=e.target.dataset.padParam,t=selectedTrack();if(!['volume','pitch','drive'].includes(key)||t?.type!=='drum')return;editDrumPad(t,activeDrumPad,{[key]:Number(e.target.value)});$('#drumPad_'+key+'Val').textContent=e.target.value+(key==='pitch'?' st':'%');markChange('pad-'+t.id+'-'+activeDrumPad+'-'+key);});
$('#editor').addEventListener('change',e=>{if(e.target.id==='noteVelocity'){const n=selectedVelocityNote(selectedClip());if(n&&!playing)preview(n.pitch,n.velocity);return;}if(e.target.id==='vocalTake'){selectVocalTake(e.target.value);return;}if(e.target.id==='vocalTakeFile'){importVocalTake(e.target.files[0]);e.target.value='';return;}if(['vocalText','vocalVoice','vocalStyle','vocalSpeed','vocalBpm','vocalBeats'].includes(e.target.id)){readVocalForm();return;}if(e.target.id==='midiEditOperation'){midiEditOperation=e.target.value;const [min,max]=window.BoomifyMidiEdit.limits[midiEditOperation],input=$('#midiEditAmount');input.min=min;input.max=max;input.value={transpose:12,nudge:1,velocity:80,gate:50}[midiEditOperation];return;}if(e.target.id==='drumPatternChoice'){drumPatternChoice=e.target.value;return;}if(e.target.id==='drumPatternMode'){drumPatternMode=e.target.value;return;}if(e.target.id==='drumPatternFill'){drumPatternFill=Number(e.target.value);return;}if(e.target.matches('[data-kick-pitch]')){const c=selectedClip();if(!c)return;c.kickPitches=Array.from({length:16},(_,i)=>kickStepPitch(c,i));c.kickPitches[+e.target.dataset.kickPitch]=Math.max(-24,Math.min(24,+e.target.value||0));markChange();return;}if(e.target.matches('[data-kick-design]')){const t=selectedTrack(),field=KICK_DESIGNER_FIELDS.find(x=>x[0]===e.target.dataset.kickDesign);if(!t||!field)return;const [key,label,def,min,max]=field,style=window.BoomifyKicks.normalize(t.kickStyle),settings=window.BoomifyKicks.settings(style,kickDesignerFor(t));if(!settings)return;const raw=Number(e.target.value),value=Number.isFinite(raw)&&e.target.value!==''?Math.max(min,Math.min(max,raw)):settings[key];e.target.value=value;if(style==='hardstyle')t.kickDesigner={...t.kickDesigner,[key]:value};else t.kickProfileDesigners={...t.kickProfileDesigners,[style]:{...kickDesignerFor(t),[key]:value}};markChange();return;}if(e.target.closest('#randomizer')){const t=selectedTrack();if(t)readRandomizer(t);return;}if(['legatoMode','legatoSlideMs'].includes(e.target.id)){const t=selectedTrack(),c=selectedClip();if(!t||!c||!legatoSupported(t.inst))return;if(playing)stop();if(e.target.id==='legatoMode')t.legato=e.target.checked;else t.legatoSlideMs=acidParam(Number(e.target.value),140,20,250);markChange();renderPianoEditor(t,c);return;}if(e.target.id==='acidSweepBar'){pianoSweepBar=+e.target.value;renderPianoEditor(selectedTrack(),selectedClip());return;}if(['acidSweepEnabled','acidSweepStart','acidSweepEnd'].includes(e.target.id)){const c=selectedClip(),t=selectedTrack();if(!c||!acidSweepSupported(t?.inst))return;const max=acidSweepMax(t.inst),start=acidParam(Number($('#acidSweepStart').value),550,550,max),end=acidParam(Number($('#acidSweepEnd').value),max,550,max);const sweep={enabled:$('#acidSweepEnabled').checked,start,end};if(c.bars>1||c.acidSweeps){if(!c.acidSweeps)c.acidSweeps=Array.from({length:c.bars},()=>c.acidSweep?{...c.acidSweep}:null);c.acidSweeps[pianoSweepBar]=sweep;}else c.acidSweep=sweep;markChange();renderPianoEditor(t,c);return;}if(e.target.id==='instSelect'){changeInstrument(selection.trackId,e.target.value);}if(e.target.id==='noteLen')noteLength=+e.target.value;if(e.target.id==='kickStyleSelect'){const t=selectedTrack();if(t?.type==='drum'){t.kickStyle=window.BoomifyKicks.normalize(e.target.value);markChange();renderDrumEditor(selectedClip());toast('Kick '+t.kickStyle+' activé.');}}});
let drawing=null,noteDrag=null;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
$('#editor').addEventListener('pointerdown',e=>{
 if(e.button!==0&&e.button!==2)return;
 const note=e.target.closest('.piano-note:not(.ghost)');
 if(note){
  const clip=selectedClip(),index=Number(note.dataset.note),n=clip?.notes?.[index];if(!n)return;
  if(e.button===2){clip.notes.splice(index,1);markChange();renderTimeline();renderPianoEditor(selectedTrack(),clip);e.preventDefault();return;}
  if(e.altKey&&selectedTrack()?.inst==='acid'){n.slide=n.slide!==true;markChange();renderTimeline();renderPianoEditor(selectedTrack(),clip);e.preventDefault();return;}
  if(e.shiftKey&&selectedTrack()?.inst==='acid'){n.accent=n.accent!==true;markChange();renderTimeline();renderPianoEditor(selectedTrack(),clip);e.preventDefault();return;}
  const grid=note.closest('.piano-gridrow');noteDrag={element:note,grid,pointerId:e.pointerId,index,startX:e.clientX,startY:e.clientY,original:{...n},resize:!!e.target.closest('.note-resize'),step:n.step,pitch:n.pitch,length:n.length};
  e.preventDefault();note.setPointerCapture(e.pointerId);note.classList.add('dragging');return;
 }
 if(e.button!==0)return;
 const target=e.target.closest('.piano-cell');if(!target)return;
 const grid=target.closest('.piano-gridrow');if(!grid)return;
 const pitch=+grid.dataset.pitch,start=+target.dataset.step;
 drawing={pitch,start,end:start,grid,pointerId:e.pointerId};e.preventDefault();grid.setPointerCapture(e.pointerId);showGhost();
});
function showGhost(){if(!drawing)return;let {grid,start,end}=drawing;grid.querySelector('.piano-note.ghost')?.remove();const steps=midiClipSteps(selectedClip());const ghost=document.createElement('div');ghost.className='piano-note ghost';ghost.style.left=(start/steps*100)+'%';ghost.style.width=(Math.max(1,end-start+1)/steps*100)+'%';grid.appendChild(ghost);}
$('#editor').addEventListener('pointermove',e=>{
 if(noteDrag){const d=noteDrag,steps=midiClipSteps(selectedClip()),stepWidth=d.grid.getBoundingClientRect().width/steps;
  const deltaSteps=Math.round((e.clientX-d.startX)/stepWidth);
  if(d.resize){d.length=clamp(d.original.length+deltaSteps,1,steps-d.original.step);d.element.style.width=d.length/steps*100+'%';}
  else{d.step=clamp(d.original.step+deltaSteps,0,Math.max(0,steps-d.original.length));d.pitch=clamp(d.original.pitch+Math.round((d.startY-e.clientY)/23),24,83);d.element.style.left=d.step/steps*100+'%';d.element.style.transform=`translateY(${(d.original.pitch-d.pitch)*23}px)`;}
  return;
 }
 if(!drawing)return;const r=drawing.grid.getBoundingClientRect();const steps=midiClipSteps(selectedClip());const step=Math.floor((e.clientX-r.left)/r.width*steps);drawing.end=clamp(Math.max(drawing.start,step),drawing.start,steps-1);showGhost();
});
function finishEdit(e){
 if(noteDrag){const d=noteDrag;noteDrag=null;try{d.element.releasePointerCapture(d.pointerId);}catch(_){}
  const c=selectedClip(),n=c?.notes?.[d.index];if(n){velocityNote=n;const changed=n.pitch!==d.pitch||n.step!==d.step||n.length!==d.length;n.pitch=d.pitch;n.step=d.step;n.length=d.length;if(changed){markChange();renderTimeline();}renderPianoEditor(selectedTrack(),c);}return;
 }
 if(!drawing)return;const {pitch,start,end,grid}=drawing;drawing=null;try{grid.releasePointerCapture(e.pointerId);}catch(_){}grid.querySelector('.ghost')?.remove();const len=end===start?noteLength:end-start+1;const c=selectedClip();if(c){const n={pitch,step:start,length:Math.min(len,midiClipSteps(c)-start),velocity:newNoteVelocity};c.notes.push(n);velocityNote=n;markChange();renderTimeline();renderPianoEditor(selectedTrack(),c);preview(pitch,n.velocity);}
}
$('#editor').addEventListener('pointerup',finishEdit);
$('#editor').addEventListener('pointercancel',e=>{if(noteDrag){const d=noteDrag;noteDrag=null;d.element.style.transform='';renderPianoEditor(selectedTrack(),selectedClip());}drawing=null;});
$('#editor').addEventListener('contextmenu',e=>{if(e.target.closest('.piano-note,.piano-cell'))e.preventDefault();});
$('#audioFile').addEventListener('change',e=>useAudioFile(e.target.files[0],loadTrackId));$('#editor').addEventListener('dragover',e=>{if(e.target.closest('#sampleDrop')){e.preventDefault();$('#sampleDrop').classList.add('dragover');}});$('#editor').addEventListener('dragleave',e=>{if(e.target.closest('#sampleDrop'))$('#sampleDrop').classList.remove('dragover');});$('#editor').addEventListener('drop',e=>{if(e.target.closest('#sampleDrop')){e.preventDefault();loadTrackId=selection.trackId;useAudioFile(e.dataTransfer.files[0],loadTrackId);}});
function syncNetwork(){syncMixerOverview();if(!liveNetwork)return;const anySolo=project.tracks.some(t=>t.solo);for(let t of project.tracks){let n=liveNetwork.nodes.get(t.id);if(n){n.gain.gain.value=t.mute||(anySolo&&!t.solo)?0:t.vol;n.pan.pan.value=t.pan;syncTrackProcessing(n,t);if(n.channelStrip)window.BoomifyChannelStrip.sync(n.channelStrip,t);for(const c of t.clips||[]){const fx=n.clipFx?.get(c.id);if(fx)syncTrackProcessing(fx,effectiveClipFx(t,c));}}}}
$('#fxStrip').addEventListener('input',e=>{let t=selectedTrack();if(!t)return;const {id,value}=e.target;if(id==='curveKind'){curveKind=value==='filter'?'filter':'volume';loadCurveDraft(true);renderFx();return;}if(id==='workspaceInstrument'){changeInstrument(t.id,value);return;}if(id==='personalPresetSelect'){personalPresetId=value;return;}if(e.target.matches('[data-mix-vol]')){const track=trackById(e.target.dataset.mixVol);if(track){track.vol=+value/100;const f=document.querySelector('[data-vol="'+CSS.escape(track.id)+'"]');if(f)f.value=value;if(track===t&&$('#fxVolume')&&fxScope==='track'){$('#fxVolume').value=value;$('#fxVolumeVal').textContent=value+'%';}syncNetwork();markChange('track-volume-'+track.id);}return;}if(id==='peqBand'){mixBand=Number(value);renderFx();return;}if(/^(peq(Enabled|Frequency|Gain|Q)|tc(Enabled|Threshold|Ratio|Attack|Release|Knee|Makeup))$/.test(id)){if(e.target.type==='checkbox'||value!=='')updateChannelSettings(t,id,e.target.type==='checkbox'?e.target.checked:Number(value));return;}if(id==='expressionKind'){expressionKind=value==='saturation'?'saturation':'pitch';renderFx();return;}const leadKey=e.target.dataset.leadParam;if(leadKey){const v=setLeadParam(t,leadKey,Number(value));if(v!==undefined){$('#lead_'+leadKey+'Val').textContent=v;markChange('lead-'+t.id+'-'+t.inst+'-'+leadKey);}return;}if(id==='leadWave'){setLeadParam(t,'wave',value);markChange();return;}let target='track';if(id==='fxScope'){fxScope=value==='clip'&&fxSelectedClip()?'clip':'track';renderFx();return;}if(Object.hasOwn(BASS_CONTROLS,id)){t[id]=bassValue({[id]:+value},id);$('#'+id+'Val').textContent=t[id]+BASS_CONTROLS[id][3];markChange('bd-'+t.id+'-'+id);return;}else if(id==='bdWave'){t.bdWave=bassWave({bdWave:value});markChange();return;}else if(Object.hasOwn(FX_CONTROLS,id)){const v=fxValue({[id]:+value},id);target=saveScopedFx(t,id,v);$('#'+id+'Val').textContent=v+'%';}else if(id==='delayDivision'){target=saveScopedFx(t,'delayDivision',delayDivision({delayDivision:value}));}else if(id==='reverbSize'){target=saveScopedFx(t,'reverbSize',reverbSize({reverbSize:value}));}else if(id==='fxVolume'){t.vol=+value/100;$('#fxVolumeVal').textContent=value+'%';const v=document.querySelector(`[data-vol="${t.id}"]`);if(v)v.value=value;}else if(id==='fxPan'){t.pan=+value/100;$('#fxPanVal').textContent=value;}else if(id==='fxCutoff'){const v=Math.round(120*(20000/120)**(+value/100));target=saveScopedFx(t,'cutoff',v);$('#fxCutoffVal').textContent=v+' Hz';}else if(id==='fxDrive'){target=saveScopedFx(t,'drive',+value);$('#fxDriveVal').textContent=value+'%';}else if(['eqLow','eqMid','eqHigh'].includes(id)){const v=eqGain(+value);target=saveScopedFx(t,id,v);$('#'+id+'Val').textContent=v+' dB';}else if(id==='acidResonance'){t.acidResonance=acidParam(+value,12,0,20);$('#acidResonanceVal').textContent=t.acidResonance;}else if(id==='acidPeak'){t.acidPeak=acidParam(+value,2800,550,8000);$('#acidPeakVal').textContent=t.acidPeak+' Hz';}else{return;}syncNetwork();markChange('fx-'+t.id+'-'+target+'-'+id);const clip=fxSelectedClip();if(target!=='track'&&clip){const item=document.querySelector('[data-clip="'+CSS.escape(clip.id)+'"] .clip-top span');if(item&&!item.textContent.endsWith(' · FX'))item.textContent+=' · FX';}});
$('#fxStrip').addEventListener('click',e=>{if(e.target.closest('#autoMixBtn')){openAutoMix();return;}if(e.target.closest('#importSoundSettings')){openSoundSettings();return;}if(e.target.closest('#freeCurves summary'))curveOpen=!$('#freeCurves').open;if(e.target.closest('#curveApply,#curveClear')){applyFreeCurve(!!e.target.closest('#curveClear'));return;}if(e.target.closest('#curveFlat')){curveDraft=[{x:0,y:1},{x:1,y:1}];curvePoint=0;curveDirty=true;drawFreeCurve();return;}if(e.target.closest('#curveRemovePoint')){if(curvePoint>0&&curvePoint<curveDraft.length-1){curveDraft.splice(curvePoint,1);curvePoint--;curveDirty=true;drawFreeCurve();}return;}if(e.target.closest('#personalPresets summary'))personalPresetOpen=!$('#personalPresets').open;if(e.target.closest('#savePersonalPreset,#applyPersonalPreset,#deletePersonalPreset')){changePersonalPreset(e.target.closest('#savePersonalPreset')?'save':e.target.closest('#deletePersonalPreset')?'delete':'apply');return;}const select=e.target.closest('[data-mix-select]'),mute=e.target.closest('[data-mix-mute]'),solo=e.target.closest('[data-mix-solo]');if(select){const t=trackById(select.dataset.mixSelect);if(t)selectClip(t.id,t.clips[0]?.id||null);return;}if(mute||solo){const key=mute?'mute':'solo',t=trackById((mute||solo).dataset[mute?'mixMute':'mixSolo']);if(t){t[key]=!t[key];syncNetwork();renderTimeline();markChange('mix-'+key+'-'+t.id);}return;}if(e.target.closest('#channelStrip summary'))mixPanelOpen=!$('#channelStrip').open;if(e.target.closest('#mixerOverview summary'))mixerOpen=!$('#mixerOverview').open;if(e.target.closest('#peqReset')){const t=selectedTrack();if(t){t.parametricEQ={...window.BoomifyChannelStrip.eqSettings(),enabled:true};const n=liveNetwork?.nodes.get(t.id);if(n?.channelStrip)window.BoomifyChannelStrip.sync(n.channelStrip,t);markChange('channel-reset-'+t.id);renderFx();}return;}if(e.target.closest('#exportStemBtn')){saveStem();return;}if(e.target.closest('#applyExpression,#resetExpression')){applyExpression(!!e.target.closest('#resetExpression'));return;}if(e.target.closest('#previewLead')){preview(60);return;}if(e.target.closest('#resetLead')){const t=selectedTrack();if(t?.type==='synth'&&window.BoomifyLeads.supports(t.inst)){const next={...t.leadDesigners};delete next[t.inst];t.leadDesigners=next;markChange();renderFx();}return;}if(e.target.closest('#leadDesigner summary'))leadDesignerOpen=!$('#leadDesigner').open;if(e.target.closest('#applySidechain')){applySidechain();return;}if(e.target.closest('#applyVolumeAutomation,#resetVolumeAutomation')){applyVolumeAutomation(!!e.target.closest('#resetVolumeAutomation'));return;}if(e.target.closest('#duplicateTrack')){duplicateEntireTrack();return;}if(e.target.id==='resetClipFx'){const c=fxSelectedClip();if(c&&hasClipFx(c)){if(playing)stop();delete c.fxOverrides;markChange();renderAll();toast('Le clip hérite de nouveau de tous les effets de la piste.');}return;}const preset=e.target.closest('[data-bass-preset]');if(preset){const t=selectedTrack(),p=BASS_PRESETS[preset.dataset.bassPreset];if(t?.inst==='bassdesigner'&&p){Object.assign(t,p);markChange();renderFx();toast('Preset Bass Designer appliqué.');}return;}if(e.target.closest('#bassDesigner summary'))bassDesignerOpen=!$('#bassDesigner').open;if(e.target.closest('#nativePlugins summary'))pluginsOpen=!$('#nativePlugins').open;if(e.target.id==='removeTrack'){let t=selectedTrack();if(!t||!confirm('Supprimer la piste « '+t.name+' » ?'))return;stop();project.tracks=project.tracks.filter(x=>x.id!==t.id);selection={trackId:project.tracks[0]?.id||null,clipId:project.tracks[0]?.clips[0]?.id||null};renderAll();markChange();}});
$('#fxStrip').addEventListener('change',e=>{if(['curveX','curveY'].includes(e.target.id)&&e.target.value!==''&&curveDraft){const p=curveDraft[curvePoint];editCurvePoint(e.target.id==='curveX'?Number(e.target.value)/100:p.x,e.target.id==='curveY'?Number(e.target.value)/100:p.y);}});
$('#fxStrip').addEventListener('pointerdown',e=>{const svg=e.target.closest('#curveGraph');if(!svg||e.button!==0||!curveDraft)return;e.preventDefault();const p=e.target.closest('[data-curve-point]'),xy=curveCoordinates(e);if(p)curvePoint=Number(p.dataset.curvePoint);else{const near=curveDraft.findIndex(v=>Math.abs(v.x-xy.x)<.003);if(near>=0)curvePoint=near;else{if(curveDraft.length>=window.BoomifyCurves.MAX_POINTS){toast('Maximum 64 points par courbe.');return;}curveDraft.push(xy);curveDraft.sort((a,b)=>a.x-b.x);curvePoint=curveDraft.indexOf(xy);curveDirty=true;}}curveDrag={id:e.pointerId,signature:curveSignature};svg.setPointerCapture(e.pointerId);drawFreeCurve();});
$('#fxStrip').addEventListener('pointermove',e=>{if(curveDrag?.id===e.pointerId&&curveDrag.signature===curveSignature&&$('#curveGraph')){const p=curveCoordinates(e);editCurvePoint(p.x,p.y);}});
for(const type of ['pointerup','pointercancel','lostpointercapture'])$('#fxStrip').addEventListener(type,e=>{if(curveDrag?.id===e.pointerId)curveDrag=null;});
$('#fxStrip').addEventListener('pointerdown',e=>{const p=e.target.closest('[data-peq-point]'),svg=$('#peqGraph'),t=selectedTrack();if(!p||!svg||!t)return;e.preventDefault();mixBand=Number(p.dataset.peqPoint);mixDrag={id:e.pointerId,track:t};svg.setPointerCapture(e.pointerId);$('#peqBand').value=mixBand;const b=window.BoomifyChannelStrip.eqSettings(t.parametricEQ).bands[mixBand];$('#peqFrequency').value=b.frequency;$('#peqGain').value=b.gain;$('#peqQ').value=b.q;});
$('#fxStrip').addEventListener('pointermove',e=>{if(!mixDrag||mixDrag.id!==e.pointerId||mixDrag.track!==selectedTrack())return;const svg=$('#peqGraph');if(!svg)return;const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()),t=mixDrag.track,m=window.BoomifyChannelStrip,eq=m.eqSettings(t.parametricEQ);eq.enabled=true;eq.bands[mixBand].frequency=Math.round(20*1000**Math.max(0,Math.min(1,(pt.x-34)/530)));eq.bands[mixBand].gain=Math.round(Math.max(-18,Math.min(18,(110-pt.y)/4))*10)/10;t.parametricEQ=eq;$('#peqEnabled').checked=true;$('#peqFrequency').value=eq.bands[mixBand].frequency;$('#peqGain').value=eq.bands[mixBand].gain;const node=liveNetwork?.nodes.get(t.id);if(node?.channelStrip)m.sync(node.channelStrip,t);drawChannelEQ(t);});
for(const type of ['pointerup','pointercancel','lostpointercapture'])$('#fxStrip').addEventListener(type,e=>{if(mixDrag?.id===e.pointerId){const t=mixDrag.track;mixDrag=null;if(project.tracks.includes(t))markChange('channel-drag-'+t.id);}});
window.addEventListener('keydown',e=>{
 if($('#midiImportDialog')?.open||$('#sampleLabDialog')?.open||$('#sampleLibraryDialog')?.open||$('#patternsDialog')?.open||$('#soundSettingsDialog')?.open||$('#autoMixDialog')?.open)return;
 if(e.key==='Escape'){closeToolbarMenus();setLibraryVisible(false);setViewMenu(false);if(pasteMode)setPasteMode(false);return;}
 const tag=e.target.tagName.toLowerCase(),inField=['input','textarea','select'].includes(tag),ctrl=e.ctrlKey||e.metaKey;
 if(ctrl&&e.key.toLowerCase()==='s'){e.preventDefault();$('#saveBtn').click();return;}
 if(inField)return;
 if(ctrl&&e.key.toLowerCase()==='c'){e.preventDefault();copySelectedClips();return;}
 if(ctrl&&e.key.toLowerCase()==='v'){e.preventDefault();setPasteMode(true);return;}
 if(ctrl&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redoEdit():undoEdit();return;}
 if(ctrl&&e.key.toLowerCase()==='y'){e.preventDefault();redoEdit();return;}
 if(e.code==='Space'){e.preventDefault();playing?pauseTransport():start();}
 if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();deleteSelected();}
});
window.addEventListener('beforeunload',e=>{if(window.BoomifyCollaboration?.pending()||projectModified&&project.tracks.some(t=>t.type==='audio'&&t.buffer)){e.preventDefault();e.returnValue='';}});
async function boot(){
 $('#statusText').textContent='Chargement du projet et des samples locaux…';
 let restored=false;try{restored=await autosaveRestore();}catch(error){console.error(error);showStorageWarning('Restauration automatique impossible. Exporte tes projets en JSON pour les conserver.');}
 if(!restored)demo();syncHeader();renderAll();applyViewPrefs();syncFullscreenControl();historyPresent=historySnapshot();historyControls();
 $('#statusText').textContent=restored?'Projet local restauré.':'Démo préchargée. Clique sur ▶ LIRE pour entendre le projet.';
}
// MIDI import appends fresh tracks, never replaces the open project's existing tracks.
let midiImportParsed=null,midiImportOwner=null;
function midiImportPlan(){
 if(!midiImportParsed)return null;
 return window.BoomifyMidiImport.plan(midiImportParsed,{transpose:Number($('#midiImportTranspose').value),offsetBars:Number($('#midiImportStart').value)-1});
}
function showMidiImportSummary(){
 try{
  const p=midiImportPlan();if(!p)return;
  const n=p.tracks.reduce((sum,t)=>sum+t.clips.reduce((s,c)=>s+(c.notes?.length||Object.values(c.hits||{}).reduce((a,vs)=>a+vs.filter(Boolean).length,0)),0),0),w=p.warnings;
  const warnings=[w.droppedPitch&&w.droppedPitch+' notes hors C1–B5 ignorées (essaie une transposition)',w.droppedDrums&&w.droppedDrums+' percussions GM non mappées ignorées',w.splitNotes&&w.splitNotes+' notes scindées à la frontière de 8 mesures',w.duplicates&&w.duplicates+' attaques superposées regroupées',w.quantized&&w.quantized+' notes quantifiées au 1/16',w.unmatched&&w.unmatched+' événements de note incomplets ignorés',w.ignored&&w.ignored+' événements non musicaux (CC, pitch bend, programme…) ignorés',w.tempoChanges&&'Variations de tempo ignorées',w.meterChanges&&'Signature convertie sur la grille 4/4',p.sourceBpm!==p.bpm&&'Tempo limité à 50–240 BPM'].filter(Boolean);
  $('#midiImportSummary').textContent=p.tracks.length+' piste(s) · '+n+' notes / frappes · '+p.bars+' mesures · tempo MIDI '+p.sourceBpm+' BPM. '+(warnings.length?'Attention : '+warnings.join(' ; ')+'.':'Aucun avertissement.');
  $('#midiImportApply').disabled=!p.tracks.length||project.tracks.length+p.tracks.length>70;
  if(project.tracks.length+p.tracks.length>70)$('#midiImportSummary').textContent+=' Limite de 70 pistes dépassée.';
 }catch(e){$('#midiImportSummary').textContent=e.message;$('#midiImportApply').disabled=true;}
}
$('#importMidiBtn').addEventListener('click',()=>$('#midiImportFile').click());
$('#midiImportFile').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 const owner=project;
 try{if(file.size>window.BoomifyMidiImport.MAX_BYTES)throw Error('MIDI supérieur à 8 Mio');const parsed=window.BoomifyMidiImport.parse(await file.arrayBuffer());if(project!==owner)throw Error('Projet changé pendant l’import');
 midiImportParsed=parsed;midiImportOwner=owner;$('#midiImportName').textContent=file.name;$('#midiImportTranspose').value=0;$('#midiImportStart').value=1;$('#midiImportTempo').checked=false;showMidiImportSummary();$('#midiImportDialog').showModal();}
 catch(err){toast('Import MIDI : '+err.message);}
});
for(const id of ['midiImportTranspose','midiImportStart'])$('#'+id).addEventListener('input',showMidiImportSummary);
$('#midiImportCancel').addEventListener('click',()=>$('#midiImportDialog').close());
$('#midiImportDialog').addEventListener('close',()=>{midiImportParsed=null;midiImportOwner=null;});
$('#midiImportApply').addEventListener('click',()=>{
 try{
  if(project!==midiImportOwner||!midiImportParsed)throw Error('Projet modifié ou import expiré. Recommence.');
  const p=midiImportPlan();if(!p.tracks.length||project.tracks.length+p.tracks.length>70)throw Error('Aucune piste compatible ou limite de pistes atteinte');
  if(playing)stop();
  const imported=p.tracks.map(raw=>{const t=makeTrack(raw.type,raw.name,raw.type==='synth'?'lead':undefined);t.clips=raw.clips.map(c=>({...c,id:uid()}));return t;});
  project.tracks.push(...imported);project.bars=Math.max(project.bars,p.bars);if($('#midiImportTempo').checked)project.bpm=p.bpm;
  selection={trackId:imported[0].id,clipId:imported[0].clips[0]?.id||null};clipSelection=new Set(selection.clipId?[selection.clipId]:[]);velocityNote=null;
  $('#midiImportDialog').close();syncHeader();markChange();renderAll();setWorkspaceTab('notes');toast(imported.length+' piste(s) MIDI importée(s). Instruments à choisir.');
 }catch(e){toast('Import MIDI : '+e.message);}
});
// Sample Lab — the source stays untouched until an explicit, undoable commit.
let lab=null,labPreview=null,labBusy=false,labEpoch=0,labDrag=null;
const labDialog=$('#sampleLabDialog'),labCore=window.BoomifySampleLab;
function labStatus(s){$('#labStatus').textContent=s;}
function stopLabPreview(){const old=labPreview;labPreview=null;if(old){try{old.source?.stop();}catch(_){}try{old.context.close().catch(()=>{});}catch(_){}}}
function labSourceStillCurrent(s){return lab===s&&project===s.owner&&trackById(s.track.id)===s.track&&(s.kind!=='pad'||drumPadSettings(s.track,s.pad).sample===s.originalSample)&&(s.kind!=='audio'||s.track.buffer===s.originalBuffer);}
function labRead(){const n=id=>$('#'+id).value===''?NaN:Number($('#'+id).value);return {start:n('labStart'),end:n('labEnd'),pitch:n('labPitch'),gain:n('labGain'),drive:n('labDrive'),fadeIn:n('labFadeIn'),fadeOut:n('labFadeOut'),reverse:$('#labReverse').checked,normalize:$('#labNormalize').checked};}
function labWave(id,source,selection=null){
 const svg=$('#'+id),w=labCore.waveform(source),path=w.map((p,i)=>'M'+(i*2)+' '+(60-p.max*54)+'V'+(60-p.min*54)).join('');
 let overlay='';if(selection){const a=Math.max(0,Math.min(640,640*selection.start/source.duration)),b=Math.max(a,Math.min(640,640*selection.end/source.duration));overlay='<rect x="0" y="0" width="'+a+'" height="120" fill="#060a13" opacity=".65"/><rect x="'+b+'" y="0" width="'+(640-b)+'" height="120" fill="#060a13" opacity=".65"/><path d="M'+a+' 0V120M'+b+' 0V120" stroke="#dac6ff" stroke-width="2"/>';}
 svg.innerHTML='<path d="M0 60H640" stroke="#41556b"/><path d="'+path+'" stroke="#bca6ff" fill="none" stroke-width="1"/>'+overlay;
}
function resetLabControls(){
 if(!lab?.source)return;
 $('#labStart').value=0;$('#labEnd').value=String(Math.min(lab.source.duration,lab.kind==='pad'?5:60));$('#labStart').max=lab.source.duration;$('#labEnd').max=lab.source.duration;
 for(const id of ['labPitch','labGain','labDrive','labFadeIn','labFadeOut'])$('#'+id).value=0;
 for(const id of ['labReverse','labNormalize','labLoop'])$('#'+id).checked=false;
 labRefresh();
}
function labRefresh(){
 if(!lab?.source||labBusy)return;
 stopLabPreview();lab.result=null;$('#labPreview').disabled=$('#labExport').disabled=$('#labApply').disabled=$('#labLibrarySave').disabled=true;
 try{
  const raw=labRead(),r=labCore.process(lab.source,raw);lab.result=r;
  labWave('labSourceWave',lab.source,raw);labWave('labResultWave',r);
  const db=r.peak>0?(20*Math.log10(r.peak)).toFixed(1)+' dBFS':'silence';
  $('#labResultInfo').textContent=r.duration.toFixed(3)+' s · pic '+db+(r.clipped?' · '+r.clipped+' échantillons écrêtés':'');
  $('#labPreview').disabled=$('#labExport').disabled=$('#labLibrarySave').disabled=false;
  const tooLarge=lab.kind==='pad'&&(r.duration>5||labCore.wavBytes(r)>2*1024*1024);
  $('#labApply').disabled=tooLarge;
  labStatus(tooLarge?'Le pad accepte 5 s et 2 Mio maximum. Raccourcis le résultat ou exporte le WAV.':r.clipped?'Réduis le gain ou active la normalisation pour éviter l’écrêtage.':labCore.wavBytes(r)*4/3>10*1024*1024?'Aperçu prêt. Ce résultat dépasse à lui seul la limite du cloud ; exporte ou garde-le en local.':'Aperçu prêt. Le son original reste inchangé.');
 }catch(e){$('#labResultWave').replaceChildren();$('#labResultInfo').textContent='';labStatus(e.message);}
}
async function renderLabNative(s){
 const A=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!A)throw Error('Rendu audio local indisponible');
 const rate=44100,ac=new A(2,rate*5,rate),g=ac.createGain();g.gain.value=1;g.connect(ac.destination);
 if(s.kind==='pad'){
  // Render the raw instrument once: existing pad pitch, volume, drive and rumble remain outside the sample.
  const neutral={...s.track,rumble:{enabled:false},drumPads:{...s.track.drumPads,[s.pad]:{volume:100,pitch:0,drive:0,sample:null}}};
  playDrumPad(ac,g,{noise:null},0,s.pad,1,neutral);
 }else playSynth(ac,g,0,s.pitch,Math.min(2,s.duration),s.track.inst,s.velocity,s.track,s.accent);
 const rendered=await ac.startRendering();
 // Remove only trailing digital silence; retain original attack and audible tail.
 let end=rendered.length;for(;end>1;end--){let audible=false;for(let i=0;i<rendered.numberOfChannels;i++)if(Math.abs(rendered.getChannelData(i)[end-1])>1e-5){audible=true;break;}if(audible)break;}
 end=Math.min(rendered.length,Math.max(1,end+Math.round(rate*.01)));
 const cropped=new AudioBuffer({numberOfChannels:rendered.numberOfChannels,length:end,sampleRate:rate});
 for(let i=0;i<rendered.numberOfChannels;i++)cropped.copyToChannel(rendered.getChannelData(i).subarray(0,end),i);
 return cropped;
}
async function openSampleLab(kind){
 if(labDialog.open||labBusy)return;
 const t=selectedTrack();if(!t||t.type!==(kind==='pad'?'drum':kind==='synth'?'synth':'audio'))return;
 const c=selectedClip(),n=kind==='synth'?selectedVelocityNote(c)||c?.notes?.[0]:null,pad=activeDrumPad,originalSample=kind==='pad'?drumPadSettings(t,pad).sample:null;
 const s={owner:project,track:t,kind,pad,originalSample,originalBuffer:t.buffer,pitch:n?.pitch??60,duration:n?Math.max(.05,n.length*stepSec()):stepSec()*4,velocity:n?.velocity??.85,accent:n?.accent===true,startBar:c?.start??0,source:null,result:null};
 lab=s;const epoch=++labEpoch;labBusy=true;
 $('#labTitle').textContent='Sample Lab — '+(kind==='pad'?DRUM_LABEL[pad]:t.name);
 $('#labSourceInfo').textContent=kind==='synth'?'Rendu local de '+midiName(s.pitch)+' · '+t.inst:kind==='pad'?(originalSample?.name||'Son natif · '+DRUM_LABEL[pad]):t.sampleName;
 $('#labApply').textContent=kind==='pad'?'Appliquer au pad':'Insérer sur une nouvelle piste audio';
 $('#labApplyNote').textContent=kind==='pad'?'Remplace le sample du pad pour tous ses clips, avec Annuler possible. Les réglages du pad restent actifs.':'Ajoute une piste audio à la mesure sélectionnée ; la piste source reste intacte.';
 $('#labSourceWave').replaceChildren();$('#labResultWave').replaceChildren();$('#labResultInfo').textContent='';$('#labPreview').disabled=$('#labExport').disabled=$('#labApply').disabled=$('#labLibrarySave').disabled=true;
 labStatus('Préparation de la source…');labDialog.showModal();
 try{
  s.source=kind==='audio'?t.buffer:kind==='pad'&&originalSample?(drumSampleBuffers.get(originalSample)||await decodeAudio(await (await fetch(originalSample.dataUrl)).arrayBuffer())):await renderLabNative(s);
  if(!s.source)throw Error('Aucun audio chargé');
  if(epoch!==labEpoch||!labSourceStillCurrent(s))return;
  labBusy=false;$('#labSourceInfo').textContent+=' · '+s.source.duration.toFixed(3)+' s';resetLabControls();
 }catch(e){if(epoch===labEpoch)labStatus(e.message);}finally{if(epoch===labEpoch)labBusy=false;}
}
async function previewLab(){
 const s=lab;if(!s?.result||labBusy)return;stopLabPreview();
 try{const A=window.AudioContext||window.webkitAudioContext,ac=new A(),entry={context:ac,source:null};labPreview=entry;await ac.resume();if(labPreview!==entry||lab!==s)return;const r=s.result,b=ac.createBuffer(r.numberOfChannels,r.length,r.sampleRate);for(let i=0;i<r.numberOfChannels;i++)b.copyToChannel(r.channels[i],i);const src=ac.createBufferSource(),g=ac.createGain();entry.source=src;src.buffer=b;src.loop=$('#labLoop').checked;g.gain.value=.65;src.connect(g);g.connect(ac.destination);src.onended=()=>{if(labPreview===entry)stopLabPreview();};src.start();}catch(e){stopLabPreview();labStatus('Préécoute : '+e.message);}
}
function labFile(s){const name=slug(s.kind==='pad'?s.track.name+'-'+s.pad:s.kind==='synth'?s.track.name+'-'+midiName(s.pitch):s.track.sampleName||s.track.name)+'-lab.wav';return new File([audioBufferToWav(s.result)],name,{type:'audio/wav'});}
async function applyLab(){
 const s=lab;if(!s?.result||labBusy)return;
 if(!labSourceStillCurrent(s)){labStatus('La source a changé. Ferme et rouvre le Lab.');return;}
 if(s.kind==='pad'&&!confirm('Remplacer le son du pad '+DRUM_LABEL[s.pad]+' ? Toutes ses frappes utiliseront ce sample.'))return;
 stopLabPreview();labBusy=true;$('#labApply').disabled=true;$('#labExport').disabled=$('#labPreview').disabled=true;labStatus('Enregistrement local…');
 try{
  const r=s.result,file=labFile(s);
  if(s.kind==='pad'&&(r.duration>5||file.size>2*1024*1024))throw Error('Pad limité à 5 s et 2 Mio');
  if(s.kind!=='pad'&&project.tracks.length>=70)throw Error('Limite de 70 pistes');
  const bars=Math.max(1,Math.ceil(r.duration/barSec()));if(s.kind!=='pad'&&s.startBar+bars>256)throw Error('Le résultat dépasse 256 mesures');
  const dataUrl=await audioBlobToDataUrl(file),buffer=await decodeAudio(await file.arrayBuffer());let sampleId=null;
  if(window.BoomifyCollaboration?.active()){
   const candidate=JSON.parse(JSON.stringify(serialize(true)));
   if(s.kind==='pad'){const t=candidate.tracks.find(t=>t.id===s.track.id);editDrumPad(t,s.pad,{sample:{name:file.name,dataUrl}});}
   else candidate.tracks.push({id:'lab-preview',type:'audio',sampleName:file.name,sampleDataUrl:dataUrl,clips:[]});
   window.BoomifyCloud.validate(candidate);
  }
  if(s.kind!=='pad'){sampleId=uid();await window.BoomifyStorage.saveSample(sampleId,file);}
  if(!labSourceStillCurrent(s))throw Error('La source a changé : opération annulée');
  if(s.kind!=='pad'&&project.tracks.length>=70)throw Error('Limite de 70 pistes');
  if(playing)stop();
  if(s.kind==='pad'){
   const sample={name:file.name,dataUrl};drumSampleBuffers.set(sample,buffer);editDrumPad(s.track,s.pad,{sample});
  }else{
   const t=makeTrack('audio',(s.track.name+' Lab').slice(0,26));t.buffer=buffer;t.sampleName=file.name;t.sampleDataUrl=dataUrl;t.sampleId=sampleId;t.waveform=waveformPath(buffer);
   project.bars=Math.max(project.bars,s.startBar+bars);const c={id:uid(),start:s.startBar,bars};t.clips=[c];project.tracks.splice(project.tracks.indexOf(s.track)+1,0,t);
   selection={trackId:t.id,clipId:c.id};clipSelection=new Set([c.id]);
  }
  markChange();syncHeader();renderAll();labBusy=false;labDialog.close();toast(s.kind==='pad'?'Sample du pad mis à jour.':'Nouvelle piste audio créée.');
 }catch(e){labStatus(e.message);labBusy=false;$('#labApply').disabled=false;$('#labExport').disabled=$('#labPreview').disabled=false;}
}
for(const id of ['labStart','labEnd','labPitch','labGain','labDrive','labFadeIn','labFadeOut','labReverse','labNormalize'])$('#'+id).addEventListener('change',labRefresh);
$('#labRefresh').addEventListener('click',labRefresh);$('#labReset').addEventListener('click',()=>{if(!labBusy)resetLabControls();});
$('#labPreview').addEventListener('click',previewLab);$('#labStop').addEventListener('click',stopLabPreview);
$('#labExport').addEventListener('click',()=>{if(lab?.result&&!labBusy){const f=labFile(lab);download(f.name,f,'audio/wav');}});
$('#labApply').addEventListener('click',applyLab);
$('#labClose').addEventListener('click',()=>{if(!labBusy)labDialog.close();});labDialog.addEventListener('cancel',e=>{if(labBusy)e.preventDefault();});
labDialog.addEventListener('close',()=>{stopLabPreview();lab=null;labDrag=null;labEpoch++;labBusy=false;});
const labSvg=$('#labSourceWave'),labPos=e=>Math.max(0,Math.min(1,(e.clientX-labSvg.getBoundingClientRect().left)/labSvg.getBoundingClientRect().width));
labSvg.addEventListener('pointerdown',e=>{if(!lab?.source||labBusy||e.button!==0)return;e.preventDefault();labDrag={id:e.pointerId,start:labPos(e)};labSvg.setPointerCapture(e.pointerId);});
labSvg.addEventListener('pointermove',e=>{if(labDrag?.id!==e.pointerId||!lab?.source)return;const a=labDrag.start,b=labPos(e);labWave('labSourceWave',lab.source,{start:Math.min(a,b)*lab.source.duration,end:Math.max(a,b)*lab.source.duration});});
labSvg.addEventListener('pointerup',e=>{if(labDrag?.id!==e.pointerId||!lab?.source)return;const a=labDrag.start,b=labPos(e);labDrag=null;if(Math.abs(a-b)>.002){$('#labStart').value=(Math.min(a,b)*lab.source.duration).toFixed(5);$('#labEnd').value=(Math.max(a,b)*lab.source.duration).toFixed(5);}labRefresh();});
labSvg.addEventListener('pointercancel',()=>{labDrag=null;if(lab?.source)labWave('labSourceWave',lab.source,labRead());});
// Personal samples: always copy audio into a project, never retain a catalog reference.
const libraryCore=window.BoomifySampleLibrary,personalSamples=libraryCore.create(window.indexedDB),libraryDialog=$('#sampleLibraryDialog');
let libraryTarget=null,libraryRows=[],librarySelected=null,libraryBusy=false,libraryPreview=null;
const libraryStatus=s=>$('#libraryStatus').textContent=s;
const libraryCategory=pad=>({kick:'Kick',clap:'Clap / Snare',snare:'Clap / Snare',hat:'Hi-hat',open:'Hi-hat',ride:'Percussion',metal:'Percussion',tom:'Percussion'})[pad]||'Autre';
function libraryStop(){const old=libraryPreview;libraryPreview=null;if(old){try{old.source?.stop();}catch(_){}old.ac.close().catch(()=>{});}}
const librarySave=(blob,info,buffer)=>personalSamples.add(blob,{...info,id:globalThis.crypto?.randomUUID?.()||uid(),duration:buffer.duration,sampleRate:buffer.sampleRate});
function libraryDraw(){
 const list=$('#libraryList');list.replaceChildren();const rows=libraryCore.filter(libraryRows,$('#librarySearch').value,$('#libraryFilter').value);
 $('#libraryUsage').textContent=libraryRows.length+' / 500 sons · '+(libraryRows.reduce((n,r)=>n+r.size,0)/1048576).toFixed(1)+' / 200 Mio';
 for(const r of rows){const b=document.createElement('button');b.type='button';b.className='library-item'+(r.id===librarySelected?' active':'');b.dataset.libraryId=r.id;const title=document.createElement('strong'),meta=document.createElement('small');title.textContent=r.name;meta.textContent=r.category+' · '+r.duration.toFixed(2)+' s'+(r.tags?' · '+r.tags:'');b.append(title,meta);list.append(b);}
 if(!rows.length)list.textContent='Aucun son correspondant.';
 const r=libraryRows.find(r=>r.id===librarySelected);$('#libraryDetails').hidden=!r;if(!r)return;
 $('#libraryName').value=r.name;$('#libraryCategory').value=r.category;$('#libraryTags').value=r.tags;$('#libraryInfo').textContent=r.filename+' · '+(r.size/1048576).toFixed(2)+' Mio';
 $('#libraryUse').textContent=libraryTarget?.kind==='pad'?'Utiliser sur '+DRUM_LABEL[libraryTarget.pad]:'Insérer sur une nouvelle piste audio';
}
async function libraryRefresh(){libraryRows=await personalSamples.list();if(!libraryRows.some(r=>r.id===librarySelected))librarySelected=null;libraryDraw();}
async function libraryRun(fn){if(libraryBusy)return;libraryBusy=true;libraryDialog.setAttribute('aria-busy','true');try{await fn();}catch(e){libraryStatus(e.message||'Erreur bibliothèque');}finally{libraryBusy=false;libraryDialog.removeAttribute('aria-busy');}}
function openSampleLibrary(kind='audio'){
 if(libraryDialog.open||libraryBusy)return;
 const track=selectedTrack(),c=selectedClip();libraryTarget={kind:kind==='pad'&&track?.type==='drum'?'pad':'audio',owner:project,track,pad:activeDrumPad,start:c?.start??Math.floor(transportStep/16)};
 librarySelected=null;libraryRows=[];$('#librarySearch').value='';$('#libraryFilter').value=libraryTarget.kind==='pad'?libraryCategory(libraryTarget.pad):'';
 $('#libraryTarget').textContent=libraryTarget.kind==='pad'?'Destination : '+track.name+' / '+DRUM_LABEL[libraryTarget.pad]:'Destination : nouvelle piste audio, mesure '+(libraryTarget.start+1);
 libraryDraw();libraryDialog.showModal();libraryRun(async()=>{await libraryRefresh();libraryStatus('Bibliothèque locale indépendante du projet.');});
}
for(const id of ['libraryFilter','libraryCategory','libraryImportCategory']){const el=$('#'+id);if(id==='libraryFilter')el.add(new Option('Toutes les catégories',''));for(const c of libraryCore.categories)el.add(new Option(c,c));if(id==='libraryImportCategory')el.value='Autre';}
$('#sampleLibraryBtn').addEventListener('click',()=>openSampleLibrary());
$('#librarySearch').addEventListener('input',()=>{if(!libraryBusy)libraryDraw();});
$('#libraryFilter').addEventListener('change',()=>{if(!libraryBusy)libraryDraw();});
$('#libraryList').addEventListener('click',e=>{const b=e.target.closest('[data-library-id]');if(!b||libraryBusy)return;libraryStop();librarySelected=b.dataset.libraryId;libraryDraw();});
$('#libraryImport').addEventListener('click',()=>{if(!libraryBusy)$('#libraryFiles').click();});
$('#libraryFiles').addEventListener('change',e=>{const items=Array.from(e.target.files||[]);e.target.value='';const category=$('#libraryImportCategory').value;libraryRun(async()=>{let count=0;const failures=[];for(const f of items){try{if(f.size>libraryCore.MAX_FILE)throw Error('20 Mio maximum');const buffer=await decodeAudio(await f.arrayBuffer());await librarySave(f,{name:f.name.replace(/\.[^.]+$/,''),filename:f.name,category,tags:''},buffer);count++;}catch(err){failures.push(f.name+' : '+err.message);}}$('#libraryFilter').value='';await libraryRefresh();libraryStatus(count+' son(s) ajouté(s).'+(failures.length?' '+failures.length+' refus : '+failures.slice(0,5).join(' ; '):''));});});
$('#librarySaveMeta').addEventListener('click',()=>libraryRun(async()=>{if(!librarySelected)return;await personalSamples.update(librarySelected,{name:$('#libraryName').value,category:$('#libraryCategory').value,tags:$('#libraryTags').value});await libraryRefresh();libraryStatus('Classement enregistré.');}));
$('#libraryDelete').addEventListener('click',()=>libraryRun(async()=>{const r=libraryRows.find(r=>r.id===librarySelected);if(!r||!confirm('Retirer « '+r.name+' » ? Les projets qui l’utilisent restent intacts.'))return;libraryStop();await personalSamples.remove(r.id);await libraryRefresh();libraryStatus('Sample retiré.');}));
$('#libraryDownload').addEventListener('click',()=>libraryRun(async()=>{if(!librarySelected)return;const {meta,blob}=await personalSamples.read(librarySelected);download(meta.filename,blob,blob.type||'application/octet-stream');}));
$('#libraryListen').addEventListener('click',()=>libraryRun(async()=>{if(!librarySelected)return;libraryStop();const {blob}=await personalSamples.read(librarySelected),buffer=await decodeAudio(await blob.arrayBuffer());const A=window.AudioContext||window.webkitAudioContext,ac=new A(),entry={ac,source:null};libraryPreview=entry;try{await ac.resume();if(libraryPreview!==entry)return;const src=ac.createBufferSource(),g=ac.createGain();entry.source=src;src.buffer=buffer;g.gain.value=.65;src.connect(g);g.connect(ac.destination);src.onended=()=>{if(libraryPreview===entry)libraryStop();};src.start();libraryStatus('Préécoute en cours.');}catch(e){libraryStop();throw e;}}));
$('#libraryStop').addEventListener('click',libraryStop);
$('#libraryUse').addEventListener('click',()=>libraryRun(async()=>{
 const target=libraryTarget,id=librarySelected;if(!target||!id)return;const current=()=>target.owner===project&&(target.kind!=='pad'||trackById(target.track.id)===target.track);
 if(!current())throw Error('Projet changé. Rouvre la bibliothèque.');
 const {meta,blob}=await personalSamples.read(id),isPad=target.kind==='pad';
 if(isPad&&(meta.size>2*1024*1024||meta.duration>5))throw Error('Pad : 5 s et 2 Mio maximum.');
 if(isPad&&!confirm('Remplacer le son de '+DRUM_LABEL[target.pad]+' ? Toutes ses frappes utiliseront ce sample.'))return;
 const buffer=await decodeAudio(await blob.arrayBuffer());if(isPad&&buffer.duration>5)throw Error('Pad limité à 5 s.');
 const file=new File([blob],meta.filename,{type:blob.type.startsWith('audio/')?blob.type:'application/octet-stream'}),dataUrl=await audioBlobToDataUrl(file);
 if(!current())throw Error('Projet modifié. Réessaie.');
 const start=Math.max(0,Math.min(255,target.start)),bars=Math.max(1,Math.ceil(buffer.duration/barSec()));
 if(!isPad&&(project.tracks.length>=70||start+bars>256))throw Error('Limite de 70 pistes ou 256 mesures dépassée.');
 let sampleId=null,newTrack=null;
 if(!isPad){sampleId=uid();newTrack=makeTrack('audio',meta.name.slice(0,26));Object.assign(newTrack,{buffer,sampleName:meta.filename,sampleDataUrl:dataUrl,sampleId,waveform:waveformPath(buffer),clips:[{id:uid(),start,bars}]});}
 if(window.BoomifyCollaboration?.active()){const candidate=JSON.parse(JSON.stringify(serialize(true)));if(isPad)editDrumPad(candidate.tracks.find(t=>t.id===target.track.id),target.pad,{sample:{name:meta.filename,dataUrl}});else{const {buffer,waveform,...t}=newTrack;candidate.tracks.push(t);candidate.bars=Math.max(candidate.bars,start+bars);}window.BoomifyCloud.validate(candidate);}
 if(!isPad)await window.BoomifyStorage.saveSample(sampleId,file);
 if(!current())throw Error('Projet modifié. Réessaie.');
 if(playing)stop();
 if(isPad){const sample={name:meta.filename,dataUrl};drumSampleBuffers.set(sample,buffer);editDrumPad(target.track,target.pad,{sample});}
 else{project.tracks.push(newTrack);project.bars=Math.max(project.bars,start+bars);selection={trackId:newTrack.id,clipId:newTrack.clips[0].id};clipSelection=new Set([selection.clipId]);}
 markChange();syncHeader();renderAll();libraryStop();libraryDialog.close();toast('Sample inséré : '+meta.name);
}));
$('#libraryClose').addEventListener('click',()=>{if(!libraryBusy)libraryDialog.close();});libraryDialog.addEventListener('cancel',e=>{if(libraryBusy)e.preventDefault();});libraryDialog.addEventListener('close',()=>{libraryStop();libraryTarget=null;librarySelected=null;});
$('#labLibrarySave').addEventListener('click',async()=>{const s=lab;if(!s?.result||labBusy)return;const file=labFile(s),name=prompt('Nom du sample',file.name.replace(/\.wav$/i,''))?.trim();if(!name)return;labBusy=true;$('#labLibrarySave').disabled=true;try{await librarySave(file,{name,filename:file.name,category:s.kind==='pad'?libraryCategory(s.pad):s.kind==='synth'?'Lead':'Autre',tags:''},s.result);labStatus('Sample conservé dans ta bibliothèque.');}catch(e){labStatus(e.message);}finally{labBusy=false;$('#labLibrarySave').disabled=false;}});
// Reusable clip patterns; a fresh independent track for each source track.
const patternCore=window.BoomifyPatterns,patternStore=patternCore.create(window.indexedDB),patternDialog=$('#patternsDialog');
let patternDraft=null,patternBusy=false,patternOwner=null,patternRows=[];
const patternGuard=p=>window.BoomifyCloud.validate(p);
const patternStatus=s=>$('#patternStatus').textContent=s;
const patternClient=()=>window.BoomifyCloudSession?.client;
function patternShow(p){patternDraft=p;$('#patternInfo').textContent=p?p.name+' · '+p.tracks.length+' piste(s) · '+p.tracks.reduce((n,t)=>n+t.clips.length,0)+' case(s) · '+p.bars+' mesure(s) · '+p.bpm+' BPM source':'Sélectionne un pattern.';for(const id of ['patternLocalSave','patternExport','patternCloudSave','patternInsert'])$('#'+id).disabled=!p;}
async function patternRun(fn){if(patternBusy)return;patternBusy=true;try{await fn();}catch(e){patternStatus(e.message);}finally{patternBusy=false;}}
async function patternRefresh(){
 const rows=await patternStore.list();patternRows=rows.sort((a,b)=>b.updated-a.updated);const box=$('#patternList');box.replaceChildren();
 for(const row of patternRows){const line=document.createElement('div'),b=document.createElement('button'),del=document.createElement('button');line.className='pattern-row';b.className='btn';b.textContent=row.document.name;del.className='btn small';del.textContent='Retirer';b.onclick=()=>{if(!patternBusy)patternShow(row.document);};del.onclick=()=>patternRun(async()=>{if(confirm('Retirer ce pattern local ?')){await patternStore.remove(row.id);await patternRefresh();}});line.append(b,del);box.append(line);}
 if(!rows.length)box.textContent='Aucun pattern local.';
}
async function patternCloudRefresh(){
 const c=patternClient(),box=$('#patternCloudList');box.replaceChildren();if(!c?.user()){box.textContent='Connecte-toi dans Projet → Mes projets cloud, puis reviens ici.';return;}
 const rows=(await c.list()).filter(r=>r.name.startsWith(patternCore.PREFIX));
 for(const r of rows){const line=document.createElement('div'),b=document.createElement('button');line.className='pattern-row';b.className='btn';b.textContent=r.name.slice(patternCore.PREFIX.length);b.onclick=()=>patternRun(async()=>{const x=await c.open(r.id);patternShow(patternCore.validate(x.document,patternGuard));patternStatus('Pattern cloud chargé.');});line.append(b);box.append(line);}
 if(!rows.length)box.textContent='Aucun pattern cloud.';
}
function openPatterns(p=null){
 if(patternDialog.open||patternBusy)return;patternOwner=project;$('#patternStart').value=String((selectedClip()?.start??Math.floor(transportStep/16))+1);patternShow(p);patternDialog.showModal();patternRun(async()=>{try{await patternRefresh();}catch(e){patternStatus(e.message);}await patternCloudRefresh();});
}
$('#savePatternBtn').addEventListener('click',()=>{try{const refs=selectedClipRefs();if(!refs.length)return;const name=prompt('Nom du pattern',refs[0].track.name)?.trim();if(!name)return;const p=patternCore.capture(serialize(true),refs.map(r=>r.clip.id),name,patternGuard);openPatterns(p);patternStatus('Pattern capturé. Enregistre-le ou exporte-le.');}catch(e){toast(e.message);}});
$('#patternsBtn').addEventListener('click',()=>openPatterns());
$('#patternLocalSave').addEventListener('click',()=>patternRun(async()=>{if(!patternDraft)return;await patternStore.put(globalThis.crypto?.randomUUID?.()||uid(),patternDraft);await patternRefresh();patternStatus('Pattern enregistré sur ce PC.');}));
$('#patternCloudSave').addEventListener('click',()=>patternRun(async()=>{const c=patternClient();if(!c?.user())throw Error('Connecte-toi d’abord dans Mes projets cloud.');if(!patternDraft)return;await c.save(patternDraft,null,null,patternCore.PREFIX+patternDraft.name);await patternCloudRefresh();patternStatus('Pattern enregistré dans le cloud.');}));
$('#patternExport').addEventListener('click',()=>{if(patternDraft&&!patternBusy)download(slug(patternDraft.name)+'.boomify-pattern.json',JSON.stringify(patternDraft,null,2),'application/json');});
$('#patternImport').addEventListener('click',()=>{if(!patternBusy)$('#patternFile').click();});
$('#patternFile').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(!f)return;patternRun(async()=>{if(f.size>patternCore.LIMIT)throw Error('Fichier supérieur à 10 Mio');patternShow(patternCore.validate(JSON.parse(await f.text()),patternGuard));patternStatus('Pattern importé.');});});
$('#patternInsert').addEventListener('click',()=>patternRun(async()=>{
 if(!patternDraft||patternOwner!==project)throw Error('Projet changé, rouvre la bibliothèque.');
 const start=Number($('#patternStart').value)-1,p=patternCore.plan(patternDraft,start,project.tracks.length,uid,patternGuard),owner=project;
 const tracks=[];
 for(const raw of p.tracks){const t={...makeTrack(raw.type,raw.name,raw.inst),...raw,buffer:null,waveform:null};if(t.type==='audio'&&t.sampleDataUrl){const blob=await(await fetch(t.sampleDataUrl)).blob();t.buffer=await decodeAudio(await blob.arrayBuffer());t.waveform=waveformPath(t.buffer);t.sampleId=uid();await window.BoomifyStorage.saveSample(t.sampleId,blob);}tracks.push(t);}
 const missing=await restoreDrumSamples(tracks);if(missing.length)throw Error('Samples de batterie manquants : '+missing.join(', '));
 if(owner!==project||project.tracks.length+tracks.length>70)throw Error('Projet changé ou limite de pistes atteinte');
 if(window.BoomifyCollaboration?.active()){const candidate=JSON.parse(JSON.stringify(serialize(true)));candidate.bars=Math.max(candidate.bars,p.end);candidate.tracks.push(...tracks.map(({buffer,waveform,...t})=>t));patternGuard(candidate);}
 if(playing)stop();project.tracks.push(...tracks);project.bars=Math.max(project.bars,p.end);selection={trackId:tracks[0].id,clipId:tracks[0].clips[0].id};clipSelection=new Set(tracks.flatMap(t=>t.clips.map(c=>c.id)));markChange();syncHeader();renderAll();patternDialog.close();toast('Pattern inséré. '+p.warnings.join(' ; '));
}));
$('#patternClose').addEventListener('click',()=>{if(!patternBusy)patternDialog.close();});patternDialog.addEventListener('cancel',e=>{if(patternBusy)e.preventDefault();});
$('#patternCloudRefresh').addEventListener('click',()=>patternRun(patternCloudRefresh));
// Paste or export sound settings without modifying notes, samples, routing or clip FX.
const soundDialog=$('#soundSettingsDialog');let soundTarget=null;
const soundStatus=s=>$('#soundSettingsStatus').textContent=s;
function openSoundSettings(){
 const t=selectedTrack();if(!t||soundDialog.open)return;
 soundTarget={project,track:t};$('#soundSettingsTarget').textContent=t.name+' · '+t.type;
 $('#soundSettingsText').value='';$('#soundSettingsApply').disabled=true;soundStatus('Colle un preset JSON, puis vérifie les réglages.');soundDialog.showModal();
}
function parseSoundSettings(){
 if(!soundTarget||soundTarget.project!==project||trackById(soundTarget.track.id)!==soundTarget.track)throw Error('Piste modifiée : ferme et rouvre la fenêtre.');
 return window.BoomifySoundPresets.decode($('#soundSettingsText').value,soundTarget.track,presetAPI());
}
function validateSoundSettings(){
 try{const p=parseSoundSettings();soundStatus(p.name+' · '+Object.keys(p.patch).join(', ')+' — seuls ces réglages seront modifiés.');$('#soundSettingsApply').disabled=false;return p;}
 catch(e){soundStatus(e.message);$('#soundSettingsApply').disabled=true;return null;}
}
$('#soundSettingsText').addEventListener('input',()=>{$('#soundSettingsApply').disabled=true;soundStatus('Vérifie le JSON avant de l’appliquer.');});
$('#soundSettingsCheck').addEventListener('click',validateSoundSettings);
$('#soundSettingsExport').addEventListener('click',()=>{if(!soundTarget)return;try{$('#soundSettingsText').value=window.BoomifySoundPresets.encode(soundTarget.track,presetAPI());$('#soundSettingsText').focus();$('#soundSettingsText').select();validateSoundSettings();soundStatus('Réglages actuels exportés dans la zone de texte. Ctrl+C pour copier.');}catch(e){soundStatus(e.message);}});
$('#soundSettingsApply').addEventListener('click',()=>{
 const p=validateSoundSettings();if(!p)return;
 if(playing)stop();Object.assign(soundTarget.track,p.patch);markChange();renderAll();soundDialog.close();toast('Réglages importés : '+p.name);
});
$('#soundSettingsClose').addEventListener('click',()=>soundDialog.close());soundDialog.addEventListener('close',()=>{soundTarget=null;});
// Auto-mix renders the chosen excerpt through the normal track graph, excluding mastering.
const mixDialog=$('#autoMixDialog');let mixSession=null,mixPreview=null,mixBusy=false;
const mixApi=()=>window.BoomifyAutoMix;
function mixStatus(message){$('#autoMixStatus').textContent=message;}
function stopMixPreview(){if(mixPreview){const ac=mixPreview;mixPreview=null;ac.close().catch(()=>{});}}
function clearAutoMixResult(){
 if(!mixSession)return;stopMixPreview();mixSession.result=null;
 $('#autoMixResults').innerHTML='';$('#autoMixApply').disabled=true;$('#autoMixBefore').disabled=true;$('#autoMixAfter').disabled=true;
}
function openAutoMix(){
 if(mixDialog.open||exportBusy)return;
 if(project.tracks.some(t=>t.solo)){toast('Désactive les Solo pour analyser le morceau entier.');return;}
 const api=mixApi(),tracks=project.tracks.filter(api.eligible);
 if(!tracks.length){toast('Ajoute des clips audibles avant de lancer le mix auto.');return;}
 if(playing)stop();
 mixSession={owner:project,revision:historyPresent,tracks,result:null};
 const range=api.bestRange(project);
 $('#autoMixStart').value=range.start+1;$('#autoMixStart').max=project.bars;
 $('#autoMixBars').value=range.bars;
 $('#autoMixRoles').innerHTML=tracks.map((t,i)=>'<label class="auto-mix-role"><span>'+esc(t.name)+'</span><select data-auto-role="'+i+'" aria-label="Rôle de '+esc(t.name)+'">'+Object.entries(api.roles).map(([id,r])=>'<option value="'+id+'" '+(api.guessRole(t)===id?'selected':'')+'>'+esc(r.label)+'</option>').join('')+'</select></label>').join('');
 clearAutoMixResult();
 mixStatus('Vérifie les rôles puis lance l’analyse. Les pistes muettes, à zéro ou sans clips audibles restent inchangées.');
 mixDialog.showModal();
}
function mixValid(session){return session&&session===mixSession&&session.owner===project&&session.revision===historyPresent;}
function setMixBusy(busy){
 mixBusy=busy;for(const e of mixDialog.querySelectorAll('input,select,#autoMixAnalyze,#autoMixClose'))e.disabled=busy;
 if(busy){$('#autoMixApply').disabled=true;$('#autoMixBefore').disabled=true;$('#autoMixAfter').disabled=true;}
}
async function renderMixStem(t,range,patch,samples,rate){
 const Audio=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 const ac=new Audio(2,samples,rate),network=createNetwork(ac,{stemTrackId:t.id}),node=network.nodes.get(t.id);
 // Measure pre-fader: muted tracks are excluded before this function is called.
 node.gain.gain.value=1;
 if(patch.pan!==undefined)node.pan.pan.value=patch.pan;
 if(patch.parametricEQ||patch.trackCompressor)window.BoomifyChannelStrip.sync(node.channelStrip,{...t,...patch});
 for(let s=range.start;s<range.end;s++)scheduleStep(ac,network,s,(s-range.start)*stepSec(),false,{restart:s===range.start,endStep:range.end});
 return ac.startRendering();
}
async function analyzeAutoMix(){
 if(mixBusy||exportBusy)return;const session=mixSession,api=mixApi();
 if(!mixValid(session)){mixStatus('Le projet a changé : ferme et rouvre le mix auto.');return;}
 if(!(window.OfflineAudioContext||window.webkitOfflineAudioContext)){mixStatus('Rendu hors ligne non disponible dans ce navigateur.');return;}
 clearAutoMixResult();
 const start=Math.max(0,Math.min(project.bars-1,Math.round(Number($('#autoMixStart').value)||1)-1));
 const bars=Math.max(1,Math.min(16,project.bars-start,Math.round(Number($('#autoMixBars').value)||1)));
 $('#autoMixStart').value=start+1;$('#autoMixBars').value=bars;
 const range={start:start*16,end:(start+bars)*16},roles=session.tracks.map((t,i)=>mixDialog.querySelector('[data-auto-role="'+i+'"]').value);
 const candidates=session.tracks.map((t,i)=>({t,role:roles[i]})).filter(({t})=>api.overlaps(t,start,start+bars));
 if(!candidates.length){mixStatus('Aucun clip audible dans cet extrait. Choisis une autre plage.');return;}
 const counts={};for(const {role} of candidates)counts[role]=(counts[role]||0)+1;
 const tone=$('#autoMixEQ').checked,center=$('#autoMixCenter').checked;
 const rate=44100,samples=Math.ceil((bars*barSec()+1)*rate),before=[new Float32Array(samples),new Float32Array(samples)],after=[new Float32Array(samples),new Float32Array(samples)],rows=[];
 if(playing)stop();setMixBusy(true);exportBusy=true;
 try{
  for(const [i,{t,role}] of candidates.entries()){
   if(!mixValid(session))throw Error('Le projet a changé pendant l’analyse.');
   mixStatus('Analyse '+(i+1)+'/'+candidates.length+' — '+t.name+'…');await new Promise(r=>setTimeout(r,25));
   const original=await renderMixStem(t,range,{},samples,rate),initial=api.measure(original);
   if(initial.invalid)throw Error('Signal audio invalide : '+t.name);
   if(!api.correction(t,initial,role,counts[role]))continue;
   api.addMix(before,original,t.vol);
   const patch={};
   if(center&&['kick','bass'].includes(role)&&Math.abs(t.pan||0)>.001)patch.pan=0;
   if(tone){
    const eq=api.optionalEQ(t,initial,role);if(eq)patch.parametricEQ=eq;
    if(role==='vocal'&&!t.trackCompressor&&api.db(initial.peak/initial.rms)>14&&initial.peak>.05){
     patch.trackCompressor={enabled:true,threshold:Math.max(-30,Math.min(-8,api.db(initial.rms)+5)),ratio:2,attack:12,release:150,knee:12,makeup:0};
    }
   }
   const processed=Object.keys(patch).length?await renderMixStem(t,range,patch,samples,rate):original,stats=processed===original?initial:api.measure(processed);
   const proposed=api.correction(t,stats,role,counts[role]);
   if(!proposed)throw Error('Signal inexploitable après correction : '+t.name);
   patch.vol=proposed.vol;api.addMix(after,processed,patch.vol);
   rows.push({t,role,patch,initial,stats});
  }
  if(!mixValid(session))throw Error('Le projet a changé pendant l’analyse.');
  if(!rows.length)throw Error('Aucun signal suffisamment audible dans cet extrait.');
  const rawPeak=api.peak(after),factor=api.headroomFactor(rawPeak);
  for(const row of rows)row.patch.vol*=factor;
  if(factor<1)for(const ch of after)for(let i=0;i<ch.length;i++)ch[i]*=factor;
  const beforePeak=api.peak(before),afterPeak=api.peak(after);
  session.result={rows,before,after,rate,beforePeak,afterPeak};
  const fmt=x=>Number.isFinite(x)?x.toFixed(1)+' dBFS':'−∞ dBFS',pct=x=>(x*100).toFixed(1)+' %';
  const excluded=session.tracks.filter(t=>!rows.some(r=>r.t===t));
  $('#autoMixResults').innerHTML='<div class="auto-mix-peaks"><div><small>Crête avant</small><strong>'+fmt(api.db(beforePeak))+'</strong></div><div><small>Crête proposée</small><strong>'+fmt(api.db(afterPeak))+'</strong></div><div><small>Objectif avant master</small><strong>−6 dBFS max.</strong></div></div><div class="auto-mix-table"><table><thead><tr><th>Piste / rôle</th><th>Volume avant → après</th><th>RMS actif avant → après</th><th>Corrections</th></tr></thead><tbody>'+rows.map(({t,role,patch,initial,stats})=>'<tr><td>'+esc(t.name)+'<small>'+esc(api.roles[role].label)+'</small></td><td>'+pct(t.vol)+' → '+pct(patch.vol)+'</td><td>'+fmt(api.db(initial.rms*t.vol))+' → '+fmt(api.db(stats.rms*patch.vol))+'</td><td>'+[patch.parametricEQ?'Graves −'+Math.abs(patch.parametricEQ.bands[0].gain)+' dB':null,patch.trackCompressor?'Compression douce voix':null,patch.pan!==undefined?'Pan centré':null].filter(Boolean).join(' · ')+'</td></tr>').join('')+'</tbody></table></div>'+(excluded.length?'<p class="help">Non mesurées / inchangées : '+excluded.map(t=>esc(t.name)).join(', ')+'.</p>':'')+'<p class="help">Crêtes mesurées sur cet extrait, à la somme des pistes avant gain master et mastering. Écoute les autres sections après application : elles peuvent différer.</p>';
  mixStatus(rows.length+' piste(s) analysée(s), mesures '+(start+1)+' à '+(start+bars)+'. Rien n’a été modifié. Écoute ou applique la proposition.');
  $('#autoMixApply').disabled=false;$('#autoMixBefore').disabled=false;$('#autoMixAfter').disabled=false;
 }catch(e){console.error(e);clearAutoMixResult();mixStatus('Analyse impossible : '+e.message);}
 finally{exportBusy=false;setMixBusy(false);}
}
async function listenAutoMix(which){
 const r=mixSession?.result;if(!r||mixBusy)return;stopMixPreview();
 try{
  const Audio=window.AudioContext||window.webkitAudioContext,ac=new Audio();mixPreview=ac;
  const channels=r[which],buffer=ac.createBuffer(2,channels[0].length,r.rate);
  // Same monitoring gain for both versions; no extra clipping on preview.
  const level=Math.min(.8,.65/Math.max(r.beforePeak,r.afterPeak,.001));
  for(let ch=0;ch<2;ch++)buffer.copyToChannel(channels[ch],ch);
  const src=ac.createBufferSource(),gain=ac.createGain();src.buffer=buffer;gain.gain.value=level;src.connect(gain);gain.connect(ac.destination);
  await ac.resume();if(mixPreview!==ac)return;src.onended=()=>{if(mixPreview===ac)stopMixPreview();};src.start();
 }catch(e){stopMixPreview();mixStatus('Préécoute impossible : '+e.message);}
}
function applyAutoMix(){
 const session=mixSession;if(mixBusy||!session?.result||!mixValid(session)){mixStatus('Le projet a changé : relance l’analyse.');return;}
 if(playing)stop();stopMixPreview();
 for(const {t,patch} of session.result.rows)Object.assign(t,patch);
 markChange();renderAll();mixDialog.close();toast('Mix auto appliqué. Ctrl+Z pour revenir au mix précédent.');
}
$('#autoMixClose').addEventListener('click',()=>{if(!mixBusy)mixDialog.close();});
mixDialog.addEventListener('cancel',e=>{if(mixBusy)e.preventDefault();});
mixDialog.addEventListener('close',()=>{stopMixPreview();mixSession=null;});
mixDialog.addEventListener('change',()=>{if(!mixBusy){clearAutoMixResult();mixStatus('Réglages mis à jour. Relance l’analyse.');}});
$('#autoMixAnalyze').addEventListener('click',analyzeAutoMix);
$('#autoMixBefore').addEventListener('click',()=>listenAutoMix('before'));
$('#autoMixAfter').addEventListener('click',()=>listenAutoMix('after'));
$('#autoMixStop').addEventListener('click',stopMixPreview);
$('#autoMixApply').addEventListener('click',applyAutoMix);

// Collaboration applies only complete, validated remote snapshots, preserving local audio references.
let collabPointer=false,collabLastInteraction=0;
for(const kind of ['pointerdown','keydown','input','dragstart'])document.addEventListener(kind,()=>{collabLastInteraction=performance.now();if(kind==='pointerdown'||kind==='dragstart')collabPointer=true;},true);
for(const kind of ['pointerup','pointercancel','dragend'])document.addEventListener(kind,()=>{collabPointer=false;collabLastInteraction=performance.now();},true);
window.addEventListener('blur',()=>{collabPointer=false;});
function collaborationCanApply(){
 const focus=document.activeElement,typing=focus?.matches?.('input:not([type=button]):not([type=checkbox]):not([type=range]),textarea,select,[contenteditable=true]')&&!focus.closest('#collaborationPane,#cloudDialog');
 return !playing&&!exportBusy&&!$('#midiImportDialog')?.open&&!$('#sampleLabDialog')?.open&&!$('#sampleLibraryDialog')?.open&&!$('#patternsDialog')?.open&&!$('#soundSettingsDialog')?.open&&!$('#autoMixDialog')?.open&&!collabPointer&&!typing&&performance.now()-collabLastInteraction>400&&$('#loader').style.display!=='flex';
}
async function applyCollaborativeDocument(documentData,expected,explicit=false){
 const core=window.BoomifyCollaborationCore,cloud=window.BoomifyCloud;
 cloud.validate(documentData);core.validate(documentData);
 const unchanged=()=>core.equal(core.normalize(serialize(true)),expected);
 if(!unchanged()||(!explicit&&!collaborationCanApply()))return false;
 if(explicit&&playing){stop();if(!unchanged())return false;}
 if(exportBusy)return false;
 const previous=project;
 const next={name:documentData.name||'Projet partagé',bpm:documentData.bpm,bars:documentData.bars,master:documentData.master,mastering:masterSettings(documentData),tracks:[]};
 for(const raw of documentData.tracks){
  const old=previous.tracks.find(t=>t.id===raw.id&&t.type===raw.type),t={...makeTrack(raw.type,raw.name,raw.inst),...raw,buffer:null,waveform:null,clips:JSON.parse(JSON.stringify(raw.clips))};
  // Keep the existing buffer and local IndexedDB reference whenever the audio is unchanged.
  if(t.type==='audio'&&t.sampleDataUrl){
   if(old?.buffer&&old.sampleDataUrl===t.sampleDataUrl){t.buffer=old.buffer;t.waveform=old.waveform;t.sampleId=old.sampleId;}
   else{const response=await fetch(t.sampleDataUrl),blob=await response.blob();t.buffer=await decodeAudio(await blob.arrayBuffer());t.waveform=waveformPath(t.buffer);t.sampleId=uid();try{await window.BoomifyStorage.saveSample(t.sampleId,blob);}catch(e){throw Error('Échec de la sauvegarde locale du sample : '+e.message);}}
  }
  if(t.type==='drum'&&old?.drumPads&&t.drumPads){for(const key of DRUMS){const prior=old.drumPads[key]?.sample,current=t.drumPads[key]?.sample;if(prior&&current&&core.equal(prior,current))t.drumPads[key]={...t.drumPads[key],sample:prior};}}
  next.tracks.push(t);
 }
 const missing=await restoreDrumSamples(next.tracks);if(missing.length)throw Error('Samples de batterie non restaurés : '+missing.join(', '));
 // Decode may take time: do not overwrite intervening local edits or interrupt playback.
 if(project!==previous||!unchanged()||(!explicit&&!collaborationCanApply())||exportBusy||playing)return false;
 const oldSelection={...selection};
 project=next;
 selection={trackId:next.tracks.some(t=>t.id===oldSelection.trackId)?oldSelection.trackId:next.tracks[0]?.id||null,clipId:oldSelection.clipId};
 if(!selectedClip())selection.clipId=null;
 clipSelection=new Set([...clipSelection].filter(id=>next.tracks.some(t=>t.clips.some(c=>c.id===id))));
 if(loopRange&&loopRange.end>project.bars*16){loopRange=null;loopAnchor=null;}
 transportStep=clampTransportStep(transportStep);
 undoStack=[];redoStack=[];lastHistoryKey=null;historyPresent=historySnapshot();
 syncHeader();renderAll();historyControls();renderTransportCursor();persistProject();
 return true;
}
window.BoomifyCloudLocal=Object.freeze({canApply:collaborationCanApply,apply:applyCollaborativeDocument,showCollaboration(){setWorkspaceTab('collaboration');},snapshot(){return JSON.parse(JSON.stringify(serialize(true)));},async open(p){return openProject({text:async()=>JSON.stringify(p)});},download(p){download(slug(p.name)+'.boomify.json',JSON.stringify(p,null,2),'application/json');},name(){return project.name;}});
boot().then(()=>window.dispatchEvent(new Event('boomify-local-ready')));
})();
