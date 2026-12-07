import {uid} from './engine.js';

function openDatabase(){
 return new Promise((resolve,reject)=>{
  const directory=new URL('.',location.href).pathname;
  const request=indexedDB.open('freezlit:'+directory,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('library');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(Error('Browser storage is unavailable. Allow site storage and try again.'));
 });
}
export async function readBrowserSnapshot(){
 const db=await openDatabase();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('library','readonly'),request=tx.objectStore('library').get('current');
  tx.oncomplete=()=>resolve(request.result??{library:null,revision:'empty'});
  tx.onabort=()=>reject(tx.error||Error('Could not read browser storage.'));
 })}finally{db.close()}
}
export async function writeBrowserSnapshot(library,expectedRevision){
 if(new Blob([JSON.stringify(library)]).size>100*1024*1024)throw Error('The library exceeds the 100 MB limit. Export a backup and reduce large images.');
 const db=await openDatabase();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('library','readwrite'),store=tx.objectStore('library'),request=store.get('current');
  const revision=uid();let failure;
  request.onsuccess=()=>{
   const current=request.result;
   if((current?.revision??'empty')!==expectedRevision){failure=Object.assign(Error('Your library changed in another window.'),{code:'conflict'});tx.abort();return}
   if(current)store.put(current,'previous');
   store.put({library,revision},'current');
  };
  tx.oncomplete=()=>resolve(revision);
  tx.onabort=()=>reject(failure||tx.error||Error('Could not save. Browser storage may be full; export a backup.'));
 })}finally{db.close()}
}
