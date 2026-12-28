import {grammaticalPair} from './grammar.mjs';
// R2 translation planning: preserve span order, optionally share context across
// one intervening foreign span, normalize conservative idioms, and preserve case.
// Pure orchestration; neural inference and model integrity stay in engine.mjs.
const norm=s=>s.normalize('NFC').toLowerCase().replace(/’/gu,"'");
// Small, openly auditable conventional conversational expressions. These are
// used only for exact expression boundaries, never arbitrary substring rewriting.
const PHRASES={
 en:new Map(Object.entries({
   'hello':'Tere','hi':'Tere','goodbye':'Nägemist','bye':'Nägemist','see you':'Näeme',
   'see you later':'Näeme hiljem','see you soon':'Näeme varsti','good morning':'Tere hommikust',
   'good night':'Head ööd','good evening':'Tere õhtust','thank you':'Aitäh','thanks':'Aitäh',
   'thank you very much':'Suur aitäh','how are you':'Kuidas sul läheb','really':'Tõesti',
   'no worries':'Pole hullu','no problem':'Pole probleemi','sounds good':'Kõlab hästi',
   "what's up":'Mis toimub','take care':'Hoia end','hang in there':'Pea vastu'
 })),
 et:new Map(Object.entries({
   'tere':'Hello','tervist':'Hello','nägemist':'Goodbye','head aega':'Goodbye',
   'kohtumiseni':'See you','näeme':'See you','näeme hiljem':'See you later',
   'tere hommikust':'Good morning','head ööd':'Good night','tere õhtust':'Good evening',
   'aitäh':'Thank you','suur aitäh':'Thank you very much','tänan':'Thank you',
   'päriselt':'Really','päriselt vä':'Really','päriselt või':'Really','kas tõesti':'Really',
   'pole hullu':'No worries','pole probleemi':'No problem','kõlab hästi':'Sounds good',
   'mis toimub':"What's up",'hoia end':'Take care','pea vastu':'Hang in there'
 }))
};
const PROPER_TARGETS=new Set(('estonia estonian english england europe european tallinn tartu parley latvia latvian finland finnish sverige sweden swedish germany german france french manila quezon philippines filipino european eesti tallinn tartu soome inglise inglimaa euroopa läti saksamaa rootsi prantsusmaa').split(' '));
const peel=s=>{const m=s.match(/^(\s*)([\s\S]*?)(\s*)$/u);return {lead:m[1],core:m[2],tail:m[3]}};
const punct=s=>{const m=s.match(/^(.*?)([.!?;,:…]+)$/su);return m?{body:m[1],mark:m[2]}:{body:s,mark:''}};
const toLang=lang=>lang==='en'?'et':'en';
function caseStyle(result,src,inside,to){
 if(!inside)return result;
 const s=src.match(/\p{L}/u)?.[0],r=result.match(/\p{L}/u)?.[0];
 if(!s||!r||s!==s.toLowerCase()||r!==r.toUpperCase()||r===r.toLowerCase())return result;
 const first=result.match(/^\W*([\p{L}]+(?:['’][\p{L}]+)?)/u)?.[1]||'';
 if(to==='en'&&/^I(?:$|['’])/u.test(first))return result;
 if(first.length>1&&first===first.toUpperCase())return result;
 if(PROPER_TARGETS.has(norm(first)))return result;
 if([...src.matchAll(/\p{Lu}[\p{Ll}]{2,}/gu)].some(m=>m.index>0&&first.startsWith(m[0])))return result;
 // Proper names copied unchanged should retain original case rather than be altered.
 const sourceWord=src.match(/\p{L}+/u)?.[0]||'';
 if(norm(first)===norm(sourceWord)&&first!==first.toLowerCase())return result;
 return result.replace(/\p{L}/u,ch=>ch.toLowerCase());
}
function preservePunctuation(value,src,mixed){
 if(!mixed)return value;
 const wanted=punct(src).mark,got=punct(value);
 // The separator belongs to the source segment; do not invent punctuation
 // between different-language fragments, or drop user punctuation.
 return got.body.trimEnd()+wanted;
}
function lookupPhrase(core,lang){
 const {body,mark}=punct(core);
 const found=PHRASES[lang]?.get(norm(body.trim()).replace(/\s+/gu,' '));
 return found?found+mark:null;
}
export function normalizeIdioms(text,lang){
 if(lang!=='en')return text;
 // Normalize only common idioms in narrowly recognized grammatical contexts.
 // This provides the neural engine a clear semantic paraphrase, retaining
 // tense/modality and avoiding substitutions for the literal noun "wing".
 let t=text.replace(/’/gu,"'");
 t=t.replace(/\b((?:let's|let us|i'll|we'll|you'll|they'll|we can|i can|you can|we should|i should|we could|i could|we will|i will)\s+(?:just\s+)?)wing it\b/giu,'$1improvise');
 t=t.replace(/\b((?:let's|let us|we should|we can)\s+)call it a day\b/giu,'$1stop for today');
 t=t.replace(/\bkeep me posted\b/giu,'keep me informed');
 t=t.replace(/\b((?:i am|i'm|he is|he's|she is|she's|we are|we're|they are|they're|i feel|i'm feeling)\s+(?:a bit\s+|a little\s+|slightly\s+)?)under the weather\b/giu,'$1unwell');
 return t;
}
function makeResult(seg,text,contextUsed=false,method='neural'){
 return {...seg,result:text,resultLang:seg.lang==='neutral'?null:toLang(seg.lang),contextUsed,method};
}
async function translateCore(core,lang,translate,inside,mixed){
 const direct=lookupPhrase(core,lang);
 if(direct!==null)return {text:caseStyle(direct,core,inside,toLang(lang)),method:'phrasebook'};
 // Treat a comma-separated conventional greeting/farewell as its own
 // expression, without breaking ordinary monolingual clauses into words.
 const clauses=core.split(/([,;:])/u);
 if(clauses.length>=3&&clauses.some((piece,i)=>i%2===0&&lookupPhrase(piece.trim(),lang)!==null)){
   let result='',hasPhrase=false;
   for(let i=0;i<clauses.length;i++){
     if(i%2===1){result+=clauses[i];continue}
     const {lead,core:body,tail}=peel(clauses[i]);
     if(!body){result+=clauses[i];continue}
     const phrase=lookupPhrase(body,lang);
     let tr;
     if(phrase!==null){tr=phrase;hasPhrase=true}
     else tr=await translate(lang,toLang(lang),normalizeIdioms(body,lang));
     result+=lead+caseStyle(preservePunctuation(tr.trim(),body,true),body,inside||i>0,toLang(lang))+tail;
   }
   return {text:result,method:hasPhrase?'phrasebook+neural':'neural'};
 }
 const prepared=normalizeIdioms(core,lang),r=await translate(lang,toLang(lang),prepared);
 return {text:caseStyle(preservePunctuation(r.trim(),core,mixed),core,inside,toLang(lang)),method:prepared!==core.replace(/’/gu,"'")?'idiom+neural':'neural'};
}
async function regular(seg,translate,inside,mixed){
 if(seg.lang==='neutral'||!seg.text.trim())return makeResult(seg,seg.text,false,'unchanged');
 const {lead,core,tail}=peel(seg.text);
 if(!core)return makeResult(seg,seg.text,false,'unchanged');
 const r=await translateCore(core,seg.lang,translate,inside,mixed);
 return makeResult(seg,lead+r.text+tail,false,r.method);
}
// Conservative contextual pass, limited to an A-B-A clause. Translate the
// two outer source-language fragments together with a placeholder between.
// Reject the candidate if the engine moves/loses the anchor, leaves a blank
// flank, attaches morphology to it, or leaves a suspicious partial marker.
// A fallback uses the original independent fragments; user override takes precedence.
async function contextual(group,translate){
 if(group.length!==3||group.some(s=>s.manual||s.uncertain||s.lang==='neutral'))return null;
 const [a,b,c]=group;if(a.lang!==c.lang||a.lang===b.lang)return null;
 const A=peel(a.text),B=peel(b.text),C=peel(c.text);
 if(!A.core||!B.core||!C.core||/[.!?;,:…]$/u.test(A.core)||/^[,;:.!?]/u.test(C.core)||/[,;:.!?\n]/u.test(B.core))return null;
 if(B.core.split(/\s+/u).length>4||group.map(s=>s.text).join('').length>250)return null;
 if([A.core,B.core,C.core].some(t=>/qzxq/iu.test(t)))return null;
 if(lookupPhrase(A.core,a.lang)!==null||lookupPhrase(C.core,c.lang)!==null)return null;
 const marker='QZXQ',input=normalizeIdioms(A.core+' '+marker+' '+C.core,a.lang);
 const candidate=(await translate(a.lang,toLang(a.lang),input)).trim();
 const match=[...candidate.matchAll(/(?<![\p{L}\p{N}-])QZXQ(?![\p{L}\p{N}-])/gu)];
 if(match.length!==1||candidate.match(/qzxq/giu)?.length!==1)return null;
 const start=match[0].index,pre=candidate.slice(0,start).trim(),post=candidate.slice(start+marker.length).trim();
 if(!/\p{L}/u.test(pre)||!/\p{L}/u.test(post)||/[.!?;,:…]$/u.test(pre)||/^[,;:.!?]/u.test(post))return null;
 // Reject clearly foreign or markup-like placeholder artifacts. This
 // guards shape/order, not semantic correctness of the candidate.
 if(/[<>]/u.test(candidate)||/qzx|zxq/iu.test(pre+post))return null;
 const middle=await regular(b,translate,true,true);
 const left=caseStyle(preservePunctuation(pre,A.core,true),A.core,false,toLang(a.lang));
 const right=caseStyle(preservePunctuation(post,C.core,true),C.core,true,toLang(c.lang));
 return [makeResult(a,A.lead+left+A.tail,true,'context+neural'),middle,makeResult(c,C.lead+right+C.tail,true,'context+neural')];
}
export async function translateSegments(segments,translate,stillCurrent=()=>true){
 const results=[];
 for(let i=0;i<segments.length;){
   if(!stillCurrent())return null;
   const start=i,groupId=segments[i].group;
   if(groupId===undefined)i++;
   else{while(i<segments.length&&segments[i].group===groupId)i++}
   const group=segments.slice(start,i),mixed=new Set(group.filter(s=>s.lang!=='neutral').map(s=>s.lang)).size>1;
   const guarded=async(...args)=>{if(!stillCurrent())throw new DOMException('Superseded','AbortError');const r=await translate(...args);if(!stillCurrent())throw new DOMException('Superseded','AbortError');return r};
   let contextualResult=null;
   if(mixed)contextualResult=await grammaticalPair(group,guarded);
   if(mixed&&!contextualResult)contextualResult=await contextual(group,guarded);
   if(contextualResult){results.push(...contextualResult);continue}
   for(let j=0;j<group.length;j++){
     if(!stillCurrent())return null;
     results.push(await regular(group[j],guarded,j>0,mixed));
   }
 }
 return results;
}
