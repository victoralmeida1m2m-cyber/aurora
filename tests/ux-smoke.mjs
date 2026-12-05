import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
const base='http://127.0.0.1:8765/';
const key='aurora-studio-v1';
const categories=['content','media','buttons','design','layout','motion'];
const schema={content:['target','text','font','weight','size','color','align'],media:['target','mediaURL','fit','focusX','focusY'],buttons:['target','buttonText','fill','buttonColor','border','destination'],design:['background'],layout:['target','x','y','layout'],motion:['motion','duration','delay','mediaMotion']};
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
  await visible('#v4Panel');
  assert.equal(await page.locator('.inspector [data-pane]:visible').count(),0);
  assert.deepEqual(await page.locator('#v4Panel [data-editor-field]').evaluateAll(nodes=>nodes.map(n=>n.dataset.editorField)),schema[name]);
  assert.deepEqual(await page.locator('.inspector-tabs button').allTextContents(),['Texto','Mídia','Botões','Fundo','Layout','Animação']);
  if(name==='buttons')assert.equal(await page.locator('#v4Panel .studio-style-grid button:visible').count(),6);
  await hidden('#v41Insert');
  assert.equal(await page.locator('.inspector .v4-handle:visible,.v41-layers:visible').count(),0);
 };
 const allTabs=async compat=>{for(const name of categories)await tab(name,compat);await tab('content',compat)};
 const showProjects=async()=>{if(!(await page.locator('#studioChapterPanel').isVisible()))await click('#studioRailProjects');await visible('#studioChapterPanel');await hidden('#studioEditPanel')};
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
  else if(needle==='Teste Aurora 4.3'){assert.equal(await out.locator('.scene h1').first().evaluate(e=>getComputedStyle(e).color),'rgb(234, 179, 8)');assert.equal(await out.locator('.scene').first().evaluate(e=>e.style.getPropertyValue('--studio-bg')),'#0b1f16');}
  await out.waitForTimeout(400);assert.deepEqual(outputErrors,[]);await out.close();
 };
 await page.goto(base);await visible('#projectGallery[open]');await visible('.fg-card');
 await click('#fgNew');await allTabs(false);
 await visible('#studioToolRail');
 assert.equal(await page.locator('#studioToolRail .studio-rail-button svg').count(),8);
 const rail=await page.locator('#studioToolRail').boundingBox(),inspector=await page.locator('#studioEditPanel').boundingBox(),canvas=await page.locator('.canvas').boundingBox();
 assert(rail.x+rail.width<=inspector.x+2&&inspector.x+inspector.width<=canvas.x+2);
 assert(rail.height>rail.width*4);
 await click('#studioRailModels');await visible('#templateDialog[open]');await click('#closeTemplates');
 await click('.studio-close-panel');await hidden('#studioEditPanel');await visible('#studioToolRail');await tab('content');
 assert.equal(await page.locator('.studio-edit-actions:visible').count(),0);
 console.log('PASS barra vertical, modelos, painel contextual e fechamento');
 const newProject=await active();assert(!newProject.chapters[0].composition?.enabled);
 await page.locator('#editor-text').fill('Teste Aurora 4.3');
 await page.locator('#editor-font').selectOption('Georgia');
 await page.locator('#editor-color').evaluate(el=>{el.value='#eab308';el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal((await active()).chapters[0].designOverrides.titleColor,'#eab308');
 await page.locator('#editor-target').selectOption('text');
 await page.locator('#editor-text').fill('Descrição de regressão');
 await tab('design');await page.locator('#headline').click();assert.equal(await page.locator('#editor-target').inputValue(),'title');assert.equal(await page.locator('.inspector-tabs [aria-selected=true]').getAttribute('data-tab'),'content');assert.equal(await page.locator('.studio-text-inline:visible').count(),0);
 await tab('design');await page.locator('#editor-background').evaluate(el=>{el.value='#0b1f16';el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal((await active()).chapters[0].designOverrides.bgColor,'#0b1f16');
 assert.equal((await active()).chapters[0].designOverrides.titleColor,'#eab308');
 await tab('buttons');
 await page.locator('#editor-buttonText').fill('Continuar QA');await page.locator('#editor-buttonText').blur();
 assert.equal((await active()).chapters[0].buttonLayout.action.label,'Continuar QA');
 await page.locator('#v4Panel .studio-style-grid button').first().click();
 await tab('media');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNUDjBiIAUwkaR6VMOohiGlAQAsJQDFnQvqrAAAAABJRU5ErkJggg==','base64');
 await page.locator('#imageFile').setInputFiles({name:'teste.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('aurora-studio-v1')).projects.at(-1).chapters[0].image.startsWith('data:image/'),null,{timeout:10000});
 await showProjects();await click('#add');assert(!(await active()).chapters[1].composition?.enabled);await allTabs(false);
 await page.reload();await visible('#projectGallery[open]');await click('#fgClose');
 assert.equal((await active()).chapters[0].title,'Teste Aurora 4.3');
 await exportCheck('Teste Aurora 4.3');assert.match((await download('zip')).suggestedFilename(),/\.zip$/i);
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
 await tab('design',true);await page.locator('#v4Stage [data-layer-id=qa-text]').click();assert.equal(await page.locator('#editor-target').inputValue(),'qa-text');assert.equal(await page.locator('.inspector-tabs [aria-selected=true]').getAttribute('data-tab'),'content');
 await page.locator('#editor-text').fill('Texto QA atualizado');
 await page.locator('#editor-font').selectOption('Georgia');
 await page.locator('#editor-color').evaluate(el=>{el.value='#eab308';el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal((await active()).chapters[0].composition.layers.find(l=>l.id==='qa-text').color,'#eab308');
 await page.waitForFunction(()=>document.querySelector('#v4Stage').textContent.includes('Texto QA atualizado'));
 assert.deepEqual((await active()).chapters[0].composition.layers[0],before.layers[0]);
 await tab('design',true);
 await page.locator('#editor-background').evaluate(el=>{el.value='#0b1f16';el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal((await active()).chapters[0].composition.background,'#0b1f16');
 await tab('buttons',true);await page.locator('#editor-buttonText').fill('Continuar QA');await page.locator('#editor-buttonText').blur();
 assert.equal((await active()).chapters[0].composition.layers.find(l=>l.id==='qa-button').text,'Continuar QA');
 await tab('media',true);await tab('layout',true);await tab('motion',true);
 await exportCheck('Texto QA atualizado',true);
 assert.match((await download('zip')).suggestedFilename(),/\.zip$/i);
 await showProjects();await click('#add');assert(!(await active()).chapters[1].composition?.enabled);await allTabs(false);
 await showProjects();await click('#chapters .chapter-card:first-child');await allTabs(true);
 assert.deepEqual((await active()).chapters[0].composition.layers[0],before.layers[0]);
 console.log('PASS projeto antigo, seis categorias, conteúdo editável, geometria original e capítulos mistos');
 const oldIndex=(await data()).active;
 for(const i of [0,oldIndex,1,oldIndex]){await showProjects();await page.locator('#projects').selectOption(String(i));await allTabs(i===oldIndex)}
 console.log('PASS troca de projetos no mesmo navegador, sem painel alternativo');
 await page.goto(base+'?editor=1&ux=classic');await allTabs(true);
 await page.setViewportSize({width:390,height:844});await visible('#studioToolRail');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.equal(await page.locator('#studioToolRail').evaluate(e=>getComputedStyle(e).flexDirection),'row');
 await tab('content',true);await tab('media',true);await showProjects();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await tab('content',true);
 console.log('PASS navegação mobile e ausência de modo clássico');
 assert.deepEqual(errors,[]);
 console.log('RESULTADO: todos os testes concluídos');
} finally {await browser?.close();server.kill()}
