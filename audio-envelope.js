/* Non-destructive gain and fades, anchored to audible clip boundaries. */
(function(root){
 'use strict';
 const bound=(v,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):0;
 function settings(o={}){return {gain:bound(o?.gain,-24,12),fadeIn:bound(o?.fadeIn,0,5000),fadeOut:bound(o?.fadeOut,0,5000)};}
 function active(o){const s=settings(o);return s.gain!==0||s.fadeIn!==0||s.fadeOut!==0;}
 function envelope(o,total){
  if(!(total>0&&Number.isFinite(total)))return null;
  const s=settings(o),gain=10**(s.gain/20);
  let a=s.fadeIn/1000,b=s.fadeOut/1000;if(a+b>total){const k=total/(a+b);a*=k;b*=k;}
  return {total,gain,a,b};
 }
 function value(e,t){
  const pos=Math.max(0,Math.min(e.total,t));
  return e.gain*Math.min(1,e.a?pos/e.a:1,e.b?(e.total-pos)/e.b:1);
 }
 function points(o,total,elapsed,duration){
  const e=envelope(o,total);if(!e||!Number.isFinite(elapsed)||!Number.isFinite(duration)||duration<=0)return [];
  const start=Math.max(0,Math.min(total,elapsed)),end=Math.min(total,start+duration);
  const ts=[start,...[e.a,total-e.b].filter(t=>t>start&&t<end),end].sort((a,b)=>a-b);
  return [...new Set(ts)].map(t=>({time:t-start,gain:value(e,t)}));
 }
 function route(ac,dest,o,total,elapsed,duration,when){
  if(!active(o))return dest;
  const p=points(o,total,elapsed,duration);if(!p.length)return dest;
  const node=ac.createGain();node.gain.value=p[0].gain;
  for(let i=0;i<p.length;i++){const v=p[i];node.gain[i?'linearRampToValueAtTime':'setValueAtTime'](v.gain,when+v.time);}
  node.connect(dest);return node;
 }
 function timing(c,dt,bufferDuration,songStep){
  const onset=c.start*16+(c.audioOffsetSteps||0),trim=Math.max(0,c.audioTrimStartSteps||0)*dt;
  const total=Math.min(bufferDuration-trim,c.audioTrimSteps==null?Infinity:c.audioTrimSteps*dt,(c.start*16+c.bars*16-onset)*dt);
  return {total,elapsed:Math.max(0,(songStep-onset)*dt)};
 }
 const api=Object.freeze({settings,active,envelope,value,points,route,timing});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyAudioEnvelope=api;
})(typeof window!=='undefined'?window:globalThis);
