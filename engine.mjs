import {directionKeys,route,LANGS} from './languages.mjs';
const BASE=new URL('./',import.meta.url);
const MODEL_CACHE='parley-models-v2.0:'+encodeURIComponent(BASE.pathname);
let registryPromise;
export async function getRegistry(){
 if(!registryPromise)registryPromise=fetch(new URL('models/registry.json',BASE),{credentials:'omit'}).then(r=>{if(!r.ok)throw new Error('Cannot read local model registry.');return r.json()}).catch(e=>{registryPromise=null;throw e});
 return registryPromise;
}
async function modelCache(){return 'caches' in globalThis?await caches.open(MODEL_CACHE):null;}
async function checkBytes(buffer,part){
 if(buffer.byteLength!==part.bytes)throw new Error('Model file size mismatch.');
 if(!globalThis.crypto?.subtle)throw new Error('A secure HTTPS or localhost connection is required.');
 const digest=await crypto.subtle.digest('SHA-256',buffer);const hex=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(hex!==part.sha256)throw new Error('Model file integrity check failed.');
}
export async function fetchPart(part,progress=()=>{}){
 const url=new URL('models/'+part.path,BASE).href;
 let cache=null;try{cache=await modelCache()}catch{}
 const cached=cache?await cache.match(url):null;
 if(cached){try{const b=await cached.arrayBuffer();await checkBytes(b,part);progress(part.bytes,part.bytes);return b;}catch{await cache.delete(url)}}
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),120000);
 try{
   const chunks=part.chunks||[part],bytes=new Uint8Array(part.bytes);let written=0;
   for(const chunk of chunks){
     const urlPart=new URL('models/'+chunk.path,BASE).href;
     const r=await fetch(urlPart,{credentials:'omit',cache:'no-store',signal:ctrl.signal});
     if(!r.ok)throw new Error('Language pack not available ('+r.status+').');
     const offset=written;
     if(r.body?.getReader){
       const rd=r.body.getReader();
       for(;;){const {done,value}=await rd.read();if(done)break;if(written+value.byteLength>bytes.length||written-offset+value.byteLength>chunk.bytes){await rd.cancel();throw new Error('Model file size mismatch.');}bytes.set(value,written);written+=value.byteLength;progress(written,part.bytes);}
     }else{const b=new Uint8Array(await r.arrayBuffer());if(b.byteLength!==chunk.bytes)throw new Error('Model file size mismatch.');bytes.set(b,written);written+=b.byteLength;progress(written,part.bytes);}
     if(written-offset!==chunk.bytes)throw new Error('Incomplete model download.');
     const chunkDigest=await crypto.subtle.digest('SHA-256',bytes.subarray(offset,written));
     const hex=[...new Uint8Array(chunkDigest)].map(x=>x.toString(16).padStart(2,'0')).join('');
     if(hex!==chunk.sha256)throw new Error('Model chunk integrity check failed.');
   }
   if(written!==part.bytes)throw new Error('Incomplete model download.');
   const buf=bytes.buffer;await checkBytes(buf,part);
   try{await cache?.put(url,new Response(buf,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(part.bytes)}}))}catch{}
   return buf;
 } finally {clearTimeout(timer);}
}

function filesFor(registry,keys){
 const result=new Map();for(const k of keys){const model=registry[k];if(!model)throw new Error('Language pack registry missing '+k+'.');for(const p of Object.values(model))result.set(p.path,p)}return [...result.values()];
}
async function stats(parts,cache){
 let total=0,stored=0;for(const p of parts){total+=p.bytes;if(await cache?.match(new URL('models/'+p.path,BASE).href))stored+=p.bytes}
 return {total,stored,ready:total>0&&stored===total};
}
export async function offlineStatus(a='en',b='et'){
 const registry=await getRegistry(),cache=await modelCache();
 return stats(filesFor(registry,directionKeys(a,b)),cache);
}
export async function installedPacks(){
 const registry=await getRegistry(),cache=await modelCache();
 const packs=[];for(const lang of LANGS.filter(x=>x!=='en'))packs.push({lang,...await stats(filesFor(registry,directionKeys('en',lang)),cache)});
 return packs;
}
export async function preparePacks(a,b,onProgress=()=>{}){
 const registry=await getRegistry(),all=filesFor(registry,directionKeys(a,b));
 let done=0;const total=all.reduce((s,p)=>s+p.bytes,0);
 for(const p of all){await fetchPart(p,n=>onProgress(done+n,total));done+=p.bytes;}
 const status=await offlineStatus(a,b);if(!status.ready)throw new Error('The browser could not retain all selected packs. Check available storage.');
 try{await navigator.storage?.persist?.()}catch{}
 return status;
}
export async function clearPacks(a,b){
 const registry=await getRegistry(),cache=await modelCache();
 for(const part of filesFor(registry,directionKeys(a,b)))await cache?.delete(new URL('models/'+part.path,BASE).href);
}
class Translator {
 constructor(){this.worker=null;this.sequence=0;this.pending=new Map();this.loaded=new Set();this.initialization=null;}
 kill(reason=new Error('Translation engine reset.')){
   this.worker?.terminate();this.worker=null;this.initialization=null;this.loaded.clear();
   for(const {reject,timer} of this.pending.values()){clearTimeout(timer);reject(reason);}this.pending.clear();
 }
 async start(){
   if(this.initialization)return this.initialization;
   this.worker=new Worker(new URL('vendor/bergamot/worker/translator-worker.js',BASE));
   this.worker.onmessage=({data})=>{const p=this.pending.get(data.id);if(!p)return;clearTimeout(p.timer);this.pending.delete(data.id);if(data.error)p.reject(new Error(data.error.message||'Translation engine failed.'));else p.resolve(data.result);};
   this.worker.onerror=()=>this.kill(new Error('Translation engine stopped. Try again.'));
   this.initialization=this.call('initialize',[{useNativeIntGemm:false,cacheSize:0}],60000);
   try{await this.initialization}catch(e){this.kill(e);throw e;}
 }
 call(name,args,limit=90000,transfer=[]){
   return new Promise((resolve,reject)=>{
     if(!this.worker){reject(new Error('Translation engine unavailable.'));return;}
     const id=++this.sequence;
     const timer=setTimeout(()=>this.kill(new Error('Translation timed out. Try a shorter phrase.')),limit);
     this.pending.set(id,{resolve,reject,timer});
     try{this.worker.postMessage({id,name,args},transfer)}catch(e){clearTimeout(timer);this.pending.delete(id);reject(e)}
   });
 }
 async ensure(from,to,onProgress){
   const k=from+to;if(this.loaded.has(k))return;
   // Keep at most two direction models resident. Pivot routes can use four files
   // over time, but a worker reset releases the previous model pair before loading more.
   if(this.loaded.size>=2)this.kill();
   await this.start();
   const reg=await getRegistry(),p=reg[k];if(!p)throw new Error('No local language pack for this direction.');
   let done=0;const total=Object.values(p).reduce((n,p)=>n+p.bytes,0);
   let buffers={};
   for(const [kind,part] of Object.entries(p)){buffers[kind]=await fetchPart(part,n=>onProgress?.(done+n,total));done+=part.bytes;}
   await this.call('loadTranslationModel',[{from,to},{model:buffers.model,shortlist:buffers.lex,vocabs:[buffers.vocab],config:{}}],90000,Object.values(buffers));
   this.loaded.add(k);
 }
 async direct(from,to,text,onProgress,html=false){
   await this.ensure(from,to,onProgress);
   const r=await this.call('translate',[{models:[{from,to}],texts:[{text,html:html===true,qualityScores:false}]}],90000);
   if(typeof r?.[0]?.target?.text!=='string')throw new Error('Invalid translation engine response.');
   return r[0].target.text;
 }
 async translate(from,to,text,onProgress,html=false,current=()=>true){
   const legs=route(from,to);
   if(html&&legs.length!==1)throw Error('Aligned grammar is unavailable for pivot routes.');
   let v=text;
   for(const [f,t] of legs){
     if(!current())throw new DOMException('Superseded','AbortError');
     v=await this.direct(f,t,v,(n,total)=>onProgress?.(n,total,f,t),html&&legs.length===1);
   }
   return v;
 }
}
export const translator=new Translator();
