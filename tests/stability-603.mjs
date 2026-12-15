// Run with node --test tests/stability-603.mjs. No network or package install.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const script=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
const lines=script.split('\n');
function source(prefix){
 const start=lines.findIndex(line=>line.startsWith(prefix));
 if(start<0)throw Error('Missing '+prefix);
 for(let n=1;n<=120;n++){
  const chunk=lines.slice(start,start+n).join('\n');
  try{new Function(chunk);return chunk}catch{}
 }
 throw Error('Incomplete '+prefix)
}
const funcs='studio603ValidPages freshId safeMedia safeLink studio48ImageRef normalizeImport creative ensure logoValue studioGalleryCoverValue studio48Format studio520Options studio48Motion studio497Audio studio497AudioAttrs studio46NormalizeFilter studio46NormalizeBackground v4Normalize v4Layer studio520Engine studio601OrderPlan studio530Reorder remapChapterTargets studio540PublicationSnapshot studio540CheckRaster studio48ImageRefs studio48VisitImages v4VideoRefs v4LayerHTML v4Outer v4Inner v4Clip v4MediaStyle v4FontSize creativeFilter studio492AlphaFilter studio492Outline studio492TextStroke studio48TextCSS studio48TextEffect studio48MotionAttrs studio530Meta studio530Status studio530Transition studio530Snapshot crc32'.split(' ');
const constants='clamp safeColor fontOptions fontStack styles filterSpecs creativeLayouts creativeEffects trimField v4Types v4ID zipCRC chapter'.split(' ');
const code=[...constants.map(k=>source('const '+k+'=')),...funcs.map(k=>source('function '+k+'(')),source('async function zipStore('),source(' const prevRemap=remapChapterTargets;')].join('\n');
const api=new Function('matchMedia',code+'\nreturn {zipStore,'+funcs.join(',')+'}')(()=>({matches:false}));
const project={id:'original',name:'Café',canvasFormat:{w:1080,h:1350},chapters:[{name:'1',composition:{enabled:true,layers:[
 {id:'a',type:'text',text:'Título & café',opacity:65,objectMotion:{kind:'slide',duration:2,direction:'right'}},
 {id:'b',type:'button',destination:'chapter',target:1},
 {id:'c',type:'video',audioVolume:35,src:'studio-video:vid',hidden:true},
 {id:'d',type:'image',src:'studio-image:img'}
 ]},archivedComposition:{layers:[{type:'image',src:'studio-image:old'}]}},{name:'2',composition:{enabled:true,layers:[]}}]};
test('complete editor script parses',()=>new Function(script));
test('storage handles conflicts and retries without redundant writes',()=>{
 const data={value:'A',writes:0,getItem(){return this.value},setItem(k,v){if(this.full)throw Error('quota');this.value=v;this.writes++}};
 const state=new Function('localStorage',`let key='a',studio602Stored='A',studio602Conflict=false;function studio602ShowConflict(){studio602Conflict=true}
 ${source('function studio602Persist(')};return studio602Persist`)(data);
 state('A');assert.equal(data.writes,0);data.full=true;assert.throws(()=>state('B'),/quota/);assert.equal(data.value,'A');
 data.full=false;state('B');assert.equal(data.writes,1);data.value='C';assert.throws(()=>state('D'),/Conflito/);assert.equal(data.value,'C')
});
test('recovery rejects malformed pages and silent layer loss',()=>{
 for(const p of [null,{}, {chapters:[]},{chapters:[null]},{chapters:[{composition:{layers:[null]}}]},{chapters:[{composition:{layers:Array(81).fill({})}}]},{chapters:Array(101).fill({})}])assert.throws(()=>api.normalizeImport(p),/válido/);
 assert.equal(api.normalizeImport({chapters:Array(100).fill({})}).chapters.length,100)
});
test('backup copy keeps canvas, audio, motion and archived media',()=>{
 const p=api.normalizeImport(structuredClone(project));assert.notEqual(p.id,project.id);assert.deepEqual(p.canvasFormat,project.canvasFormat);
 assert.deepEqual(api.studio48ImageRefs(p),['studio-image:img','studio-image:old']);
 assert.deepEqual(api.v4VideoRefs(p).filter(Boolean),['studio-video:vid']);
 assert.equal(p.chapters[0].composition.layers[2].audioVolume,35);assert.equal(p.chapters[0].composition.layers[0].objectMotion.direction,'right')
});
test('publication leaves editable content intact and omits hidden media',()=>{
 const p=structuredClone(project),out=api.studio540PublicationSnapshot(p);
 assert.deepEqual(p,project);assert.equal(out.chapters[0].composition.layers.length,3);assert(!out.chapters[0].archivedComposition);
 assert.deepEqual(api.studio48ImageRefs(out),['studio-image:img'])
});
test('actual HTML renderer keeps text, motion, z-index, opacity and chapter link',()=>{
 const p=api.normalizeImport(structuredClone(project));
 const [a,b,c]=p.chapters[0].composition.layers.map((l,i)=>api.v4LayerHTML(l,i,v=>v,0,2));
 for(const part of ['data-object-motion="slide"','data-motion-direction="right"','Título &amp; café','opacity:0.65','z-index:1'])assert.ok(a.includes(part),part);
 assert.match(b,/href="#scene-1"/);assert.match(c,/data-aurora-volume="35"/);
});
test('stable multiselection ordering in all four directions',()=>{
 const input=Array.from('abcde',id=>({id}));
 for(const [mode,expected] of Object.entries({forward:'adbce',backward:'bcade',front:'adebc',back:'bcade'}))assert.equal(api.studio601OrderPlan(input,['c','b'],mode).map(l=>l.id).join(''),expected);
 assert.equal(input.map(l=>l.id).join(''),'abcde')
});
test('reorder and removal preserve valid destinations',()=>{
 const pages=structuredClone(project.chapters),after=api.studio530Reorder(pages,0,1);
 api.remapChapterTargets(pages,after);const button=after[1].composition.layers[1];assert.equal(button.target,0);
 api.remapChapterTargets(after,[after[1]]);assert.equal(button.destination,'next');
});
test('duplicate and add handle self-links, blank page and 100-page ceiling',()=>{
 const p=structuredClone(project);p.chapters[0].composition.layers.push({type:'button',target:0,destination:'chapter'});
 const state=new Function('p',code+`
 let selected=0,uploading=false,exporting=false;const dom={},$=k=>dom[k]??={},project=()=>p,current=()=>p.chapters[selected],notice=()=>{},render=()=>{},fgPad=String;
 ${source("$('duplicateChapter').onclick=")}
 ${source(" $('add').onclick=")}
 return dom`)(p);
 state.duplicateChapter.onclick();assert.equal(p.chapters[1].composition.layers.at(-1).target,1);assert.equal(p.chapters[1].composition.layers[1].target,2);
 state.add.onclick();assert.deepEqual(p.chapters.at(-1).composition.layers,[]);
 p.chapters.length=100;state.add.onclick();state.duplicateChapter.onclick();assert.equal(p.chapters.length,100)
});
test('motion direction and parallax coverage',()=>{
 const engine=api.studio520Engine();
 for(const direction of ['up','down','left','right']){
  const spec=kind=>engine.spec({kind,direction});
  assert.equal(spec('wipe').frames[0].clipPath,spec('reveal').frames[0].clipPath);
  assert.equal(spec('slide').frames[0].transform,spec('parallax').frames[0].transform.split(' ')[0])
 }
 assert.match(engine.spec({kind:'parallax',intensity:100}).frames[0].transform,/scale\(1.32\)/)
});
test('resume skips completed effects',()=>{
 const played=[],animations=[500,1000,2000,Infinity].map(endTime=>({effect:{getComputedTiming:()=>({endTime})},play:()=>played.push(endTime)}));
 new Function('previewAnimations','$','requestAnimationFrame','studio600Tick','let studio600Paused=true,studio600Playing=true,studio600Horizon=5000,studio600Raf;'+source('function studio600TogglePlay(')+';studio600TogglePlay()')(animations,()=>({value:1000}),()=>{},()=>{});
 assert.deepEqual(played,[2000,Infinity])
});
test('trash preserves projects and keeps an active workspace',()=>{
 const p=structuredClone(project),plan=api.studio530Transition([p],0,p.id,{status:'trash'},()=>({id:'fresh'}));
 assert.equal(plan.next.length,2);assert.equal(plan.active,1);assert.equal(plan.changed.workflow.status,'trash');assert.deepEqual(p,project)
});
test('ZIP contains UTF-8 content and matching CRC',async()=>{
 const blob=new Blob(['Aurora ação']),b=Buffer.from(await (await api.zipStore([{name:'index.html',blob}])).arrayBuffer());
 assert.equal(b.readUInt32LE(),0x04034b50);assert.equal(b.readUInt32LE(14),api.crc32(Buffer.from('Aurora ação')));assert(b.includes(Buffer.from('Aurora ação')));assert.equal(b.readUInt32LE(b.length-22),0x06054b50)
});
test('raster format and empty file validation',()=>{
 for(const [fmt,type] of [['png','image/png'],['jpg','image/jpeg']]){const b=new Blob(['img'],{type});assert.equal(api.studio540CheckRaster(b,fmt),b);assert.throws(()=>api.studio540CheckRaster(new Blob([],{type}),fmt))}
});
test('exported motion observes each scene element and starts visible effects',()=>{
 const observed=[],started=[];
 const scene={
  getBoundingClientRect:()=>({top:0,bottom:600,height:600}),
  querySelectorAll:()=>[],hasAttribute:()=>false,
  querySelector:s=>s==='.scene-copy'?{animate:(frames,options)=>{started.push(options);return {cancel(){}}}}:null
 };
 class Observer{observe(node){assert.equal(node,scene);observed.push(node)}}
 const win={IntersectionObserver:Observer,innerHeight:900,addEventListener(){}};
 const reduced={matches:false,addEventListener(){}};
 const engine=new Function('matchMedia','window','document','IntersectionObserver','requestAnimationFrame',source('function studio520Engine(')+';return studio520Engine()')(()=>reduced,win,{hidden:false,addEventListener(){}},Observer,()=>1);
 engine.attach([scene],[{motion:'slide',mediaMotion:'none',duration:1}]);
 assert.equal(observed.length,1);assert.equal(started.length,1);assert.equal(started[0].duration,1000)
});

test('font URLs request supported weights without altering local families',()=>{
 const fontSpec=new Function(['const fontOptions=','fontOptions.push(','const studio603FontMax=','function fontSpec(','function weightValue('].map(source).join('\n')+'\nreturn fontSpec')();
 assert.equal(fontSpec('UnifrakturCook',400),'UnifrakturCook:wght@700');
 assert.equal(fontSpec('Space Grotesk',900),'Space+Grotesk:wght@700');
 assert.equal(fontSpec('Manrope',900),'Manrope:wght@800');
 assert.equal(fontSpec('Manrope',500),'Manrope:wght@500');
 assert.equal(fontSpec('Georgia',400),'');
});
