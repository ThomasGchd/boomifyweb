const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const code=source.slice(source.indexOf('function makeEnv('),source.indexOf('function playDrum('));
const {acidSlideFrom,playSynth}=new Function('window',code+'return {acidSlideFrom,playSynth}')({BoomifyLeads:require('../lead-engine.js')});
const a={step:0,length:2,pitch:36},b={step:2,length:2,pitch:48,slide:true};
test('slide only from a single contiguous predecessor',()=>{
 assert.equal(acidSlideFrom([a,b],b),36);
 assert.equal(acidSlideFrom([a,b],{...b,slide:false}),null);
 assert.equal(acidSlideFrom([a,b],{...b,step:3}),null);
 assert.equal(acidSlideFrom([a,{...a,pitch:40},b],b),null);
});
function oscillatorEvents(inst,from){
 const events=[];
 const param=()=>({setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
 const node=()=>({connect(){},gain:param(),frequency:param(),Q:{},detune:{},start(){},stop(){}});
 const ac={createGain:node,createBiquadFilter:node,createOscillator(){const n=node();n.frequency={setValueAtTime:(...v)=>events.push(['set',...v]),exponentialRampToValueAtTime:(...v)=>events.push(['ramp',...v])};return n;}};
 playSynth(ac,{},1,48,.25,inst,.8,{},false,from);return events;
}
test('acid oscillator ramps from previous pitch to target',()=>{const e=oscillatorEvents('acid',36);assert.equal(e.length,2);assert.equal(e[0][1],440*2**((36-69)/12));assert.equal(e[1][1],440*2**((48-69)/12));assert.equal(e[1][2],1.08);});
test('legacy acid notes and other instruments do not glide',()=>{assert.equal(oscillatorEvents('acid',null).length,1);assert.ok(oscillatorEvents('lead',36).every(e=>e[0]==='set'));});
test('shared scheduler routes slide to live and offline audio',()=>{assert.ok(source.includes("t.inst==='acid'?acidSlideFrom(c.notes,n):null"));assert.ok(source.includes('s<exportBars*16;s++)scheduleStep'));});
