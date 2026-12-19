/* Native, editable leads. No note or pattern generation. Shared live/offline voice. */
(function(root){
 'use strict';
 const profiles={
  hardLead:{label:'Hardstyle Lead',wave:'sawtooth',unison:5,spread:28,octave:20,fm:0,cutoff:6500,resonance:1.2,attack:8,decay:100,sustain:80,release:150,drive:20,pitch:0,pitchTime:80},
  hardcoreLead:{label:'Hardcore Scream',wave:'square',unison:3,spread:14,octave:35,fm:30,cutoff:4300,resonance:3,attack:3,decay:90,sustain:75,release:65,drive:65,pitch:7,pitchTime:45},
  industrialLead:{label:'Industrial FM Lead',wave:'sine',unison:2,spread:17,octave:15,fm:85,cutoff:3200,resonance:4,attack:5,decay:120,sustain:65,release:90,drive:55,pitch:-5,pitchTime:70},
  tranceLead:{label:'Trance Wide Lead',wave:'sawtooth',unison:7,spread:42,octave:8,fm:0,cutoff:9500,resonance:.8,attack:18,decay:180,sustain:85,release:240,drive:5,pitch:0,pitchTime:90},
  acidNeedle:{label:'Acid Needle',wave:'sawtooth',unison:1,spread:0,octave:18,fm:0,cutoff:6800,resonance:10,attack:2,decay:80,sustain:45,release:30,drive:30,pitch:0,pitchTime:35,filter:'lowpass',sweep:0.13},
  acidPulse:{label:'Acid Pulse',wave:'square',unison:1,spread:0,octave:0,fm:0,cutoff:4400,resonance:7,attack:2,decay:155,sustain:50,release:45,drive:22,pitch:0,pitchTime:50,filter:'lowpass',sweep:0.12},
  psyBass:{label:'Psy Rolling Bass',wave:'sawtooth',unison:1,spread:0,octave:0,fm:0,cutoff:1300,resonance:1.6,attack:1,decay:55,sustain:30,release:15,drive:18,pitch:0,pitchTime:20,filter:'lowpass',sweep:.22},
  neuroBass:{label:'Neuro FM Bass',wave:'sine',unison:3,spread:18,octave:8,fm:68,cutoff:2100,resonance:3,attack:4,decay:155,sustain:80,release:70,drive:45,pitch:0,pitchTime:65,filter:'lowpass',sweep:.45},
  technoStab:{label:'Techno Stab',wave:'sawtooth',unison:3,spread:9,octave:20,fm:0,cutoff:3000,resonance:3,attack:1,decay:95,sustain:7,release:125,drive:12,pitch:0,pitchTime:40,filter:'lowpass',sweep:.2},
  rawLead:{label:'Rawstyle Buzz',wave:'square',unison:5,spread:24,octave:45,fm:12,cutoff:7200,resonance:2,attack:2,decay:80,sustain:85,release:60,drive:72,pitch:12,pitchTime:28,filter:'bandpass',sweep:.65},
  metallicPluck:{label:'Metallic FM Pluck',wave:'sine',unison:2,spread:5,octave:35,fm:92,cutoff:6100,resonance:1.8,attack:1,decay:120,sustain:4,release:160,drive:18,pitch:0,pitchTime:25,filter:'bandpass',sweep:.4},
  darkPad:{label:'Dark Cinematic Pad',wave:'triangle',unison:7,spread:55,octave:28,fm:8,cutoff:2700,resonance:1.1,attack:220,decay:400,sustain:95,release:750,drive:0,pitch:0,pitchTime:100,filter:'lowpass',sweep:.6}
 };
 const controls={unison:[1,7,1,'Voix unison'],spread:[0,80,1,'Detune (cents)'],octave:[0,100,1,'Couche octave %'],fm:[0,100,1,'FM %'],cutoff:[150,14000,50,'Filtre Hz'],resonance:[.1,12,.1,'Résonance'],attack:[1,250,1,'Attack ms'],decay:[5,500,5,'Decay ms'],sustain:[0,100,1,'Sustain %'],release:[5,800,5,'Release ms'],drive:[0,100,1,'Drive %'],pitch:[-24,24,1,'Pitch attaque (st)'],pitchTime:[5,500,5,'Pitch retour ms']};
 const waves=['sine','triangle','sawtooth','square'];
 const supports=id=>Object.prototype.hasOwnProperty.call(profiles,id);
 function settings(id,custom={}){
  if(!supports(id))return null;
  const p=profiles[id],s={wave:waves.includes(custom?.wave)?custom.wave:p.wave};
  for(const [key,[min,max]] of Object.entries(controls)){const v=custom?.[key];s[key]=Number.isFinite(v)?Math.max(min,Math.min(max,key==='unison'?Math.round(v):v)):p[key];}
  return s;
 }
 function voicePlan(id,custom,pitch,duration,velocity){
  const s=settings(id,custom);if(!s||!Number.isFinite(pitch)||!(duration>0)||!(velocity>0))return null;
  const hz=440*2**((Math.max(0,Math.min(127,pitch))-69)/12),d=Math.max(.006,duration),a=Math.min(s.attack/1000,d*.45),decay=Math.min(s.decay/1000,d-a),r=s.release/1000;
  const voices=Array.from({length:s.unison},(_,i)=>({hz,detune:s.unison===1?0:(2*i/(s.unison-1)-1)*s.spread,level:(1-s.octave/200)/s.unison}));
  if(s.octave>0)voices.push({hz:hz*2,detune:0,level:s.octave/200});
  return {s,voices,d,a,decay,r,peak:Math.min(1,velocity)*.32,pitchRatio:2**(s.pitch/12),pitchTime:Math.min(s.pitchTime/1000,d)};
 }
 function play(ac,dest,when,pitch,duration,velocity,id,custom){
  const p=voicePlan(id,custom,pitch,duration,velocity);if(!p)return;
  const {s,voices,d,a,decay,r,peak,pitchRatio,pitchTime}=p,end=when+d+r;
  const mix=ac.createGain(),filter=ac.createBiquadFilter(),amp=ac.createGain(),shape=ac.createWaveShaper();
  const model=profiles[id],cutoff=Math.min(s.cutoff,ac.sampleRate*.45);
  filter.type=model.filter||'lowpass';filter.frequency.value=cutoff;filter.Q.value=s.resonance;
  if(model.sweep){filter.frequency.setValueAtTime(Math.max(40,cutoff*model.sweep),when);filter.frequency.exponentialRampToValueAtTime(cutoff,when+a);filter.frequency.exponentialRampToValueAtTime(Math.max(40,cutoff*(model.sweep+(1-model.sweep)*s.sustain/100)),when+a+decay);}
  const curve=new Float32Array(4097),k=1+s.drive*.12;
  for(let i=0;i<curve.length;i++){const x=i/2048-1;curve[i]=s.drive?Math.tanh(x*k)/Math.tanh(k):x;}
  shape.curve=curve;shape.oversample='2x';
  amp.gain.setValueAtTime(0,when);amp.gain.linearRampToValueAtTime(peak,when+a);
  const held=peak*s.sustain/100; amp.gain.linearRampToValueAtTime(held,when+a+decay);amp.gain.setValueAtTime(held,when+d);amp.gain.linearRampToValueAtTime(0,end);
  mix.connect(filter);filter.connect(shape);shape.connect(amp);amp.connect(dest);
  for(const v of voices){const o=ac.createOscillator(),g=ac.createGain();o.type=s.wave;o.detune.value=v.detune;g.gain.value=v.level;
   o.frequency.setValueAtTime(v.hz*pitchRatio,when);if(s.pitch)o.frequency.exponentialRampToValueAtTime(v.hz,when+pitchTime);
   o.connect(g);g.connect(mix);
   if(s.fm>0){const mod=ac.createOscillator(),depth=ac.createGain();mod.type='sine';mod.frequency.setValueAtTime(v.hz*2*pitchRatio,when);if(s.pitch)mod.frequency.exponentialRampToValueAtTime(v.hz*2,when+pitchTime);depth.gain.value=v.hz*s.fm/100*4;mod.connect(depth);depth.connect(o.frequency);mod.start(when);mod.stop(end+.015);}
   o.start(when);o.stop(end+.015);
  }
 }
 const api=Object.freeze({supports,settings,controls,waves,voicePlan,play});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyLeads=api;
})(typeof window!=='undefined'?window:globalThis);
