const {test}=require('node:test'),assert=require('node:assert/strict'),m=require('../midi-edit.js');
const ref=(notes,bars=1,type='synth')=>({track:{type},clip:{notes,bars}});
const note={pitch:48,step:4,length:4,velocity:.8,accent:true,slide:true};
test('transpose preserves rhythm, velocity and articulation, no source mutation',()=>{const r=ref([note]),p=m.plan([r],'transpose',12);assert.deepEqual(p[0].notes,[{...note,pitch:60}]);assert.equal(note.pitch,48);});
test('atomic out-of-range transpose across multiple clips',()=>{const a=ref([note]),b=ref([{...note,pitch:80}]);assert.throws(()=>m.plan([a,b],'transpose',12));assert.equal(a.clip.notes[0].pitch,48);});
test('nudge moves notes without wrapping or truncating',()=>{assert.equal(m.plan([ref([note])],'nudge',-3)[0].notes[0].step,1);assert.throws(()=>m.plan([ref([note])],'nudge',-5));assert.throws(()=>m.plan([ref([note])],'nudge',9));});
test('velocity and gate apply to all selected MIDI clips and ignore audio',()=>{const a=ref([note]),b=ref([note],2),c=ref([note],1,'audio');assert.equal(m.plan([a,b,c],'velocity',45).length,2);assert.equal(m.plan([a],'velocity',45)[0].notes[0].velocity,.45);assert.equal(m.plan([a],'gate',50)[0].notes[0].length,2);});
test('gate respects clip boundary and minimum note length',()=>{assert.equal(m.plan([ref([{...note,step:14,length:2}])],'gate',200)[0].notes[0].length,2);assert.equal(m.plan([ref([{...note,length:1}])],'gate',10)[0].notes[0].length,1);});
test('invalid input rejected without edits',()=>{assert.throws(()=>m.plan([],'nope',1));assert.throws(()=>m.plan([],'transpose',NaN));assert.throws(()=>m.plan([],'nudge',1.2));assert.throws(()=>m.plan([],'velocity',0));});
