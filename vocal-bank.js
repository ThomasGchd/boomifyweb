/* In-memory vocal takes. PCM buffers are immutable by convention; edits replace the draft. */
(function(root){
 'use strict';
 function create(max=8){
  let items=[],active=null,serial=0;
  return {
   list:()=>items.map(({id,name,rate,original,processed})=>({id,name,seconds:processed.length/rate,originalSeconds:original.length/rate})),
   current:()=>items.find(t=>t.id===active)||null,
   add({name,rate,pcm}){
    if(!(pcm instanceof Float32Array)||!pcm.length||!Number.isFinite(rate)||rate<8000||rate>192000||pcm.length>rate*60)throw Error('Prise vocale invalide (maximum 60 s)');
    if(items.length>=max)throw Error('Banque pleine : supprime une prise avant d’en ajouter une.');
    const take={id:'take-'+(++serial),name:String(name||'Voix').slice(0,100),rate,original:pcm.slice(),processed:pcm.slice(),edit:{}};
    items.push(take);active=take.id;return take;
   },
   select(id){if(!items.some(t=>t.id===id))return null;active=id;return this.current();},
   update(pcm,edit){const t=this.current();if(!t||!(pcm instanceof Float32Array)||!pcm.length||pcm.length>t.rate*60)throw Error('Brouillon invalide');t.processed=pcm.slice();t.edit={...edit};return t;},
   remove(id){const index=items.findIndex(t=>t.id===id);if(index<0)return this.current();items.splice(index,1);if(active===id)active=items[Math.min(index,items.length-1)]?.id||null;return this.current();},
   full:()=>items.length>=max
  };
 }
 function downmix(buffer){
  if(!buffer||!Number.isInteger(buffer.numberOfChannels)||buffer.numberOfChannels<1||!Number.isInteger(buffer.length)||buffer.length<1)throw Error('Audio vide');
  const pcm=new Float32Array(buffer.length);
  for(let c=0;c<buffer.numberOfChannels;c++){const ch=buffer.getChannelData(c);for(let i=0;i<pcm.length;i++)pcm[i]+=(Number.isFinite(ch[i])?ch[i]:0)/buffer.numberOfChannels;}
  return pcm;
 }
 const api=Object.freeze({create,downmix});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BoomifyVocalBank=api;
})(typeof window!=='undefined'?window:globalThis);
