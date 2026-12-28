// PARLEY DEV R3: offline bilingual word-frequency evidence + grammatical
// context + conservative sequence decoding. No text is sent outside the app.
import {detectAll} from './vendor/tinyld/detector.mjs';
import {frequency} from './vendor/frequencywords/frequency.mjs';
export const LANG={en:'English',et:'Estonian',neutral:'Keep original'};
const clamp=(n,l,h)=>Math.min(h,Math.max(l,n));
const normalize=s=>s.normalize('NFC').toLowerCase().replace(/’/gu,"'");
const HOMOGRAPHS=new Set(('on me see tea tee just arm hall main all era seal room king no so to a as at in is he mis mist anna pine six pool need end and can art pan plane mine line roll sale side ring test tag sport son').split(' '));
const EN_GRAM=new Set(('i you we they he she it my your our their his her the a an of to from in at for with without and or but if then because please this that these those have has had am are is was were be been do does did will would can could should must might may not how why who when where what which yes no so').split(' '));
const ET_GRAM=new Set(('ma mina sa sina ta tema te teie nad nemad meie meiega neil meil minu sinu nende enda ei ja et aga või kui kas mis kes kus kust kuhu miks millal pole mitte olen oled oleme olete olid oli olnud oleks saab saan saad saame peab võin võiks kuidas väga palun aitäh jah siin seal praegu nüüd täna homme eile enne pärast kuni üle alla').split(' '));
const EN_CONTRACTION=/^(?:(?:i|you|we|they|he|she|it|that|what|who|where|there|here|let|this|how|when|why|someone|everybody|everyone|something)'(?:m|re|s|ve|ll|d)|(?:[a-z]+n't)|(?:[a-z]+n['’]t))$/u;
const EN_DETS=new Set(['a','an','the','my','your','our','their','his','her','this','that','these','those','some']);
const EN_OBJS=new Set(['you','me','him','her','it','us','them','someone','something']);
const ET_VERBS=new Set(['on','oli','oleks','ole','olnud','saab','tuleb','läheb','tähendab','tundub','teeb','aitab','võib','peab','näeb']);
const EN_TEA=new Set(['drink','drinks','drinking','drank','cup','cups','brew','brewing','hot','green','black','iced','herbal','sweet','milk','some','more','more','coffee','chai','kettle','sip','sipping','make','making','made']);
function tinyScore(s){
  const r=detectAll(s);
  const en=r.find(x=>x.lang==='en')?.accuracy||0,et=r.find(x=>x.lang==='et')?.accuracy||0;
  return{en,et,top:r[0]?.lang,diff:Math.log((en+.001)/(et+.001))};
}
function wordEvidence(raw){
 const w=normalize(raw);
 if(EN_CONTRACTION.test(w))return {s:5.1,strong:true,known:true,ambiguous:false,kind:'contraction'};
 if(/[õäöüšž]/u.test(w))return {s:-4.9,strong:true,known:true,ambiguous:false,kind:'diacritic'};
 const row=frequency.get(w);
 let val=row?clamp(row[0]*.086,-4.35,4.35):0;
 const ambiguous=HOMOGRAPHS.has(w);
 // Use both empirical evidence and distinctive function words.
 if(EN_GRAM.has(w)&&!ET_GRAM.has(w)&&(!ambiguous||['a','so','to','and','no','in','at','as','is','he'].includes(w))){
   val=Math.max(val,3.0);
 }
 if(ET_GRAM.has(w)&&!EN_GRAM.has(w)&&!ambiguous)val=Math.min(val,-3.5);
 if(w==='i'&&raw==='I')val=4.8;
 if(ambiguous&&!['a','so','to','and','no','in','at','as','is','he','mis'].includes(w))val=clamp(val,-.6,.6);
 if(!row&&!EN_GRAM.has(w)&&!ET_GRAM.has(w)){
   if(w.length>=4){const t=tinyScore(w);val=clamp(t.diff*.24,-1.1,1.1)*(t.top==='en'||t.top==='et'?1:.25);}
 }
 if(!/[a-zõäöüšž]/iu.test(w))val=0;
 return {s:val,strong:Math.abs(val)>=1.9&&!ambiguous,known:!!row||EN_GRAM.has(w)||ET_GRAM.has(w),ambiguous,kind:'frequency'};
}
function contextualEvidence(matches){
 const ws=matches.map(m=>normalize(m[0])),v=matches.map(m=>wordEvidence(m[0]));
 const boost=(i,delta)=>{if(!v[i])return;v[i].s=clamp(v[i].s+delta,-5.6,5.6);v[i].context=true;if(Math.abs(v[i].s)>=2.1)v[i].strong=true};
 for(let i=0;i<ws.length;i++){
   const w=ws[i],p=ws[i-1],p2=ws[i-2],n=ws[i+1],n2=ws[i+2];
   const before=i>0?matches[i].input.slice(matches[i-1].index+matches[i-1][0].length,matches[i].index):'';
   const after=i+1<ws.length?matches[i].input.slice(matches[i].index+matches[i][0].length,matches[i+1].index):'';
   const noBreakBefore=!/[,;:.!?\n]/u.test(before),noBreakAfter=!/[,;:.!?\n]/u.test(after);
   // English verb see versus Estonian demonstrative see.
   if(w==='see'&&noBreakAfter&&EN_OBJS.has(n)){boost(i,5.2);boost(i+1,1.2)}
   else if(w==='see'&&noBreakAfter&&ET_VERBS.has(n)){boost(i,-5.2);boost(i+1,-3.5)}
   else if(w==='see'&&noBreakAfter&&(EN_DETS.has(n)||n==='now'))boost(i,4.2);
   if(w==='see'&&noBreakBefore&&['can','could','will','would','did','do','to','please','must','might','may'].includes(p))boost(i,4.1);
   // Estonian negation ei tea; English beverage in tea-related contexts.
   if(w==='tea'){
     if(noBreakBefore&&p==='ei'){boost(i,-5.2);boost(i-1,-1.3)}
     else if((noBreakBefore&&EN_TEA.has(p))||(noBreakAfter&&EN_TEA.has(n))||(noBreakBefore&&EN_DETS.has(p)&&!ET_GRAM.has(p)))boost(i,4.5);
     else if(noBreakBefore&&['tahan','tahaksin','soovin','sooviksin'].includes(p))boost(i,4.5); // bare Estonian tea is not the infinitive teada
     else if(noBreakAfter&&['please','or','and'].includes(n))boost(i,2.5);
   }
   // English prepositional on vs Estonian copula on.
   if(w==='on'){
     if(noBreakAfter&&(EN_DETS.has(n)||['time','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','top'].map(normalize).includes(n)))boost(i,4.7);
     else if(noBreakBefore&&['ma','ta','see','tal','mul','sul','meil','neil','siin','seal','nendel'].includes(p))boost(i,-4.4);
     else if(noBreakAfter&&['hea','halb','ilus','tore','õige','vale','vaja','aeg','väga','siin','seal','olemas'].includes(n))boost(i,-4.4);
   }
   if(w==='me'){
     if(noBreakBefore&&['help','tell','give','show','let','ask','call','meet','see','love','like','find','with','for','to','from'].includes(p))boost(i,4.4);
     else if(noBreakAfter&&['oleme','saame','läheme','teeme','tahame','räägime','võime','peame','ei'].includes(n))boost(i,-4.5);
   }
   if(w==='tee'){
     if(noBreakBefore&&['golf','golfing','shirt','t'].includes(p)||noBreakAfter&&['shirt','off','time'].includes(n))boost(i,4.5);
     else if(noBreakBefore&&['ei','ära','ma','sa','see','palun'].includes(p)||noBreakAfter&&['seda','puhas','pealt','juua'].includes(n))boost(i,-3.5);
   }
   // 'just' can be English 'merely' or Estonian 'exactly/just now'.
   if(w==='just'&&noBreakBefore&&EN_CONTRACTION.test(p||''))boost(i,3.5);
   if(w==='just'&&noBreakBefore&&['ma','sa','ta','see','oli','on','olen'].includes(p))boost(i,-2.8);
 }
 return v;
}
function sentenceParts(text){
  const parts=[];let start=0;
  for(let i=0;i<text.length;i++){
    if(text[i]==='\n'||(/[.!?;]/u.test(text[i])&&(!text[i+1]||/\s/u.test(text[i+1])))){
      parts.push(text.slice(start,i+1));start=i+1;
    }
  }
  if(start<text.length)parts.push(text.slice(start));
  return parts;
}
function segmentSentence(part,group){
  const matches=[...part.matchAll(/\p{L}+(?:['’\-]\p{L}+)*/gu)];
  if(!matches.length)return [{text:part,lang:'neutral',uncertain:false,group}];
  const scores=contextualEvidence(matches),whole=tinyScore(part),bias=clamp(whole.diff*.035,-.24,.24);
  const n=scores.length,dp=Array.from({length:n},()=>[0,0]),prev=Array.from({length:n},()=>[0,1]);
  for(let i=0;i<n;i++){
    const gap=i>0?part.slice(matches[i-1].index+matches[i-1][0].length,matches[i].index):'';
    const opposing=i>0&&Math.sign(scores[i-1].s)!==Math.sign(scores[i].s)&&Math.abs(scores[i-1].s)>2&&Math.abs(scores[i].s)>2;
    // Punctuation is weak evidence for a language switch, not a hard split.
    const switchCost=/[,;:!?\n]/u.test(gap)?1.15:opposing?2.0:2.85;
    for(let st=0;st<2;st++){
      const emission=(scores[i].s+bias)*(st===0?1:-1);
      if(i===0){dp[i][st]=emission;continue}
      const same=dp[i-1][st],other=dp[i-1][1-st]-switchCost;
      if(same>=other){dp[i][st]=same+emission;prev[i][st]=st}else{dp[i][st]=other+emission;prev[i][st]=1-st}
    }
  }
  const states=Array(n);states[n-1]=dp[n-1][0]>=dp[n-1][1]?0:1;
  for(let i=n-1;i>0;i--)states[i-1]=prev[i][states[i]];
  const result=[];let wStart=0,charStart=0;
  const emit=(end,charEnd)=>{
    const raw=part.slice(charStart,charEnd),lang=states[wStart]===0?'en':'et',sign=lang==='en'?1:-1;
    const words=scores.slice(wStart,end),rawWords=matches.slice(wStart,end);
    const evidence=words.some(x=>x.strong&&x.s*sign>1.9);
    const support=words.reduce((sum,x)=>sum+x.s*sign,0);
    const guess=tinyScore(raw),chosen=lang==='en'?guess.en:guess.et,other=lang==='en'?guess.et:guess.en;
    const isolatedAmbiguous=rawWords.length===1&&words[0].ambiguous&&!words[0].context;
    const confidence=!isolatedAmbiguous&&(evidence||(words.length>=2&&support>2.6)||(words.length===1&&words[0].known&&Math.abs(words[0].s)>=2.4)||(rawWords.length>=2&&chosen>=.045&&chosen>other*3&&guess.top===lang));
    // Human-readable evidence indicators (not calibrated probabilities).
    const contextual=words.some(x=>x.context&&x.s*sign>1.9);
    const strongest=words.filter(x=>x.strong&&x.s*sign>1.9).length;
    const nameHint=rawWords.some((m,i)=>wStart+i>0&&/^\p{Lu}[\p{Ll}]{2,}$/u.test(m[0])&&!EN_GRAM.has(normalize(m[0]))&&!ET_GRAM.has(normalize(m[0])));
    const level=!confidence?'uncertain':contextual?'context':strongest&&support>2.4?'strong':'tentative';
    result.push({text:raw,lang:confidence?lang:'neutral',suggested:lang,uncertain:!confidence,confidence:level,nameHint,group});
    wStart=end;charStart=charEnd;
  };
  for(let i=1;i<n;i++)if(states[i]!==states[i-1])emit(i,matches[i].index);
  emit(n,part.length);
  if(new Set(result.filter(s=>s.lang!=='neutral').map(s=>s.lang)).size>1)result.forEach(s=>s.mixedClause=true);
  return result;
}
export function detectSegments(text){
 if(!text)return [];
 const protectedRe=/(https?:\/\/[^\s]+|www\.[^\s]+|[\w.+-]+@[\w.-]+\.[a-z]{2,})/giu;
 const result=[];let cursor=0,group=0;
 const add=s=>{for(const sentence of sentenceParts(s))result.push(...segmentSentence(sentence,group++))};
 for(const m of text.matchAll(protectedRe)){
   add(text.slice(cursor,m.index));result.push({text:m[0],lang:'neutral',uncertain:false,group:group++});cursor=m.index+m[0].length;
 }
 add(text.slice(cursor));
 return result.map((p,i)=>({...p,id:i}));
}
