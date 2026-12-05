import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
const base='http://127.0.0.1:8765/';
const key='aurora-studio-v1';
const categories=['content','design','buttons','media','layout','motion'];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try {
 for(let i=0;i<40;i++){try{if((await fetch(base)).ok)break}catch{}await pause(250)}
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.AURORA_CHROME?{executablePath:process.env.AURORA_CHROME}:{})});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true,reducedMotion:'reduce'});
 await ctx.route('**/*',r=>/^(data:|blob:)/.test(r.request().url())||r.request().url().startsWith(base)?r.continue():r.abort());
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 const click=async sel=>page.locator(sel).click({timeout:10000});
 const visible=async sel=>page.locator(sel).first().waitFor({state:'visible',timeout:10000});
 const hidden=async sel=>page.locator(sel).first().waitFor({state:'hidden',timeout:10000});
 const data=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const active=async()=>{const d=await data();return d.projects[d.active]};
 const tab=async(name,compat=false)=>{
  await visible('.inspector-tabs');
  await click('.inspector-tabs [data-tab="'+name+'"]');
  assert.equal(await page.locator('.inspector-tabs [aria-selected=true]').count(),1);
  assert.equal(await page.locator('.inspector-tabs [aria-selected=true]').getAttribute('data-tab'),name);
  await visible(compat&&name!=='motion'?'#v4Panel':'.inspector [data-pane="'+name+'"]');
  await hidden('#v41Insert');
  assert.equal(await page.locator('.inspector .v4-handle:visible,.v41-layers:visible').count(),0);
 };
 const allTabs=async compat=>{for(const name of categories)await tab(name,compat);await tab('content',compat)};
 const download=async(format)=>{
  await click('#uxExportOpen');await visible('#uxExportDialog[open]');
  await page.locator('input[name=uxFormat][value='+format+']').check();
  const event=page.waitForEvent('download',{timeout:30000});await click('#uxExportGo');return await event;
 };
 const exportCheck=async(needle,composed=false)=>{
  const file=await download('html');
  assert.match(file.suggestedFilename(),/\.html$/i);
  const html=await readFile(await file.path(),'utf8');assert(html.includes(needle));
  assert(!html.includes('id="v4Panel"'));
  const out=await ctx.newPage(),outputErrors=[];
  out.on('pageerror',e=>outputErrors.push(e.message));
  await out.setContent(html);
  await out.locator('.scene').first().waitFor({state:'visible',timeout:15000});
  if(composed)await out.locator('.scene[data-composer] .v4-artboard').first().waitFor({state:'visible'});
  await out.waitForTimeout(400);assert.deepEqual(outputErrors,[]);await out.close();
 };
 await page.goto(base);await visible('#projectGallery[open]');await visible('.fg-card');
 await click('#fgNew');await allTabs(false);
 const newProject=await active();assert(!newProject.chapters[0].composition?.enabled);
 await page.locator('#title').fill('Teste Aurora 4.2');await page.locator('#text').fill('Descrição de regressão');
 await tab('design');assert.equal(await page.locator('#buttonStyles button:visible').count(),0);
 await tab('buttons');assert.equal(await page.locator('#buttonStyles button:visible').count(),6);
 await tab('media');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNUDjBiIAUwkaR6VMOohiGlAQAsJQDFnQvqrAAAAABJRU5ErkJggg==','base64');
 await page.locator('#uxFile').setInputFiles({name:'teste.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(()=>document.querySelector('#uxMediaStatus').textContent.includes('Imagem de fundo ativa'),null,{timeout:10000});
 await click('#add');assert(!(await active()).chapters[1].composition?.enabled);await allTabs(false);
 await page.reload();await visible('#projectGallery[open]');await click('#fgClose');
 assert.equal((await active()).chapters[0].title,'Teste Aurora 4.2');
 await exportCheck('Teste Aurora 4.2');assert.match((await download('zip')).suggestedFilename(),/\.zip$/i);
 console.log('PASS projeto novo, capítulos, seis categorias, mídia, persistência e HTML/ZIP');
 for(const demo of ['vesper','vita','singler']){
  await page.goto(base+'?demo='+demo);await allTabs(false);
  console.log('PASS modelo '+demo+' possui as seis categorias');
 }
 // Fixture representative of existing user designs stored locally in Studio 4.1.
 await page.evaluate(k=>{
  const d=JSON.parse(localStorage.getItem(k)),sample=JSON.parse(JSON.stringify(d.projects[d.active]));
  sample.id='qa-unified-old';sample.name='Singler / Nike — compatibilidade QA';
  sample.chapters=[{name:'Composição existente',title:'Título anterior',text:'Descrição anterior',story:'',image:'',video:'',map:'',composition:{enabled:true,background:'#152536',layers:[
   {id:'qa-image',type:'image',name:'Foto original',src:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNUDjBiIAUwkaR6VMOohiGlAQAsJQDFnQvqrAAAAABJRU5ErkJggg==',x:50,y:0,w:50,h:100,mask:'custom',points:[[0,0],[100,0],[100,100],[0,100]]},
   {id:'qa-text',type:'text',name:'Título original',text:'Texto original preservado',x:5,y:25,w:45,h:30,size:6,font:'Georgia',color:'#ffffff'},
   {id:'qa-button',type:'button',name:'Navegação',text:'Continuar',x:5,y:75,w:35,h:10,destination:'next',fill:'#C6FF5A',color:'#0B1F16'}]}}];
  d.projects.push(sample);d.active=d.projects.length-1;localStorage.setItem(k,JSON.stringify(d));
 },key);
 await page.goto(base+'?editor=1');await visible('#v4Stage');
 const before=(await active()).chapters[0].composition;
 await allTabs(true);
 assert.deepEqual((await active()).chapters[0].composition,before);
 await page.locator('#v4Panel [data-v4-field=text]').fill('Texto QA atualizado');
 await page.locator('#v4Panel [data-v4-field=text]').blur();
 await page.waitForFunction(()=>document.querySelector('#v4Stage').textContent.includes('Texto QA atualizado'));
 assert.deepEqual((await active()).chapters[0].composition.layers[0],before.layers[0]);
 await tab('design',true);await tab('buttons',true);
 await visible('#v4Panel summary:text("Modelos de botão")');
 await tab('media',true);await tab('layout',true);await tab('motion',true);
 await exportCheck('Texto QA atualizado',true);
 assert.match((await download('zip')).suggestedFilename(),/\.zip$/i);
 await click('#add');assert(!(await active()).chapters[1].composition?.enabled);await allTabs(false);
 await click('#chapters .chapter-card:first-child');await allTabs(true);
 assert.deepEqual((await active()).chapters[0].composition.layers[0],before.layers[0]);
 console.log('PASS projeto antigo, seis categorias, conteúdo editável, geometria original e capítulos mistos');
 await page.goto(base+'?editor=1&ux=classic');await allTabs(true);
 await page.setViewportSize({width:390,height:844});await visible('.studio-panel-toggle');
 await click('.studio-panel-toggle');await visible('.inspector-tabs');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await tab('content',true);
 console.log('PASS navegação mobile e ausência de modo clássico');
 assert.deepEqual(errors,[]);
 console.log('RESULTADO: todos os testes concluídos');
} finally {await browser?.close();server.kill()}
