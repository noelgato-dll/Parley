const RELEASE='parley/v1.0.0/stable/1';
const SHELL_PREFIX='parley-shell:'+encodeURIComponent(new URL(self.registration.scope).pathname)+':';
const REVISION='v1.0.0-stable-hf01';
const SHELL=SHELL_PREFIX+REVISION;
const ASSETS=['./','./index.html','./style.css','./activate-v1.0.0-stable-hf01.mjs','./payload-v1.0.0-stable-hf01.json','./manifest.webmanifest','./assets/icon192.png','./assets/icon512.png','./assets/apple-touch-icon.png','./assets/favicon.png','./models/registry.json','./vendor/tinyld/detector.mjs','./vendor/frequencywords/frequency.mjs','./vendor/frequencywords/multi-frequency.mjs','./vendor/bergamot/worker/translator-worker.js','./vendor/bergamot/worker/bergamot-translator-worker.js','./vendor/bergamot/worker/bergamot-translator-worker.wasm','./docs/THIRD-PARTY-NOTICES.md'];
const scope=new URL(self.registration.scope);
const urls=ASSETS.map(path=>new URL(path,scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(SHELL);
 try{
  for(const canonical of urls){
   const fresh=new URL(canonical);fresh.searchParams.set('parley-shell',REVISION);
   const response=await fetch(fresh.href,{cache:'no-store',credentials:'omit'});
   if(!response.ok)throw Error('Shell asset unavailable');
   if((canonical===scope.href||canonical===new URL('index.html',scope).href)&&!(await response.clone().text()).includes('activate-v1.0.0-stable-hf01.mjs'))throw Error('Stale index');
   const headers=new Headers(response.headers);for(const key of ['content-encoding','content-length','transfer-encoding'])headers.delete(key);
   await cache.put(canonical,new Response(response.body,{status:response.status,statusText:response.statusText,headers}));
  }
 }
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
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data!=='PARLEY_RELEASE_READY'||!event.ports[0])return;
 event.waitUntil((async()=>{
  let ready=false;
  try{const c=await caches.open(SHELL);ready=(await Promise.all(urls.map(u=>c.match(u)))).every(Boolean)}catch{}
  event.ports[0].postMessage({release:RELEASE,revision:REVISION,ready});
 })());
});
self.addEventListener('fetch',event=>{
 const {request}=event;if(request.method!=='GET')return;
 const url=new URL(request.url);if(url.origin!==scope.origin||!url.href.startsWith(scope.href))return;
 if(url.pathname.includes('/models/')&&!url.pathname.endsWith('/registry.json'))return;
 if(request.mode==='navigate'&&(url.pathname===scope.pathname||url.pathname===new URL('index.html',scope).pathname)){event.respondWith(caches.open(SHELL).then(async c=>await c.match(new URL('index.html',scope))||fetch(request)));return;}
 if(urls.includes(url.href))event.respondWith(caches.open(SHELL).then(async c=>await c.match(request)||fetch(request)));
});
