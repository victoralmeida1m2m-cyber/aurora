import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'}),base='http://127.0.0.1:8765/',key='aurora-studio-v1';
let browser;
try{
 for(let i=0;i<40;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(existsSync('/usr/bin/google-chrome')?{executablePath:'/usr/bin/google-chrome'}:{})});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await ctx.route('**/*',r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 const gallery=page.locator('#projectGallery'),state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 await page.goto(base);await gallery.waitFor({state:'visible'});
 await page.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k)),template=d.projects[0];const p=(name,id,chapter,fmt)=>({...template,id,name,workflow:{status:'active'},chapters:[chapter],canvasFormat:fmt});const baseChapter={name:'Capa',title:'',text:'',image:'',video:'',map:''};d.projects=[p('QA Horizontal','qa-horizontal',{...baseChapter,composition:{enabled:true,background:'#d63230',layers:[{id:'a',type:'text',text:'Editorial A',font:'Georgia',color:'#ffffff',x:5,y:10,w:90,h:50,size:8,opacity:100}]}},{w:1280,h:720}),p('QA Vertical','qa-vertical',{...baseChapter,composition:{enabled:true,background:'#234b84',layers:[{id:'b',type:'text',text:'Editorial B',font:'Arial',color:'#ffffff',x:5,y:10,w:90,h:50,size:8,opacity:100}]}},{w:1080,h:1920}),p('QA Sem arte','qa-empty',baseChapter)];d.active=0;localStorage.setItem(k,JSON.stringify(d))},key);
 await page.reload();await gallery.waitFor({state:'visible'});await page.locator('#fgGrid .studio-gallery-cover').first().waitFor({state:'visible'});
 const cards=page.locator('#fgGrid .studio530-project-card'),card=name=>cards.filter({has:page.locator('.fg-card-caption strong',{hasText:name})});
 assert.equal(await cards.count(),3);
 for(const label of ['Editar capa','Favoritar','Pasta','Arquivar','Duplicar','Lixeira'])await card('QA Horizontal').getByRole('button',{name:new RegExp(label)}).waitFor({state:'visible'});
 const brand=gallery.locator('.fg-brand-logo');await brand.evaluate(e=>e.decode());assert((await brand.getAttribute('src')).endsWith('aurora-logo-official.svg'));
 await page.locator('#fgSearch').fill('QA Vertical');assert.equal(await cards.count(),1);await page.locator('#fgSearch').fill('');assert.equal(await cards.count(),3);
 assert.equal(await page.locator('#fgGrid .studio-gallery-composition').count(),2);
 assert.equal(await card('QA Sem arte').locator('.studio-gallery-cover.has-art').count(),0);
 const background=await gallery.evaluate(e=>getComputedStyle(e).backgroundImage);assert(background.includes('linear-gradient')&&background.includes('radial-gradient'));
 for(const [name,ratio] of [['QA Horizontal',1280/720],['QA Vertical',1080/1920]]){const f=card(name).locator('.studio-gallery-composition');const b=await f.boundingBox();assert(Math.abs(b.width/b.height-ratio)<.05,name+' aspect ratio');}
 console.log('PASS three individual covers, distinct artwork, fallback and blue-white gradient');
 const original=await state();await card('QA Horizontal').getByRole('button',{name:'Editar capa',exact:true}).click();let dialog=page.locator('.studio-gallery-cover-dialog[open]');await dialog.waitFor({state:'visible'});
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=200;const x=c.getContext('2d');x.fillStyle='#cd326d';x.fillRect(0,0,320,200);return c.toDataURL('image/png').split(',')[1]});
 await dialog.locator('input[type=file]').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await dialog.locator('.studio-gallery-cover-image').waitFor({state:'visible'});await dialog.getByRole('button',{name:'Salvar capa',exact:true}).click();await dialog.waitFor({state:'hidden'});assert(await card('QA Horizontal').locator('.studio-gallery-cover-image').isVisible());
 let saved=await state();assert(saved.projects.find(p=>p.id==='qa-horizontal').galleryCover.startsWith('data:image/'));assert.deepEqual(saved.projects.map(p=>p.chapters),original.projects.map(p=>p.chapters));assert(!saved.projects.find(p=>p.id==='qa-vertical').galleryCover);
 await page.reload();await gallery.waitFor({state:'visible'});await card('QA Horizontal').locator('.studio-gallery-cover-image').waitFor({state:'visible'});
 await card('QA Horizontal').getByRole('button',{name:'Editar capa',exact:true}).click();dialog=page.locator('.studio-gallery-cover-dialog[open]');await dialog.getByRole('button',{name:'Usar capa automática',exact:true}).click();await dialog.getByRole('button',{name:'Salvar capa',exact:true}).click();await card('QA Horizontal').locator('.studio-gallery-composition').waitFor({state:'visible'});assert(!(await state()).projects.find(p=>p.id==='qa-horizontal').galleryCover);
 console.log('PASS custom upload, project isolation, reload and automatic reset');
 await card('QA Horizontal').locator('.fg-card').click();await page.locator('#fgDetail').waitFor({state:'visible'});assert.equal(await page.locator('#fgToggle').getAttribute('aria-expanded'),'true');await page.locator('#fgStage.fg-open .fg-print').waitFor({state:'visible',timeout:6000});await page.locator('#fgToggle').click();assert.equal(await page.locator('#fgToggle').getAttribute('aria-expanded'),'false');await page.locator('#fgToggle').click();await page.locator('#fgStage.fg-open .fg-print').waitFor({state:'visible',timeout:6000});await page.locator('#fgBack').click();await page.locator('#fgIndex').waitFor({state:'visible'});
 for(const width of [1024,1440,1920,1280,768,390]){await page.setViewportSize({width,height:800});const metrics=await gallery.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));assert(metrics.scroll<=metrics.width+2,'gallery overflow '+width);const cols=await page.locator('#fgGrid').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);assert.equal(cols,width>1190?4:width>900?3:width>550?2:1,'columns '+width);}
 assert.deepEqual(errors,[]);console.log('PASS original actions, search, folder auto-open, close/reopen and responsive grid at six widths');
 await ctx.close();
}finally{await browser?.close();server.kill()}
