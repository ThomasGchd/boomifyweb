const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');
const helper = source.match(/^function acidParam[^\n]+/m)[0];
const param = vm.runInNewContext(helper + ';acidParam');
test('legacy Acid settings retain original sound', () => {
  assert.equal(param(undefined,12,0,20),12);
  assert.equal(param(undefined,2800,550,8000),2800);
});
test('Acid settings clamp and reject invalid imported values', () => {
  assert.equal(param(0,12,0,20),0);
  assert.equal(param(99,12,0,20),20);
  assert.equal(param(-1,12,0,20),0);
  assert.equal(param(NaN,12,0,20),12);
  assert.equal(param('8',12,0,20),12);
  assert.equal(param(500,2800,550,8000),550);
  assert.equal(param(9000,2800,550,8000),8000);
});
test('sequencer and preview both forward track settings', () => {
  assert.match(source,/playSynth\(pitch\?\.context\|\|ac,dest,time,n\.pitch,dur,t\.inst,n\.velocity\|\|\.8,acidClipSettings\(t,c,step\),/);
  assert.match(source,/async function preview\(pitch,velocity=\.85\)/);
  assert.match(source,/velocity,selectedTrack\(\)\|\|\{\}\)/);
  assert.match(source,/filter\.Q\.value=acid\?acidParam\(acidSettings\.acidResonance,12,0,20\)/);
  assert.match(source,/exponentialRampToValueAtTime\(Math\.min\(8000,acidParam\(acidSettings\.acidPeak,2800,550,8000\)/);
});
