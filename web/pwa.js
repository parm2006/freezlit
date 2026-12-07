if('serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
  document.documentElement.dataset.offlineReady='true';
  document.querySelectorAll('[data-offline-status]').forEach(el=>el.textContent='Ready for offline study.');
 }).catch(()=>{
  document.querySelectorAll('[data-offline-status]').forEach(el=>el.textContent='Offline setup failed. Reopen this app online to retry.');
 });
}
let installPrompt;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event});
document.addEventListener('click',async event=>{
 if(!event.target.closest('[data-install-app]'))return;
 if(installPrompt){await installPrompt.prompt();installPrompt=null}
 else document.querySelector('[data-install-help]')?.scrollIntoView({behavior:'smooth',block:'center'});
 if(navigator.storage?.persist)void navigator.storage.persist().catch(()=>{});
});
