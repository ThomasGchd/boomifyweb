const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const synth = source.slice(source.indexOf('function acidParam('),source.indexOf('function playDrum('));
function probe(inst,accent,peak=2800){let ramps=[],gain;const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(v){ramps.push(v);}});const node=()=>({frequency:param(),Q:param(),detune:param(),gain:param(),connect(){},start(){},stop(){}});const ac={createBiquadFilter:node,createOscillator:node,createGain:node};const play=new Function('makeEnv','window',synth+';return playSynth;')((...args)=>{gain=args.at(-1);return node();},{BoomifyLeads:require('../lead-engine.js')});play(ac,node(),0,48,.2,inst,.8,{acidPeak:peak},accent);return {ramps,gain};}
test('Acid accent increases envelope peak and gain',()=>{const normal=probe('acid',false),accent=probe('acid',true);assert.equal(normal.ramps[0],2800);assert.ok(Math.abs(accent.ramps[0]-3780)<1e-8);assert.ok(accent.gain>normal.gain);});
test('Acid accent respects maximum filter frequency',()=>assert.equal(probe('acid',true,8000).ramps[0],8000));
test('Other instruments ignore accent',()=>assert.deepEqual(probe('lead',true),probe('lead',false)));
