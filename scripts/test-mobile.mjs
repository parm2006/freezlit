import {chromium,webkit} from 'playwright-core';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=process.cwd(),out=path.join(root,'build','mobile-qa');
await mkdir(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.html':'text/html'};
let updateVersion=0;
// Serve a project subpath to catch GitHub Pages URL/scope bugs. No Python/API backend exists.
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),parts=url.pathname.split('/').filter(Boolean);
  const area=parts.shift(),file=parts.join('/')||'index.html';
  if(!['freezlit','source'].includes(area)||!/^[a-z0-9.-]+$/i.test(file))throw Error('Not found');
  let bytes=await readFile(path.join(root,area==='source'?'web':'dist/pwa',file));
  if(area==='freezlit'&&updateVersion&&file==='sw.js')bytes=Buffer.from(bytes.toString().replace(/(freezlit-[a-f0-9]{16})/,`$1-update-${updateVersion}`));
  if(area==='freezlit'&&updateVersion&&file==='index.html')bytes=Buffer.from(bytes.toString().replace('<head>',`<head><meta name="test-update" content="${updateVersion}">`));
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(bytes);
 }catch{res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`,base=origin+'/freezlit/';
async function noOverflow(page,label){
 const dimensions=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
 assert.ok(dimensions.scroll<=dimensions.width+1,`${label}: ${JSON.stringify(dimensions)}`);
}
async function flush(page){assert.equal(await page.evaluate(()=>window.freezlitFlushPendingWork()),true)}
const engines=[['chromium',chromium,process.platform==='win32'?{channel:'msedge'}:{}]];
if(process.env.FREEZLIT_TEST_WEBKIT==='1')engines.push(['webkit',webkit,{}]);
try{for(const [name,engine,options] of engines){
 updateVersion=0;
 const browser=await engine.launch(options);
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  context.on('request',request=>requests.push(request.url()));
  await page.goto(base);await page.locator('.study-card').waitFor();await flush(page);
  await page.waitForFunction(()=>document.documentElement.dataset.offlineReady==='true');
  const manifest=await page.request.get(base+'manifest.webmanifest').then(r=>r.json());
  assert.equal(manifest.start_url,'./');assert.equal(manifest.display,'standalone');
  assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512']);
  for(const viewport of [{width:320,height:568},{width:375,height:667},{width:390,height:844},{width:412,height:915},{width:844,height:390},{width:1180,height:800}]){
   await page.setViewportSize(viewport);await noOverflow(page,'Study '+viewport.width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('.study-card').click();assert.equal(await page.locator('.study-card').getAttribute('aria-label'),'Show question');
  await page.screenshot({path:path.join(out,name+'-study.png'),fullPage:true});
  await page.getByRole('button',{name:'Create a deck',exact:true}).click();
  await page.locator('[data-draft="title"]').fill('Phone deck');
  await page.locator('[data-field="term"]').first().fill('Phone question');
  await page.locator('[data-field="definition"]').first().fill('Phone answer');
  await page.locator('[data-field="term"]').nth(1).fill('Second question');
  await page.locator('[data-field="definition"]').nth(1).fill('Second answer');
  const png=await readFile(path.join(root,'web','icon-180.png'));
  await page.locator('input[data-image-card]').first().setInputFiles({name:'image.png',mimeType:'image/png',buffer:png});
  await flush(page);
  for(const width of [320,390,760]){await page.setViewportSize({width,height:844});await noOverflow(page,'Editor '+width)}
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(out,name+'-editor.png'),fullPage:true});
  await page.reload();await page.getByRole('button',{name:'Edit deck',exact:true}).waitFor();
  await page.getByRole('button',{name:'Create a deck',exact:true}).click();
  assert.equal(await page.locator('[data-draft="title"]').inputValue(),'Phone deck','Unfinished draft survives reload');
  assert.equal(await page.locator('.image-edit img').count(),1);
  await page.locator('[data-action="save-deck"]').click();await page.locator('.study-card').waitFor();await flush(page);
  await page.locator('[data-mode="review"]').click();await page.locator('[data-action="start"]').click();
  await page.getByRole('button',{name:'Show answer',exact:true}).click();await page.locator('[data-rating="3"]').click();await flush(page);
  await page.locator('[data-mode="test"]').click();
  for(const type of ['choice','tf','matching'])await page.locator(`[data-test-type="${type}"]`).uncheck();
  await page.locator('#test-count').fill('3');await page.locator('[data-action="start"]').click();
  await page.locator('input[name="q0"]').fill('Unfinished phone answer');await flush(page);
  await page.reload();await page.locator('[data-mode="test"]').click();
  assert.equal(await page.locator('input[name="q0"]').inputValue(),'Unfinished phone answer');
  await noOverflow(page,'Test');
  const downloadEvent=page.waitForEvent('download');await page.locator('[data-action="backup"]').first().click();
  const download=await downloadEvent,backupPath=path.join(out,name+'-backup.json');await download.saveAs(backupPath);
  const backup=JSON.parse(await readFile(backupPath,'utf8'));
  assert.equal(backup.decks.length,2);assert.ok(Object.values(backup.media).some(value=>value.startsWith('data:image/png;base64,')));
  assert.ok(backup.history.length>0,'Review progress is backed up');
  await page.locator('[data-action="settings"]').click();await page.locator('[data-install-help]').waitFor();
  for(const width of [320,390]){await page.setViewportSize({width,height:844});await noOverflow(page,'Settings '+width)}
  await page.screenshot({path:path.join(out,name+'-settings.png'),fullPage:true});
  await context.setOffline(true);await page.reload();await page.locator('.study-card').waitFor();
  assert.equal(await page.locator('.deck-link').count(),2);
  await page.locator('[data-action="edit-deck"]').click();
  await page.locator('.image-edit img').waitFor();
  await page.waitForFunction(()=>document.querySelector('.image-edit img')?.naturalWidth===180);
  await page.locator('[data-draft="description"]').fill('Edited in airplane mode');await page.locator('[data-action="save-deck"]').click();await flush(page);
  await page.reload();await page.locator('[data-action="edit-deck"]').click();
  assert.equal(await page.locator('[data-draft="description"]').inputValue(),'Edited in airplane mode');
  await page.locator('[data-action="leave-editor"]').click();await flush(page);
  const offlinePage=await context.newPage();await offlinePage.goto(base);await offlinePage.locator('.study-card').waitFor();await offlinePage.close();
  await context.setOffline(false);
  const imported=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
  const importPage=await imported.newPage();await importPage.goto(base);await importPage.locator('.study-card').waitFor();
  await importPage.locator('[data-action="import"]').click();await importPage.locator('#import-file').setInputFiles(backupPath);
  await importPage.waitForFunction(()=>document.querySelectorAll('.deck-link').length===3);await flush(importPage);
  assert.equal(await importPage.locator('.deck-link').count(),3,'JSON transfers to another device/browser');
  await imported.close();

  // Exercise the real IndexedDB adapter: stale writers and failed commits must preserve data.
  const result=await page.evaluate(async()=>{
   const storage=await import('/source/storage.js');
   const first=await storage.readLibrary();first.settings.voiceLang='fr-FR';
   const adapter=await import('/source/browser-storage.js'),snapshot=await adapter.readBrowserSnapshot();
   await adapter.writeBrowserSnapshot(snapshot.library,snapshot.revision);
   let conflict=false;try{await storage.writeLibrary(first)}catch(error){conflict=error.code==='conflict'}
   const before=await adapter.readBrowserSnapshot(),put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(value,key){if(key==='current'){this.transaction.abort();return}return put.call(this,value,key)};
   let aborted=false;try{await adapter.writeBrowserSnapshot({...before.library,marker:'must not commit'},before.revision)}catch{aborted=true}finally{IDBObjectStore.prototype.put=put}
   const after=await adapter.readBrowserSnapshot();
   return {conflict,aborted,unchanged:JSON.stringify(before)===JSON.stringify(after)};
  });
  assert.deepEqual(result,{conflict:true,aborted:true,unchanged:true});
  const corrupted=await browser.newContext(),badPage=await corrupted.newPage();await badPage.goto(base);await badPage.locator('.study-card').waitFor();await flush(badPage);
  await badPage.evaluate(async()=>{
   const adapter=await import('/source/browser-storage.js'),snapshot=await adapter.readBrowserSnapshot();
   await adapter.writeBrowserSnapshot({version:999,decks:[{title:'Future deck',cards:[]}]},snapshot.revision);
  });
  await badPage.reload();await badPage.getByRole('heading',{name:'Your library needs a newer version'}).waitFor();
  assert.equal(await badPage.evaluate(async()=>(await (await import('/source/browser-storage.js')).readBrowserSnapshot()).library.version),999);
  await corrupted.close();
  assert.ok(requests.every(url=>!/^https?:/.test(url)||url.startsWith(origin+'/')),'No third-party requests: '+requests.filter(url=>/^https?:/.test(url)&&!url.startsWith(origin+'/')).join(', '));
  assert.ok(!requests.some(url=>new URL(url).pathname.startsWith('/api/')),'No desktop backend required');
  assert.deepEqual(errors,[]);
  await page.evaluate(async()=>{await caches.open('unrelated-app');await caches.open('freezlit:other-scope:keep')});
  updateVersion=1;
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()});
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting);
  assert.equal(await page.locator('meta[name="test-update"]').count(),0,'An update waits while the study window stays open');
  await page.close();
  const upgraded=await context.newPage();await upgraded.goto(base);await upgraded.locator('.study-card').waitFor();
  // A navigation can race activation; reload after the new cache is active.
  await upgraded.waitForFunction(async()=>(await caches.keys()).some(key=>key.endsWith('-update-1')));
  await upgraded.reload();await upgraded.locator('.study-card').waitFor();
  assert.equal(await upgraded.locator('meta[name="test-update"]').getAttribute('content'),'1');
  assert.equal(await upgraded.locator('.deck-link').count(),2,'Updating preserves the existing library');
  const keys=await upgraded.evaluate(()=>caches.keys());
  assert.ok(keys.includes('unrelated-app')&&keys.includes('freezlit:other-scope:keep'),'Updates preserve other apps and deployment scopes');
  await context.close();
  console.log(`PASS ${name}: mobile layouts, touch flip, image upload, draft/test/review persistence, backup transfer, offline launch/edit/reload, storage conflicts, aborted commits, future-format preservation, and safe app updates`);
 }finally{await browser.close()}
}}finally{await new Promise(resolve=>server.close(resolve))}
