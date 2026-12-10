import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
const base='http://127.0.0.1:8765/';
const key='aurora-studio-v1';
const categories=['content','media','buttons','design','layout','motion'];
const schema={content:['target','text','font','weight','size','color','align'],media:[],buttons:['target','buttonText','fill','buttonColor','border','destination'],design:['background','backgroundStyle'],layout:['target'],motion:['mediaMotion']};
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
 const drag=async(sel,dx,dy,rx=.5,ry=.5)=>{
  const target=page.locator(sel).first();await target.scrollIntoViewIfNeeded();
  const b=await target.boundingBox();assert(b&&b.width>0&&b.height>0,sel);
  await page.mouse.move(b.x+b.width*rx,b.y+b.height*ry);await page.mouse.down();
  await page.mouse.move(b.x+b.width*rx+dx,b.y+b.height*ry+dy,{steps:8});await page.mouse.up();
 };
 const currentChapter=async()=> (await active()).chapters[0];
 const layer=async id=>(await currentChapter()).composition.layers.find(l=>l.id===id);
 const keyPress=async k=>{await page.locator('#preview').focus();await page.keyboard.press(k)};
 const tab=async(name,compat=false)=>{
  await visible('.inspector-tabs');
  await click('.inspector-tabs [data-tab="'+name+'"]');
  assert.equal(await page.locator('.inspector-tabs [aria-selected=true]').count(),1);
  assert.equal(await page.locator('.inspector-tabs [aria-selected=true]').getAttribute('data-tab'),name);
  await visible('#v4Panel');
  assert.equal(await page.locator('.inspector [data-pane]:visible').count(),0);
  const actual=await page.locator('#v4Panel [data-editor-field]').evaluateAll(nodes=>nodes.map(n=>n.dataset.editorField));for(const field of schema[name])assert(actual.includes(field),name+' missing '+field);if(name==='layout'){assert(!actual.includes('x')&&!actual.includes('y'));assert.equal(await page.locator('#v4Panel .studio510-layout-tile').count(),6);for(const label of ['←','↔','→','↑','↕','↓'])await page.locator('#v4Panel').getByRole('button',{name:label,exact:true}).waitFor({state:'visible'});}
  if(name==='motion'){const tiles=page.locator('#v4Panel .studio46-motion');assert.equal(await tiles.count(),10);const selected=await tiles.evaluateAll(nodes=>nodes.find(n=>n.parentElement.getAttribute('aria-pressed')==='true')?.dataset.motion);assert(selected);if(!['none','parallax'].includes(selected))for(const field of ['duration','delay'])assert(actual.includes(field),'motion missing '+field);}
  assert.deepEqual(await page.locator('.inspector-tabs button').allTextContents(),['Texto','Mídia','Botões','Fundo','Layout','Animação','Elementos gráficos']);
  if(name==='buttons')assert.equal(await page.locator('#v4Panel .studio-style-grid button:visible').count(),8);
  if(name==='media'){const panel=page.locator('#v4Panel');await panel.getByRole('button',{name:'Imagem',exact:true}).waitFor({state:'visible'});await panel.getByRole('button',{name:'Vídeo MP4',exact:true}).waitFor({state:'visible'});if(await panel.locator('.studio500-media-meta').count())for(const field of ['target','fit','filter-brightness','filter-contrast','filter-saturation','filter-warmth','focusX','focusY'])assert(actual.includes(field),'media missing '+field);}
  await hidden('#v41Insert');
  assert.equal(await page.locator('.inspector .v4-handle:visible,.v41-layers:visible').count(),0);
 };
 const openShapes=async()=>{await click('#studio46ElementsButton');const shapes=page.locator('#v4Panel .sg-legacy');if(!await shapes.evaluate(e=>e.open))await shapes.locator(':scope > summary').click();};
 const chooseFont=async name=>{await click('#studio561-font-toggle');const menu=page.locator('.studio552-font-options:visible');await menu.getByRole('searchbox').fill(name);const option=menu.getByRole('option',{name,exact:true});await option.hover();assert.equal(await menu.locator('.studio552-font-caption').textContent(),'Prévia · '+name);await option.click();};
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
  else if(needle==='Teste Aurora 4.3'){assert.equal(await out.locator('.scene h1').first().evaluate(e=>getComputedStyle(e).color),'rgb(234, 179, 8)');assert.equal(await out.locator('.scene').first().evaluate(e=>e.style.getPropertyValue('--studio-bg')),'#0b1f16');assert((await out.locator('.scene .v45-overlay .v4-words').allTextContents()).includes('Texto editável 4.5'));assert((await out.locator('.scene').first().evaluate(e=>e.style.background)).includes('linear-gradient'));assert.equal(await out.locator('.scene .v45-overlay [data-type=shape]').count(),1);assert((await out.locator('.scene .v45-overlay [data-type=image] img').first().evaluate(e=>e.style.filter)).includes('saturate(0%)'));assert((await out.locator('.scene video.art').first().getAttribute('data-src')).startsWith('data:video/mp4;base64,'));assert.notEqual(await out.locator('.scene h1').first().evaluate(e=>e.style.translate),'');}
  await out.waitForTimeout(400);assert.deepEqual(outputErrors,[]);await out.close();
 };
 await page.goto(base);await visible('#projectGallery[open]');await visible('.fg-card');
 await click('#fgNew');await allTabs(false);
 // Critical multi-tab guard: separate page, same origin and browser context.
 const protectedBefore=await data(),otherTab=await ctx.newPage();await otherTab.goto(base+'?editor=1');await otherTab.locator('#studio561-storage-lock[open]').waitFor({state:'visible'});assert.deepEqual(await otherTab.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),protectedBefore);await otherTab.close();console.log('PASS 5.6.1 exclusive editing tab, preserved storage');
 await visible('#studioToolRail');
 assert.equal(await page.locator('#studioToolRail .studio-rail-button svg').count(),9);
 const rail=await page.locator('#studioToolRail').boundingBox(),inspector=await page.locator('#studioEditPanel').boundingBox(),canvas=await page.locator('.canvas').boundingBox();
 assert(rail.x+rail.width<=inspector.x+2&&inspector.x+inspector.width<=canvas.x+2);
 assert(rail.height>rail.width*4);
 await click('#studioRailModels');await visible('#templateDialog[open]');assert((await page.locator('#templateList').textContent()).includes('Creative Archive'));assert((await page.locator('#templateList').textContent()).includes('Maison Élégance'));await click('#closeTemplates');await visible('#studio46Context');await visible('#studio46Chapters');
 await click('.studio-close-panel');await hidden('#studioEditPanel');await visible('#studioToolRail');await tab('content');
 assert.equal(await page.locator('.studio-edit-actions:visible').count(),0);
 console.log('PASS barra vertical, modelos, painel contextual e fechamento');
 const newProject=await active();assert(!newProject.chapters[0].composition?.enabled);
 await page.locator('#editor-text').fill('Teste Aurora 4.3');
 await chooseFont('Georgia');
 await page.locator('#editor-color').evaluate(el=>{el.value='#eab308';el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal((await active()).chapters[0].designOverrides.titleColor,'#eab308');
 await page.locator('#editor-target').selectOption('text');
 await page.locator('#editor-text').fill('Descrição de regressão');
 await tab('design');await page.locator('#headline').click();assert.equal(await page.locator('#editor-target').inputValue(),'title');assert.equal(await page.locator('.inspector-tabs [aria-selected=true]').getAttribute('data-tab'),'content');assert.equal(await page.locator('.studio-text-inline:visible').count(),0);
 await page.locator('#headline').dblclick();await visible('.studio-text-inline');await page.locator('.studio-text-inline textarea').fill('Teste Aurora 4.3');await page.locator('.studio-text-inline button[type=submit]').click();await hidden('.studio-text-inline');await drag('#headline',45,24);
 assert((await currentChapter()).nativeEdits.title.x>0,'native title dragged');
 await keyPress('Delete');assert.equal((await currentChapter()).nativeEdits.title.hidden,true);
 await keyPress('Control+z');assert(!(await currentChapter()).nativeEdits?.title?.hidden);
 await keyPress('Control+y');assert.equal((await currentChapter()).nativeEdits.title.hidden,true);
 await keyPress('Control+z');assert(!(await currentChapter()).nativeEdits?.title?.hidden);
 await tab('content');assert.equal(await page.locator('#studioAddText').count(),1);
 assert.equal(await page.locator('.studio-text-standard').count(),3);
 assert.equal(await page.locator('.studio-text-model').count(),41);
 await page.locator('.studio-text-search').fill('Perfume');assert.equal(await page.locator('.studio-text-model:visible').count(),1);
 await page.locator('.studio-text-search').fill('');
 await click('#studioAddText');
 const singleId=(await currentChapter()).composition.layers.at(-1).id;
 assert.equal((await currentChapter()).composition.enabled,false);
 assert.equal((await currentChapter()).composition.overlay,true);
 await page.locator('#editor-text').fill('Texto editável 4.5');
 assert.equal((await layer(singleId)).text,'Texto editável 4.5');
 const orig=await layer(singleId);
 await drag('#v4Stage [data-layer-id="'+singleId+'"]',30,18);
 assert((await layer(singleId)).x>orig.x);
 await visible('#studioSelectionBox');
 const preResize=await layer(singleId);
 await drag('#studioSelectionBox [data-object-handle=se]',24,12);
 assert((await layer(singleId)).w>preResize.w);
 await keyPress('ArrowRight');assert((await layer(singleId)).x>preResize.x);
 await keyPress('Control+d');const copy=(await currentChapter()).composition.layers.at(-1);
 assert.notEqual(copy.id,singleId);assert.equal(copy.text,'Texto editável 4.5');
 await keyPress('Delete');assert(!(await layer(copy.id)));
 await keyPress('Control+z');assert(await layer(copy.id));
 await keyPress('Control+y');assert(!(await layer(copy.id)));
 await tab('content');await click('[data-text-model=Perfume]');
 const models=(await currentChapter()).composition.layers;
 assert(models.some(l=>l.text==='L’ESSENCE'));assert(models.some(l=>l.text==='EAU DE PARFUM'));
 assert.equal((await currentChapter()).title,'Teste Aurora 4.3');
 await page.locator('#editor-text').fill('Perfume QA editável');
 await page.keyboard.press('Delete');assert.equal((await currentChapter()).composition.layers.length,models.length);
 console.log('PASS arraste nativo, inserção, 41 modelos editáveis, pesquisa, redimensionar, Delete, duplicar, setas e undo/redo');
 await tab('design');await page.locator('#editor-background').evaluate(el=>{el.value='#0b1f16';el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal((await active()).chapters[0].designOverrides.bgColor,'#0b1f16');
 assert.equal((await active()).chapters[0].designOverrides.titleColor,'#eab308');await page.locator('#editor-backgroundStyle').selectOption('linear');assert.equal((await currentChapter()).backgroundStyle.kind,'linear');assert((await page.locator('#preview').evaluate(e=>e.style.background)).includes('linear-gradient'));await tab('buttons');
 await page.locator('#editor-buttonText').fill('Continuar QA');await page.locator('#editor-buttonText').blur();
 assert.equal((await active()).chapters[0].buttonLayout.action.label,'Continuar QA');
 await page.locator('#v4Panel .studio-style-grid button').first().click();await page.locator('#v4Panel').getByRole('button',{name:'+ Adicionar botão',exact:true}).click();assert((await currentChapter()).composition.layers.some(l=>l.type==='button'));await openShapes();await page.locator('#v4Panel').getByRole('button',{name:'Círculo',exact:true}).click();assert((await currentChapter()).composition.layers.some(l=>l.type==='shape'));await tab('media');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNUDjBiIAUwkaR6VMOohiGlAQAsJQDFnQvqrAAAAABJRU5ErkJggg==','base64');
 const chooserPromise=page.waitForEvent('filechooser');await page.locator('#v4Panel').getByRole('button',{name:'Imagem',exact:true}).click();const chooser=await chooserPromise;await chooser.setFiles({name:'livre.png',mimeType:'image/png',buffer:png});await page.waitForFunction(()=>JSON.parse(localStorage.getItem('aurora-studio-v1')).projects.at(-1).chapters[0].composition.layers.some(l=>l.type==='image'));const filterFold=page.locator('#v4Panel .media496-fold').filter({has:page.locator('summary',{hasText:'Tratamento de imagem'})});if(!await filterFold.evaluate(e=>e.open))await filterFold.locator('summary').click();await page.locator('#v4Panel').getByRole('button',{name:'Cinema',exact:true}).click();await page.locator('#v4Panel').getByRole('button',{name:'P&B',exact:true}).click();assert.equal((await currentChapter()).composition.layers.find(l=>l.type==='image').mediaFilter.saturation,0);assert.equal((await currentChapter()).composition.layers.find(l=>l.type==='image').mediaFilter.warmth,0);const framingFold=page.locator('#v4Panel .media496-fold').filter({has:page.locator('summary',{hasText:'Enquadramento'})});if(!await framingFold.evaluate(e=>e.open))await framingFold.locator('summary').click();await page.locator('#editor-fit').selectOption('fill');assert.equal((await currentChapter()).composition.layers.find(l=>l.type==='image').fit,'fill');await page.locator('#editor-target').selectOption('image');await page.locator('#imageFile').setInputFiles({name:'teste.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('aurora-studio-v1')).projects.at(-1).chapters[0].image.startsWith('studio-image:'),null,{timeout:10000});
 await visible('#media img');
 await drag('#media img',-20,18,.9,.1);
 assert((await currentChapter()).nativeEdits.image.x<0);
 await keyPress('Delete');assert.equal((await currentChapter()).image,'');await keyPress('Control+z');assert((await currentChapter()).image.startsWith('studio-image:'));
 await tab('media');
 const mp4=Buffer.from('AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMxbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAAZAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAlx0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAAZAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAACAAAAAgAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAGQAAAAAAABAAAAAAHUbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAEABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABf21pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAT9zdGJsAAAAv3N0c2QAAAAAAAAAAQAAAK9hdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAACAAIABIAAAASAAAAAAAAAABFUxhdmM2MS4xOS4xMDEgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANWF2Y0MBZAAK/+EAGGdkAAqs2UlsBEAAAAMAQAAAAwKDxIllgAEABmjr48siwP34+AAAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAA5CAAAAAAAAAAYc3R0cwAAAAAAAAABAAAAAgAACAAAAAAUc3RzcwAAAAAAAAABAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAAAAgAAAAEAAAAcc3RzegAAAAAAAAAAAAAAAgAAAs0AAAANAAAAFHN0Y28AAAAAAAAAAQAAA2EAAABhdWR0YQAAAFltZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAACxpbHN0AAAAJKl0b28AAAAcZGF0YQAAAAEAAAAATGF2ZjYxLjcuMTAzAAAACGZyZWUAAALibWRhdAAAAq0GBf//qdxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjQgcjMxMDggMzFlMTlmOSAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjMgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0xIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMTMgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MyBiX3B5cmFtaWQ9MiBiX2FkYXB0PTEgYl9iaWFzPTAgZGlyZWN0PTEgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj01IHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NDAgcmM9Y3JmIG1idHJlZT0xIGNyZj0yMy4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAAAGGWIhAAQ//7mwPmWWFot8/VxVslsc+7vgQAAAAlBmiFsQ//+q4A=','base64');
 await page.locator('#videoFile').setInputFiles({name:'qa.mp4',mimeType:'video/mp4',buffer:mp4});
 await page.waitForFunction(()=>{const d=JSON.parse(localStorage.getItem('aurora-studio-v1'));return d.projects[d.active].chapters[0].video.startsWith('studio-video:')},{},{timeout:15000});
 await visible('#media video');await page.waitForFunction(()=>document.querySelector('#media video')?.videoWidth>0);
 await drag('#media video',-20,18,.9,.1);assert((await currentChapter()).nativeEdits.video.x<0);
 await keyPress('Delete');assert.equal((await currentChapter()).video,'');await keyPress('Control+z');assert((await currentChapter()).video.startsWith('studio-video:'));
 console.log('PASS imagem livre, filtro, novos botões, formas, fundo e edição direta; imagem e MP4 nativos');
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
 await drag('#v4Stage [data-layer-id=qa-image]',-30,15);
 assert((await layer('qa-image')).x<before.layers[0].x);
 await keyPress('Control+z');assert.deepEqual(await layer('qa-image'),before.layers[0]);
 await drag('#v4Stage [data-layer-id=qa-button]',30,-15);
 assert((await layer('qa-button')).x>before.layers[2].x);
 await keyPress('Delete');assert(!(await layer('qa-button')));
 await keyPress('Control+z');assert(await layer('qa-button'));
 console.log('PASS objetos em composições antigas: imagem, botão, Delete e desfazer');
 await tab('design',true);await page.locator('#v4Stage [data-layer-id=qa-text]').click();assert.equal(await page.locator('#editor-target').inputValue(),'qa-text');assert.equal(await page.locator('.inspector-tabs [aria-selected=true]').getAttribute('data-tab'),'content');
 await page.locator('#editor-text').fill('Texto QA atualizado');
 await chooseFont('Georgia');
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
 await tab('content',true);assert.equal(await page.locator('.studio-text-model').count(),41);
 console.log('PASS navegação mobile e ausência de modo clássico');
 const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 await page.locator('#v4Stage [data-layer-id=qa-text]').scrollIntoViewIfNeeded();
 const touchBox=await page.locator('#v4Stage [data-layer-id=qa-text]').boundingBox();const x=touchBox.x+touchBox.width/2,y=touchBox.y+touchBox.height/2;const beforeTouch=await layer('qa-text');
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+20,y:y+10}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert((await layer('qa-text')).x>beforeTouch.x);console.log('PASS movimento por toque em viewport mobile');
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false,maxTouchPoints:1});
 await page.setViewportSize({width:1440,height:1000});
 await click('#studioRailModels');await visible('#templateDialog[open]');
 await page.locator('#templateList .gallery-template').filter({hasText:'Tela vazia'}).click();
 assert.equal((await currentChapter()).composition.enabled,true);assert.equal((await currentChapter()).composition.layers.length,0);
 await openShapes();await page.locator('#v4Panel').getByRole('button',{name:'Retângulo',exact:true}).click();
 const one=(await currentChapter()).composition.layers[0].id;
 await page.locator('#v4Panel').getByRole('button',{name:'Círculo',exact:true}).click();
 const two=(await currentChapter()).composition.layers[1].id;
 await page.locator('#v4Stage [data-layer-id="'+one+'"]').click();
 await page.locator('#v4Stage [data-layer-id="'+two+'"]').click({modifiers:['Shift']});
 await page.locator('#studio46Context').getByRole('button',{name:'Agrupar (2)',exact:true}).click();
 assert((await layer(one)).group);assert.equal((await layer(one)).group,(await layer(two)).group);
 const x1=(await layer(one)).x,x2=(await layer(two)).x;
 await page.locator('#v4Stage [data-layer-id="'+one+'"]').click();
 await keyPress('ArrowRight');assert((await layer(one)).x>x1);assert((await layer(two)).x>x2);
 await page.locator('#studio46Context').getByRole('button',{name:'Desagrupar',exact:true}).click();assert.equal((await layer(one)).group,'');
 await page.locator('#v4Panel #editor-shapeFill').evaluate(e=>{e.value='#c95b3b';e.dispatchEvent(new Event('change',{bubbles:true}))});
 await page.locator('#studio46Context').getByRole('button',{name:'Copiar estilo',exact:true}).click();
 await page.locator('#v4Stage [data-layer-id="'+two+'"]').click();
 await page.locator('#studio46Context').getByRole('button',{name:'Colar estilo',exact:true}).click();assert.equal((await layer(two)).fill,'#c95b3b');
 await page.locator('#studio46Tools').getByRole('button',{name:'Marca',exact:true}).click();
 await page.locator('#editor-brand-0').evaluate(e=>{e.value='#eab308';e.dispatchEvent(new Event('change',{bubbles:true}))});assert.equal((await active()).brandColors[0],'#eab308');await page.locator('dialog[open]').getByRole('button',{name:'Fechar',exact:true}).click();
 await page.locator('#studio46Tools').getByRole('button',{name:'−',exact:true}).click();assert.equal(await page.locator('#preview').evaluate(e=>e.style.width),'75%');
 await page.locator('#studio46Tools').getByRole('button',{name:'Ajustar à tela',exact:true}).click();assert.equal(await page.locator('#preview').evaluate(e=>e.style.width),'100%');
 await tab('design');await page.locator('#editor-backgroundStyle').selectOption('radial');
 await click('#uxHeaderPreview');await visible('.studio-preview-dialog[open] iframe');const preview=page.frameLocator('.studio-preview-dialog iframe');
 await preview.locator('.scene[data-composer] .v4-artboard').waitFor({state:'visible'});assert.equal(await preview.locator('.v4-layer[data-type=shape]').count(),2);
 assert((await preview.locator('.v4-artboard').evaluate(e=>e.style.background)).includes('radial-gradient'));
 await page.locator('.studio-preview-dialog').getByRole('button',{name:'Voltar à edição'}).click();
 await exportCheck('radial-gradient',true);
 const zip=await download('zip');const zipContents=execFileSync('python3',['-c','import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(z.read("index.html").decode())',await zip.path()],{encoding:'utf8',maxBuffer:20*1024*1024});assert(zipContents.includes('radial-gradient'));assert(zipContents.includes(one));
 await click('#uxExportOpen');await page.locator('input[name=uxFormat][value=pdf]').check();await click('#uxExportGo');await visible('#pdfDialog[open]');
 const popup=page.waitForEvent('popup');await click('#generatePdf');const pdfPage=await popup;await pdfPage.locator('.pdf-toolbar button:enabled').waitFor({timeout:30000});
 assert.equal(await pdfPage.locator('.scene[data-composer] .v4-layer[data-type=shape]').count(),2);assert((await pdfPage.locator('.v4-artboard').evaluate(e=>e.style.background)).includes('radial-gradient'));
 const pdf=await pdfPage.pdf({preferCSSPageSize:true,printBackground:true});assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert(pdf.length>1000);await pdfPage.close();
 console.log('PASS tela vazia, agrupamento e movimento conjunto, copiar estilo, marca, zoom, prévia real, ZIP íntegro e PDF');
 // Full backup round trip with new properties, mobile geometry and archived MP4.
 await page.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k)),p=d.projects[d.active],c=p.chapters[0];p.design.desktopFocusY=73;p.design.headingWeight=900;c.buttonLayout.action.mobile={mode:'free',x:31,y:69};c.designOverrides={...c.designOverrides,headingWeight:900};localStorage.setItem(k,JSON.stringify(d))},key);await page.goto(base+'?editor=1');await visible('#v4Stage');
 const raw=await active();
 const event=page.waitForEvent('download');await page.locator('#backupProject').evaluate(e=>e.click());const backup=await event;assert.match(backup.suggestedFilename(),/\.aurora$/);
 const backupBody=JSON.parse(await readFile(await backup.path(),'utf8'));assert.equal(backupBody.project.design.desktopFocusY,73);
 await page.locator('#backupFile').setInputFiles(await backup.path());
 await page.waitForFunction(({id,key})=>{const d=JSON.parse(localStorage.getItem(key));return d.projects[d.active].id!==id},{id:raw.id,key});
 const imported=await active();assert.equal(imported.design.desktopFocusY,73);assert.equal(imported.design.headingWeight,900);assert.equal(imported.chapters[0].designOverrides.headingWeight,900);assert.equal(imported.chapters[0].buttonLayout.action.mobile.x,31);assert.deepEqual(imported.chapters[0].composition,raw.chapters[0].composition);assert.deepEqual(imported.brandColors,raw.brandColors);assert.deepEqual(imported.chapters[0].backgroundStyle,raw.chapters[0].backgroundStyle);
 // Reject a malformed backup, keeping current project intact.
 const countBefore=(await data()).projects.length;
 await page.locator('#backupFile').setInputFiles({name:'invalid.aurora',mimeType:'application/json',buffer:Buffer.from('{"format":"aurora-studio","version":1,"project":{},"videos":[]}')});
 await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Não foi possível importar'));
 assert.equal((await data()).projects.length,countBefore);
 await tab('layout');await page.locator('#editor-target').selectOption(one);
 await page.locator('#v4Panel').getByRole('button',{name:'↔',exact:true}).click();const aligned=await layer(one);assert(Math.abs(aligned.x+aligned.w/2-50)<1);
 console.log('PASS backup e importação preservam estilos, foco, marca, geometria; rejeição de backup inválido e alinhamento');
 // Brand image upload and insertion into free composition.
 await page.locator('#studio46Tools').getByRole('button',{name:'Marca',exact:true}).click();
 await page.locator('#logoFile').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(k=>{const d=JSON.parse(localStorage.getItem(k));return d.projects[d.active].logo?.startsWith('data:image/png')},key);
 await page.locator('dialog[open]').getByRole('button',{name:'Inserir logotipo na arte',exact:true}).click();
 assert((await currentChapter()).composition.layers.some(l=>l.name==='Logotipo'&&l.src.startsWith('data:image/png')));
 await tab('motion');await page.locator('#v4Panel .studio46-motion[data-motion=slide]').locator('..').click();assert.equal((await currentChapter()).creative.motion,'slide');
 await page.locator('#editor-duration').evaluate(e=>{e.value='1.5';e.dispatchEvent(new Event('change',{bubbles:true}))});assert.equal((await currentChapter()).creative.duration,1.5);
 await page.emulateMedia({reducedMotion:'no-preference'});await page.locator('#v4Panel').getByRole('button',{name:'Reproduzir prévia',exact:true}).click();
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.locator('#studio46Chapters').getByRole('button',{name:'+ Capítulo',exact:true}).click();assert.equal((await active()).chapters.length,2);
 await page.locator('#studio46Chapters .studio46-chapter').first().click();await click('.inspector-tabs [data-tab=buttons]');await visible('#v4Panel');assert.equal(await page.locator('#editor-target').count(),0);
 await page.locator('#v4Panel').getByRole('button',{name:'+ Adicionar botão',exact:true}).click();
 const navId=(await currentChapter()).composition.layers.at(-1).id;
 await page.locator('#editor-destination').selectOption('chapter');await page.locator('#editor-chapter').selectOption('1');
 assert.equal((await layer(navId)).target,1);
 await click('#uxHeaderPreview');await visible('.studio-preview-dialog[open] iframe');const navFrame=page.frameLocator('.studio-preview-dialog iframe');const navLink=navFrame.locator('[data-layer-id="'+navId+'"] a');await navLink.waitFor();assert.equal(await navLink.getAttribute('href'),'#scene-1');await navLink.click();await page.locator('.studio-preview-dialog').getByRole('button',{name:'Voltar à edição'}).click();
 await page.locator('#editor-destination').selectOption('link');await page.locator('#editor-link').fill('https://example.com/aurora');await page.locator('#editor-link').blur();assert.equal((await layer(navId)).link,'https://example.com/aurora');
 const navFile=await download('html'),navHtml=await readFile(await navFile.path(),'utf8');assert(navHtml.includes('href="https://example.com/aurora"'));
 console.log('PASS logotipo PNG na arte, configurações de animação e destinos de botões');
 // Reopen a throwaway project with actual local H.264 and preserve an archived reference.
 await page.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k));const i=d.projects.findIndex(p=>p.chapters[0].video?.startsWith('studio-video:'));if(i<0)throw Error('QA video fixture missing');d.active=i;const c=d.projects[i].chapters[0];c.archivedComposition={enabled:false,background:'#0b1f16',layers:[{id:'archived-video',type:'video',src:c.video}]};localStorage.setItem(k,JSON.stringify(d))},key);await page.goto(base+'?editor=1');await visible('#media video');
 const beforeMP4=await currentChapter();const vidBackupEvent=page.waitForEvent('download');await page.locator('#backupProject').evaluate(e=>e.click());const vidBackup=await vidBackupEvent;const vidRaw=JSON.parse(await readFile(await vidBackup.path(),'utf8'));assert(vidRaw.videos.some(v=>v.id===beforeMP4.video));
 await page.locator('#backupFile').setInputFiles(await vidBackup.path());await page.waitForFunction(({key,id})=>{const d=JSON.parse(localStorage.getItem(key));return d.projects[d.active].id!==id},{key,id:vidRaw.project.id});
 const afterMP4=await currentChapter();assert.notEqual(afterMP4.video,beforeMP4.video);assert.equal(afterMP4.archivedComposition.layers[0].src,afterMP4.video);
 await click('#uxExportOpen');await page.locator('input[name=uxFormat][value=pdf]').check();await click('#uxExportGo');await visible('#pdfDialog[open]');
 const mp4Popup=page.waitForEvent('popup');await click('#generatePdf');const mp4PDF=await mp4Popup;await mp4PDF.locator('.pdf-toolbar button:enabled').waitFor({timeout:30000});
 assert((await mp4PDF.locator('.scene img.art').first().getAttribute('src')).startsWith('data:image/jpeg'));
 assert.notEqual(await mp4PDF.locator('.scene img.art').first().evaluate(e=>e.style.translate),'');
 const videoPdf=await mp4PDF.pdf({preferCSSPageSize:true,printBackground:true});assert.equal(videoPdf.subarray(0,5).toString(),'%PDF-');await mp4PDF.close();
 console.log('PASS backup MP4 arquivado, reimportação IndexedDB e fotograma no PDF');



 // 4.7: isolated blank composition and real exports, with existing projects untouched.
 const before47=await data();
 await click('#studioRailModels');await visible('#templateDialog[open]');
 await page.locator('#templateList .gallery-template').filter({hasText:'Tela vazia'}).click();
 await visible('#studio47Palette');
 const palette=page.locator('#studio47Palette');
 const color=async hex=>{await page.locator('#studio47Hex').fill(hex);await page.locator('#studio47Hex').press('Enter')};
 const setProp=async name=>page.locator('#studio47Property').selectOption(name);
 assert.equal(await page.locator('#studio47Property').inputValue(),'background');
 assert((await palette.locator('[data-color]').count())>=97);
 await color('#234567');assert.equal((await currentChapter()).composition.background,'#234567');
 await page.locator('#studio47Favorite').click();assert((await active()).quickColors.favorites.includes('#234567'));
 await page.locator('#studio46Chapters').getByRole('button',{name:'+ Capítulo',exact:true}).click();assert.equal((await active()).chapters.length,2);await page.locator('#studio46Chapters .studio46-chapter').first().click();
 await page.locator('#studio47Batch').check();await color('#456789');assert.equal((await active()).chapters[1].designOverrides.bgColor,'#456789');assert.equal((await currentChapter()).composition.background,'#456789');
 assert((await active()).quickColors.recent.includes('#456789'));
 await openShapes();await page.locator('#v4Panel').getByRole('button',{name:'Retângulo',exact:true}).click();
 const shape47=(await currentChapter()).composition.layers[0].id;
 assert.equal(await page.locator('#studio47Property').inputValue(),'fill');
 await color('#123456');assert.equal((await layer(shape47)).fill,'#123456');
 await setProp('border');await color('#abcdef');assert.equal((await layer(shape47)).borderColor,'#abcdef');assert((await layer(shape47)).border>0);
 await page.locator('#studio47Opacity').evaluate(e=>{e.value='65';e.dispatchEvent(new Event('change',{bubbles:true}))});assert.equal((await layer(shape47)).opacity,65);
 await setProp('fill');await palette.locator('[data-color=transparent]').click();assert.equal((await layer(shape47)).fill,'transparent');assert.equal((await layer(shape47)).opacity,65);
 await keyPress('Control+z');assert.equal((await layer(shape47)).fill,'#123456');await keyPress('Control+y');assert.equal((await layer(shape47)).fill,'transparent');
 await page.locator('#v4Stage [data-layer-id="'+shape47+'"]').click();await page.locator('#studio47Property').selectOption('fill');await color('#123456');
 await click('.inspector-tabs [data-tab=content]');await click('#studioAddText');
 const text47=(await currentChapter()).composition.layers.at(-1).id;
 await setProp('color');await color('#deba45');assert.equal((await layer(text47)).color,'#deba45');
 await setProp('highlight');await color('#19382e');assert.equal((await layer(text47)).highlight,'#19382e');
 await click('.inspector-tabs [data-tab=buttons]');await page.locator('#v4Panel').getByRole('button',{name:'+ Adicionar botão',exact:true}).click();
 const button47=(await currentChapter()).composition.layers.at(-1).id;
 await setProp('fill');await color('#cab123');assert.equal((await layer(button47)).fill,'#cab123');
 await setProp('color');await color('#000001');assert.equal((await layer(button47)).color,'#000001');
 // Stub the browser-only eyedropper; the real browser picker is still invoked by the production UI.
 await page.evaluate(()=>{window.EyeDropper=class{async open(){return {sRGBHex:'#123abc'}}}});
 await page.locator('#studio47EyeDropper').click();await page.waitForFunction(({key,id})=>{const d=JSON.parse(localStorage.getItem(key));return d.projects[d.active].chapters[0].composition.layers.find(l=>l.id===id).color==='#123abc'},{key,id:button47});
 await click('#uxHeaderPreview');await visible('.studio-preview-dialog[open] iframe');const frame47=page.frameLocator('.studio-preview-dialog iframe');
 assert.equal(await frame47.locator('[data-layer-id="'+shape47+'"] .v4-content').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(18, 52, 86)');
 assert.equal(await frame47.locator('[data-layer-id="'+text47+'"] .v4-content').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(25, 56, 46)');
 assert.equal(await frame47.locator('[data-layer-id="'+button47+'"] .v4-content').evaluate(e=>getComputedStyle(e).color),'rgb(18, 58, 188)');
 await page.locator('.studio-preview-dialog').getByRole('button',{name:'Voltar à edição'}).click();
 await exportCheck('#123abc',true);
 const zip47=await download('zip');const z47=execFileSync('python3',['-c','import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(z.read("index.html").decode())',await zip47.path()],{encoding:'utf8',maxBuffer:20*1024*1024});assert(z47.includes('#123abc'));
 await click('#uxExportOpen');await page.locator('input[name=uxFormat][value=pdf]').check();await click('#uxExportGo');await visible('#pdfDialog[open]');
 const p47=page.waitForEvent('popup');await click('#generatePdf');const pdf47=await p47;await pdf47.locator('.pdf-toolbar button:enabled').waitFor({timeout:30000});assert.equal(await pdf47.locator('[data-layer-id="'+button47+'"] .v4-content').evaluate(e=>getComputedStyle(e).color),'rgb(18, 58, 188)');const bytes47=await pdf47.pdf({preferCSSPageSize:true,printBackground:true});assert.equal(bytes47.subarray(0,5).toString(),'%PDF-');await pdf47.close();
 await page.locator('#studio46Chapters .studio46-chapter').nth(1).click();await page.locator('#headline').click();await color('#abcdef');assert.equal((await active()).chapters[1].designOverrides.titleColor,'#abcdef');await setProp('highlight');await color('#ab2345');assert.equal((await active()).chapters[1].nativeEdits.title.highlight,'#ab2345');
 const q47=(await active()).quickColors;await page.reload();await visible('#studio47Palette');assert.deepEqual((await active()).quickColors,q47);
 const old47=await data();for(const old of before47.projects){const found=old47.projects.find(p=>p.id===old.id);assert(found,'existing project must remain');}
 console.log('PASS 4.7 paleta de 96 cores, fundo, favoritos, recentes, borda, opacidade, transparência, undo/redo, texto, destaque, botão, conta-gotas simulado, prévia, HTML, ZIP, PDF e persistência');

 // Campaign gallery: search, category filters, all ten independent projects, real preview and export.
 const beforeCampaigns=await data();
 await click('#studioRailModels');await visible('#templateDialog[open]');
 assert.equal(await page.locator('.campaign-card:visible').count(),10);
 assert.equal(await page.locator('#studioRailModels').getAttribute('aria-label'),'Modelos editáveis');
 assert.equal(await page.locator('#fgTemplates').textContent(),'Modelos editáveis');
 assert.equal(await page.locator('.gallery-info strong').filter({hasText:/^(Atlas de Aurora|Memórias|Em branco|Atelier No\. 01|Maison \/ Édition|Forma & Matéria)$/}).count(),0);
 await page.locator('.campaign-filters').getByRole('button',{name:'Portfólio',exact:true}).click();
 assert.equal(await page.locator('.campaign-card:visible').count(),3);
 await page.locator('#campaignSearch').fill('Creative Archive');
 assert.equal(await page.locator('.campaign-card:visible').count(),1);
 await page.locator('.campaign-preview[aria-label="Prévia Creative Archive"]').click();
 assert.equal(await page.locator('#campaignDetail .campaign-artwork').count(),3);
 await page.locator('#campaignDetail').getByRole('button',{name:'Usar esta campanha'}).click();
 assert.equal((await active()).name,'Creative Archive');
 assert.equal((await active()).chapters.length,3);assert.equal((await active()).brandColors.length,5);
 assert((await active()).chapters.every(c=>c.composition.enabled&&c.composition.layers.some(l=>l.type==='button')&&c.composition.layers.some(l=>l.type==='text')));
 await visible('#v4Stage [data-type=text]');
 await click('#uxHeaderPreview');await visible('.studio-preview-dialog[open] iframe');
 assert.equal(await page.frameLocator('.studio-preview-dialog iframe').locator('.scene[data-composer]').count(),3);
 await page.locator('.studio-preview-dialog').getByRole('button',{name:'Voltar à edição'}).click();
 await exportCheck('PORTFOLIO',true);

 // Print the actual three-page Creative Archive model. Use local copies of its
 // packaged photos instead of the live deployment during isolated CI.
 const archiveProject=await active(),archiveSources={};
 for(const c of archiveProject.chapters)for(const l of c.composition.layers)if(l.type==='image'&&/^studio-assets\/.*\.jpg$/.test(l.src)&&!archiveSources[l.src])archiveSources[l.src]='data:image/jpeg;base64,'+(await readFile(l.src)).toString('base64');
 // Embed the exact bundled photographs to exercise the same renderer without external requests.
 await page.evaluate(({key,sources})=>{const d=JSON.parse(localStorage.getItem(key));for(const c of d.projects[d.active].chapters)for(const l of c.composition.layers)if(sources[l.src])l.src=sources[l.src];localStorage.setItem(key,JSON.stringify(d))},{key,sources:archiveSources});
 await page.reload();await visible('#studio47Palette');
 await click('#uxExportOpen');await page.locator('input[name=uxFormat][value=pdf]').check();await click('#uxExportGo');await visible('#pdfDialog[open]');
 const archivePopup=page.waitForEvent('popup');await click('#generatePdf');const archivePDF=await archivePopup;
 try{await archivePDF.locator('.pdf-toolbar button:enabled').waitFor({timeout:45000})}catch(e){console.error('PDF preparation status:',await page.locator('#status').textContent());throw e}
 for(const media of ['screen','print']){
  await archivePDF.emulateMedia({media});
  const boxes=await archivePDF.locator('.scene[data-composer]').evaluateAll(scenes=>scenes.map(s=>{
   const r=s.getBoundingClientRect(),a=s.querySelector('.v4-artboard'),b=a.getBoundingClientRect();
   return {scene:[r.width,r.height],art:[b.width,b.height],offset:[b.left-r.left,b.top-r.top],transform:getComputedStyle(a).transform,children:s.children.length};
  }));
  assert.equal(boxes.length,3);
  for(const b of boxes){assert.deepEqual(b.scene,[1280,720]);assert.deepEqual(b.art,[1280,720]);assert.deepEqual(b.offset,[0,0]);assert.equal(b.transform,'none');assert.equal(b.children,1)}
 }
 const archivePath='/tmp/aurora-creative-archive-regression.pdf';
 const archiveBytes=await archivePDF.pdf({path:archivePath,preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false,margin:{top:0,right:0,bottom:0,left:0}});
 assert.equal(archiveBytes.subarray(0,5).toString(),'%PDF-');
 const info=execFileSync('pdfinfo',[archivePath],{encoding:'utf8'});
 assert.match(info,/Pages:\s+3\b/);assert.match(info,/Page size:\s+960 x 540 pts/);
 // Rasterize the resulting PDF, not merely the HTML. Check the actual paper edges
 // for background colour on pages 2 and 3. These locations are outside the design's
 // text and photo objects, so black strips, missing content and page fragmentation fail.
 const proof=execFileSync('python3',['-c',[
 'import subprocess,sys',
 'path=sys.argv[1]',
 'def sample(page,coords,expected):',
 '    raw=subprocess.check_output(["pdftoppm","-f",str(page),"-l",str(page),"-r","36","-singlefile",path])',
 '    magic,dim,maxval,pixels=raw.split(b"\\n",3)',
 '    assert magic==b"P6" and maxval==b"255"',
 '    w,h=map(int,dim.split()); assert (w,h)==(480,270),(w,h)',
 '    for x,y in coords:',
 '        i=(int(y*h)*w+int(x*w))*3; rgb=tuple(pixels[i:i+3])',
 '        assert all(abs(a-b)<=12 for a,b in zip(rgb,expected)),(page,x,y,rgb,expected)',
 'sample(2,[(.01,.01),(.98,.01),(.01,.98),(.98,.98)],(244,240,232))',
 'sample(3,[(.01,.01),(.98,.01),(.01,.98),(.98,.98)],(32,86,164))',
 'print("PASS PDF rasterizado: 3 páginas 16:9, cores corretas nas bordas sem faixas pretas")'
 ].join('\n'),archivePath],{encoding:'utf8'});console.log(proof.trim());
 await archivePDF.close();
 console.log('PASS PDF full-bleed: Creative Archive com geometria exata e 3 páginas completas');

 for(const name of ['Raw Portfolio','Red Pitch Deck','Monochrome Photo','Form System','Street Motion','Maison Élégance','Nexo Launch','Terra Escape','Pulse Live']){
  await click('#studioRailModels');await visible('#templateDialog[open]');
  await page.locator('#campaignSearch').fill(name);
  await page.getByRole('button',{name:'Usar campanha '+name,exact:true}).click();
  const p=await active();assert.equal(p.name,name);assert.equal(p.chapters.length,3);
  assert(p.chapters.every(c=>c.composition.enabled&&c.composition.layers.length>=4&&c.composition.layers.length<=80&&c.composition.layers.some(l=>l.type==='text')&&c.composition.layers.some(l=>l.type==='button')),name+' should have editable text, CTA and at least four objects in each chapter');
  assert.equal(await page.locator('#v4Stage .v4-layer').count(),p.chapters[0].composition.layers.length);
 }
 const afterCampaigns=await data();assert.equal(afterCampaigns.projects.length,beforeCampaigns.projects.length+10);
 for(const p of beforeCampaigns.projects){assert.deepEqual(afterCampaigns.projects.find(x=>x.id===p.id),p)}
 console.log('PASS 10 projetos completos, 30 capítulos, filtros, busca, prévias reais, identidade, exportação e preservação de projetos');

 // 4.8 Creative Freedom: independent composition fixture.
 await click('#studioRailModels');await visible('#templateDialog[open]');
 await page.locator('#templateList .gallery-template').filter({hasText:'Tela vazia'}).click();
 await visible('#studio47Palette');
 await openShapes();await page.locator('#v4Panel').getByText('Elementos editoriais',{exact:true}).click();
 await page.locator('#v4Panel').getByRole('button',{name:'Estrela',exact:true}).click();
 const star48=(await currentChapter()).composition.layers.at(-1).id;assert.equal((await layer(star48)).mask,'custom');assert.equal((await layer(star48)).points.length,10);
 await click('.inspector-tabs [data-tab=content]');await click('#studioAddText');
 const text48=(await currentChapter()).composition.layers.at(-1).id;
 await page.locator('#editor-textEffect').selectOption('outline');assert.equal((await layer(text48)).textEffect.kind,'outline');
 await page.locator('#editor-effectColor').fill('#123abc');await page.locator('#editor-effectColor').dispatchEvent('change');assert.equal((await layer(text48)).textEffect.color,'#123abc');
 await click('.inspector-tabs [data-tab=motion]');await page.locator('#editor-objectMotion').selectOption('slide');
 assert.equal((await layer(text48)).objectMotion.kind,'slide');
 assert.equal(await page.locator('#v4Stage [data-layer-id="'+text48+'"]').getAttribute('data-object-motion'),'slide');
 await page.locator('#studio46Context').getByRole('button',{name:'Copiar estilo',exact:true}).click();
 await click('.inspector-tabs [data-tab=content]');await click('#studioAddText');
 const textCopy48=(await currentChapter()).composition.layers.at(-1).id;
 await page.locator('#studio46Context').getByRole('button',{name:'Colar estilo',exact:true}).click();
 assert.deepEqual((await layer(textCopy48)).textEffect,(await layer(text48)).textEffect);assert.deepEqual((await layer(textCopy48)).objectMotion,(await layer(text48)).objectMotion);
 await click('.inspector-tabs [data-tab=media]');const libraryFold=page.locator('#v4Panel .studio500-fold').filter({has:page.locator('summary',{hasText:/^Biblioteca$/})});if(!await libraryFold.evaluate(e=>e.open))await libraryFold.locator('summary').click();await page.locator('#v4Panel').getByRole('button',{name:'Composições fotográficas',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Tríptico',exact:true}).click();
 assert.equal((await currentChapter()).composition.layers.filter(l=>l.name==='Foto / Tríptico').length,3);
 await click('.inspector-tabs [data-tab=media]');
 const choose48=page.waitForEvent('filechooser');await page.locator('#v4Panel').getByRole('button',{name:'Imagem',exact:true}).click();await (await choose48).setFiles({name:'indexed.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(({key})=>{const d=JSON.parse(localStorage.getItem(key));return d.projects[d.active].chapters[0].composition.layers.some(l=>l.src?.startsWith('studio-image:'))},{key});
 const img48=(await currentChapter()).composition.layers.find(l=>l.src?.startsWith('studio-image:'));
 await page.reload();await visible('#studio47Palette');await page.waitForFunction(id=>{const img=document.querySelector('#v4Stage [data-layer-id="'+id+'"] img');return img?.complete&&img.naturalWidth>0},img48.id);
 assert.equal(await page.locator('#studio46Chapters .studio48-thumb .v4-layer').count(),(await currentChapter()).composition.layers.length);
 const bk48Event=page.waitForEvent('download');await page.locator('#backupProject').evaluate(e=>e.click());const bk48=await bk48Event;const bk48Raw=JSON.parse(await readFile(await bk48.path(),'utf8'));assert(bk48Raw.images.some(x=>x.id===img48.src&&x.data.startsWith('data:image/')));
 await page.locator('#backupFile').setInputFiles(await bk48.path());await page.waitForFunction(({key,id})=>{const d=JSON.parse(localStorage.getItem(key));return d.projects[d.active].id!==id},{key,id:bk48Raw.project.id});
 const imported48=(await currentChapter()).composition.layers.find(l=>l.id===img48.id);assert(imported48.src.startsWith('studio-image:')&&imported48.src!==img48.src);
 await exportCheck('data:image/png',true);
 const z48=await download('zip');assert(execFileSync('python3',['-c','import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(z.namelist())',await z48.path()],{encoding:'utf8'}).includes('media/image-'));
 await page.locator('#studio46Tools').getByRole('button',{name:'Formato',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Post',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Aplicar formato',exact:true}).click();
 assert.deepEqual((await active()).canvasFormat,{w:1080,h:1080});
 const ratio48=await page.locator('#preview').evaluate(e=>e.getBoundingClientRect().width/e.getBoundingClientRect().height);assert(Math.abs(ratio48-1)<.02);
 await page.locator('#studio46Tools').getByRole('button',{name:'Marca',exact:true}).click();await page.locator('#editor-brand-role-bgColor').fill('#234567');await page.locator('#editor-brand-role-bgColor').dispatchEvent('change');page.once('dialog',d=>d.accept());await page.getByRole('dialog').getByRole('button',{name:'Aplicar identidade a todos os capítulos',exact:true}).click();
 assert.equal((await currentChapter()).composition.background,'#234567');
 for(const format of ['png','jpg']){
  let result;try{result=await download(format)}catch(e){console.error('Raster export status:',await page.locator('#status').textContent());throw e}
  const bytes=await readFile(await result.path());
  assert(format==='png'?bytes.subarray(1,4).toString()==='PNG':bytes[0]===255&&bytes[1]===216);
  const pixels=await page.evaluate(async ({data,type})=>{const b=await(await fetch('data:image/'+type+';base64,'+data)).blob();const im=await createImageBitmap(b);const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {size:[im.width,im.height],edge:[...ctx.getImageData(2,2,1,1).data]}},{data:bytes.toString('base64'),type:format==='jpg'?'jpeg':'png'});
  assert.deepEqual(pixels.size,[1080,1080]);assert(pixels.edge.slice(0,3).every((v,i)=>Math.abs(v-[35,69,103][i])<12),JSON.stringify(pixels));
 }
 await click('#uxExportOpen');await page.locator('input[name=uxFormat][value=pdf]').check();await click('#uxExportGo');await visible('#pdfDialog[open]');
 const pop48=page.waitForEvent('popup');await click('#generatePdf');const pdf48=await pop48;await pdf48.locator('.pdf-toolbar button:enabled').waitFor({timeout:30000});const path48='/tmp/aurora-square.pdf';await pdf48.pdf({path:path48,preferCSSPageSize:true,printBackground:true});assert.match(execFileSync('pdfinfo',[path48],{encoding:'utf8'}),/Page size:\s+810 x 810 pts/);await pdf48.close();
 console.log('PASS 4.8 elementos, efeitos, animação individual, estilo completo, fotos, IndexedDB, backup, HTML/ZIP, miniaturas, marca, canvas quadrado, PNG/JPG e PDF');
 // Actual chapter destinations after move, duplicate and delete.
 await click('#studioRailModels');await visible('#templateDialog[open]');await page.getByRole('button',{name:'Usar campanha Red Pitch Deck',exact:true}).click();
 const beforeNav48=await active();const a48=beforeNav48.chapters[0],target48=beforeNav48.chapters[1].name;assert.equal(a48.composition.layers.find(l=>l.type==='button').target,1);
 await page.locator('#studio46Chapters .studio46-chapter').nth(1).click();await page.locator('#down').evaluate(e=>e.click());
 const afterNav48=await active();assert.equal(afterNav48.chapters[afterNav48.chapters[0].composition.layers.find(l=>l.type==='button').target].name,target48);
 console.log('PASS 4.8 destinos dos botões após reordenar capítulos');


 // Shift selection with native and freely positioned objects on the same chapter.
 await page.locator('#new').evaluate(e=>e.click());await visible('#headline');
 await page.locator('#headline').click();await page.locator('#description').click({modifiers:['Shift']});
 assert.equal(await page.locator('#studioSelectionBox').getAttribute('data-selection-count'),'2');
 assert.equal(await page.locator('#preview .studio46-native-selected').count(),2);
 await page.locator('#description').click({modifiers:['Shift']});assert.equal(await page.locator('#studioSelectionBox').getAttribute('data-selection-count'),'1');
 await page.locator('#description').click({modifiers:['Shift']});await keyPress('Control+g');
 let mixed=await currentChapter();assert(mixed.nativeEdits.title.group);assert.equal(mixed.nativeEdits.title.group,mixed.nativeEdits.text.group);
 const nx=mixed.nativeEdits.title.x,ny=mixed.nativeEdits.text.x;
 await keyPress('ArrowRight');mixed=await currentChapter();assert(mixed.nativeEdits.title.x>nx&&mixed.nativeEdits.text.x>ny);
 await page.reload();await visible('#headline');await page.locator('#headline').click();assert.equal(await page.locator('#studioSelectionBox').getAttribute('data-selection-count'),'2');
 await keyPress('Control+Shift+g');mixed=await currentChapter();assert(!mixed.nativeEdits.title.group&&!mixed.nativeEdits.text.group);
 await openShapes();await page.locator('#v4Panel').getByRole('button',{name:'Retângulo',exact:true}).click();
 const free=(await currentChapter()).composition.layers.at(-1).id;
 await page.locator('#headline').click();await page.locator('#v4Stage [data-layer-id="'+free+'"]').click({modifiers:['Shift']});
 await page.locator('#studio46Context').getByRole('button',{name:'Agrupar (2)',exact:true}).click();
 mixed=await currentChapter();assert.equal(mixed.nativeEdits.title.group,mixed.composition.layers.find(l=>l.id===free).group);
 const oldNative=mixed.nativeEdits.title.x,oldFree=(await layer(free)).x;
 await keyPress('ArrowRight');assert((await currentChapter()).nativeEdits.title.x>oldNative);assert((await layer(free)).x>oldFree);
 await page.locator('#studio46Context').getByRole('button',{name:'Desagrupar',exact:true}).click();assert(!(await layer(free)).group);
 await keyPress('Escape');assert(await page.locator('#studioSelectionBox').isHidden());
 console.log('PASS 4.8.1 Shift selection, toggle, native and mixed grouping, keyboard movement, reload and ungroup');

 assert.deepEqual(errors,[]);
 console.log('RESULTADO: todos os testes concluídos');
} finally {await browser?.close();server.kill()}
