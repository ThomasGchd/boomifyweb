const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const code=source.slice(source.indexOf('function acidParam('),source.indexOf('function acidSlideFrom('));
const sweep=new Function(code+'return acidClipSettings')();
const track={inst:'acid',acidPeak:2800,acidResonance:12};
const clip={acidSweep:{enabled:true,start:550,end:8000}};
test('opening sweep reaches both endpoints and uses exponential interpolation',()=>{assert.equal(sweep(track,clip,0).acidPeak,550);assert.ok(Math.abs(sweep(track,clip,15).acidPeak-8000)<1e-8);assert.ok(Math.abs(sweep(track,clip,7.5).acidPeak-Math.sqrt(550*8000))<1e-8);});
test('closing sweep and invalid input stay bounded',()=>{const c={acidSweep:{enabled:true,start:9000,end:100}};assert.equal(sweep(track,c,-2).acidPeak,8000);assert.ok(Math.abs(sweep(track,c,30).acidPeak-550)<1e-8);});
test('old clips, disabled automation and other instruments are unchanged',()=>{assert.equal(sweep(track,{},5),track);assert.equal(sweep(track,{acidSweep:{enabled:false}},5),track);const lead={inst:'lead'};assert.equal(sweep(lead,clip,5),lead);});
test('automation does not mutate track or clip and preserves resonance',()=>{assert.equal(sweep(track,clip,8).acidResonance,12);assert.equal(track.acidPeak,2800);assert.equal(clip.acidSweep.start,550);});
test('copy and shared offline/live scheduling preserve automation',()=>{assert.ok(source.includes('clip.acidSweep={...copy.acidSweep}'));assert.ok(source.includes('acidClipSettings(t,c,step)'));assert.ok(source.includes('s<exportBars*16;s++)scheduleStep'));});
test('Needle and Pulse automate the actual native designer cutoff up to 14 kHz without changing saved presets',()=>{
 for(const inst of ['acidNeedle','acidPulse']){
  const t={inst,leadDesigners:{[inst]:{cutoff:8500,resonance:10,drive:35},hardLead:{cutoff:2000}}},c={acidSweep:{enabled:true,start:1500,end:14000}};
  const result=sweep(t,c,15);
  assert.ok(Math.abs(result.leadDesigners[inst].cutoff-14000)<1e-8);
  assert.equal(result.leadDesigners[inst].resonance,10);
  assert.equal(result.leadDesigners[inst].drive,35);
  assert.equal(result.leadDesigners.hardLead.cutoff,2000);
  assert.equal(t.leadDesigners[inst].cutoff,8500);
  assert.equal(sweep(t,{},15),t);
  const native=require('../lead-engine.js');
  assert.equal(native.settings(inst,result.leadDesigners[inst]).cutoff,14000);
 }
});
test('new models respect per-measure/group sweep endpoints and clamp imported overshoots',()=>{
 const t={inst:'acidNeedle'},c={acidSweeps:[{enabled:true,start:1500,end:3000},{enabled:true,start:4000,end:18000}]};
 assert.ok(Math.abs(sweep(t,c,15).leadDesigners.acidNeedle.cutoff-3000)<1e-8);
 assert.equal(sweep(t,c,16).leadDesigners.acidNeedle.cutoff,4000);
 assert.ok(Math.abs(sweep(t,c,31).leadDesigners.acidNeedle.cutoff-14000)<1e-8);
 const helpers=new Function(code+'return {acidSweepSupported,acidSweepMax,acidGroupMax}')();
 assert.equal(helpers.acidSweepSupported('acidPulse'),true);
 assert.equal(helpers.acidSweepSupported('lead'),false);
 assert.equal(helpers.acidGroupMax([{track:t},{track}]),8000);
 assert.equal(helpers.acidGroupMax([{track:t}]),14000);
});
test('both piano-roll and multiblock controls use supported acid instruments',()=>{
 assert.ok(source.includes("acidSweepSupported(t.inst)?workspaceDetail('acid-group'"));
 assert.ok(source.includes("ref.track.type==='synth'&&acidSweepSupported(ref.track.inst)"));
 assert.ok(source.includes('max="${sweepMax}"'));
 assert.ok(source.includes('leadDesigners?.[inst]'));
});
test('multiblock sweep rises across 8 bars rather than restarting on each clip',()=>{
 const plannerCode=source.slice(source.indexOf('function planAcidGroupSweep('),source.indexOf('function applyAcidGroupSweep('));
 const plan=new Function(plannerCode+'return planAcidGroupSweep')();
 const t={inst:'acidNeedle'},refs=Array.from({length:8},(_,start)=>({track:t,clip:{start,bars:1}}));
 const results=plan(refs,1500,11000);
 const first=sweep(t,{acidSweeps:results[0].sweeps},0).leadDesigners.acidNeedle.cutoff;
 const last=sweep(t,{acidSweeps:results[7].sweeps},15).leadDesigners.acidNeedle.cutoff;
 assert.equal(first,1500);assert.ok(Math.abs(last-11000)<1e-8);
 for(let i=1;i<results.length;i++)assert.ok(results[i].sweeps[0].start>results[i-1].sweeps[0].end);
});
