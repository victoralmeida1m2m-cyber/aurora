import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
const base='http://127.0.0.1:8765/',key='aurora-studio-v1';
let browser;
try{
 for(let i=0;i<40;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(existsSync('/usr/bin/google-chrome')?{executablePath:'/usr/bin/google-chrome'}:{})});
 for(const [width,height] of [[1024,680],[1440,900],[1920,1080]]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,reducedMotion:'reduce'});
  await ctx.route('**/*',r=>r.request().url().startsWith(base)||/^(data:|blob:)/.test(r.request().url())?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'?editor=1');
  const rail=p.locator('#studioToolRail'),toggle=p.locator('#studioWorkspaceExpand'),panel=p.locator('#studioEditPanel'),canvas=p.locator('.workspace>.canvas');
  await rail.waitFor({state:'visible'});await toggle.waitFor({state:'visible'});assert(await panel.isHidden());await p.locator('#studioToolRail [data-tab=content]').click();await panel.waitFor({state:'visible'});
  assert.equal(await rail.locator('.studio-rail-button').count(),10);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  const logo=p.locator('.top .studio-brand img');await logo.evaluate(e=>e.decode());assert((await logo.getAttribute('src')).endsWith('aurora-brand-2026.svg'));
  async function geometry(){const a=await rail.boundingBox(),b=await panel.boundingBox(),c=await canvas.boundingBox();assert(a&&b&&c);assert(a.x+a.width<=b.x+1,'rail/panel overlap');assert(b.x+b.width<=c.x+1,'panel/canvas overlap');assert(c.width>=300,'canvas too narrow');assert(c.x+c.width<=width+2,'horizontal overflow');assert(a.y+a.height<=height+2,'rail outside viewport');return {rail:a.width,canvas:c.width}}
  const compact=await geometry();
  const nav=p.locator('#studioToolRail [data-tab]');
  for(const name of ['content','media','buttons','design','layout','motion','elements']){
    await p.locator('#studioToolRail [data-tab="'+name+'"]').click();
    assert.equal(await p.locator('#studioToolRail [aria-selected=true]').getAttribute('data-tab'),name);
    assert.equal(await p.locator('#studioToolRail [aria-selected=true]').count(),1);
    await panel.waitFor({state:'visible'});assert((await p.locator('#v4Panel').textContent()).trim().length>0);
  }
  const before=await p.evaluate(k=>localStorage.getItem(k),key);
  const media=p.locator('#studioToolRail [data-tab=media]');await media.hover();const hint=p.locator('.studio-workspace-tooltip');await hint.waitFor({state:'visible'});assert.equal(await hint.textContent(),'Mídia');await p.mouse.move(width-4,5);await hint.waitFor({state:'hidden'});
  await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');const expanded=await geometry();assert(expanded.rail>compact.rail+50);assert(expanded.canvas<compact.canvas-40);
  await media.focus();await p.keyboard.press('Enter');assert.equal(await media.getAttribute('aria-selected'),'true');assert(await hint.isHidden());
  await p.locator('#studioRailModels').click();await p.locator('#templateDialog[open]').waitFor({state:'visible'});await p.locator('#closeTemplates').click();
  await p.locator('#studioRailProjects').click();await p.locator('#studioChapterPanel').waitFor({state:'visible'});assert(await panel.isHidden());
  await p.locator('#studioRailProjects').click();assert(await p.locator('#studioChapterPanel').isHidden());
  await media.click();await panel.waitFor({state:'visible'});
  await p.locator('.studio-close-panel').click();assert(await panel.isHidden());const wide=await canvas.boundingBox();assert(wide.width>expanded.canvas+200);
  await media.click();await panel.waitFor({state:'visible'});await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');await geometry();
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),before,'UI navigation modified project data');
  await toggle.click();await p.reload();await toggle.waitFor({state:'visible'});assert.equal(await toggle.getAttribute('aria-expanded'),'true');assert(await panel.isHidden());await media.click();await geometry();
  assert.deepEqual(errors,[]);
  console.log('PASS '+width+'x'+height+': 7 tabs, models, projects, tooltip, keyboard, expanded/compact, no overlap, persisted preference and unchanged project');
  await ctx.close();
 }
}finally{await browser?.close();server.kill()}
