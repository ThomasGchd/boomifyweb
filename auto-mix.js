/* Mix assistant: measured stereo levels, role-aware targets, and bounded headroom.
   No project mutation or dependency on browser storage. */
(function(root){
 'use strict';
 const roles=Object.freeze({
  kick:{label:'Kick / rack avec kick',rms:-14,peak:-8},
  bass:{label:'Basse / rumble',rms:-18,peak:-10},
  acid:{label:'Acid',rms:-20,peak:-12},
  lead:{label:'Lead / mélodie',rms:-20,peak:-12},
  vocal:{label:'Voix',rms:-20,peak:-12},
  drums:{label:'Percussions / hats',rms:-24,peak:-14},
  atmosphere:{label:'Pad / ambiance / FX',rms:-27,peak:-17},
  other:{label:'Autre audio',rms:-22,peak:-12}
 });
 const db=x=>x>0?20*Math.log10(x):-Infinity, linear=db=>10**(db/20);
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function guessRole(t){
  const n=String(t.name||'').toLowerCase(),i=String(t.inst||'').toLowerCase();
  if(t.type==='drum')return t.clips?.some(c=>c.hits?.kick?.some(v=>v>0))?'kick':'drums';
  if(t.type==='audio'){
   if(t.vocalTrack||/vocal|voix|chant|speech|acapella/.test(n))return 'vocal';
   if(/kick/.test(n))return 'kick';
   if(/bass|basse|rumble|sub/.test(n))return 'bass';
   if(/hat|clap|snare|perc|drum|ride/.test(n))return 'drums';
   if(/acid/.test(n))return 'acid';
   if(/fx|ambi|pad|riser/.test(n))return 'atmosphere';
   if(/lead|melod|mélod/.test(n))return 'lead';
   return 'other';
  }
  if(/acid/.test(i))return 'acid';
  if(/bass|sub|reese|tribe/.test(i))return 'bass';
  if(/pad|strings|choir|drone|^fx|industrial$/.test(i))return 'atmosphere';
  return 'lead';
 }
 function audible(t,c){
  if(t.type==='audio')return !!t.buffer;
  if(t.type==='drum')return Object.values(c.hits||{}).some(h=>Array.isArray(h)&&h.some(v=>v>0));
  return !!c.notes?.length;
 }
 function eligible(t){return !t.mute&&Number(t.vol)>0&&t.clips?.some(c=>audible(t,c));}
 function overlaps(t,start,end){return t.clips?.some(c=>audible(t,c)&&c.start<end&&c.start+c.bars>start);}
 function bestRange(p,maxBars=16){
  const end=Math.max(1,Math.min(p.bars,Math.max(0,...p.tracks.filter(eligible).flatMap(t=>t.clips.filter(c=>audible(t,c)).map(c=>c.start+c.bars)))));
  const bars=Math.min(end,maxBars);let best=0,score=-1;
  for(let start=0;start<=end-bars;start++){
   let total=0;
   for(const t of p.tracks.filter(eligible))for(let b=start;b<start+bars;b++)if(overlaps(t,b,b+1))total++;
   if(total>score){best=start;score=total;}
  }
  return {start:best,bars};
 }
 // 50 ms RMS windows with relative and absolute gating, so silence and long gaps
 // don't inflate the target fader. One-pole low-pass power is a rough low-end indicator.
 function measure(buffer){
  const left=buffer.getChannelData(0),right=buffer.numberOfChannels>1?buffer.getChannelData(1):left;
  const n=buffer.length,hop=Math.max(1,Math.round(buffer.sampleRate*.05)),alpha=1-Math.exp(-2*Math.PI*180/buffer.sampleRate);
  let peak=0,power=0,low=0,l=0,r=0,block=0,blocks=[],invalid=0;
  for(let i=0;i<n;i++){
   let a=left[i],b=right[i];if(!Number.isFinite(a)||!Number.isFinite(b)){invalid++;a=b=0;}
   peak=Math.max(peak,Math.abs(a),Math.abs(b));const e=(a*a+b*b)/2;power+=e;block+=e;
   l+=alpha*(a-l);r+=alpha*(b-r);low+=(l*l+r*r)/2;
   if((i+1)%hop===0){blocks.push(block/hop);block=0;}
  }
  if(n%hop)blocks.push(block/(n%hop));
  const gate=Math.max(1e-10,Math.max(0,...blocks)*.01),active=blocks.filter(e=>e>=gate);
  return {peak,rms:Math.sqrt(active.reduce((sum,e)=>sum+e,0)/Math.max(1,active.length)),lowRatio:power?clamp(low/power,0,1):0,invalid};
 }
 function correction(t,stats,role,count=1){
  if(!roles[role]||stats.invalid||stats.peak<1e-5||stats.rms<1e-5||!(t.vol>0))return null;
  const target=roles[role],groupPenalty=10*Math.log10(Math.max(1,count));
  const vol=clamp(Math.min(linear(target.rms-groupPenalty)/stats.rms,linear(target.peak-groupPenalty)/stats.peak,Math.min(1,t.vol*linear(6))),0,1);
  return {vol,role};
 }
 function optionalEQ(t,stats,role){
  // Preserve all manually configured parametric EQ, and keep the sub/kick/acid tone intact.
  if(t.parametricEQ||['kick','bass','acid','other'].includes(role)||stats.lowRatio<.18)return null;
  return {enabled:true,bands:[{frequency:100,gain:stats.lowRatio>.45?-4:-2,q:.7},{frequency:250,gain:0,q:1},{frequency:1000,gain:0,q:1},{frequency:3500,gain:0,q:1},{frequency:10000,gain:0,q:1}]};
 }
 function addMix(sum,buffer,gain){
  for(let ch=0;ch<2;ch++){const data=buffer.getChannelData(Math.min(ch,buffer.numberOfChannels-1)),out=sum[ch];for(let i=0;i<Math.min(out.length,data.length);i++)out[i]+=data[i]*gain;}
 }
 function peak(sum){let p=0;for(const ch of sum)for(const x of ch)p=Math.max(p,Math.abs(x));return p;}
 const headroomFactor=p=>Number.isFinite(p)&&p>linear(-6)?linear(-6)/p:1;
 const api=Object.freeze({roles,db,linear,guessRole,eligible,overlaps,bestRange,measure,correction,optionalEQ,addMix,peak,headroomFactor});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyAutoMix=api;
})(typeof window!=='undefined'?window:globalThis);
