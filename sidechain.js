/* Kick-triggered ducking envelope, shared by live and offline rendering. */
(function(root){
 'use strict';
 const bound=(v,f,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):f;
 function settings(v={}){return {enabled:v?.enabled===true,source:typeof v?.source==='string'&&v.source?v.source:'any',depth:bound(v?.depth,65,0,100),release:bound(v?.release,160,20,800)};}
 function kickAt(tracks,step,source='any'){
  const solo=tracks.some(t=>t.solo),bar=Math.floor(step/16),pos=step%16;
  return tracks.some(t=>t.type==='drum'&&(source==='any'||t.id===source)&&!t.mute&&(!solo||t.solo)&&t.vol!==0&&t.drumPads?.kick?.volume!==0&&(t.clips||[]).some(c=>bar>=c.start&&bar<c.start+c.bars&&c.hits?.kick?.[pos]>0));
 }
 function valueAt(envelope,time){
  if(!envelope||time>=envelope.end)return 1;
  if(time<=envelope.start)return envelope.from;
  if(time<envelope.attackEnd)return envelope.from+(envelope.low-envelope.from)*(time-envelope.start)/(envelope.attackEnd-envelope.start);
  return envelope.low+(1-envelope.low)*(time-envelope.attackEnd)/(envelope.end-envelope.attackEnd);
 }
 function trigger(param,previous,time,config){
  const s=settings(config),from=valueAt(previous,time),attackEnd=time+.005,end=attackEnd+s.release/1000,low=1-s.depth/100;
  const next={start:time,from,attackEnd,end,low};
  param.cancelScheduledValues(time);
  if(previous&&time<previous.end&&time>previous.start)param.linearRampToValueAtTime(from,time);else param.setValueAtTime(from,time);
  param.linearRampToValueAtTime(low,attackEnd);param.linearRampToValueAtTime(1,end);
  return next;
 }
 const api=Object.freeze({settings,kickAt,valueAt,trigger});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifySidechain=api;
})(typeof window!=='undefined'?window:globalThis);
