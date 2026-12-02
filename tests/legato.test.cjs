const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const clipHelper=source.slice(source.indexOf('function midiClipSteps('),source.indexOf('function mergeMidiClips('));
const code=source.slice(source.indexOf('function acidParam('),source.indexOf('function playDrum('));
const {planLegato,playLegato,legatoSupported,midiClipSteps}=new Function(clipHelper+code+'return {planLegato,playLegato,legatoSupported,midiClipSteps}')();
const clip={bars:2,notes:[{step:14,length:4,pitch:36,velocity:.8},{step:18,length:4,pitch:48,slide:true,accent:true,velocity:.8},{step:23,length:2,pitch:43}]};
test('contiguous notes cross a bar boundary; silence splits chains',()=>{assert.equal(planLegato(clip,14).chain.length,2);assert.equal(planLegato(clip,18).skip,true);assert.equal(planLegato(clip,23).chain.length,1);assert.equal(planLegato(clip,22),null);});
test('polyphonic clips fall back to original scheduler',()=>{assert.equal(planLegato({...clip,notes:[...clip.notes,{step:15,length:2,pitch:55}]},14),null);assert.equal(legatoSupported('pluck'),false);});
function simulate(track,notes=clip.notes.slice(0,2)){
 const oscs=[],gains=[],filters=[];
 const param=()=>({value:0,events:[],setValueAtTime(v,t){this.events.push(['set',v,t]);},linearRampToValueAtTime(v,t){this.events.push(['linear',v,t]);},exponentialRampToValueAtTime(v,t){this.events.push(['exp',v,t]);}});
 const node=()=>({gain:param(),frequency:param(),Q:param(),detune:param(),connect(){},start(t){this.started=t;},stop(t){this.stopped=t;}});
 const ac={createGain(){const n=node();gains.push(n);return n;},createBiquadFilter(){const n=node();filters.push(n);return n;},createOscillator(){const n=node();oscs.push(n);return n;}};
 playLegato(ac,{},1,notes,.1,track,clip);return {oscs,gains,filters};
}
test('acid legato uses one oscillator and one uninterrupted amplitude envelope',()=>{const r=simulate({inst:'acid'});assert.equal(r.oscs.length,1);assert.equal(r.oscs[0].started,1);assert.ok(Math.abs(r.oscs[0].stopped-1.94)<1e-8);const g=r.gains[0].gain.events;assert.equal(g.filter(e=>e[1]===.0001).length,2);assert.ok(g.filter(e=>e[2]>=1.4&&e[2]<=1.8).every(e=>e[1]>.0001));});
test('slide ramps on same oscillator with configurable duration',()=>{const r=simulate({inst:'acid',legatoSlideMs:200});const f=r.oscs[0].frequency.events;assert.equal(f.length,3);assert.equal(f[2][0],'exp');assert.ok(Math.abs(f[2][2]-1.6)<1e-8);assert.equal(f[2][1],440*2**((48-69)/12));});
test('no slide means instant pitch change without new attack',()=>{const r=simulate({inst:'acid'},[clip.notes[0],{...clip.notes[1],slide:false}]);assert.equal(r.oscs[0].frequency.events.length,2);assert.equal(r.oscs[0].frequency.events[1][0],'set');});
test('scheduler plays chain once and keeps gaps and legacy notes',()=>{const p={bars:8,tracks:[{id:'a',type:'synth',inst:'acid',legato:true,clips:[{...clip,start:0}]}]},calls=[];const fn=source.slice(source.indexOf('function scheduleStep('),source.indexOf('function start()'));const schedule=new Function('project','stepSec','playSynth','acidClipSettings','acidSlideFrom','midiClipSteps','legatoSupported','planLegato','playLegato',fn+'return scheduleStep')(p,()=>.1,(...a)=>calls.push(['normal',a[2]]),t=>t,()=>null,midiClipSteps,legatoSupported,planLegato,(...a)=>calls.push(['chain',a[2]]));const net={nodes:new Map([['a',{input:{}}]])};for(let i=0;i<32;i++)schedule({},net,i,i*.1);assert.deepEqual(calls.map(x=>[x[0],Math.round(x[1]*10)]),[['chain',14],['normal',23]]);p.tracks[0].legato=false;calls.length=0;for(let i=0;i<32;i++)schedule({},net,i,i*.1);assert.equal(calls.length,3);});
