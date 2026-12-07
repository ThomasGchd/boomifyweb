/* Non-destructive processing of a generated vocal draft; no new model call. */
(function(root){
 'use strict';
 const bound=(v,f,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):f;
 function settings(o={}){return {pitch:bound(o.pitch,0,-12,12),gain:bound(o.gain,0,-12,12),drive:bound(o.drive,0,0,100),highpass:bound(o.highpass,0,0,1000),lowpass:bound(o.lowpass,0,0,16000),trim:o.trim===true};}
 function trimSilence(input,rate){
  let peak=0;for(const x of input)peak=Math.max(peak,Math.abs(x));
  if(!peak)return input.slice();
  const threshold=Math.max(.001,peak*.02),pad=Math.round(rate*.015);
  let start=0,end=input.length-1;
  while(start<end&&Math.abs(input[start])<threshold)start++;
  while(end>start&&Math.abs(input[end])<threshold)end--;
  if(start>=end)return input.slice();
  return input.slice(Math.max(0,start-pad),Math.min(input.length,end+pad+1));
 }
 function resamplePitch(input,semitones){
  if(!semitones)return input.slice();
  const ratio=2**(semitones/12),size=Math.max(1,Math.round(input.length/ratio)),out=new Float32Array(size);
  for(let i=0;i<size;i++){const pos=Math.min(input.length-1,i*ratio),j=Math.floor(pos),f=pos-j;out[i]=input[j]*(1-f)+input[Math.min(input.length-1,j+1)]*f;}
  return out;
 }
 function process(input,rate,options,stretch){
  if(!input.length||!(rate>0))throw Error('Voix vide');
  const s=settings(options);let pcm=s.trim?trimSilence(input,rate):input.slice();
  if(s.pitch){const seconds=pcm.length/rate;pcm=stretch(resamplePitch(pcm,s.pitch),rate,seconds);}
  const high=s.highpass?Math.exp(-2*Math.PI*s.highpass/rate):0,low=s.lowpass?Math.exp(-2*Math.PI*Math.min(s.lowpass,rate*.45)/rate):0;
  let previous=0,hp=0,lp=0;const gain=10**(s.gain/20),drive=1+s.drive*.08;
  const out=new Float32Array(pcm.length),fade=Math.max(1,Math.round(rate*.005));
  for(let i=0;i<pcm.length;i++){let x=Number.isFinite(pcm[i])?pcm[i]:0;if(high){hp=high*(hp+x-previous);previous=x;x=hp;}if(low){lp=low*lp+(1-low)*x;x=lp;}if(s.drive)x=Math.tanh(x*drive)/Math.tanh(drive);out[i]=x*gain*Math.min(1,i/fade,(pcm.length-1-i)/fade);}
  return out;
 }
 function placement(bars,bpm,measure,step,seconds){
  if(!Number.isInteger(bars)||bars<1||!(bpm>0)||!Number.isInteger(measure)||measure<1||measure>bars||!Number.isInteger(step)||step<1||step>16||!(seconds>0))return null;
  const start=measure-1,offset=step-1,durationSteps=seconds*bpm/15,usedBars=Math.max(1,Math.ceil((offset+durationSteps)/16-1e-8));
  return start+usedBars<=bars?{start,bars:usedBars,audioOffsetSteps:offset}:null;
 }
 const api=Object.freeze({settings,trimSilence,resamplePitch,process,placement});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyVocalTools=api;
})(typeof window!=='undefined'?window:globalThis);
