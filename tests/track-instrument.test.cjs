const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const libStart=src.indexOf('const INSTRUMENT_CHOICES='),libEnd=src.indexOf('const DRUMS=',libStart);
assert.ok(libStart>=0&&libEnd>libStart);
const libCtx={};
vm.runInNewContext(src.slice(libStart,libEnd)+';globalThis.INSTRUMENTS=INSTRUMENT_CHOICES;globalThis.optionHTML=instrumentOptions;',libCtx);
const choices=libCtx.INSTRUMENTS,optionHTML=libCtx.optionHTML;

function makeHandler(track){
 const handlers={calls:[],track,markChange(){this.calls.push('history')},renderAll(){this.calls.push('render')},toast(msg){this.calls.push('toast:'+msg)}};
 const start=src.indexOf('function changeInstrument('),end=src.indexOf("$('#timeline').addEventListener('change'",start);
 assert.ok(start>=0&&end>start);
 const context={INSTRUMENT_CHOICES:choices,trackById:id=>track?.id===id?track:null,markChange:()=>handlers.markChange(),renderAll:()=>handlers.renderAll(),toast:msg=>handlers.toast(msg)};
 vm.runInNewContext(src.slice(start,end)+';globalThis.change=changeInstrument;',context);
 return {change:context.change,handlers};
}
test('Instrument list includes Acid, Bass, Lead, Pluck and Pad without duplicates',()=>{
 const ids=Array.from(choices,c=>c[0]);assert.equal(new Set(ids).size,ids.length);
 for(const id of ['acid','bass','bassdesigner','lead','pluck','pad','reese','jumpBass','hardcoreBass','frenchBass','uptempoBass','mentalBass','schranzBass','reverseBass','industrialBass','fxRise','fxDown','fxImpact','fxReverse','fxLaser','fxSiren','fxMetal','fxSpin'])assert.ok(ids.includes(id),id);
});
test('Instrument dropdown marks exact selected preset and preserves other choices',()=>{
 const html=optionHTML('acid');
 assert.match(html,/<option value="acid" selected>Acid 303<\/option>/);
 assert.doesNotMatch(html,/<option value="bass" selected>/);
 assert.equal((html.match(/<option /g)||[]).length,choices.length);
});
test('Per-track selector is rendered only on synth tracks and has unique data-inst',()=>{
 assert.ok(src.includes("t.type==='synth'?`<select class=\"track-instrument\" data-inst=\"${t.id}\""));
 assert.ok(src.includes("if(e.target.matches('[data-inst]')){changeInstrument(e.target.dataset.inst,e.target.value);}"));
 assert.ok(src.includes('<select id="instSelect">${instrumentOptions(t.inst)}</select>'));
});
test('Choosing another synth updates only that track and triggers history/render',()=>{
 const t={id:'synth1',type:'synth',name:'ACID',inst:'lead',clips:[{notes:[{pitch:48,step:0,length:4}]}]};
 const {change,handlers}=makeHandler(t);
 change('synth1','acid');
 assert.equal(t.inst,'acid');
 assert.equal(t.clips[0].notes[0].pitch,48);
 assert.deepEqual(handlers.calls.slice(0,2),['history','render']);
 assert.match(handlers.calls[2],/Acid 303/);
});
test('Unknown/unchanged presets and non-synth tracks never mutate the project',()=>{
 const t={id:'synth1',type:'synth',name:'SYNTH',inst:'lead'};
 const {change,handlers}=makeHandler(t);
 change('synth1','bogus');change('synth1','lead');change('other','acid');
 assert.equal(t.inst,'lead');assert.equal(handlers.calls.length,0);
 const d={id:'drum',type:'drum',name:'DRUM',inst:'lead'};
 const {change:drumChange,handlers:drumHandlers}=makeHandler(d);
 drumChange('drum','acid');assert.equal(d.inst,'lead');assert.equal(drumHandlers.calls.length,0);
});
