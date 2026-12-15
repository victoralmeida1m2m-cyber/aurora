import {chromium} from 'playwright';
import {spawn,execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8765/',key='aurora-studio-v1',server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<40;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(existsSync('/usr/bin/google-chrome')?{executablePath:'/usr/bin/google-chrome'}:{})});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,reducedMotion:'no-preference'});
 await ctx.route('**/*',r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const state=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const active=async()=>{const d=await state();return d.projects[d.active]};
 await p.goto(base);await p.locator('#projectGallery[open]').waitFor();const count=(await state()).projects.length;
 await p.locator('#fgNew').click();await p.locator('[data-kind=post]').click();await p.getByRole('textbox',{name:'Nome do projeto'}).fill('QA Flow');await p.locator('#studio600NewDialog').getByRole('button',{name:'Criar projeto',exact:true}).click();
 const created=await active();assert.equal(created.name,'QA Flow');assert.deepEqual(created.canvasFormat,{w:1080,h:1350});assert.equal((await state()).projects.length,count+1);
 const seed=await state();seed.projects[seed.active].chapters[0].composition.layers=[{id:'a',type:'shape',name:'Fundo',x:8,y:8,w:34,h:30,fill:'#19382E',opacity:100},{id:'b',type:'text',name:'Texto QA',text:'Aurora QA',font:'Arial',weight:700,color:'#C95B3B',x:45,y:8,w:45,h:20,size:5,opacity:100,objectMotion:{kind:'slide',duration:3,delay:0,repeat:'1'}},{id:'c',type:'shape',name:'Forma',x:50,y:50,w:30,h:30,fill:'#D8E2C8',opacity:100}];
 await p.evaluate(({k,d})=>localStorage.setItem(k,JSON.stringify(d)),{k:key,d:seed});await p.reload();if(await p.locator('#projectGallery').isVisible())await p.locator('#fgClose').click();
 const words=p.locator('#v4Stage [data-layer-id=b] .v4-words');
 await words.scrollIntoViewIfNeeded();
 const point=await words.evaluate(node=>{const range=document.createRange();range.selectNodeContents(node);const r=range.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]});
 await p.mouse.dblclick(...point,{delay:65});
 await p.locator('.studio-text-inline textarea').fill('Alteração temporária');
 await p.keyboard.press('Control+s');
 assert.equal((await active()).chapters[0].composition.layers[1].text,'Alteração temporária');
 await p.locator('#undoEdit').click();
 assert.equal((await active()).chapters[0].composition.layers[1].text,'Aurora QA');
 console.log('PASS double click across inspector reflow, save and undo');
 await p.locator('#v4Stage [data-layer-id=b]').click();await p.locator('#preview').focus();await p.keyboard.press('Shift+PageUp');
 const order=async()=> (await active()).chapters[0].composition.layers.map(x=>x.id).join('');
 assert.equal(await order(),'acb');await p.keyboard.press('Shift+PageDown');assert.equal(await order(),'abc');await p.keyboard.press('Control+Shift+PageDown');assert.equal(await order(),'bac');await p.keyboard.press('Control+z');assert.equal(await order(),'abc');
 await p.locator('#studio600Play').click();await p.waitForFunction(()=>document.querySelector('#v4Stage [data-layer-id=b] .v4-content').getAnimations().some(a=>a.currentTime>100));await p.locator('#studio600Play').click();
 const paused=await p.locator('#v4Stage [data-layer-id=b] .v4-content').evaluate(e=>e.getAnimations().map(a=>a.playState));assert(paused.includes('paused'));
 await p.locator('#studio600Scrub').evaluate(e=>{e.value='1500';e.dispatchEvent(new Event('input',{bubbles:true}))});assert.equal(await p.locator('#v4Stage [data-layer-id=b] .v4-content').evaluate(e=>Math.round(e.getAnimations()[0].currentTime)),1500);
 await p.locator('#studio600Transport').getByRole('button',{name:'■ Parar'}).click();assert.equal(await p.locator('#v4Stage [data-layer-id=b] .v4-content').evaluate(e=>e.getAnimations().length),0);
 console.log('PASS new project, actual keyboard stacking, undo, animation play/pause/seek/stop');
 await p.reload();if(await p.locator('#projectGallery').isVisible())await p.locator('#fgClose').click();assert.equal(await order(),'abc');
 await p.locator('#uxHeaderPreview').click();
 const motionFrame=await (await p.locator('.studio-preview-dialog[open] iframe').elementHandle()).contentFrame();
 await motionFrame.waitForFunction(()=>document.querySelector('[data-layer-id=b] .v4-content')?.getAnimations().some(a=>a.currentTime>50&&a.playState==='running'));
 await p.locator('.studio-preview-dialog').getByRole('button',{name:'Voltar à edição'}).click();
 console.log('PASS live motion in generated HTML preview');
 for(const fmt of ['html','png','jpg','zip']){await p.locator('#uxExportOpen').click();await p.locator('input[name=uxFormat][value='+fmt+']').check();const ev=p.waitForEvent('download',{timeout:45000});await p.locator('#uxExportGo').click();const dl=await ev,b=await readFile(await dl.path());assert(b.length>100);if(fmt==='html'){assert(b.toString().includes('Aurora QA'));assert(b.toString().includes('data-object-motion="slide"'))}if(fmt==='png'){assert.equal(b.subarray(1,4).toString(),'PNG');assert.equal(b.readUInt32BE(16),1080);assert.equal(b.readUInt32BE(20),1350)}if(fmt==='jpg')assert.equal(b.readUInt16BE(0),0xffd8);if(fmt==='zip')assert.equal(b.subarray(0,2).toString(),'PK')}
 console.log('PASS reload and actual HTML, PNG 1080x1350, JPG and ZIP downloads');

 await p.locator('#uxExportOpen').click();await p.locator('input[name=uxFormat][value=pdf]').check();await p.locator('#uxExportGo').click();await p.locator('#pdfDialog[open]').waitFor();
 const popup=p.waitForEvent('popup');await p.locator('#generatePdf').click();const pdf=await popup;await pdf.locator('.pdf-toolbar button:enabled').waitFor({timeout:45000});
 const box=await pdf.locator('.scene[data-composer] .v4-artboard').boundingBox();assert(Math.abs(box.width-1080)<1&&Math.abs(box.height-1350)<1);
 const path='/tmp/aurora-602-portrait.pdf';const bytes=await pdf.pdf({path,preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});assert.equal(bytes.subarray(0,5).toString(),'%PDF-');const info=execFileSync('pdfinfo',[path],{encoding:'utf8'});assert.match(info,/Pages:\s+1\b/);const dimensions=info.match(/Page size:\s+([\d.]+) x ([\d.]+) pts/);assert(dimensions);assert(Math.abs(+dimensions[1]-810)<=.75&&Math.abs(+dimensions[2]-1012.5)<=.75,'PDF size outside Chromium rounding tolerance');await pdf.close();console.log('PASS actual portrait PDF, one page, 1080x1350 CSS px');
 await ctx.route('https://qa.example/asset.png',r=>r.fulfill({status:200,contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNUDjBiIAUwkaR6VMOohiGlAQAsJQDFnQvqrAAAAABJRU5ErkJggg==','base64')}));
 await p.locator('#studioToolRail [data-tab=media]').click();await p.locator('#editor-mediaURL').fill('https://qa.example/asset.png');await p.getByRole('button',{name:'Importar por link',exact:true}).click();await p.waitForFunction(k=>{const d=JSON.parse(localStorage.getItem(k));return d.projects[d.active].chapters[0].composition.layers.some(x=>x.name==='Imagem por link'&&x.src.startsWith('studio-image:'))},key);console.log('PASS image link validation and IndexedDB import');

 const other=await ctx.newPage();await other.goto(base+'?editor=1');await other.locator('#studioToolRail').waitFor();await other.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k));d.projects[d.active].name='QA other tab';localStorage.setItem(k,JSON.stringify(d))},key);
 await p.locator('#studio602Conflict[open]').waitFor();assert.equal((await active()).name,'QA other tab');await p.locator('#studio602Conflict').getByRole('button',{name:'Recarregar versão atual'}).click();await p.waitForFunction(()=>!document.querySelector('#studio602Conflict'));assert.equal((await active()).name,'QA other tab');assert.deepEqual(errors,[]);console.log('PASS cross-tab conflict, recovery and no uncaught errors');
 await ctx.close()
}finally{await browser?.close();server.kill()}
