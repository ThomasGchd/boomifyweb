/* Pure stereo render analysis and PCM encoding; no Web Audio context required. */
(function(root){
 'use strict';
 const db=x=>x>0?20*Math.log10(x):-Infinity;
 const finite=x=>Number.isFinite(x)?x:0;
 function stereo(buffer){const left=buffer.getChannelData(0);return [left,buffer.numberOfChannels>1?buffer.getChannelData(1):left];}
 function analyze(buffer){
  const [l,r]=stereo(buffer);let peak=0,sum=0,over=0,invalid=0;
  for(let i=0;i<buffer.length;i++)for(const raw of [l[i],r[i]]){if(!Number.isFinite(raw))invalid++;const x=finite(raw),abs=Math.abs(x);peak=Math.max(peak,abs);sum+=x*x;if(abs>=1)over++;}
  const rms=Math.sqrt(sum/(Math.max(1,buffer.length)*2));
  return {peak,rms,peakDb:db(peak),rmsDb:db(rms),over,invalid};
 }
 function normalizationGain(peak,target=-1,maxBoost=18){
  if(!(peak>0)||!Number.isFinite(peak))return 1;
  target=Number.isFinite(target)?Math.max(-12,Math.min(-.1,target)):-1;
  maxBoost=Number.isFinite(maxBoost)?Math.max(0,Math.min(24,maxBoost)):18;
  return Math.min(10**(maxBoost/20),10**(target/20)/peak);
 }
 function encode(buffer,{bits=16,gain=1}={}){
  if(![16,24].includes(bits))throw Error('Résolution PCM invalide');
  if(!Number.isFinite(gain)||gain<0)throw Error('Gain invalide');
  const bytesPer=bits/8,frameBytes=2*bytesPer,n=buffer.length,bytes=44+n*frameBytes;
  const arr=new ArrayBuffer(bytes),v=new DataView(arr),[left,right]=stereo(buffer);
  let o=0;const str=s=>{for(const c of s)v.setUint8(o++,c.charCodeAt(0));},u16=x=>{v.setUint16(o,x,true);o+=2;},u32=x=>{v.setUint32(o,x,true);o+=4;};
  str('RIFF');u32(bytes-8);str('WAVE');str('fmt ');u32(16);u16(1);u16(2);u32(buffer.sampleRate);u32(buffer.sampleRate*frameBytes);u16(frameBytes);u16(bits);str('data');u32(n*frameBytes);
  for(let i=0;i<n;i++)for(const raw of [left[i],right[i]]){
   const x=Math.max(-1,Math.min(1,finite(raw)*gain)),q=Math.trunc(x*(x<0?2**(bits-1):2**(bits-1)-1));
   if(bits===16){v.setInt16(o,q,true);o+=2;}else{v.setUint8(o++,q&255);v.setUint8(o++,(q>>8)&255);v.setUint8(o++,(q>>16)&255);}
  }
  return arr;
 }
 const api=Object.freeze({analyze,normalizationGain,encode,db});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyRenderTools=api;
})(typeof window!=='undefined'?window:globalThis);
