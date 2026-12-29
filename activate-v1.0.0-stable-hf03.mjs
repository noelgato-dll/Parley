// Public Stable activation bootstrap. No passwords, raw keys or protected logic here.
const RELEASE='parley/v1.0.0/stable/1';
const ITERATIONS=600000;
const SHELL_REVISION='v1.0.0-stable-hf03';
const SCRIPT_SHA256="jmaMznh4RnZeuSQWbyKTXgNg+BF82bLoHVeHrUt2c64=";
const BASE=new URL('./',import.meta.url);
const PAYLOAD=new URL('payload-v1.0.0-stable-hf01.json',BASE);
const DB='parley-activation-v1:'+encodeURIComponent(BASE.pathname);
const $=id=>document.getElementById(id);
const form=$('activationForm'),password=$('releasePassword'),button=$('activateButton'),remember=$('rememberActivation');
const msg=$('activationMessage'),gate=$('activation'),shell=$('shell');
document.documentElement.setAttribute('data-locked','');
// HF03: fixed-scale PWA; do not intercept single-finger text entry or scrolling.
const stopPinch=e=>{if(e.cancelable)e.preventDefault()};
const stopMultiTouch=e=>{if(e.touches?.length>1&&e.cancelable)e.preventDefault()};
for(const type of ['gesturestart','gesturechange'])document.addEventListener(type,stopPinch,{capture:true,passive:false});
for(const type of ['touchstart','touchmove'])document.addEventListener(type,stopMultiTouch,{capture:true,passive:false});

function message(text,warn=false){msg.textContent=text;msg.classList.toggle('warn',warn)}
function fatal(text){message(text,true);form.hidden=true;$('activationRetry').hidden=false;$('activationRecover').hidden=false}
$('activationRetry').addEventListener('click',()=>location.reload());
$('activationRecover').addEventListener('click',async()=>{
 const control=$('activationRecover');control.disabled=true;
 message('Checking the PARLEY deployment…');
 try{
  const paths=['./','./index.html','./style-hf03.css','./activate-v1.0.0-stable-hf03.mjs','./payload-v1.0.0-stable-hf01.json','./manifest.webmanifest','./assets/icon192.png','./assets/icon512.png','./assets/apple-touch-icon.png','./assets/favicon.png','./models/registry.json','./vendor/tinyld/detector.mjs','./lexicon-en-et-hf02.jsonl','./lexicon-multi-hf02.jsonl','./vendor/bergamot/worker/translator-worker.js','./vendor/bergamot/worker/bergamot-translator-worker.js','./vendor/bergamot/worker/bergamot-translator-worker.wasm','./docs/THIRD-PARTY-NOTICES.md'];
  const stamp=Date.now().toString(),files=[];
  for(const path of paths){
   const canonical=new URL(path,BASE),freshURL=new URL(canonical);freshURL.searchParams.set('hf03-repair',stamp);
   const fresh=await fetch(freshURL,{cache:'no-store',credentials:'omit'});
   if(!fresh.ok)throw Error('HF03 asset unavailable');
   if(path==='./'||path==='./index.html')if(!(await fresh.clone().text()).includes('activate-v1.0.0-stable-hf03.mjs'))throw Error('HF03 deployment unavailable');
   const headers=new Headers(fresh.headers);for(const key of ['content-encoding','content-length','transfer-encoding'])headers.delete(key);
   files.push([canonical.href,new Response(await fresh.arrayBuffer(),{status:fresh.status,statusText:fresh.statusText,headers})]);
  }
  // Refresh only named PARLEY shell entries, never unregister or delete caches.
  if('caches' in globalThis){
   const name='parley-shell:'+encodeURIComponent(BASE.pathname)+':'+SHELL_REVISION;
   const cache=await caches.open(name);
   for(const [url,response] of files)await cache.put(url,response);
  }
  if('serviceWorker' in navigator)navigator.serviceWorker.getRegistration(BASE.href).then(r=>r?.update()).catch(()=>{});
  const target=new URL('./',BASE);target.searchParams.set('hf03-recovered',Date.now().toString());location.replace(target.href);
 }catch{
  message('PARLEY repair could not complete. Connect to the internet and try again.',true);control.disabled=false;
 }
});

try{
 const t=JSON.parse(localStorage.getItem('parley-preferences-v1')||'null')?.theme;
 document.documentElement.dataset.theme=t==='light'||(t==='system'&&matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';
}catch{}
function b64(value,min,max){
 if(typeof value!=='string'||value.length>Math.ceil(max/3)*4||!value.length||value.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))throw Error('Invalid Base64');
 const raw=atob(value);
 if(raw.length<min||raw.length>max||btoa(raw)!==value)throw Error('Invalid encoded data length');
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
function validate(o){
 const fields=['schema','release','kdf','iterations','cipher','salt','iv','ciphertext'];
 if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).length!==fields.length||fields.some(k=>!Object.prototype.hasOwnProperty.call(o,k))||o.schema!==1||o.release!==RELEASE||o.kdf!=='PBKDF2-SHA256'||o.iterations!==ITERATIONS||o.cipher!=='AES-256-GCM')throw Error('Unsupported release envelope');
 return Object.freeze({salt:b64(o.salt,16,16),iv:b64(o.iv,12,12),ciphertext:b64(o.ciphertext,17,1024*1024)});
}
async function loadPayload(){
 let r;
 try{r=await fetch(PAYLOAD,{credentials:'omit',cache:'no-store'})}catch{throw Error('Encrypted application unavailable. Connect to the internet and reopen PARLEY.')}
 if(!r.ok)throw Error('Encrypted application unavailable. Check the deployment files and reopen PARLEY.');
 try{
  const text=await r.text();if(text.length>1450000)throw Error('Envelope too large');
  return validate(JSON.parse(text));
 }catch{throw Error('Encrypted application is invalid or belongs to another release. Restore the matching Stable files.')}
}
const encoder=new TextEncoder();
async function derive(value,env){
 const material=await crypto.subtle.importKey('raw',encoder.encode(value),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:env.salt,iterations:ITERATIONS},material,{name:'AES-GCM',length:256},false,['decrypt']);
}
function validKey(key){
 return typeof CryptoKey==='function'&&key instanceof CryptoKey&&key.type==='secret'&&key.algorithm?.name==='AES-GCM'&&key.algorithm?.length===256&&key.extractable===false&&key.usages?.length===1&&key.usages[0]==='decrypt';
}
async function decrypt(key,env){
 if(!validKey(key))throw Error('Invalid activation key');
 return crypto.subtle.decrypt({name:'AES-GCM',iv:env.iv,additionalData:encoder.encode(RELEASE),tagLength:128},key,env.ciphertext);
}
function openDB(){
 return new Promise((resolve,reject)=>{
  let req,finished=false;
  const fail=()=>{if(!finished){finished=true;clearTimeout(timer);reject(Error('Activation storage unavailable'))}};
  const timer=setTimeout(fail,3000);
  try{req=indexedDB.open(DB,1)}catch{fail();return}
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('keys'))req.result.createObjectStore('keys')};
  req.onblocked=fail;req.onerror=fail;
  req.onsuccess=()=>{if(finished){req.result.close();return}finished=true;clearTimeout(timer);resolve(req.result)};
 });
}
async function keyOp(mode,key){
 const db=await openDB();
 return new Promise((resolve,reject)=>{
  let tx,req;
  try{
   tx=db.transaction('keys',mode==='get'?'readonly':'readwrite');
   const store=tx.objectStore('keys');
   req=mode==='get'?store.get(RELEASE):mode==='put'?store.put(key,RELEASE):store.delete(RELEASE);
  }catch(e){db.close();reject(e);return}
  const timer=setTimeout(()=>{try{tx.abort()}catch{}db.close();reject(Error('Activation storage timed out'))},3000);
  tx.oncomplete=()=>{clearTimeout(timer);db.close();resolve(req.result)};
  tx.onerror=tx.onabort=()=>{clearTimeout(timer);db.close();reject(Error('Activation storage unavailable'))};
 });
}
function probeController(){
 return new Promise(resolve=>{
  const worker=navigator.serviceWorker?.controller;
  if(!worker){resolve(false);return}
  const channel=new MessageChannel();let done=false;
  const finish=v=>{if(done)return;done=true;clearTimeout(timer);channel.port1.close();resolve(v)};
  const timer=setTimeout(()=>finish(false),600);
  channel.port1.onmessage=e=>finish(e.data?.release===RELEASE&&e.data?.revision===SHELL_REVISION&&e.data?.ready===true);
  try{worker.postMessage('PARLEY_RELEASE_READY',[channel.port2])}catch{finish(false)}
 });
}
async function prepareShell(){
 if(!('serviceWorker' in navigator))return false;
 try{
  if(await probeController())return true;
  await navigator.serviceWorker.register(new URL('sw.js',BASE),{scope:BASE.pathname,updateViaCache:'none'});
  for(let i=0;i<30;i++){if(await probeController())return true;await new Promise(r=>setTimeout(r,350))}
 }catch{}
 return false;
}
let envelope,working=false,launched=false,remembered=false;
const offlineShellReady=prepareShell();
offlineShellReady.then(ok=>{$('activationOffline').textContent=ok?'Offline activation available.':'Connect once to install the offline app shell.'});
function prompt(text,warn=false){message(text,warn);form.hidden=false;button.disabled=false;password.value=''}
// Finite-size, independently hashed lexical data; no huge JavaScript array literal.
// Keep parsing bounded to 256 entries per line and insert rows individually.
async function loadLexicon(path,expectedBytes,expectedHash,expectedRows,width){
 const response=await fetch(new URL(path,BASE),{credentials:'omit',cache:'no-store'});
 if(!response.ok)throw Error('Dictionary data unavailable (HTTP '+response.status+')');
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength!==expectedBytes)throw Error('Dictionary byte count mismatch');
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if(btoa(String.fromCharCode(...hash))!==expectedHash)throw Error('Dictionary checksum mismatch');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const first=text.indexOf('\n');
 if(first<0||first>2400)throw Error('Dictionary header missing');
 const header=JSON.parse(text.slice(0,first));
 if(header.schema!=='parley-lexicon-chunks-v1'||header.entries!==expectedRows||header.width!==width)throw Error('Dictionary schema mismatch');
 const map=new Map();let pos=first+1,chunks=0,rows=0;
 while(pos<text.length){
  const next=text.indexOf('\n',pos);
  if(next<0||next-pos>24000||next===pos)throw Error('Dictionary chunk invalid');
  const chunk=JSON.parse(text.slice(pos,next));pos=next+1;
  if(!Array.isArray(chunk)||chunk.length===0||chunk.length>256)throw Error('Dictionary chunk size invalid');
  for(const pair of chunk){
   if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||!Array.isArray(pair[1])||pair[1].length!==width||!pair[1].every(Number.isInteger))throw Error('Dictionary row invalid');
   map.set(pair[0],pair[1]);rows++;
  }
  if(rows>expectedRows)throw Error('Dictionary entry count exceeded');
  if(++chunks%32===0)await new Promise(resolve=>setTimeout(resolve,0));
 }
 if(rows!==expectedRows||map.size!==expectedRows)throw Error('Dictionary row count mismatch');
 return map;
}

async function launch(plain,key,save,fromStorage=false){
 if(launched)return;
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(plain)}catch{fatal('Encrypted application contents are invalid. Restore the matching release.');return}
 let phase='HF03-INTEGRITY',scriptNode,entry;
 try{
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',plain));
  if(btoa(String.fromCharCode(...digest))!==SCRIPT_SHA256)throw Error('Application integrity mismatch');
  // Load public modules directly from the normal HTTPS module, not from a Blob module.
  phase='HF03-DETECTOR';const detector=await import(new URL('vendor/tinyld/detector.mjs',BASE).href);
  phase='HF03-MULTILEXICON';message('Loading multilingual dictionary…');const multiFrequency={multiFrequency:await loadLexicon('lexicon-multi-hf02.jsonl',2980852,'ESGJUVgC0CJFWIVxQT3Ar3uqfNG93wcuT1yy6g7Nsyg=',137038,3)};
  phase='HF03-LEXICON';message('Loading English–Estonian dictionary…');const frequency={frequency:await loadLexicon('lexicon-en-et-hf02.jsonl',1771001,'g3un3BVtg2F35dRyxPpgrOuU3iZBqDiTPI789FMap2s=',89692,2)};
  phase='HF03-EXEC';
  const handoff={deps:{detector,multiFrequency,frequency},accept(fn){if(typeof fn==='function')entry=fn}};
  globalThis.__PARLEY_HF01_HANDOFF__=handoff;
  // A fixed CSP SHA-256 hash authorizes only this exact decrypted program.
  // No eval, new Function, unsafe-inline, or Blob script execution.
  scriptNode=document.createElement('script');scriptNode.textContent=text;
  document.head.appendChild(scriptNode);
  if(typeof entry!=='function')throw Error('Protected entry point was not executed');
  phase='HF03-INIT';entry(offlineShellReady);
 }catch(e){
  const kind=String(e?.name||'Error').replace(/[^A-Za-z0-9]/g,'').slice(0,30)||'Error';
  const detail=phase==='HF03-MULTILEXICON'||phase==='HF03-LEXICON'?' '+String(e?.message||'').slice(0,140):'';
  fatal('Application could not start ('+phase+' / '+kind+').'+detail+' Try Repair PARLEY startup.');return
 }finally{
  if(scriptNode){scriptNode.remove();scriptNode.textContent=''}
  delete globalThis.__PARLEY_HF01_HANDOFF__;text='';new Uint8Array(plain).fill(0);
 }
 launched=true;password.value='';shell.hidden=false;shell.inert=false;gate.hidden=true;document.documentElement.removeAttribute('data-locked');
 try{
  if(fromStorage){remembered=true}
  else if(save){await keyOp('put',key);remembered=true}
  else{await keyOp('delete');remembered=false}
 }catch{remembered=false}
 $('forgetActivation').disabled=false;
 $('activationState').textContent=remembered?'Activation remembered on this device.':'Activated for this session. Password may be needed next time.';
}
$('forgetActivation').addEventListener('click',async()=>{
 if(!launched)return;
 const b=$('forgetActivation');b.disabled=true;
 try{await keyOp('delete');location.reload()}
 catch{if(!remembered){location.reload();return}$('activationState').textContent='Could not forget the remembered key. Please retry.';b.disabled=false}
});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(working||launched||!envelope)return;
 const value=password.value;password.value='';
 if(!value||value.length>128){prompt('Enter the release password.',true);return}
 const save=remember.checked;working=true;button.disabled=true;message('Authenticating…');
 try{
  const key=await derive(value,envelope);let plain;
  try{plain=await decrypt(key,envelope)}catch{prompt('Incorrect password or damaged encrypted application. Check the password and try again.',true);return}
  await launch(plain,key,save);
 }catch{prompt('Activation could not complete. Try again.',true)}
 finally{working=false;if(!launched&&!form.hidden)button.disabled=false}
});
(async()=>{
 if(!globalThis.isSecureContext||!globalThis.crypto?.subtle||!globalThis.WebAssembly){fatal('A modern browser on HTTPS or localhost is required. Do not open the HTML file directly.');return}
 try{envelope=await loadPayload()}catch(e){fatal(e.message);return}
 let key;
 try{key=await keyOp('get')}catch{}
 if(key!==undefined){
  message('Checking remembered activation…');
  let plain;
  try{plain=await decrypt(key,envelope)}catch{try{await keyOp('delete')}catch{}}
  if(plain){await launch(plain,key,true,true);return}
  prompt('Remembered activation is invalid. Enter the release password again.',true);return
 }
 prompt('Enter your release password. Activation runs on this device.');
})();
