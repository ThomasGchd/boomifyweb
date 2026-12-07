const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../kick-engine.js'),'utf8'),ctx);
const {STYLES,normalize,play}=ctx.window.BoomifyKicks;
function makeAudioMock(){
 const created=[];
 const param=()=>({events:[],setValueAtTime(v,t){this.events.push(['set',v,t]);},linearRampToValueAtTime(v,t){this.events.push(['linear',v,t]);},exponentialRampToValueAtTime(v,t){this.events.push(['exp',v,t]);},value:0});
 const node=kind=>{const obj={kind,connected:[],startTimes:[],stopTimes:[],connect(other){this.connected.push(other);},start(t){this.startTimes.push(t);},stop(t){this.stopTimes.push(t);}};created.push(obj);return obj;};
 const ac={sampleRate:44100,createWaveShaper:()=>node('shape'),createOscillator:()=>Object.assign(node('osc'),{frequency:param()}),createGain:()=>Object.assign(node('gain'),{gain:param()}),createBufferSource:()=>node('source'),createBiquadFilter:()=>Object.assign(node('filter'),{frequency:param(),Q:param(),gain:param()})};
 return {ac,created};
}
test('Classic retains exact original pitch, envelope and single sine voice',()=>{
 const {ac,created}=makeAudioMock();let noiseCalls=0;
 play(ac,{}, {},.1,.9,'classic',()=>{noiseCalls++;});
 const oscillators=created.filter(n=>n.kind==='osc'&&n.type==='sine');
 assert.equal(oscillators.length,1);assert.equal(noiseCalls,0);
 assert.deepEqual(oscillators[0].frequency.events,[['set',165,.1],['exp',45,.26]]);
 const gain=created.find(n=>n.kind==='gain');
 assert.ok(Math.abs(gain.gain.events[0][1]-.648)<.000001);
 assert.equal(oscillators[0].stopTimes[0],.48);
});
test('Punch layers body, transient and high-passed click; all voices end',()=>{
 const {ac,created}=makeAudioMock();let noiseCalls=0;
 play(ac,{}, {},0,.9,'punch',()=>{noiseCalls++;return {fake:true};});
 assert.equal(noiseCalls,1);
 assert.equal(created.filter(n=>n.kind==='osc').length,2);
 assert.equal(created.filter(n=>n.kind==='source').length,1);
 assert.equal(created.filter(n=>n.kind==='filter').length,1);
 assert.equal(created.filter(n=>n.kind==='gain').length,3);
 for(const source of created.filter(n=>n.startTimes.length))assert.equal(source.stopTimes.length,1);
});
test('Missing and unknown preset names always map to legacy Classic',()=>{
 assert.equal(normalize(undefined),'classic');assert.equal(normalize('unknown'),'classic');assert.equal(normalize('punch'),'punch');
 assert.equal(new Set(STYLES).size,STYLES.length);for(const style of ['classic','punch','hardstyle','jump','hardcore','frenchcore','uptempo','tribe','schranz','industrial','reverse']){assert.ok(STYLES.includes(style));assert.equal(normalize(style),style);}
 const {ac,created}=makeAudioMock();
 play(ac,{}, {},0,1,undefined,()=>{throw Error('Legacy must not fetch noise');});
 assert.equal(created.filter(n=>n.startTimes.length).length,1);
});
test('Silent, negative and invalid velocity create no sound nodes',()=>{
 for(const velocity of [0,-1,NaN]){
  const {ac,created}=makeAudioMock();play(ac,{}, {},0,velocity,'punch',()=>null);assert.equal(created.length,0);
 }
});
test('Both live and offline paths use the same kick engine module',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 assert.ok(html.indexOf('./kick-engine.js')>=0&&html.indexOf('./kick-engine.js')<html.indexOf('./app.js'));
 assert.ok(app.includes('window.BoomifyKicks.play(ac,dest,network,when,vel,kickStyle,makeNoise,ratio,designer)'));
 assert.ok(app.includes("if(vel)playDrumPad(ac,dest,network,time,d,vel,t,d==='kick'?kickStepPitch(c,step):0)"));
 assert.ok(app.includes("kickStyle:type==='drum'?'classic':undefined"));
 assert.ok(app.includes("track.kickStyle='punch'"));
 assert.ok(app.includes('id="kickStyleSelect"'));
});

test('kick pitch ratio scales the full pitch envelope',()=>{const {ac,created}=makeAudioMock();play(ac,{}, {},0,1,'classic',()=>null,2);assert.deepEqual(created.find(n=>n.kind==='osc').frequency.events,[['set',330,0],['exp',90,.16]]);});

test('all harder kick presets schedule finite envelopes and stop every source',()=>{for(const style of STYLES){const {ac,created}=makeAudioMock();play(ac,{}, {},1,.8,style,()=>({}),1.5,{hz:60,decay:400,punch:80,drive:85,sweep:20});const sources=created.filter(n=>n.startTimes.length);assert.ok(sources.length>0,style);for(const n of created){for(const param of [n.frequency,n.gain,n.Q])if(param)for(const e of param.events)assert.ok(Number.isFinite(e[1])&&Number.isFinite(e[2]),style);if(n.startTimes.length)assert.ok(n.stopTimes[0]>n.startTimes[0],style);}}});

test('native harder profiles expose independent defaults and clamp custom settings',()=>{const {settings}=ctx.window.BoomifyKicks;assert.equal(settings('classic'),null);assert.equal(settings('punch'),null);assert.equal(settings('hardcore').hz,48);assert.equal(settings('tribe').hz,53);assert.equal(settings('hardcore',{hz:999}).hz,180);assert.equal(settings('hardcore',{hz:NaN}).hz,48);assert.equal(settings('hardcore').hz,48);});
test('custom hardcore kick uses user pitch and decay with zero punch and linear zero drive',()=>{const {ac,created}=makeAudioMock();play(ac,{}, {},1,.8,'hardcore',()=>null,1,{hz:80,decay:200,punch:0,drive:0,sweep:0});const osc=created.filter(n=>n.kind==='osc');assert.equal(osc.length,1);assert.equal(osc[0].frequency.events[0][1],80);assert.ok(Math.abs(osc[0].stopTimes[0]-1.22)<1e-8);const c=created.find(n=>n.kind==='shape').curve;assert.equal(c[0],-1);assert.equal(c[2048],0);assert.equal(c[3072],.5);});
test('old harder kick settings do not bleed between models',()=>{const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');const fn=app.slice(app.indexOf('function kickDesignerFor('),app.indexOf('function renderKickDesigner('));const get=new Function(fn+'return kickDesignerFor')();const t={kickStyle:'hardcore',kickDesigner:{hz:99},kickProfileDesigners:{tribe:{hz:61}}};assert.equal(get(t),undefined);t.kickStyle='tribe';assert.equal(get(t).hz,61);t.kickStyle='hardstyle';assert.equal(get(t).hz,99);});
test('reverse kick envelope remains chronological even at minimum decay',()=>{const {ac,created}=makeAudioMock();play(ac,{}, {},1,.8,'reverse',()=>null,1,{decay:80,punch:0});const events=created.find(n=>n.kind==='gain').gain.events;assert.ok(events.every((e,i)=>!i||e[2]>=events[i-1][2]));});
