import {chromium} from 'playwright-core';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';

const root=process.cwd(),svg=await readFile(path.join(root,'web','icon.svg'),'utf8');
const browser=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
try{
 const page=await browser.newPage();
 const render=async(size,target)=>{
  await mkdir(path.dirname(target),{recursive:true});
  await page.setViewportSize({width:size,height:size});
  await page.setContent(`<style>body{margin:0;background:#f6f5ef;height:100vh;display:grid;place-items:center}svg{width:75%;height:75%}</style>${svg}`);
  await page.screenshot({path:target});
 };
 for(const [density,size] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]){
  const folder=path.join(root,'mobile','android','app','src','main','res','mipmap-'+density);
  for(const name of ['ic_launcher','ic_launcher_round'])await render(size,path.join(folder,name+'.png'));
  await render(Math.round(size*2.25),path.join(folder,'ic_launcher_foreground.png'));
 }
 const folder=path.join(root,'mobile','ios','Freezlit','Assets.xcassets','AppIcon.appiconset');
 await render(1024,path.join(folder,'AppIcon.png'));
 await writeFile(path.join(folder,'Contents.json'),JSON.stringify({images:[{filename:'AppIcon.png',idiom:'universal',platform:'ios',size:'1024x1024'}],info:{author:'xcode',version:1}},null,2));
}finally{await browser.close()}
