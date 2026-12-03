const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const code=source.slice(source.indexOf('function midiClipSteps('),source.indexOf('function mergeSelectedMidi('));
const {mergeMidiClips,midiClipSteps}=new Function(code+'return {mergeMidiClips,midiClipSteps}')();
const track={id:'a',type:'synth'};
const a={id:'1',start:2,bars:1,notes:[{step:14,length:2,pitch:36,accent:true}],acidSweep:{enabled:true,start:550,end:8000}};
const b={id:'2',start:3,bars:1,notes:[{step:0,length:4,pitch:48,slide:true}]};
const refs=[{track,clip:a},{track,clip:b}];
test('merge offsets MIDI notes and preserves note expression',()=>{const c=mergeMidiClips(refs.reverse());assert.equal(c.bars,2);assert.equal(c.start,2);assert.equal(c.notes[1].step,16);assert.equal(c.notes[1].slide,true);assert.equal(c.notes[0].accent,true);assert.equal(midiClipSteps(c),32);});
test('preserves per-bar sweeps without mutating sources',()=>{const c=mergeMidiClips(refs);assert.deepEqual(c.acidSweeps,[a.acidSweep,null]);c.acidSweeps[0].start=900;assert.equal(a.acidSweep.start,550);assert.equal(b.notes[0].step,0);});
test('rejects gaps, other tracks and overlapping clips',()=>{assert.equal(mergeMidiClips([{track,clip:a},{track,clip:{...b,start:4}}]),null);assert.equal(mergeMidiClips([{track,clip:a},{track:{...track,id:'b'},clip:b}]),null);assert.equal(mergeMidiClips([{track,clip:a},{track,clip:{...b,start:2}}]),null);});
test('merged clips can be merged again and preserve bar offsets',()=>{const c=mergeMidiClips(refs);const m=mergeMidiClips([{track,clip:c},{track,clip:{...b,start:4}}]);assert.equal(m.bars,3);assert.equal(m.notes[2].step,32);assert.equal(m.acidSweeps.length,3);});
test('scheduler uses absolute clip-relative steps and note duration',()=>{assert.ok(source.includes('const step=(bar-c.start)*16+songStep%16'));assert.ok(source.includes('Math.min(n.length,midiClipSteps(c)-n.step)*dt'));assert.ok(source.includes('length:Math.min(len,midiClipSteps(c)-start)'));});

test('shared scheduler triggers a sustained note once across the bar boundary',()=>{
 const p={bars:8,tracks:[{id:'a',type:'synth',inst:'acid',clips:[{start:2,bars:2,notes:[{step:14,length:8,pitch:36},{step:22,length:2,pitch:48}]}]}]};
 const calls=[];
 const fn=source.slice(source.indexOf('function scheduleStep('),source.indexOf('function start()'));
 const schedule=new Function('project','stepSec','playSynth','acidClipSettings','acidSlideFrom','midiClipSteps',fn+'return scheduleStep')(p,()=>.1,(...args)=>calls.push(args),t=>t,()=>null,midiClipSteps);
 const net={nodes:new Map([['a',{input:{}}]])};
 for(let i=0;i<128;i++)schedule({},net,i,i*.1);
 assert.equal(calls.length,2);assert.ok(Math.abs(calls[0][2]-4.6)<1e-8);assert.equal(calls[0][4],.8);assert.ok(Math.abs(calls[1][2]-5.4)<1e-8);
});
test('merged acid sweeps address each original bar',()=>{
 const code=source.slice(source.indexOf('function acidParam('),source.indexOf('function acidSlideFrom('));
 const sweep=new Function(code+'return acidClipSettings')();
 const tr={inst:'acid',acidPeak:2800},clip=mergeMidiClips(refs);
 assert.equal(sweep(tr,clip,0).acidPeak,550);assert.equal(sweep(tr,clip,16),tr);
});
