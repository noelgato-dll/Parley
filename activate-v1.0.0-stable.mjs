// Public Stable activation bootstrap. No passwords, raw keys or protected logic here.
const RELEASE='parley/v1.0.0/stable/1';
const ITERATIONS=600000;
const BASE=new URL('./',import.meta.url);
const PAYLOAD=new URL('payload-v1.0.0-stable.json',BASE);
const DB='parley-activation-v1:'+encodeURIComponent(BASE.pathname);
const $=id=>document.getElementById(id);
const form=$('activationForm'),password=$('releasePassword'),button=$('activateButton'),remember=$('rememberActivation');
const msg=$('activationMessage'),gate=$('activation'),shell=$('shell');
document.documentElement.setAttribute('data-locked','');
function message(text,warn=false){msg.textContent=text;msg.classList.toggle('warn',warn)}
function fatal(text){message(text,true);form.hidden=true;$('activationRetry').hidden=false}
$('activationRetry').addEventListener('click',()=>location.reload());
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
  channel.port1.onmessage=e=>finish(e.data?.release===RELEASE&&e.data?.ready===true);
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
async function launch(plain,key,save,fromStorage=false){
 if(launched)return;
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(plain)}catch{fatal('Encrypted application contents are invalid. Restore the matching release.');return}
 const url=URL.createObjectURL(new Blob([text],{type:'text/javascript'}));
 text='';new Uint8Array(plain).fill(0);
 try{
  const module=await import(url);
  if(typeof module.startApp!=='function')throw Error('Invalid application entry point');
  module.startApp(offlineShellReady);
 }catch{fatal('Application could not start. Reload or restore the matching Stable files.');return}
 finally{URL.revokeObjectURL(url)}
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
