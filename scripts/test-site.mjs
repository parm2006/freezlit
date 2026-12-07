import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=process.cwd(),out=path.join(root,'build','site-qa');
await mkdir(out,{recursive:true});
const types={'.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
 try{
  let file=new URL(req.url,'http://localhost').pathname;
  if(!file.startsWith('/freezlit/')||file.includes('..')||!/^[a-z0-9/_.-]+$/i.test(file))throw Error('Not found');
  file=file.slice('/freezlit/'.length);if(!file||file.endsWith('/'))file+='index.html';
  const bytes=await readFile(path.join(root,'dist','site',file));
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}/freezlit/`;
let browser;
try{
 browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
 const context=await browser.newContext({acceptDownloads:true}),page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base);
 await page.getByRole('heading',{name:'A study space of your own.'}).waitFor();
 const latest='https://github.com/parm2006/freezlit/releases/latest/download/FreezlitSetup.exe';
 assert.equal(await page.getByRole('link',{name:'Download for Windows'}).getAttribute('href'),latest);
 for(const width of [1280,390,320]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow at '+width);
  await page.screenshot({path:path.join(out,`installer-${width}.png`),fullPage:true});
 }
 // Verify the click reaches the release asset, without downloading or running an executable in QA.
 await page.route(latest,route=>route.fulfill({status:200,headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="FreezlitSetup.exe"'},body:'installer-link-check'}));
 const downloadEvent=page.waitForEvent('download');await page.getByRole('link',{name:'Download for Windows'}).click();
 const download=await downloadEvent;assert.equal(download.suggestedFilename(),'FreezlitSetup.exe');
 const mac='https://github.com/parm2006/freezlit/releases/download/mac-preview-1/Freezlit-macOS.dmg';
 const macButton=page.getByRole('link',{name:'Download for Mac',exact:true});
 assert.equal(await macButton.count(),1);
 assert.equal(await macButton.getAttribute('href'),mac);
 await page.route(mac,route=>route.fulfill({status:200,headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="Freezlit-macOS.dmg"'},body:'mac-download-check'}));
 const macDownloadEvent=page.waitForEvent('download');await macButton.click();
 assert.equal((await macDownloadEvent).suggestedFilename(),'Freezlit-macOS.dmg');
 await page.getByRole('link',{name:'Android phones',exact:true}).click();
 assert.equal(new URL(page.url()).hash,'#mobile');
 assert.equal(await page.getByRole('heading',{name:'An installed app for Android.'}).isVisible(),true);
 assert.equal(await page.getByRole('link',{name:'Download Android preview'}).getAttribute('href'),'https://github.com/parm2006/freezlit/releases/download/android-preview-1/Freezlit-Android.apk');
 assert.deepEqual(errors,[]);
 await context.close();
 console.log('PASS installer page: desktop/mobile layout, stable latest-release download, and native-mobile information.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
