const RELEASE='parley/v1.0.0/stable/1';
const SHELL_PREFIX='parley-shell:'+encodeURIComponent(new URL(self.registration.scope).pathname)+':';
const SHELL=SHELL_PREFIX+'v1.0.0-stable-1';
const ASSETS=['./','./index.html','./style.css','./activate-v1.0.0-stable.mjs','./payload-v1.0.0-stable.json','./manifest.webmanifest','./assets/icon192.png','./assets/icon512.png','./assets/apple-touch-icon.png','./assets/favicon.png','./models/registry.json','./vendor/tinyld/detector.mjs','./vendor/frequencywords/frequency.mjs','./vendor/frequencywords/multi-frequency.mjs','./vendor/bergamot/worker/translator-worker.js','./vendor/bergamot/worker/bergamot-translator-worker.js','./vendor/bergamot/worker/bergamot-translator-worker.wasm','./docs/THIRD-PARTY-NOTICES.md'];
const scope=new URL(self.registration.scope);
const urls=ASSETS.map(path=>new URL(path,scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(SHELL);
 try{await cache.addAll(urls.map(url=>new Request(url,{cache:'reload',credentials:'omit'})))}
 catch(e){await caches.delete(SHELL);throw e}
 await self.skipWaiting();
})()));
async function retireTagalog(){
 const modelCache='parley-models-v2.0:'+encodeURIComponent(scope.pathname);
 if(!(await caches.keys()).includes(modelCache))return;
 const c=await caches.open(modelCache),prefix=new URL('models/',scope).href;
 for(const req of await c.keys())if(req.url.startsWith(prefix+'entl/')||req.url.startsWith(prefix+'tlen/'))await c.delete(req);
}
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith(SHELL_PREFIX)&&k!==SHELL).map(k=>caches.delete(k)));
 try{await retireTagalog()}catch{}
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data!=='PARLEY_RELEASE_READY'||!event.ports[0])return;
 event.waitUntil((async()=>{
  let ready=false;
  try{const c=await caches.open(SHELL);ready=(await Promise.all(urls.map(u=>c.match(u)))).every(Boolean)}catch{}
  event.ports[0].postMessage({release:RELEASE,ready});
 })());
});
self.addEventListener('fetch',event=>{
 const {request}=event;if(request.method!=='GET')return;
 const url=new URL(request.url);if(url.origin!==scope.origin||!url.href.startsWith(scope.href))return;
 if(url.pathname.includes('/models/')&&!url.pathname.endsWith('/registry.json'))return;
 if(request.mode==='navigate'){event.respondWith(caches.open(SHELL).then(async c=>await c.match(new URL('index.html',scope))||fetch(request)));return;}
 if(urls.includes(url.href))event.respondWith(caches.open(SHELL).then(async c=>await c.match(request)||fetch(request)));
});
