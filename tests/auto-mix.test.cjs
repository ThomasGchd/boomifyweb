const {test}=require('node:test'),assert=require('node:assert/strict'),mix=require('../auto-mix.js'),fs=require('node:fs');
const rate=44100;
function signal(hz,amp=.5,seconds=.5,silence=0){
 const data=Float32Array.from({length:Math.round((seconds+silence)*rate)},(_,i)=>i<seconds*rate?amp*Math.sin(i*hz*2*Math.PI/rate):0);
 return {sampleRate:rate,length:data.length,numberOfChannels:1,getChannelData:()=>data};
}
test('active RMS measures actual audio and ignores long silence',()=>{
 const a=mix.measure(signal(60,.5,.5,2)),b=mix.measure(signal(60,.5));
 assert.ok(Math.abs(a.peak-.5)<.001);assert.ok(Math.abs(a.rms-b.rms)<.005);
 assert.ok(a.lowRatio>.7);assert.ok(mix.measure(signal(2500)).lowRatio<.02);
});
test('silent or invalid signals and zero faders are not changed',()=>{
 const silent=mix.measure(signal(440,0));assert.equal(mix.correction({vol:.5},silent,'lead'),null);
 assert.equal(mix.correction({vol:0},mix.measure(signal(440)),'lead'),null);
 const bad=signal(440);bad.getChannelData()[0]=NaN;assert.equal(mix.correction({vol:.5},mix.measure(bad),'lead'),null);
});
test('real levels, relative role and multiple comparable tracks determine bounded faders',()=>{
 const s=mix.measure(signal(100)),quiet=mix.measure(signal(100,.01));
 const kick=mix.correction({vol:.5},s,'kick').vol,acid=mix.correction({vol:.5},s,'acid').vol;
 assert.ok(kick>acid);assert.ok(mix.correction({vol:.5},s,'acid',4).vol<acid);
 assert.ok(mix.correction({vol:.1},quiet,'lead').vol<=.2);assert.ok(mix.correction({vol:1},quiet,'lead').vol<=1);
 assert.ok(mix.correction({vol:.5},s,'kick').vol*s.peak<=mix.linear(-8)+1e-8);
});
test('headroom calculation uses summed stereo peaks and never boosts',()=>{
 const b=signal(100,.5),sum=[new Float32Array(b.length),new Float32Array(b.length)];
 mix.addMix(sum,b,1);mix.addMix(sum,b,1);const peak=mix.peak(sum);
 assert.ok(Math.abs(peak-1)<.001);assert.ok(Math.abs(peak*mix.headroomFactor(peak)-mix.linear(-6))<1e-8);
 assert.equal(mix.headroomFactor(.1),1);
});
test('EQ cleans only excess low end of eligible roles and does not erase existing EQ',()=>{
 const s=mix.measure(signal(60));
 assert.ok(mix.optionalEQ({},s,'lead').bands[0].gain<0);assert.equal(mix.optionalEQ({},s,'acid'),null);
 assert.equal(mix.optionalEQ({parametricEQ:{enabled:false}},s,'vocal'),null);
 assert.equal(mix.optionalEQ({},mix.measure(signal(2500)),'lead'),null);
});
test('role detection and dense excerpt exclude silence and muted tracks',()=>{
 const clip={start:32,bars:8,notes:[{pitch:60}]},t={type:'synth',inst:'acidNeedle',vol:.5,clips:[clip]};
 const p={bars:48,tracks:[t,{...t,mute:true,clips:[{...clip,start:0}]}]};
 assert.equal(mix.guessRole(t),'acid');assert.equal(mix.guessRole({type:'audio',name:'VOIX'}),'vocal');
 assert.equal(mix.guessRole({type:'drum',clips:[{hits:{hat:[1]}}]}),'drums');
 assert.deepEqual(mix.bestRange(p,8),{start:32,bars:8});
 assert.equal(mix.eligible(p.tracks[1]),false);
});
test('mix wiring uses stem graph, checks stale state and applies once',()=>{
 const s=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 assert.ok(html.includes('src="./auto-mix.js"'));assert.ok(s.includes('createNetwork(ac,{stemTrackId:t.id})'));assert.ok(s.includes('node.gain.gain.value=1'));
 const a=s.slice(s.indexOf('function applyAutoMix()'),s.indexOf("$('#autoMixClose')"));
 assert.ok(a.includes('mixValid(session)'));assert.ok(a.includes('Object.assign(t,patch)'));assert.equal((a.match(/markChange\(\)/g)||[]).length,1);
});
