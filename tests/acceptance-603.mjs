// Standalone acceptance checks. Run from repository root with puppeteer-core 24.35
// CHROME_BIN=/path/to/chrome FIREFOX_BIN=/path/to/firefox node tests/acceptance-603.mjs chrome media
import puppeteer from 'puppeteer-core';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';
const [engine='chrome',mode='media']=process.argv.slice(2);
assert(['media','classic','large','heavy','workspace','editing'].includes(mode),'Unknown suite');
const firefox=engine==='firefox',port=firefox?8872:8871;
const base='http://127.0.0.1:'+port+'/',dir=mkdtempSync(join(tmpdir(),'studio-qa-'));
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser,p;
try{
 browser=await puppeteer.launch({browser:engine,executablePath:firefox?process.env.FIREFOX_BIN:process.env.CHROME_BIN,
  args:firefox?[]:['--no-sandbox','--disable-dev-shm-usage'],headless:true,
  ...(firefox?{extraPrefsFirefox:{'browser.download.folderList':2,'browser.download.dir':dir,'browser.helperApps.neverAsk.saveToDisk':'application/json,application/zip,image/png,image/jpeg,text/html'}}:{})});
 console.log(await browser.version(),mode);
 p=await browser.newPage();const errors=[];
 p.on('pageerror',e=>{console.error('PAGE ERROR',e.message);errors.push(e.message)});
 p.setDefaultTimeout(16000);await p.setViewport({width:1440,height:900});
 if(!firefox)await browser.defaultBrowserContext().setDownloadBehavior({policy:'allow',downloadPath:dir});
 await p.setRequestInterception(true);
 p.on('request',r=>r.url().startsWith(base)||['https://fonts.googleapis.com/','https://fonts.gstatic.com/','https://api.fontshare.com/','https://cdn.fontshare.com/'].some(origin=>r.url().startsWith(origin))||/^(data:|blob:|about:)/.test(r.url())?r.continue():r.abort());
 const run=(fn,...args)=>p.evaluate(fn,...args);
 const click=async s=>{await p.waitForSelector(s,{visible:true});await p.click(s)};
 const state=()=>run(()=>JSON.parse(localStorage.getItem('aurora-studio-v1')));
 const active=async()=>{const d=await state();return d.projects[d.active]};
 const create=async kind=>{await click('#fgNew');await click('[data-kind='+kind+']');await p.type('#studio600NewDialog input[aria-label="Nome do projeto"]','Teste '+kind);await click('#studio600NewDialog button.primary');await p.waitForSelector('#studio600NewDialog',{hidden:true});assert.equal((await active()).name,'Teste '+kind)};
 const change=(selector,value)=>run((s,v)=>{const el=document.querySelector(s);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))},selector,value);
 const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});await click('#fgClose')};
 const file=async ext=>{
  for(let n=0;n<600;n++){
   const f=readdirSync(dir).find(f=>f.endsWith('.'+ext));
   if(f&&!readdirSync(dir).some(f=>/\.(part|crdownload)$/.test(f)))return join(dir,f);
   await sleep(80);
  }
  throw Error('Download did not finish: '+ext)
 };
 const exportFile=async fmt=>{await click('#uxExportOpen');await run(f=>document.querySelector('input[name=uxFormat][value='+f+']').click(),fmt);await click('#uxExportGo');return file(fmt)};
 const video='#v4Stage video';
 async function playCheck(frame,selector){
  await frame.waitForFunction(s=>{const v=document.querySelector(s);return v?.videoWidth>0&&!v.paused&&v.currentTime>.05},{timeout:12000},selector);
  const before=await frame.$eval(selector,v=>v.currentTime);
  await frame.waitForFunction((s,t)=>{const v=document.querySelector(s);return v&&!v.paused&&Math.abs(v.currentTime-t)>.2},{timeout:10000},selector,before);
  const after=await frame.$eval(selector,v=>({time:v.currentTime,width:v.videoWidth,muted:v.muted,volume:v.volume}));
  assert.notEqual(after.time,before);assert.equal(after.width,1280);return after
 }
 const uploadVideo=async(path,native=false)=>{
  if(native){await (await p.$('#videoFile')).uploadFile(resolve(path));return}
  await click('#studioToolRail [data-tab=media]');
  const [chooser]=await Promise.all([p.waitForFileChooser(),click('.media496-import-grid button:nth-child(2)')]);
  await chooser.accept([resolve(path)])
 };
 const preview=async()=>{await click('#uxHeaderPreview');const handle=await p.waitForSelector('.studio-preview-dialog[open] iframe',{visible:true});const f=await handle.contentFrame();await f.waitForSelector('.scene');return f};
 const close=async()=>{await run(()=>document.querySelector('.studio-preview-dialog[open]').close());await p.waitForSelector('.studio-preview-dialog[open]',{hidden:true})};
 const backup=async()=>{await run(()=>document.querySelector('#backupProject').click());return file('aurora')};
 const restore=async path=>{const n=(await state()).projects.length;await (await p.$('#backupFile')).uploadFile(path);await p.waitForFunction(n=>JSON.parse(localStorage.getItem('aurora-studio-v1')).projects.length===n+1,{timeout:30000},n)};
 await p.goto(base,{waitUntil:'domcontentloaded'});await p.waitForSelector('#projectGallery[open]');
 console.log('editor',await p.title(),await run(()=>document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"')));
 if(mode==='media'){
  const path='videos/01-horizonte.mp4';await create('motion');await uploadVideo(path);
  assert((await playCheck(p,video)).muted);console.log('PASS H264 playback muted');
  await p.waitForSelector('#editor-audioVolume');await change('#editor-audioVolume','35');
  const listen=await p.waitForSelector('::-p-text(Ativar som no editor)');await listen.click();
  const info=await playCheck(p,video);assert.equal(info.muted,false);assert.equal(info.volume,.35);
  console.log('PASS editor unmute and volume',info);
  const peak=await p.$eval(video,async v=>{
   const ctx=new AudioContext(),src=ctx.createMediaElementSource(v),meter=ctx.createAnalyser();
   src.connect(meter);meter.connect(ctx.destination);await Promise.race([ctx.resume(),new Promise((_,reject)=>setTimeout(()=>reject(Error('AudioContext did not start')),4500))]);
   const data=new Float32Array(meter.fftSize);let max=0;
   for(let i=0;i<80&&!max;i++){await new Promise(done=>setTimeout(done,75));meter.getFloatTimeDomainData(data);for(const n of data)max=Math.max(max,Math.abs(n))}
   src.disconnect();src.connect(ctx.destination);
   if(!max)throw Error(JSON.stringify({time:v.currentTime,paused:v.paused,muted:v.muted,volume:v.volume,inDocument:v.isConnected,audioState:ctx.state}));
   return max
  });assert(peak>0,'no audio samples');console.log('PASS decoded audio signal',peak);
  await run(()=>[...document.querySelectorAll('#v4Panel button')].find(b=>b.textContent==='Pausar').click());
  assert(await p.$eval(video,v=>v.paused));await run(()=>[...document.querySelectorAll('#v4Panel button')].find(b=>b.textContent==='Reproduzir').click());
  await playCheck(p,video);console.log('PASS pause and resume');
  const vid=(await active()).chapters[0].composition.layers[0];assert.equal(vid.audioVolume,35);
  await reload();assert((await playCheck(p,video)).muted);console.log('PASS video after reload');
  await click('.studio603-actions button');assert.equal((await active()).chapters.length,2);
  await click('#studio46Chapters .studio46-chapter');
  const f=await preview(),sel='.scene .v4-content video';
  await playCheck(f,sel);await f.click('.studio497-audio button');
  await f.waitForFunction(()=>!document.querySelector('.scene .v4-content video').muted);
  const sound=await playCheck(f,sel);assert.equal(sound.volume,.35);assert.equal(sound.muted,false);
  console.log('PASS preview audio',sound);
  await f.evaluate(()=>document.querySelectorAll('.scene')[1].scrollIntoView({behavior:'instant'}));
  await f.waitForFunction(()=>document.querySelector('.scene .v4-content video').muted);
  await f.waitForFunction(()=>document.querySelector('.scene .v4-content video').paused);
  await playCheck(f,'.scene:nth-of-type(2) .v4-content video');
  await f.evaluate(()=>document.querySelector('.scene').scrollIntoView({behavior:'instant'}));
  assert((await playCheck(f,sel)).muted);console.log('PASS offscreen pause, next video plays and previous resumes muted');
  await close();
  const pathBackup=await backup(),raw=JSON.parse(readFileSync(pathBackup));
  assert.equal(raw.videos.length,1);assert.deepEqual(Buffer.from(raw.videos[0].data.split(',')[1],'base64'),readFileSync(path));
  await restore(pathBackup);await playCheck(p,video);
  const copy=(await active()).chapters;assert.notEqual(copy[0].composition.layers[0].src,vid.src);assert.equal(copy[0].composition.layers[0].src,copy[1].composition.layers[0].src);
  console.log('PASS backup and reimport, one independent MP4');
  const zip=await exportFile('zip');
  const mp4=execFileSync('unzip',['-p',zip,'media/video-01.mp4'],{maxBuffer:16000000});
  assert.deepEqual(mp4,readFileSync(path));
  const doc=readFileSync(await exportFile('html'),'utf8');
  assert(doc.includes('data-aurora-volume="35"'));assert(doc.includes(raw.videos[0].data));
  console.log('PASS source MP4 byte-identical in HTML and ZIP');
 }
 if(mode==='large'){
  await create('slides');
  const t0=Date.now();
  const size=await run(()=>{
   const k='aurora-studio-v1',d=JSON.parse(localStorage.getItem(k)),p=d.projects[d.active],tpl=p.chapters[0];
   p.chapters=Array.from({length:100},(_,i)=>{const c=structuredClone(tpl);c.name='Página '+(i+1);
    c.composition.layers=Array.from({length:i===0?80:20},(_,j)=>({id:'o'+j,type:j%3?'text':'shape',x:(j%5)*19,y:(Math.floor(j/5)%4)*23,w:18,h:20,text:'Painel '+i+' / '+j,name:'Item '+j,size:2,font:'Arial',fill:'#19382E',color:'#C95B3B',opacity:90}));return c});
   localStorage.setItem(k,JSON.stringify(d));return localStorage.getItem(k).length
  });
  await reload();const loadMs=Date.now()-t0;
  const inspect=await run(()=>({pages:document.querySelectorAll('.studio46-chapter').length,layers:document.querySelectorAll('#v4Stage .v4-layer').length,bytes:localStorage.getItem('aurora-studio-v1').length,thumbs:document.querySelectorAll('.studio46-chapter .v4-layer').length,blocked:!document.querySelector('#studio603Unsaved').hidden}));
  console.log('load ms',loadMs,'raw chars',size,inspect);assert.equal(inspect.pages,100);assert.equal(inspect.layers,80);assert.equal(inspect.blocked,false);
  const items=async()=>run(()=>{const d=JSON.parse(localStorage.getItem('aurora-studio-v1'));return d.projects[d.active].chapters.reduce((n,c)=>n+c.composition.layers.length,0)});
  assert.equal(await items(),2060);
  const t1=Date.now();const latency=await run(()=>[99,5,80,29,0].map(i=>{const t=performance.now();document.querySelectorAll('.studio46-chapter')[i].click();return Math.round(performance.now()-t)}));
  console.log('page switches ms',latency,'total',Date.now()-t1);
  await run(()=>document.getElementById('duplicateChapter').click());assert.equal(await items(),2060);
  const f=await backup();const raw=JSON.parse(readFileSync(f));assert.equal(raw.project.chapters.length,100);assert.equal(raw.project.chapters[0].composition.layers.length,80);
  await reload();assert.equal(await items(),2060);console.log('PASS 100 pages, 2060 objects, 80 on page 1, backup, reload, limit');
 }
 if(mode==='classic'){
  await create('classic');await uploadVideo('videos/02-silencio.mp4',true);
  assert((await playCheck(p,'#media video')).muted);
  await reload();await playCheck(p,'#media video');const f=await preview();await playCheck(f,'.scene video.art');
  await f.click('.studio497-audio button');await sleep(400);const audio=await playCheck(f,'.scene video.art');assert.equal(audio.muted,false);
  console.log('PASS classic scene with MP4, audio and reload',audio);await close()
 }
 if(mode==='heavy'){
  await create('campaign');
  const paths=['01-horizonte','02-silencio','03-vida','04-desconhecido'].map(n=>'videos/'+n+'.mp4');
  for(const [i,path] of paths.entries()){
   await run(i=>document.querySelectorAll('.studio46-chapter')[i].click(),i);
   if(i===0)await uploadVideo(path);else {
    const [choice]=await Promise.all([p.waitForFileChooser(),run(()=>document.querySelector('.media496-import-grid button:nth-child(2)').click())]);
    await choice.accept([resolve(path)])
   }
   await playCheck(p,video)
  }
  const project=await active();assert.equal(new Set(project.chapters.map(c=>c.composition.layers[0].src)).size,4);
  console.log('PASS all four original MP4 files in one project');
  await reload();await playCheck(p,video);
  const archive=await backup(),data=JSON.parse(readFileSync(archive));assert.equal(data.videos.length,4);
  for(const [i,item] of data.videos.entries())assert.deepEqual(Buffer.from(item.data.split(',')[1],'base64'),readFileSync(paths[i]));
  console.log('PASS backup',readFileSync(archive).length,'bytes');
  await restore(archive);assert.equal((await active()).chapters.length,4);await playCheck(p,video);
  const zip=await exportFile('zip');for(const [i,src] of paths.entries())assert.deepEqual(execFileSync('unzip',['-p',zip,'media/video-0'+(i+1)+'.mp4'],{maxBuffer:12000000}),readFileSync(src));
  console.log('PASS restore and ZIP with 4 original AAC tracks');
  const png=readFileSync(await exportFile('png'));assert.equal(png.readUInt32BE(16),1080);assert.equal(png.readUInt32BE(20),1350);
  console.log('PASS video frame PNG',png.length);
  if(!firefox){
   await click('#uxExportOpen');await run(()=>document.querySelector('input[name=uxFormat][value=pdf]').click());await click('#uxExportGo');
   const popup=new Promise(resolve=>p.once('popup',resolve));await click('#generatePdf');
   const pdf=await popup;await pdf.waitForSelector('.pdf-toolbar button:enabled',{timeout:45000});
   const pdfFile=join(dir,'video.pdf');await pdf.pdf({path:pdfFile,preferCSSPageSize:true,printBackground:true});
   const meta=execFileSync('pdfinfo',[pdfFile],{encoding:'utf8'});
   assert.match(meta,/Pages:\s+4\b/);assert.match(meta,/Page size:\s+810(?:\.\d+)? x 101[23]/);
   console.log('PASS 4 portrait PDF pages');await pdf.close()
  }
 }
 if(mode==='workspace'){
  await create('post');const before=await active();
  for(const [width,height] of [[1024,680],[1366,768],[1440,900],[1920,1080]]){
   await p.setViewport({width,height,deviceScaleFactor:2});await reload();
   const brand=await run(async()=>{const logo=document.querySelector('.top .studio-brand img');await logo.decode();const b=logo.getBoundingClientRect();return [logo.naturalWidth,logo.naturalHeight,Math.round(b.width),Math.round(b.height),logo.src.endsWith('aurora-brand-2026.svg'),document.documentElement.scrollWidth]});
   console.log('brand and layout',width,brand);assert.deepEqual(brand.slice(0,2),[256,256]);assert.equal(brand[2],brand[3]);assert(brand[2]>=36&&brand[4]);assert(brand[5]<=width+2);
   const tabs=['content','media','buttons','design','layout','motion','elements'];
   for(const name of tabs){
    await click('#studioToolRail [data-tab='+name+']');
    const panel=await run(()=>[document.querySelector('#studioToolRail [aria-selected=true]')?.dataset.tab,document.querySelector('#v4Panel').textContent.trim().length]);assert.equal(panel[0],name);assert.ok(panel[1]>0)
   }
   for(let i=0;i<2;i++){
    await click('#studioWorkspaceExpand');await sleep(320);
    const [a,b,c]=await run(()=>['#studioToolRail','#studioEditPanel','.workspace>.canvas'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]}));
    console.log('bounds',width,a,b,c);assert(a[1]<=Math.min(b[0],c[0])+1);assert(b[1]<=c[0]+1||c[1]<=b[0]+1);assert(c[1]<=width+2&&c[1]-c[0]>=300);
   }
   assert.deepEqual((await active()).chapters,before.chapters);console.log('PASS navigation 7 panels',width)
  }
  await click('.studio600-home');await change('#fgSearch','Teste post');assert.equal(await run(()=>document.querySelectorAll('#fgGrid .fg-card').length),1);
  await click('#fgGrid .studio530-card-tools button');await (await p.$('.studio-gallery-cover-dialog input[type=file]')).uploadFile(resolve('studio-assets/material-lambe-lambe.jpg'));
  await p.waitForSelector('.studio-gallery-cover-dialog .studio-gallery-cover-image');
  await click('.studio-gallery-cover-dialog .primary');
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForSelector('#fgGrid .studio-gallery-cover-image');assert((await active()).galleryCover.startsWith('data:image/'));assert.deepEqual((await active()).chapters,before.chapters);
  console.log('PASS gallery search, cover and persistence')
 }
 if(mode==='editing'){
  await create('post');await click('#studioToolRail [data-tab=content]');await click('#studioAddText');
  await change('#editor-text','Aurora • QA');
  const layer=async()=> (await active()).chapters[0].composition.layers;
  assert.equal((await layer())[0].text,'Aurora • QA');
  await click('#studioToolRail [data-tab=elements]');
  await run(()=>[...document.querySelectorAll('#v4Panel button')].find(b=>b.textContent.trim()==='Retângulo').click());
  assert.equal((await layer()).length,2);const ids=(await layer()).map(x=>x.id);
  await p.focus('#preview');await p.keyboard.down('Shift');await p.keyboard.press('PageDown');await p.keyboard.up('Shift');
  assert.deepEqual((await layer()).map(x=>x.id),[ids[1],ids[0]]);await click('#undoEdit');assert.deepEqual((await layer()).map(x=>x.id),ids);
  await click('#redoEdit');assert.deepEqual((await layer()).map(x=>x.id),[ids[1],ids[0]]);
  console.log('PASS text, shapes, ordering, undo and redo');
  await click('.studio603-actions button');assert.equal((await active()).chapters.length,2);
  await reload();assert.equal((await active()).chapters.length,2);
  const png=readFileSync(await exportFile('png')),jpg=readFileSync(await exportFile('jpg'));assert.equal(png.readUInt32BE(16),1080);assert.equal(png.readUInt32BE(20),1350);assert.equal(jpg.readUInt16BE(0),0xffd8);
  console.log('PASS duplicate page, reopen, portrait PNG and JPG');
  const original=await state();const path=join(dir,'recovery.json');writeFileSync(path,JSON.stringify(original));
  await (await p.$('#backupFile')).uploadFile(path);await click('#studio603Recovery button:first-of-type:not(:disabled)');
  await p.waitForFunction(n=>JSON.parse(localStorage.getItem('aurora-studio-v1')).projects.length===n+1,{},original.projects.length);
  assert.deepEqual((await state()).projects.slice(0,-1),original.projects);
  console.log('PASS recovery copy preserves original');
  const other=await browser.newPage();await other.goto(base+'?editor=1',{waitUntil:'domcontentloaded'});
  await other.evaluate(()=>{const k='aurora-studio-v1',d=JSON.parse(localStorage.getItem(k));d.projects[d.active].name='Outro editor';localStorage.setItem(k,JSON.stringify(d))});
  await p.waitForSelector('#studio602Conflict[open]');assert.equal((await active()).name,'Outro editor');
  console.log('PASS cross-tab conflict');
 }
 assert.deepEqual(errors,[]);console.log('PASS no uncaught errors');
} catch(e){console.error(e.stack?.slice(0,950));if(p)console.error(await p.evaluate(()=>document.querySelector('#status')?.textContent).catch(()=>''));process.exitCode=1}
finally{await browser?.close();server.kill();rmSync(dir,{recursive:true,force:true})}

