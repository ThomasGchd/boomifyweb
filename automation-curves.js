/* Free clip automation. Normalized time and value; immutable project data. */
(function(root){
 'use strict';
 const MAX_POINTS=64,clamp=x=>Math.max(0,Math.min(1,x)),round=x=>Math.round(x*1000000)/1000000;
 function points(raw){
  if(!Array.isArray(raw)||raw.length<2||raw.length>MAX_POINTS)throw Error('Courbe : 2 à 64 points requis');
  const p=raw.map(x=>{if(!x||!Number.isFinite(x.x)||!Number.isFinite(x.y)||x.x<0||x.x>1||x.y<0||x.y>1)throw Error('Point de courbe invalide');return {x:round(x.x),y:round(x.y)};}).sort((a,b)=>a.x-b.x);
  if(p[0].x!==0||p.at(-1).x!==1||p.some((x,i)=>i>0&&x.x<=p[i-1].x))throw Error('Courbe : extrémités obligatoires et positions distinctes');
  return p;
 }
 function value(p,x){
  x=clamp(x);if(x<=p[0].x)return p[0].y;
  for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];if(x<=b.x)return a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x);}
  return p.at(-1).y;
 }
 function settings(a){
  const p=points(a.points),from=Number.isFinite(a.from)?a.from:0,to=Number.isFinite(a.to)?a.to:1;
  if(from<0||to>1||to<=from)throw Error('Plage de courbe invalide');
  return {shape:'custom',points:p,from,to};
 }
 function slice(a){
  const {points:p,from,to}=settings(a),span=to-from;
  return points([{x:0,y:value(p,from)},...p.filter(x=>x.x>from&&x.x<to).map(x=>({x:(x.x-from)/span,y:x.y})),{x:1,y:value(p,to)}]);
 }
 function plan(refs,raw){
  const p=points(raw);if(!refs.length)return [];
  const first=Math.min(...refs.map(r=>r.clip.start)),last=Math.max(...refs.map(r=>r.clip.start+r.clip.bars));
  if(!(last>first))throw Error('Sélection invalide');
  return refs.map(({clip})=>({clip,automation:{shape:'custom',points:p.map(x=>({...x})),from:(clip.start-first)/(last-first),to:(clip.start+clip.bars-first)/(last-first)}}));
 }
 // Every breakpoint inside a sixteenth receives an exact scheduled event.
 function segments(a,start,end){
  const s=settings(a),p=s.points,lo=s.from+(s.to-s.from)*clamp(start),hi=s.from+(s.to-s.from)*clamp(end);
  if(hi<=lo)return [{at:0,value:value(p,lo)}];
  return [{at:0,value:value(p,lo)},...p.filter(x=>x.x>lo&&x.x<hi).map(x=>({at:(x.x-lo)/(hi-lo),value:x.y})),{at:1,value:value(p,hi)}];
 }
 function hz(v,rate=44100){return Math.min(rate*.49,120*(20000/120)**clamp(v));}
 function schedule(param,a,start,end,time,duration,kind='volume',rate=44100){
  const steps=segments(a,start,end),map=kind==='filter'?v=>hz(v,rate):v=>v;
  param.setValueAtTime(map(steps[0].value),time);
  for(const p of steps.slice(1)){const t=time+p.at*duration;if(kind==='filter')param.exponentialRampToValueAtTime(map(p.value),t);else param.linearRampToValueAtTime(map(p.value),t);}
 }
 const api={MAX_POINTS,points,value,settings,slice,plan,segments,hz,schedule};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyCurves=api;
})(typeof window==='undefined'?globalThis:window);
