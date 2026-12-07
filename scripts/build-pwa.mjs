import {build} from 'esbuild';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=path.join(root,'web'),target=path.join(root,'dist','pwa');
await mkdir(target,{recursive:true});
await build({entryPoints:[path.join(source,'app.js')],outfile:path.join(target,'app-web.js'),
 bundle:true,format:'iife',platform:'browser',target:['safari16','chrome110'],legalComments:'eof'});
for(const file of ['style.css','icon.svg','pwa.js','icon-180.png','icon-192.png','icon-512.png'])await copyFile(path.join(source,file),path.join(target,file));
let html=await readFile(path.join(source,'index.html'),'utf8');
html=html.replace('width=device-width,initial-scale=1','width=device-width,initial-scale=1,viewport-fit=cover');
html=html.replace('<head>',`<head><meta name="freezlit-storage" content="indexeddb"><meta name="theme-color" content="#236349"><meta name="apple-mobile-web-app-capable" content="yes"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png">`);
html=html.replace('<script type="module" src="app.js"></script>','<script defer src="app-web.js"></script><script defer src="pwa.js"></script>');
const policy="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none'";
html=html.replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="${policy}">`);
await writeFile(path.join(target,'index.html'),html);
await writeFile(path.join(target,'manifest.webmanifest'),JSON.stringify({id:'./',name:'Freezlit',short_name:'Freezlit',start_url:'./',scope:'./',display:'standalone',background_color:'#f6f5ef',theme_color:'#236349',icons:[192,512].map(size=>({src:`icon-${size}.png`,sizes:`${size}x${size}`,type:'image/png',purpose:'any'}))},null,2));
await writeFile(path.join(target,'.nojekyll'),'');
const files=['index.html','app-web.js','style.css','icon.svg','pwa.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const hash=createHash('sha256');
for(const file of files)hash.update(await readFile(path.join(target,file)));
const cache='freezlit-'+hash.digest('hex').slice(0,16);
await writeFile(path.join(target,'sw.js'),`const PREFIX='freezlit:'+self.registration.scope+':';
const CACHE=PREFIX+${JSON.stringify(cache)};
const FILES=${JSON.stringify(files)};
const urls=FILES.map(file=>new URL(file,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'}))))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 for(const key of keys)if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);url.search='';url.hash='';
 const target=event.request.mode==='navigate'?new URL('index.html',self.registration.scope).href:url.href;
 if(!urls.includes(target))return;
 event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(target))||fetch(event.request)));
});
`);
console.log('Built installable offline web app in dist/pwa. Serve over HTTPS (or localhost for development).');
