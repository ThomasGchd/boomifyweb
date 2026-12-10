/* Track-wide parametric EQ and compressor, shared by live, mix and stem renders. */
(function(root){
 'use strict';
 const bound=(v,f,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):f;
 const frequencies=[80,250,1000,3500,10000];
 function eqSettings(o={}){
  return {enabled:o?.enabled===true,bands:frequencies.map((f,i)=>{const b=o?.bands?.[i];return {frequency:bound(b?.frequency,f,20,20000),gain:bound(b?.gain,0,-18,18),q:bound(b?.q,1,.2,12)};})};
 }
 function compSettings(o={}){
  return {enabled:o?.enabled===true,threshold:bound(o?.threshold,-18,-60,0),ratio:bound(o?.ratio,4,1,20),attack:bound(o?.attack,10,1,100),release:bound(o?.release,120,10,1000),knee:bound(o?.knee,12,0,40),makeup:bound(o?.makeup,0,-12,18)};
 }
 function effectiveFrequency(f,rate){return Math.min(f,rate*.49);}
 function bandDb(b,f,rate=44100){
  if(!b.gain)return 0;
  const A=10**(b.gain/40),w=2*Math.PI*effectiveFrequency(b.frequency,rate)/rate,alpha=Math.sin(w)/(2*b.q),c=-2*Math.cos(w);
  const x=2*Math.PI*effectiveFrequency(f,rate)/rate,cos=Math.cos(x),sin=Math.sin(x),c2=Math.cos(2*x),s2=Math.sin(2*x);
  const mag=(a0,a1,a2)=>Math.hypot(a0+a1*cos+a2*c2,a1*sin+a2*s2);
  return 20*Math.log10(Math.max(1e-12,mag(1+alpha*A,c,1-alpha*A)/Math.max(1e-12,mag(1+alpha/A,c,1-alpha/A))));
 }
 function response(o,f,rate=44100){const e=eqSettings(o);return e.enabled?e.bands.reduce((sum,b)=>sum+bandDb(b,f,rate),0):0;}
 function create(ac,dest,t){
  const input=ac.createGain(),eq=frequencies.map(()=>{const n=ac.createBiquadFilter();n.type='peaking';return n;}),compressor=ac.createDynamicsCompressor(),makeup=ac.createGain();
  input.connect(eq[0]);for(let i=1;i<eq.length;i++)eq[i-1].connect(eq[i]);compressor.connect(makeup);makeup.connect(dest);
  const node={input,eq,compressor,makeup,dest,rate:ac.sampleRate||44100,enabled:null};sync(node,t);return node;
 }
 function sync(n,t){
  const e=eqSettings(t.parametricEQ),c=compSettings(t.trackCompressor);
  e.bands.forEach((b,i)=>{const node=n.eq[i];node.frequency.value=effectiveFrequency(b.frequency,n.rate);node.Q.value=b.q;node.gain.value=e.enabled?b.gain:0;});
  n.compressor.threshold.value=c.threshold;n.compressor.ratio.value=c.ratio;n.compressor.attack.value=c.attack/1000;n.compressor.release.value=c.release/1000;n.compressor.knee.value=c.knee;n.makeup.gain.value=10**(c.makeup/20);
  if(n.enabled!==c.enabled){const last=n.eq.at(-1);if(n.enabled!==null)last.disconnect();last.connect(c.enabled?n.compressor:n.dest);n.enabled=c.enabled;}
 }
 function meter(analyser,buffer){if(!analyser)return null;const a=buffer||new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(a);let peak=0,sum=0;for(const x of a){peak=Math.max(peak,Math.abs(x));sum+=x*x;}return {peak,rms:Math.sqrt(sum/a.length),buffer:a};}
 const api=Object.freeze({eqSettings,compSettings,bandDb,response,create,sync,meter});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyChannelStrip=api;
})(typeof window!=='undefined'?window:globalThis);
