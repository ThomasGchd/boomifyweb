/* Kick-only parallel rumble. Native and imported kicks share the same signal path. */
(function(root){
 'use strict';
 const bound=(v,f,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):f;
 function settings(o={}){return {enabled:o?.enabled===true,mix:bound(o?.mix,30,0,100),decay:bound(o?.decay,450,100,1500),delay:bound(o?.delay,55,0,250),low:bound(o?.low,35,20,90),high:bound(o?.high,150,95,350),drive:bound(o?.drive,35,0,100)};}
 function impulse(rate,ms){
  const n=Math.max(1,Math.ceil(rate*ms/1000)),data=new Float32Array(n);
  let seed=123456789,lp=0;const k=1-Math.exp(-2*Math.PI*180/rate);let energy=0;
  for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;lp+=k*(seed/2147483648-1-lp);const x=lp*(1-i/n)**3;data[i]=x;energy+=x*x;}
  const scale=.8/Math.sqrt(Math.max(energy,1e-12));for(let i=0;i<n;i++)data[i]*=scale;
  return data;
 }
 function create(ac,dest,o){
  const s=settings(o),input=ac.createGain(),high=ac.createBiquadFilter(),low=ac.createBiquadFilter(),delay=ac.createDelay(.3),verb=ac.createConvolver(),shape=ac.createWaveShaper(),out=ac.createGain();
  high.type='highpass';high.frequency.value=s.low;high.Q.value=.707;
  low.type='lowpass';low.frequency.value=s.high;low.Q.value=.707;delay.delayTime.value=s.delay/1000;
  const pcm=impulse(ac.sampleRate,s.decay),buffer=ac.createBuffer(1,pcm.length,ac.sampleRate);buffer.getChannelData(0).set(pcm);verb.normalize=false;verb.buffer=buffer;
  const curve=new Float32Array(4097),k=1+s.drive*.08;for(let i=0;i<curve.length;i++){const x=i/2048-1;curve[i]=s.drive?Math.tanh(x*k)/Math.tanh(k):x;}shape.curve=curve;shape.oversample='2x';out.gain.value=s.mix/100*.65;
  input.connect(high);high.connect(delay);delay.connect(verb);verb.connect(shape);shape.connect(low);low.connect(out);out.connect(dest);
  return {input,out,verb,delay,high,low};
 }
 function route(ac,dest,network,o){
  const s=settings(o);if(!s.enabled||!s.mix)return dest;
  if(!network.rumbleBuses)network.rumbleBuses=new WeakMap();
  let bus=network.rumbleBuses.get(dest);
  if(!bus){const tee=ac.createGain();tee.gain.value=1;tee.connect(dest);const wet=create(ac,dest,s);tee.connect(wet.input);bus={tee,wet};network.rumbleBuses.set(dest,bus);}
  return bus.tee;
 }
 function tailSeconds(o){const s=settings(o);return s.enabled&&s.mix>0?(s.decay+s.delay)/1000+.1:0;}
 const api=Object.freeze({settings,impulse,create,route,tailSeconds});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyRumble=api;
})(typeof window!=='undefined'?window:globalThis);
