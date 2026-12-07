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
 // BS.1770-5 Annex 1: stereo K-weighting + 400 ms windows + absolute and relative gating.
 // Bilinear-transform coefficients at the render sample rate (De Man parametrization).
 function kCoefficients(rate){
  if(!(rate>=8000&&Number.isFinite(rate)))throw Error('Fréquence de mesure invalide');
  const k=Math.tan(Math.PI*1681.974450955532/rate),q=.7071752369554193,v=10**(3.99984385397/20),m=v**.499666774155,d=1+k/q+k*k;
  const shelf=[(v+m*k/q+k*k)/d,2*(k*k-v)/d,(v-m*k/q+k*k)/d,2*(k*k-1)/d,(1-k/q+k*k)/d];
  const k2=Math.tan(Math.PI*38.13547087613982/rate),q2=.5003270373253953,d2=1+k2/q2+k2*k2;
  return [shelf,[1,-2,1,2*(k2*k2-1)/d2,(1-k2/q2+k2*k2)/d2]];
 }
 function biquad([b0,b1,b2,a1,a2]){
  let s1=0,s2=0;
  return x=>{const y=b0*x+s1;s1=b1*x-a1*y+s2;s2=b2*x-a2*y;return y;};
 }
 function integratedLoudness(buffer){
  const rate=buffer.sampleRate,n=Math.round(rate*.4),hop=Math.round(rate*.1);
  if(!Number.isFinite(n)||buffer.length<n||n<1||hop<1)return null;
  const [left,right]=stereo(buffer),[shelf,hp]=kCoefficients(rate),lf=biquad(shelf),lh=biquad(hp),rf=biquad(shelf),rh=biquad(hp);
  const ring=new Float64Array(n),blocks=[];let sum=0;
  for(let i=0;i<buffer.length;i++){
   const l=lh(lf(finite(left[i]))),r=rh(rf(finite(right[i]))),e=l*l+r*r,j=i%n;
   sum+=e-ring[j];ring[j]=e;
   if(i+1>=n&&(i+1-n)%hop===0)blocks.push(Math.max(0,sum/n));
  }
  const threshold=10**((-70+.691)/10),absolute=blocks.filter(e=>e>threshold);
  if(!absolute.length)return -Infinity;
  const mean=v=>v.reduce((sum,e)=>sum+e,0)/v.length;
  const relative=mean(absolute)/10,accepted=absolute.filter(e=>e>relative);
  return accepted.length?-.691+10*Math.log10(mean(accepted)):-Infinity;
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
 const api=Object.freeze({analyze,normalizationGain,encode,db,kCoefficients,integratedLoudness});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyRenderTools=api;
})(typeof window!=='undefined'?window:globalThis);
