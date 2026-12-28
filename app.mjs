import {detectSegments,LANG} from './detect.mjs';
import {translator,offlineStatus,preparePacks,clearPacks} from './engine.mjs';
import {translateSegments} from './translate.mjs';
const $=id=>document.getElementById(id);
const src=$('source'),out=$('output'),langA=$('langA'),langB=$('langB');
const auto=$('auto'),theme=$('theme'),settings=$('settingsPanel');
const prefKey='parley-preferences-v1';
function prefs(){try{return JSON.parse(localStorage.getItem(prefKey))||{}}catch{return{}}}
const p=prefs();langA.value=p.a==='et'?'et':'en';langB.value=langA.value==='en'?'et':'en';auto.checked=p.auto!==false;
theme.value=['dark','light','system'].includes(p.theme)?p.theme:'dark';
function savePrefs(){try{localStorage.setItem(prefKey,JSON.stringify({a:langA.value,theme:theme.value,auto:auto.checked}))}catch{}}
const media=matchMedia('(prefers-color-scheme: light)');
function applyTheme(){const mode=theme.value==='system'?(media.matches?'light':'dark'):theme.value;document.documentElement.dataset.theme=mode;document.querySelector('meta[name=theme-color]').content=mode==='light'?'#f3f5f8':'#171b20';}
applyTheme();media.addEventListener?.('change',applyTheme);
theme.addEventListener('change',()=>{applyTheme();savePrefs()});
for(const sel of [langA,langB])sel.addEventListener('change',()=>{const other=sel===langA?langB:langA;other.value=sel.value==='en'?'et':'en';savePrefs()});
let segments=[],translation='',translatedSegments=[],rev=0,timer=null,pending=null,running=false,preparing=false,packReady=false,shellReady=false;
function header(){
 const el=$('status');el.classList.remove('ready','error');
 if(preparing){el.textContent='Preparing packs';return}
 if(running){el.textContent='Translating…';return}
 if(packReady&&shellReady){el.textContent='Offline ready';el.classList.add('ready');return}
 if(!navigator.onLine){el.textContent='Offline · packs missing';el.classList.add('error');return}
 el.textContent='On-device';el.classList.add('ready');
}
function note(s='',warn=false){$('notice').textContent=s;$('notice').classList.toggle('warn',warn)}
function progress(n,total,label){
 $('progressWrap').hidden=false;
 if(total){$('progress').value=Math.round(n/total*100);$('progressText').textContent=label+' · '+Math.round(n/total*100)+'%';}
 else{$('progress').removeAttribute('value');$('progressText').textContent=label;}
}
function endProgress(){$('progressWrap').hidden=true}
function setOutput(value='',placeholder='Translation will appear here.'){
 out.replaceChildren();
 if(value)out.textContent=value;
 else{const s=document.createElement('span');s.className='placeholder';s.textContent=placeholder;out.append(s)}
}
function enableOutput(on){$('copy').disabled=!on;$('listen').disabled=!on||!('speechSynthesis' in window)}
function stopSpeech(){if('speechSynthesis' in window)speechSynthesis.cancel();$('listen').querySelector('span').textContent='Listen';}
function updateReview(){
 const meaningful=segments.filter(s=>s.text.trim()&&/\p{L}/u.test(s.text)&&(!s.text.startsWith('http')&&!s.text.startsWith('www.')));
 $('review').hidden=!meaningful.length;
 $('segments').replaceChildren();
 const uncertain=segments.filter(s=>s.uncertain).length;
 $('reviewSummary').textContent=uncertain?('Review '+uncertain+' uncertain segment'+(uncertain===1?'':'s')):'Review language detection';
 $('reviewSummary').classList.toggle('warning',uncertain>0);
 for(const seg of meaningful){
   const row=document.createElement('div');row.className='segment';
   const label=document.createElement('div');label.className='segment-label';
   const span=document.createElement('span');span.textContent=seg.text.trim();
   const detail=document.createElement('small');detail.className='segment-evidence';
   detail.textContent=seg.manual?'Manually selected':seg.uncertain?'Uncertain · review':seg.confidence==='context'?'Context evidence':seg.confidence==='strong'?'Strong lexical evidence':seg.lang==='neutral'?'Preserved':'Tentative evidence';
   if(seg.nameHint&&!seg.manual)detail.textContent+=' · check possible name';
   label.append(span,detail);
   const sel=document.createElement('select');sel.setAttribute('aria-label','Source language for '+span.textContent.slice(0,75));
   for(const value of ['en','et','neutral']){const o=document.createElement('option');o.value=value;o.textContent=LANG[value];sel.append(o)}
   sel.value=seg.lang;
   sel.addEventListener('change',()=>{seg.lang=sel.value;seg.uncertain=false;seg.manual=true;updateReview();invalidate();setOutput('','Translating…');queue(0)});
   row.append(label,sel);$('segments').append(row)
 }
}
function invalidate(){rev++;translation='';translatedSegments=[];enableOutput(false);stopSpeech();$('direction').textContent='';clearTimeout(timer);pending=null;}
function onInput(){
 invalidate();segments=detectSegments(src.value);$('charCount').textContent=src.value.length+' / 2000';updateReview();
 if(!src.value.trim()){setOutput();note();return}
 setOutput('',auto.checked?'Waiting to translate…':'Tap Translate.');note();
 if(auto.checked)queue(650);
}
function queue(delay=0){clearTimeout(timer);const id=rev;timer=setTimeout(()=>{if(id!==rev)return;pending={id,segments:segments.map(s=>({...s})),text:src.value};drain()},delay);}
function resultDirection(list){const set=new Set(list.filter(s=>s.lang==='en'||s.lang==='et').map(s=>s.lang));return set.size===2?'EN ↔ ET':set.has('en')?'EN → ET':set.has('et')?'ET → EN':''}
async function refreshOffline(){
 try{const s=await offlineStatus();packReady=s.ready;$('modelState').textContent=s.ready?'Both language packs downloaded.':(s.stored/1e6).toFixed(1)+' / '+(s.total/1e6).toFixed(1)+' MB downloaded.';$('download').textContent=s.ready?'Verify offline packs':'Prepare offline packs';$('remove').disabled=s.stored===0||preparing||running;}
 catch{$('modelState').textContent='Offline packs unavailable. Use HTTPS or localhost.';packReady=false;}
 header();
}
async function drain(){
 if(running||preparing||!pending)return;
 const job=pending;pending=null;
 if(job.id!==rev||!job.text.trim())return;
 running=true;header();$('remove').disabled=true;enableOutput(false);note();progress(0,0,'Translating locally');
 try{
   const results=await translateSegments(job.segments,async(from,to,core,html=false)=>{
     const translated=await translator.translate(from,to,core,(n,t)=>{if(job.id===rev)progress(n,t,'Loading '+LANG[from]+' pack')},html);
     if(job.id===rev)progress(0,0,'Translating locally');
     return translated;
   },()=>job.id===rev);
   if(job.id!==rev||!results)return;
   translation=results.map(s=>s.result).join('');translatedSegments=results;
   setOutput(translation);$('direction').textContent=resultDirection(job.segments);enableOutput(!!translation);
   const unsure=job.segments.filter(s=>s.uncertain).length;
   note(unsure?'Uncertain text kept unchanged. Review detection to translate it.':results.some(s=>s.method==='aligned-grammar')?'Grammatical context applied. Review meaning.':job.segments.some(s=>s.mixedClause)?'Mixed sentence: review context and meaning.':'');
 }catch(e){
   if(job.id===rev){setOutput('','Translation unavailable.');note('Translation failed: '+(e?.message||'Unknown error'),true);translator.kill();}
 }finally{
   running=false;endProgress();header();await refreshOffline();if(pending)drain();
 }
}
let composing=false;src.addEventListener('compositionstart',()=>{composing=true;invalidate()});src.addEventListener('compositionend',()=>{composing=false;onInput()});src.addEventListener('input',()=>{if(!composing)onInput()});
$('translate').addEventListener('click',()=>{if(!src.value.trim())return;invalidate();setOutput('','Translating…');queue(0)});
auto.addEventListener('change',()=>{savePrefs();if(auto.checked&&src.value.trim())queue(0);else clearTimeout(timer)});
$('clear').addEventListener('click',()=>{src.value='';onInput();src.focus()});
$('paste').addEventListener('click',async()=>{try{let t=await navigator.clipboard.readText();src.value=t.slice(0,2000);onInput();src.focus()}catch{src.focus();note('Use the system Paste command in the input box.')}});
$('copy').addEventListener('click',async()=>{if(!translation)return;try{await navigator.clipboard.writeText(translation);note('Copied.')}catch{const selection=getSelection(),range=document.createRange();range.selectNodeContents(out);selection.removeAllRanges();selection.addRange(range);note('Text selected. Use your system Copy command.')}});
$('listen').addEventListener('click',()=>{
 if(!translation||!('speechSynthesis' in window))return;
 if(speechSynthesis.speaking){stopSpeech();return}
 const voices=speechSynthesis.getVoices().filter(v=>v.localService);
 const spoken=translatedSegments.filter(s=>s.resultLang&&s.result.trim());
 const speechJobs=spoken.map(s=>({s,voice:voices.find(v=>v.lang.toLowerCase().split('-')[0]===s.resultLang)}));
 if(!speechJobs.length||speechJobs.some(j=>!j.voice)){note('A local voice for one or both languages is unavailable.');return}
 $('listen').querySelector('span').textContent='Stop';
 speechJobs.forEach(({s,voice},i)=>{const u=new SpeechSynthesisUtterance(s.result);u.voice=voice;u.lang=voice.lang;u.onend=()=>{if(i===speechJobs.length-1)$('listen').querySelector('span').textContent='Listen'};u.onerror=()=>{stopSpeech();note('Speech playback unavailable.');};speechSynthesis.speak(u)});
});
$('settings').addEventListener('click',()=>{settings.showModal();refreshOffline()});$('closeSettings').addEventListener('click',()=>settings.close());
settings.addEventListener('click',e=>{if(e.target===settings)settings.close()});
$('download').addEventListener('click',async()=>{
 if(running||preparing){$('modelState').textContent='Please wait for the current translation to finish.';return}
 preparing=true;header();$('download').disabled=true;$('remove').disabled=true;
 try{await preparePacks((n,t)=>{$('modelState').textContent='Preparing packs… '+Math.round(n/t*100)+'%';progress(n,t,'Preparing offline packs')});note('Both language packs prepared.')}
 catch(e){note('Offline setup failed: '+e.message,true);$('modelState').textContent='Offline setup failed: '+e.message}
 finally{preparing=false;endProgress();$('download').disabled=false;await refreshOffline();if(pending)drain()}
});
$('remove').addEventListener('click',async()=>{if(preparing||running)return;if(!confirm('Remove downloaded language packs from this device?'))return;translator.kill();await clearPacks();await refreshOffline();note('Downloaded packs removed.');});
window.addEventListener('online',header);window.addEventListener('offline',header);
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(async()=>{await navigator.serviceWorker.ready;shellReady=true;await refreshOffline()}).catch(()=>{note('Offline app shell unavailable; translation may still work while online.',true)});
 navigator.serviceWorker.addEventListener('controllerchange',()=>{shellReady=!!navigator.serviceWorker.controller;header()});
}
if(!globalThis.WebAssembly||!globalThis.crypto?.subtle){note('A modern browser on HTTPS or localhost is required.',true);$('status').textContent='Unsupported';}
refreshOffline();
