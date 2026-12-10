import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const html=await readFile('index.html','utf8'), key='aurora-studio-v1';
const line=s=>html.split('\n').find(v=>v.startsWith(s));
const guarded=new Function(line('function studio561GuardedWrite')+';return studio561GuardedWrite')();
let saved='original';
const store={getItem:()=>saved,setItem:(_,v)=>{saved=v}};
assert.equal(guarded(store,key,'original','first',true),'first');
assert.throws(()=>guarded(store,key,'original','second',true),/Conflito/);
assert.throws(()=>guarded(store,key,'first','second',false),/bloqueada/);
assert.equal(saved,'first');
const norm=new Function('v4Layer','v4ID',line('const safeColor=')+'\n'+line('function v4Normalize')+'\nreturn v4Normalize')(x=>({...x}),()=> 'new-id');
assert.equal(norm({layers:Array.from({length:81},(_,i)=>({id:String(i)}))}).layers.length,81);
assert(!html.includes('localStorage.setItem(key,'));
console.log('PASS guarded write, no stale overwrite, no unlocked write, 81 legacy objects retained');

const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
const base='http://127.0.0.1:8765/';
let browser;
try{
 for(let i=0;i<40;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.AURORA_CHROME?{executablePath:process.env.AURORA_CHROME}:{})});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true,reducedMotion:'reduce'});
 await ctx.route('**/*',r=>/^(data:|blob:)/.test(r.request().url())||r.request().url().startsWith(base)?r.continue():r.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 const click=async s=>page.locator(s).click({timeout:10000});
 const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 await page.goto(base+'?editor=1');await page.locator('#studio46Tools').waitFor({state:'visible'});
 const initial=await state();
 const second=await ctx.newPage();await second.goto(base+'?editor=1');await second.locator('#studio561-storage-lock[open]').waitFor({state:'visible'});assert.deepEqual(await state(),initial);await second.close();
 console.log('PASS second tab blocked, persisted data unchanged');
 await click('.inspector-tabs [data-tab=content]');
 await click('#studio561-font-toggle');const fontMenu=page.locator('.studio552-font-options:visible');
 await fontMenu.getByRole('searchbox').fill('Georgia');await fontMenu.getByRole('option',{name:'Georgia',exact:true}).hover();assert.equal(await fontMenu.locator('.studio552-font-caption').textContent(),'Prévia · Georgia');
 const beforeHover=await state();await fontMenu.getByRole('searchbox').fill('Arial');await fontMenu.getByRole('option',{name:'Arial',exact:true}).hover();assert.equal(await fontMenu.locator('.studio552-font-caption').textContent(),'Prévia · Arial');assert.deepEqual(await state(),beforeHover);
 await fontMenu.getByRole('option',{name:'Arial',exact:true}).click();assert((await page.locator('#studio561-font-toggle').textContent()).includes('Arial'));
 assert.equal(await page.locator('.studio-text-model').count(),41);
 const search=page.locator('.studio-text-search');await search.fill('Perfume');assert.equal(await page.locator('.studio-text-model:visible').count(),1);assert.equal(await page.locator('[data-text-model=Perfume]').isVisible(),true);await search.fill('Fresca Luxury');assert.equal(await page.locator('.studio-text-model:visible').count(),1);assert.equal(await page.locator('[data-text-model="Fresca Luxury"]').isVisible(),true);await search.fill('');assert.equal(await page.locator('.studio-text-model:visible').count(),41);
 console.log('PASS typography search filters both classic and new cards');
 console.log('PASS font search, hover without write, selection and 41 compositions');

 // Fixture created in isolated browser storage, not a production project.
 await page.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k)),p=d.projects[d.active];p.canvasFormat={w:1280,h:720};p.chapters=[{name:'QA',title:'',text:'',story:'',image:'',video:'',map:'',composition:{enabled:true,background:'#202020',layers:[{id:'qa-a',type:'shape',name:'A',x:10,y:10,w:20,h:20,fill:'#ff0000'},{id:'qa-b',type:'shape',name:'B',x:50,y:60,w:20,h:20,fill:'#00ff00'}]}}];localStorage.setItem(k,JSON.stringify(d))},key);
 await page.reload();const target=page.locator('#v4Stage [data-layer-id="qa-a"]');await target.waitFor({state:'visible'});const box=await target.boundingBox(),board=await page.locator('#preview').boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+board.width*.4,box.y+box.height/2,{steps:10});
 const guide=page.locator('#preview [data-studio561-guide=x]');await guide.waitFor({state:'visible'});assert.equal(await guide.evaluate(el=>getComputedStyle(el).visibility),'visible');await page.mouse.up();assert(await guide.isHidden());
 console.log('PASS smart guide actually visible in free canvas and cleared after drag');

 // Oversized backup must be rejected before any project or media is written.
 const beforeImport=await state(),over=JSON.parse(JSON.stringify(beforeImport.projects[beforeImport.active]));
 over.chapters[0].composition.layers=Array.from({length:81},(_,i)=>({...over.chapters[0].composition.layers[0],id:'qa-over-'+i}));
 await page.locator('#backupFile').setInputFiles({name:'oversized.aurora',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'aurora-studio',version:1,project:over,videos:[]}))});
 await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('Nenhum objeto foi descartado'));
 assert.deepEqual(await state(),beforeImport);
 // Existing legacy data beyond the insertion limit must still survive startup.
 await page.evaluate(({key,over})=>{const d=JSON.parse(localStorage.getItem(key));d.projects[d.active]=over;localStorage.setItem(key,JSON.stringify(d))},{key,over});
 await page.reload();await page.locator('#v4Stage [data-layer-id="qa-over-80"]').waitFor({state:'visible'});const legacyCount=await state();assert.equal(legacyCount.projects[legacyCount.active].chapters[0].composition.layers.length,81);
 console.log('PASS oversized backup rejected without mutation and existing 81-object project retained on reload');

 // Test a legacy writer ignoring Web Locks. The new editor must stop and not overwrite it.
 const legacy=await ctx.newPage();await legacy.goto(base+'?editor=1');await legacy.locator('#studio561-storage-lock[open]').waitFor({state:'visible'});
 await legacy.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k));d.projects[d.active].name='QA legacy external write';localStorage.setItem(k,JSON.stringify(d))},key);
 await page.locator('#studio561-storage-lock[open]').waitFor({state:'visible'});const latest=await state();assert.equal(latest.projects[latest.active].name,'QA legacy external write');await page.keyboard.press('Escape');assert(await page.locator('#studio561-storage-lock[open]').isVisible());
 await page.close();await legacy.reload();await legacy.locator('#studio46Tools').waitFor({state:'visible'});assert.equal(await legacy.evaluate(k=>{const d=JSON.parse(localStorage.getItem(k));return d.projects[d.active].name},key),'QA legacy external write');
 console.log('PASS legacy conflict detected, protected write, lock transfers after closing first tab');
 assert.deepEqual(errors,[]);
 console.log('CRITICAL FIX: all checks passed');
}finally{await browser?.close();server.kill()}
