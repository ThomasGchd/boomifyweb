const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../style.css'),'utf8');
const code=src.slice(src.indexOf('let audioEdgeDrag=null;'),src.indexOf("$('#timeline').addEventListener('dragstart'"));
function simulate({vocal=true,edge=false,group=false,paste=false,shift=false,ctrl=false}={}){
 const c={id:'a',start:1,bars:1,audioTrimSteps:4},t={id:'t',buffer:{duration:.4},clips:[c]},handlers={},events=[];
 const el={style:{left:'original-left',width:'original-width'},dataset:{track:'t',clip:'a'},draggable:true,setPointerCapture(){events.push('capture')},closest(sel){return sel==='.track-lane'?{getBoundingClientRect:()=>({width:1280})}:null;}};
 const handle={dataset:{audioEdge:'right'},setPointerCapture(){events.push('capture')}};
 const pointer=(x=100)=>({button:0,pointerId:1,clientX:x,shiftKey:shift,ctrlKey:ctrl,target:{closest(sel){return sel==='[data-audio-edge]'?(edge?handle:null):sel==='[data-clip]'?el:null;}},preventDefault(){events.push('prevent')},stopPropagation(){}});
 const run=new Function('$','project','trackById','isVocalTrack','stepSec','pasteMode','clipSelection','renderTimeline','renderAll','markChange','playing','stop','toast',code+'return ()=>audioEdgeDrag');
 const d=run(()=>({addEventListener:(name,fn)=>handlers[name]=fn}),{bars:8},()=>t,()=>vocal,()=>.1,paste,new Set(group?['a','b']:[]),()=>events.push('redraw'),()=>events.push('render'),()=>events.push('history'),false,()=>{},()=>{});
 return {c,t,el,events,handlers,pointer,d};
}
test('click on vocal body or either trim edge leaves DOM target intact for delegated selection',()=>{
 for(const option of [{},{edge:true,vocal:false},{edge:true,vocal:true,ctrl:true}]){
  const s=simulate(option);s.handlers.pointerdown(s.pointer());assert.equal(s.el.draggable,false);
  s.handlers.pointerup(s.pointer());assert.equal(s.el.draggable,true);assert.equal(s.d(),null);
  assert.deepEqual(s.events,['prevent','capture']);assert.equal(s.el.style.width,'original-width');
 }
});
test('sub-step jitter and pointer cancellation restore styles, no selection target replacement or edit',()=>{
 for(const ev of ['pointerup','pointercancel']){
  const s=simulate({edge:true});s.handlers.pointerdown(s.pointer());s.handlers.pointermove(s.pointer(ev==='pointercancel'?120:102));
  s.handlers[ev](s.pointer());assert.equal(s.el.style.left,'original-left');assert.equal(s.el.style.width,'original-width');assert.equal(s.c.audioTrimSteps,4);
  assert.deepEqual(s.events,['prevent','capture']);
 }
});
test('real audio move still updates placement and adds one undo step',()=>{
 const s=simulate();s.handlers.pointerdown(s.pointer());s.handlers.pointermove(s.pointer(120));s.handlers.pointerup(s.pointer(120));
 assert.equal(s.c.audioOffsetSteps,2);assert.equal(s.c.start,1);assert.deepEqual(s.events,['prevent','capture','history','render']);
});
test('modifier selections, grouped moves and paste mode bypass custom vocal drag',()=>{
 for(const option of [{ctrl:true},{shift:true},{group:true},{paste:true,edge:true}]){
  const s=simulate(option);s.handlers.pointerdown(s.pointer());assert.equal(s.d(),null);assert.deepEqual(s.events,[]);assert.equal(s.el.draggable,true);
 }
});
test('short audio clips always have a selectable center and minimum visible width',()=>{
 assert.equal((src.match(/width:min\(8px,25%\);cursor:ew-resize/g)||[]).length,2);
 assert.match(css,/\.clip\.audio\{[^}]*min-width:12px/);
});
test('selection refresh updates existing timeline nodes and does not replace click/double click targets',()=>{
 const selectionCode=src.slice(src.indexOf('function syncTimelineSelection('),src.indexOf('function renderTimeline('));
 const element=(dataset)=>({dataset,selected:false,classList:{toggle(name,on){this.owner.selected=on;}}});
 const rows=[element({track:'t1'}),element({track:'t2'})],clips=[element({clip:'a'}),element({clip:'b'})];
 for(const el of [...rows,...clips])el.classList.owner=el;
 const calls=[];const render=new Function('$','selection','clipSelection','renderTimeline','renderEditor','renderFx','renderSelectionActions','renderMastering','syncWorkspaceTabs',selectionCode+'return renderAll')(()=>({querySelectorAll:s=>s==='.track-row'?rows:clips}),{trackId:'t2',clipId:'b'},new Set(['a','b']),()=>calls.push('redraw'),()=>calls.push('editor'),()=>{},()=>{},()=>{},()=>{});
 render(true);assert.deepEqual(rows.map(r=>r.selected),[false,true]);assert.deepEqual(clips.map(c=>c.selected),[true,true]);assert.deepEqual(calls,['editor']);
 assert.match(src,/selectClip\(clip\.dataset\.track,clip\.dataset\.clip,e\.ctrlKey\|\|e\.metaKey\?'toggle':e\.shiftKey\?'range':'single',true\)/);
});
