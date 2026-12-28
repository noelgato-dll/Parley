const SHELL_PREFIX='parley-shell:'+encodeURIComponent(new URL(self.registration.scope).pathname)+':';
const SHELL=SHELL_PREFIX+'v0.2.0-dev-r2';
const ASSETS=['./','./index.html','./style.css','./app.mjs','./viewport.mjs','./detect.mjs','./detect-multi.mjs','./languages.mjs','./translate-multi.mjs','./translate.mjs','./grammar.mjs','./engine.mjs','./manifest.webmanifest','./assets/icon192.png','./assets/icon512.png','./assets/apple-touch-icon.png','./assets/favicon.png','./models/registry.json','./vendor/tinyld/detector.mjs','./vendor/frequencywords/frequency.mjs','./vendor/frequencywords/multi-frequency.mjs','./vendor/bergamot/worker/translator-worker.js','./vendor/bergamot/worker/bergamot-translator-worker.js','./vendor/bergamot/worker/bergamot-translator-worker.wasm','./docs/THIRD-PARTY-NOTICES.md'];
self.addEventListener('install',event=>event.waitUntil(caches.open(SHELL).then(c=>c.addAll(ASSETS.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
async function retireTagalog(){
 const modelCache='parley-models-v2.0:'+encodeURIComponent(new URL(self.registration.scope).pathname);
 if(!(await caches.keys()).includes(modelCache))return;
 const c=await caches.open(modelCache),prefix=new URL('models/',self.registration.scope).href;
 for(const req of await c.keys())if(req.url.startsWith(prefix+'entl/')||req.url.startsWith(prefix+'tlen/'))await c.delete(req);
}
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith(SHELL_PREFIX)&&k!==SHELL).map(k=>caches.delete(k)));
 // Remove only retired PARLEY pack entries; retain EN/ET and EN/LV data.
 try{await retireTagalog()}catch{}
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const {request}=event;if(request.method!=='GET')return;
 const url=new URL(request.url);if(url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
 // Model files are fetched, verified and cached by engine.mjs; never cache unverified bytes here.
 if(url.pathname.includes('/models/')&&!url.pathname.endsWith('/registry.json'))return;
 const scope=new URL(self.registration.scope);
 if(request.mode==='navigate'){event.respondWith(caches.open(SHELL).then(async c=>await c.match(new URL('index.html',scope))||fetch(request)));return;}
 if(ASSETS.some(p=>new URL(p,scope).href===url.href))event.respondWith(caches.open(SHELL).then(async c=>await c.match(request)||fetch(request)));
});
