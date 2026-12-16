/* Standard MIDI File import. Local, bounded, no dependencies. */
(function(root){
 'use strict';
 const MAX_BYTES=8*1024*1024,MAX_EVENTS=200000,MAX_BARS=256;
 const GM={35:'kick',36:'kick',37:'snare',38:'snare',39:'clap',40:'snare',41:'tom',42:'hat',43:'tom',44:'hat',45:'tom',46:'open',47:'tom',48:'tom',49:'metal',50:'tom',51:'ride',52:'metal',53:'ride',55:'metal',57:'metal',59:'ride'};
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function parse(input){
  const u=input instanceof Uint8Array?input:new Uint8Array(input);
  if(u.length<14||u.length>MAX_BYTES)throw Error('Fichier MIDI invalide ou supérieur à 8 Mio');
  const view=new DataView(u.buffer,u.byteOffset,u.byteLength);
  let p=0,limit=u.length,events=0;
  const need=n=>{if(p+n>limit)throw Error('Fichier MIDI tronqué');};
  const byte=()=>{need(1);return u[p++];};
  const num=n=>{need(n);const v=n===2?view.getUint16(p):view.getUint32(p);p+=n;return v;};
  const tag=()=>{need(4);const t=String.fromCharCode(...u.subarray(p,p+4));p+=4;return t;};
  const vlq=()=>{let x=0;for(let i=0;i<4;i++){const b=byte();x=x*128+(b&127);if(!(b&128))return x;}throw Error('Delta MIDI invalide');};
  const dataByte=()=>{const v=byte();if(v>127)throw Error('Donnée MIDI invalide');return v;};
  if(tag()!=='MThd')throw Error('En-tête MIDI manquant');
  const length=num(4);if(length<6||p+length>limit)throw Error('En-tête MIDI invalide');const headerEnd=p+length;
  const format=num(2),count=num(2),ppq=num(2);
  if(![0,1].includes(format)||!count||count>256||(format===0&&count!==1)||!ppq||(ppq&32768))throw Error('Seuls MIDI format 0/1 avec division PPQ sont pris en charge');
  p=headerEnd;
  const tracks=[],tempos=[],meters=[];let unmatched=0,ignored=0,endTick=0;
  for(let i=0;i<count;i++){
   limit=u.length;if(tag()!=='MTrk')throw Error('Piste MIDI manquante');
   const size=num(4);if(p+size>u.length)throw Error('Piste MIDI tronquée');limit=p+size;
   let tick=0,running=0,name='',ended=false;
   const pending=new Map(),notes=[];
   while(p<limit){
    if(++events>MAX_EVENTS)throw Error('Trop d’événements MIDI');
    tick+=vlq();if(tick>ppq*MAX_BARS*4)throw Error('MIDI supérieur à 256 mesures en 4/4');
    let status=byte();if(status<128){if(!running)throw Error('Running status invalide');p--;status=running;}
    else running=status<240?status:0;
    if(status===255){const type=byte(),n=vlq();need(n);
     if(type===3&&!name)name=new TextDecoder().decode(u.subarray(p,p+n)).replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,80);
     if(type===81&&n===3){const us=u[p]*65536+u[p+1]*256+u[p+2];if(us)tempos.push({tick,bpm:60000000/us});}
     if(type===88&&n===4)meters.push({tick,numerator:u[p],denominator:2**u[p+1]});
     p+=n;if(type===47){if(n!==0)throw Error('Fin de piste MIDI invalide');ended=true;break;}continue;
    }
    if(status===240||status===247){const n=vlq();need(n);p+=n;ignored++;continue;}
    if(status>=240)throw Error('Événement système MIDI non pris en charge');
    const kind=status&240,channel=status&15,k=dataByte(),v=kind===192||kind===208?0:dataByte();
    if(kind===144&&v>0){const key=channel*128+k,queue=pending.get(key)||[];queue.push({channel,pitch:k,start:tick,velocity:v});pending.set(key,queue);}
    else if(kind===128||kind===144){const queue=pending.get(channel*128+k);if(queue?.length){const note=queue.shift();notes.push({...note,end:Math.max(note.start+1,tick)});}else unmatched++;}
    else ignored++;
   }
   if(!ended)throw Error('Fin de piste MIDI manquante');
   for(const queue of pending.values())unmatched+=queue.length;
   endTick=Math.max(endTick,tick);tracks.push({name:name||'Piste '+(i+1),notes});p=limit;
  }
  tempos.sort((a,b)=>a.tick-b.tick);meters.sort((a,b)=>a.tick-b.tick);
  return {format,ppq,tracks,tempos,meters,unmatched,ignored,endTick};
 }
 function plan(parsed,{transpose=0,offsetBars=0}={}){
  if(!Number.isInteger(transpose)||transpose< -48||transpose>48||!Number.isInteger(offsetBars)||offsetBars<0||offsetBars>=MAX_BARS)throw Error('Transposition ou mesure de départ invalide');
  const tracks=[];let droppedPitch=0,droppedDrums=0,splitNotes=0,duplicates=0,quantized=0;
  const step=t=>Math.round(t*4/parsed.ppq),origin=offsetBars*16;
  let bars=Math.max(1,offsetBars+Math.ceil(parsed.endTick/(parsed.ppq*4)));
  if(bars>MAX_BARS)throw Error('Import au-delà de 256 mesures');
  for(const [index,source] of parsed.tracks.entries()){
   const channels=new Map();
   for(const n of source.notes){
    if(!channels.has(n.channel))channels.set(n.channel,[]);
    channels.get(n.channel).push(n);
   }
   for(const [channel,notes] of channels){
    const type=channel===9?'drum':'synth',clips=new Map(),seen=new Map();
    const getClip=(start,b)=>{if(!clips.has(start))clips.set(start,{start,bars:b,...(type==='drum'?{hits:{}}:{notes:[]})});return clips.get(start);};
    for(const n of notes){
     const s=origin+step(n.start),e=Math.max(s+1,origin+step(n.end)),vel=n.velocity/127;
     if(Math.abs(step(n.start)*parsed.ppq/4-n.start)>1e-6||Math.abs(step(n.end)*parsed.ppq/4-n.end)>1e-6)quantized++;
     if(s>=MAX_BARS*16||e>MAX_BARS*16)throw Error('Une note dépasse la limite de 256 mesures');
     if(type==='drum'){
      const d=GM[n.pitch];if(!d){droppedDrums++;continue;}
      const c=getClip(Math.floor(s/16),1),hits=c.hits[d]||(c.hits[d]=Array(16).fill(0));
      if(hits[s%16])duplicates++;hits[s%16]=Math.max(hits[s%16],vel);bars=Math.max(bars,c.start+1);
     }else{
      const pitch=n.pitch+transpose;if(pitch<24||pitch>83){droppedPitch++;continue;}
      let at=s;
      while(at<e){
       const start=offsetBars+Math.floor((at-origin)/128)*8,end=Math.min(e,(start+8)*16),c=getClip(start,Math.min(8,MAX_BARS-start)),key=start+':'+pitch+':'+(at-start*16);
       const note={pitch,step:at-start*16,length:end-at,velocity:vel};
       const previous=seen.get(key);if(previous){duplicates++;previous.length=Math.max(previous.length,note.length);previous.velocity=Math.max(previous.velocity,vel);}else{c.notes.push(note);seen.set(key,note);}
       bars=Math.max(bars,Math.ceil(end/16));if(end<e)splitNotes++;at=end;
      }
     }
    }
    if(clips.size){
     const cs=[...clips.values()].sort((a,b)=>a.start-b.start);
     for(const c of cs)if(type==='synth'){c.notes.sort((a,b)=>a.step-b.step||a.pitch-b.pitch);c.bars=Math.max(1,Math.ceil(Math.max(...c.notes.map(n=>n.step+n.length))/16));}
     tracks.push({type,name:(source.name+(channels.size>1?' · Ch '+(channel+1):'')).slice(0,26),clips:cs});
    }
   }
  }
  if(tracks.length>70)throw Error('Import supérieur à 70 pistes');
  const bpm=parsed.tempos[0]?.tick===0?Math.round(parsed.tempos[0].bpm):120;
  return {tracks,bars,bpm:clamp(bpm,50,240),sourceBpm:bpm,warnings:{droppedPitch,droppedDrums,splitNotes,duplicates,quantized,unmatched:parsed.unmatched,ignored:parsed.ignored,tempoChanges:parsed.tempos.some(t=>t.tick!==0||Math.round(t.bpm)!==bpm),meterChanges:parsed.meters.some(t=>t.numerator!==4||t.denominator!==4)}};
 }
 const api={parse,plan,GM,MAX_BYTES};if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyMidiImport=api;
})(typeof window==='undefined'?globalThis:window);
