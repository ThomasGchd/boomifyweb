/* Local, non-destructive sample processing. No AudioContext or server needed for DSP. */
(function(root){
 'use strict';
 const MAX_SECONDS=60,clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),finite=(v,d)=>Number.isFinite(v)?v:d;
 function settings(source,raw={}){
  if(!source||!Number.isInteger(source.length)||source.length<1||!Number.isFinite(source.sampleRate)||source.sampleRate<8000||source.sampleRate>192000||source.numberOfChannels<1)throw Error('Source audio invalide');
  const duration=source.length/source.sampleRate,start=clamp(finite(raw.start,0),0,duration),end=clamp(finite(raw.end,duration),0,duration);
  if(end-start<1/source.sampleRate)throw Error('Sélection audio vide');
  const pitch=clamp(finite(raw.pitch,0),-24,24),gain=clamp(finite(raw.gain,0),-36,24),drive=clamp(finite(raw.drive,0),0,100);
  const rate=Math.min(source.sampleRate,48000),ratio=2**(pitch/12),length=Math.max(1,Math.round((end-start)*rate/ratio));
  if(length>MAX_SECONDS*rate)throw Error('Résultat supérieur à 60 secondes : réduis la sélection');
  return {start,end,pitch,gain,drive,rate,ratio,length,reverse:raw.reverse===true,normalize:raw.normalize===true,fadeIn:clamp(finite(raw.fadeIn,0),0,5000),fadeOut:clamp(finite(raw.fadeOut,0),0,5000)};
 }
 function process(source,raw={}){
  const s=settings(source,raw),count=Math.min(2,source.numberOfChannels),channels=[],from=Math.min(source.length-1,Math.round(s.start*source.sampleRate)),to=Math.max(from+1,Math.min(source.length,Math.round(s.end*source.sampleRate)));
  const stride=source.sampleRate/s.rate*s.ratio,fadeIn=s.fadeIn/1000*s.rate,fadeOut=s.fadeOut/1000*s.rate,drive=1+s.drive/100*12;
  let peak=0,clipped=0;
  for(let ch=0;ch<count;ch++){
   const input=source.getChannelData(ch),out=new Float32Array(s.length);
   for(let i=0;i<out.length;i++){
    const offset=Math.min(to-from-1,i*stride),pos=s.reverse?to-1-offset:from+offset,a=Math.floor(pos),b=Math.min(to-1,a+1),f=pos-a;
    let v=finite(input[a],0)*(1-f)+finite(input[b],0)*f;
    if(s.drive>0)v=Math.tanh(v*drive)/Math.tanh(drive);
    const envelope=Math.min(1,fadeIn>0?i/fadeIn:1,fadeOut>0?(out.length-1-i)/fadeOut:1);
    v*=envelope;out[i]=v;peak=Math.max(peak,Math.abs(v));
   }
   channels.push(out);
  }
  const normalization=s.normalize&&peak>1e-8?Math.min(10**(24/20),10**(-1/20)/peak):1,level=normalization*10**(s.gain/20);
  let resultPeak=0;
  for(const out of channels)for(let i=0;i<out.length;i++){const v=out[i]*level;resultPeak=Math.max(resultPeak,Math.abs(v));if(Math.abs(v)>1)clipped++;out[i]=clamp(v,-1,1);}
  return {channels,length:s.length,sampleRate:s.rate,numberOfChannels:count,duration:s.length/s.rate,peak:resultPeak,clipped,settings:s,getChannelData:i=>channels[i]};
 }
 function waveform(source,buckets=320){
  const width=Math.max(16,Math.min(1024,Math.round(buckets))),channels=Array.from({length:Math.min(2,source.numberOfChannels)},(_,i)=>source.getChannelData(i)),out=[];
  for(let x=0;x<width;x++){
   const a=Math.floor(x*source.length/width),b=Math.max(a+1,Math.floor((x+1)*source.length/width)),stride=Math.max(1,Math.floor((b-a)/96));let min=0,max=0;
   for(const c of channels)for(let i=a;i<Math.min(c.length,b);i+=stride){const v=finite(c[i],0);min=Math.min(min,v);max=Math.max(max,v);}
   out.push({min:clamp(min,-1,1),max:clamp(max,-1,1)});
  }
  return out;
 }
 function wavBytes(result){return 44+result.length*4;}
 const api={MAX_SECONDS,settings,process,waveform,wavBytes};if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifySampleLab=api;
})(typeof window==='undefined'?globalThis:window);
