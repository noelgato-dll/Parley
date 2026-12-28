import {detectAll} from './vendor/tinyld/detector.mjs';
import {multiFrequency} from './vendor/frequencywords/multi-frequency.mjs';
import {detectSegments as original} from './detect.mjs';
import {LANGS,validPair} from './languages.mjs';
const norm=s=>s.normalize('NFC').toLowerCase().replace(/’/gu,"'");
const set=s=>new Set(s.split(/\s+/u));
const GRAM={
 en:set('i you we they he she it my your our their his her the a an of to from in at for with without and or but if then because please this that these those have has had am are is was were be been do does did will would can could should must might may not how why who when where what which yes no so later today tomorrow yesterday now here there'),
 et:set('ma mina sa sina ta tema te teie nad nemad meie meiega neil meil minu sinu nende enda ei ja et aga või kui kas mis kes kus kust kuhu miks millal pole mitte olen oled oleme olete olid oli olnud oleks saab saan saad saame peab võin võiks kuidas väga palun aitäh jah siin seal praegu nüüd täna homme eile enne pärast kuni üle alla tere'),
 lv:set('es tu viņš viņa mēs jūs viņi viņas man tev viņam mums jums mani tevi savu mans tavs mūsu jūsu ir bija būs būt esmu esi esam esat ne nav nē jā un vai bet ka kā kad kur kāpēc ko kas cik par ar bez no uz pie pēc pirms līdz tā tas tāds šis šī šie te tur šeit tagad šodien rīt vakar lūdzu paldies sveiki labdien labrīt'),
 tl:set('ako ikaw siya kami tayo kayo sila ko mo niya natin namin ninyo nila akin iyo kanya atin amin inyo kanila ang ng mga sa ay na pa ba po opo ho hindi oo wala mayroon may din rin naman lang lamang para kung kapag dahil kasi habang pero at o kaya kung saan kailan ano sino bakit paano gaano ito iyan iyon dito diyan doon ngayon bukas kahapon salamat kumusta kamusta magandang mabuti gusto kailangan paki sige tara talaga puwede pwede pasensya ingat')
};
const CONV={
 lv:set('labrīt labdien labvakar sveiki paldies lūdzu atvainojiet uzredzēšanos gribētu dzert tēju kafiju ēst mājās rīgā latvijā strādāju dzīvoju labi prieks satikties cilvēks'),
 tl:set('kumusta kamusta salamat magandang umaga gabi hapon tanghali ingat paalam pasensya kape tsaa tubig pagkain bahay trabaho eskwela mahal kita kumain uminom matulog punta pumunta kain inom tara aalis umuwi uuwi pagod masaya masarap masama maganda mabait sandali mamaya ngayon bukas kahapon gustong gusto kong kailangan nating nakakaintindi kaibigan po opo taga taga saan bakit tagalog pilipinas pilipino')
};
const AMBIG=set('on me see tea tee a as at in is he no so to ma sa ka ba po na may din rin kita ko mo es tu ar an la si se ja arm hall main all era seal room king end and can art pan plane mine line roll sale side ring test tag sport son');
const EN_CONTRACTION=/^(?:(?:i|you|we|they|he|she|it|that|what|who|where|there|here|let|this|how|when|why)'(?:m|re|s|ve|ll|d)|[a-z]+n't)$/u;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const TINY=new Map();
function tiny(s){let v=TINY.get(s);if(!v){v=detectAll(s);if(TINY.size>=512)TINY.clear();TINY.set(s,v)}return v}
function word(raw,a,b){
 const w=norm(raw), row=multiFrequency.get(w)||[0,0,0,0],i=LANGS.indexOf(a),j=LANGS.indexOf(b);
 const ga=GRAM[a].has(w),gb=GRAM[b].has(w),ca=CONV[a]?.has(w),cb=CONV[b]?.has(w);
 let s=clamp((row[i]-row[j])*.09,-4.3,4.3);
 const amb=AMBIG.has(w)&&(ga&&gb||row[i]>15&&row[j]>15&&Math.abs(row[i]-row[j])<25);
 if(ga&&!gb||ca&&!cb&&!gb)s=Math.max(s,3.7);
 if(gb&&!ga||cb&&!ca&&!ga)s=Math.min(s,-3.7);
 if((ga&&gb)||amb)s=clamp(s,-.6,.6);
 if(a==='en'&&(EN_CONTRACTION.test(w)||raw==='I'))s=5.2;
 if(b==='en'&&(EN_CONTRACTION.test(w)||raw==='I'))s=-5.2;
 for(const [l,rx] of [['lv',/[āēīūčģķļņ]/u],['et',/[õäöü]/u]])if(rx.test(w)){
   if(a===l)s=5.2;else if(b===l)s=-5.2;
 }
 if(!row[i]&&!row[j]&&!ga&&!gb&&!ca&&!cb&&w.length>=4){const r=tiny(w);const p=r.find(x=>x.lang===a)?.accuracy||0,q=r.find(x=>x.lang===b)?.accuracy||0;s=clamp(Math.log((p+.001)/(q+.001))*.38,-1.9,1.9);if(r[0]?.lang!==a&&r[0]?.lang!==b)s*=.4;}
 return {w,s,amb:amb||ga&&gb,context:false,known:!!(row[i]||row[j]||ga||gb||ca||cb)};
}
function segmentPart(part,group,a,b){
 const ms=[...part.matchAll(/\p{L}+(?:['’\-]\p{L}+)*/gu)];if(!ms.length)return [{text:part,lang:'neutral',uncertain:false,group}];
 const v=ms.map(m=>word(m[0],a,b)),n=v.length;
 // Recognized function-word sequences constrain ambiguous homographs.
 const boosts=[['tl',/^(?:ang mga|ng mga|gusto ko|gusto kong|mahal kita|salamat po|kumusta ka|kamusta ka|magandang umaga|magandang gabi|magandang hapon|ako ay|hindi ko|hindi ako|sa akin|sa iyo|sa bahay|sa trabaho)$/u],
 ['lv',/^(?:es esmu|es gribu|es gribētu|kā tev|kā jums|man ir|man nav|tu esi|mēs esam|jūs esat|labu nakti)$/u],
 ['et',/^(?:ma ei|ei tea|see on|ma olen|mul on|me oleme|tere hommikust|head ööd)$/u],
 ['en',/^(?:see you|drink tea|on the|help me|i am|i want|i have|i need|thank you|good morning|good night|how are|are you|can you)$/u]];
 for(let i=0;i<n-1;i++){
  const gap=part.slice(ms[i].index+ms[i][0].length,ms[i+1].index);if(/[,;:.!?\n]/u.test(gap))continue;
  const phrase=v[i].w+' '+v[i+1].w;
  for(const [lang,re] of boosts)if((lang===a||lang===b)&&re.test(phrase)){const direction=lang===a?1:-1;for(const j of [i,i+1]){v[j].s=clamp(v[j].s+direction*4.4,-5.8,5.8);v[j].context=true}}
 }
 const whole=tiny(part),wa=whole.find(x=>x.lang===a)?.accuracy||0,wb=whole.find(x=>x.lang===b)?.accuracy||0;
 const bias=clamp(Math.log((wa+.001)/(wb+.001))*.045,-.25,.25);
 const dp=Array.from({length:n},()=>[0,0]),prev=Array.from({length:n},()=>[0,1]);
 for(let i=0;i<n;i++){
  const gap=i?part.slice(ms[i-1].index+ms[i-1][0].length,ms[i].index):'';
  const switchCost=/[,;:!?\n]/u.test(gap)?1.1:i&&v[i].s*v[i-1].s<-5?1.9:2.8;
  for(let j=0;j<2;j++){const em=(v[i].s+bias)*(j===0?1:-1);if(!i){dp[i][j]=em;continue}const stay=dp[i-1][j],change=dp[i-1][1-j]-switchCost;if(stay>=change){dp[i][j]=stay+em;prev[i][j]=j}else{dp[i][j]=change+em;prev[i][j]=1-j}}
 }
 const states=Array(n);states[n-1]=dp[n-1][0]>=dp[n-1][1]?0:1;for(let i=n-1;i>0;i--)states[i-1]=prev[i][states[i]];
 const result=[];let start=0,chars=0;
 const emit=(end,ce)=>{
  const value=part.slice(chars,ce),sign=states[start]===0?1:-1,lang=sign===1?a:b,other=sign===1?b:a,scores=v.slice(start,end);
  const support=scores.reduce((s,x)=>s+x.s*sign,0),strong=scores.some(x=>x.s*sign>=2.5&&(x.known||x.context)),ctx=scores.some(x=>x.context&&x.s*sign>2);
  const guess=tiny(value),p=guess.find(x=>x.lang===lang)?.accuracy||0,q=guess.find(x=>x.lang===other)?.accuracy||0;
  const ambiguous=scores.length===1&&scores[0].amb&&!scores[0].context;
  const ok=!ambiguous&&(strong||scores.length>=2&&support>=3.1||scores.length>=2&&p>=.055&&p>q*3&&guess[0]?.lang===lang);
  const nameHint=ms.slice(start,end).some((m,i)=>start+i>0&&/^\p{Lu}[\p{Ll}]{2,}$/u.test(m[0]));
  result.push({text:value,lang:ok?lang:'neutral',suggested:lang,uncertain:!ok,confidence:!ok?'uncertain':ctx?'context':strong?'strong':'tentative',nameHint,group});start=end;chars=ce;
 };
 for(let i=1;i<n;i++)if(states[i]!==states[i-1])emit(i,ms[i].index);emit(n,part.length);
 if(new Set(result.filter(s=>s.lang!=='neutral').map(s=>s.lang)).size>1)result.forEach(s=>s.mixedClause=true);
 return result;
}
function parts(text){const out=[];let start=0;for(let i=0;i<text.length;i++)if(text[i]==='\n'||(/[.!?;]/u.test(text[i])&&(!text[i+1]||/\s/u.test(text[i+1])))){out.push(text.slice(start,i+1));start=i+1}if(start<text.length)out.push(text.slice(start));return out}
export function detectPair(text,a,b){
 if(!validPair(a,b)||!text)return [];
 if((a==='en'&&b==='et')||(a==='et'&&b==='en'))return original(text);
 const protectedRe=/(https?:\/\/[^\s]+|www\.[^\s]+|[\w.+-]+@[\w.-]+\.[a-z]{2,})/giu;
 const result=[];let cursor=0,group=0;
 const add=s=>{for(const p of parts(s))result.push(...segmentPart(p,group++,a,b))};
 for(const m of text.matchAll(protectedRe)){add(text.slice(cursor,m.index));result.push({text:m[0],lang:'neutral',uncertain:false,group:group++});cursor=m.index+m[0].length}
 add(text.slice(cursor));return result.map((p,i)=>({...p,id:i}));
}
