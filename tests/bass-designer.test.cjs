const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const code=source.slice(source.indexOf('const BASS_CONTROLS='),source.indexOf('function playSynth('));
const {bassValue,bassWave,bassPhaseWave,bassSaturation,playBassDesigner}=new Function(code+'return {bassValue,bassWave,bassPhaseWave,bassSaturation,playBassDesigner}')();
function simulate(t={},duration=.3){
 const osc=[],gains=[],shapers=[];
 const param=()=>({value:0,events:[],setValueAtTime(v,t){this.events.push(['set',v,t]);},linearRampToValueAtTime(v,t){this.events.push(['linear',v,t]);},exponentialRampToValueAtTime(v,t){this.events.push(['exp',v,t]);}});
 const node=()=>({gain:param(),frequency:param(),connect(){},start(t){this.started=t;},stop(t){this.stopped=t;},setPeriodicWave(w){this.wave=w;}});
 const ac={sampleRate:44100,createGain(){const n=node();gains.push(n);return n;},createWaveShaper(){const n=node();shapers.push(n);return n;},createOscillator(){const n=node();osc.push(n);return n;},createPeriodicWave(real,imag){return {real,imag};}};
 playBassDesigner(ac,{},1,41,duration,.85,t);return {osc,gains,shapers};
}
test('legacy defaults and clamps are safe',()=>{assert.equal(bassValue({},'bdSub'),35);assert.equal(bassValue({bdPhase:720},'bdPhase'),360);assert.equal(bassValue({bdDrive:NaN},'bdDrive'),55);assert.equal(bassWave({bdWave:'invalid'}),'triangle');});
test('sub is exactly one octave down; both oscillators share onset',()=>{const r=simulate({bdPitch:0});assert.equal(r.osc.length,2);assert.equal(r.osc[0].frequency.events[0][1]/r.osc[1].frequency.events[0][1],2);assert.equal(r.osc[0].started,r.osc[1].started);assert.equal(simulate({bdSub:0}).osc.length,1);});
test('pitch envelope decays to MIDI frequency',()=>{const r=simulate({bdPitch:12,bdPitchTime:50}),f=r.osc[0].frequency.events;assert.equal(f[0][1]/f[1][1],2);assert.equal(f[1][2],1.05);assert.equal(f[1][1],440*2**((41-69)/12));});
test('ADSR respects short notes and release',()=>{const r=simulate({bdAttack:80,bdDecay:500,bdRelease:25},.02),g=r.gains[0].gain.events;assert.ok(g.every((e,i)=>!i||e[2]>=g[i-1][2]));assert.ok(Math.abs(g.at(-1)[2]-1.045)<1e-8);assert.ok(r.osc.every(n=>n.stopped>g.at(-1)[2]));});
test('phase rotates real and imaginary harmonic components',()=>{const a=simulate({bdWave:'sine',bdPhase:0}).osc[0].wave,b=simulate({bdWave:'sine',bdPhase:90}).osc[0].wave;assert.ok(Math.abs(a.imag[1]-1)<1e-6);assert.ok(Math.abs(b.real[1]-1)<1e-6);assert.ok(Math.abs(b.imag[1])<1e-6);});
test('saturation is neutral at zero and finite symmetric otherwise',()=>{const a=bassSaturation(0),b=bassSaturation(80);assert.equal(a[1024],0);assert.equal(b[1024],0);assert.ok(b.every(Number.isFinite));assert.ok(b[1100]>a[1100]);assert.ok(Math.abs(b[900]+b[1148])<1e-6);});
test('new instrument is routed through shared synth scheduler and preview',()=>{assert.ok(source.includes("['bassdesigner','Bass Designer']"));assert.ok(source.includes("if(inst==='bassdesigner'){playBassDesigner(ac,dest,when,pitch,dur,vel,acidSettings);return;}"));assert.ok(source.includes('acidClipSettings(t,c,step)'));assert.ok(source.includes('selectedTrack()||{}'));});
