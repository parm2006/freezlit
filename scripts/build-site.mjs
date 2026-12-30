import {cp,mkdir,copyFile,writeFile,readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const target=path.join(root,'dist','site');
await mkdir(target,{recursive:true});
await cp(path.join(root,'dist','pwa'),path.join(target,'app'),{recursive:true});
for(const file of ['index.html','site.css','robots.txt','sitemap.xml']){
  await copyFile(path.join(root,'site',file),path.join(target,file));
}
for(const optional of ['og-image.png']){
  const src=path.join(root,'site',optional);
  if(existsSync(src))await copyFile(src,path.join(target,optional));
}
for(const dir of ['assets','guides']){
  const src=path.join(root,'site',dir);
  if(existsSync(src))await cp(src,path.join(target,dir),{recursive:true});
}
await copyFile(path.join(root,'web','icon.svg'),path.join(target,'icon.svg'));
await writeFile(path.join(target,'.nojekyll'),'');
const html=await readFile(path.join(target,'index.html'),'utf8');
assert.ok(html.includes('https://github.com/parm2006/freezlit/releases/latest/download/FreezlitSetup.exe'));
assert.ok(html.includes('href="#mobile"'));
assert.ok((await readFile(path.join(target,'app','index.html'),'utf8')).includes('freezlit-storage'));
console.log('Built GitHub Pages installer homepage, guides, and mobile app in dist/site.');
