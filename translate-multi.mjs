import {translateSegments as original,normalizeIdioms} from './translate.mjs';
import {projectedPair} from './grammar.mjs';
import {isPivot,validPair} from './languages.mjs';
const norm=s=>s.normalize('NFC').trim().toLowerCase().replace(/’/gu,"'").replace(/\s+/gu,' ');
const peel=s=>{const m=s.match(/^(\s*)([\s\S]*?)(\s*)$/u);return{lead:m[1],core:m[2],tail:m[3]}};
const mark=s=>s.match(/[.!?;,:…]+$/u)?.[0]||'';
const strip=s=>s.replace(/[.!?;,:…]+$/u,'');
const cap=s=>s.replace(/^\p{L}/u,c=>c.toUpperCase());
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
// Exact conversational expressions only. Each row is a semantic equivalent
// across the available languages, not a model-output substitution table.
const expressions=[
 ['Hello','Tere','Sveiki','Kumusta'],
 ['Good morning','Tere hommikust','Labrīt','Magandang umaga'],
 ['Good evening','Tere õhtust','Labvakar','Magandang gabi'],
 ['Good night','Head ööd','Ar labu nakti','Magandang gabi'],
 ['Good afternoon','Tere päevast','Labdien','Magandang hapon'],
 ['Goodbye','Nägemist','Uz redzēšanos','Paalam'],
 ['Thank you','Aitäh','Paldies','Salamat'],
 ['Thank you very much','Suur aitäh','Liels paldies','Maraming salamat'],
 ['How are you','Kuidas sul läheb','Kā tev iet','Kumusta ka'],
 ['No problem','Pole probleemi','Nav problēmu','Walang problema'],
 ['Take care','Hoia end','Saudzē sevi','Ingat'],
 ['Please','Palun','Lūdzu','Pakiusap'],
 ['For helping me out','Et mind aitasid','Par palīdzību','Sa pagtulong sa akin'],
 ['Yes','Jah','Jā','Oo'],['No','Ei','Nē','Hindi']
];
const codes=['en','et','lv','tl'];
function exactPhrase(text,from,to){
 const word=norm(strip(text)),i=codes.indexOf(from),j=codes.indexOf(to);
 if(i<0||j<0)return null;
 const hits=expressions.filter(row=>norm(row[i])===word);
 // Ambiguous phrase (e.g. Tagalog greeting versus farewell) goes to neural model.
 if(hits.length===1)return hits[0][j]+mark(text);
 if(from==='tl'&&word==='kamusta ka')return expressions[8][j]+mark(text);
 return null;
}
const cues={
 lv:[['i would like to','es gribētu'],['i want to','es gribu'],['i have to','man jā'],['i need to','man vajag']],
 tl:[['i want to','gusto kong'],['i would like to','nais kong'],['i need to','kailangan kong']]
};
const bareEN=new Set('ask be buy call come cook do drink drive eat find get give go have help learn listen live meet read return see sleep speak stay study take talk teach tell travel use visit wait walk work write'.split(' '));
const bareLV=/^(?:[\p{L}-]+t|būt)$/u;
const bareTL=new Set('uminom kumain pumunta magtrabaho mag-aral matulog bumili magluto tumulong magbasa magsulat umuwi makipagkita maglakad manood makinig magsalita maghintay'.split(' '));
function verb(s,lang){const w=norm(s).match(/^\p{L}+(?:-\p{L}+)*/u)?.[0]||'';return lang==='en'?bareEN.has(w):lang==='lv'?bareLV.test(w):lang==='tl'?bareTL.has(w):false}
function collapseCue(s){return norm(s).replace(/^i'd like(?: to)?$/u,'i would like to').replace(/^i would like$/u,'i would like to').replace(/^i want$/u,'i want to')}
function result(seg,value,to,method){return {...seg,result:value,resultLang:seg.lang==='neutral'?null:to,method,contextUsed:method==='aligned-grammar'||method==='grammar-cue'||method==='anchored-context'}}
async function anchored(group,translate,a,b){
 if(group.length!==3||isPivot(a,b)||group.some(x=>x.manual||x.uncertain||x.lang==='neutral'))return null;
 const [x,y,z]=group;if(x.lang!==z.lang||x.lang===y.lang)return null;
 const [X,Y,Z]=group.map(s=>peel(s.text));
 if(!X.core||!Y.core||!Z.core||/[.!?;,:…]$/u.test(X.core)||/^[,;:.!?]/u.test(Z.core)||/[,;:.!?\n<>]/u.test(Y.core)||Y.core.split(/\s+/u).length>4||group.map(s=>s.text).join('').length>250||/qzxq/iu.test(X.core+Y.core+Z.core))return null;
 let candidate;try{candidate=(await translate(x.lang,y.lang,normalizeIdioms(X.core+' QZXQ '+Z.core,x.lang))).trim()}catch(e){if(e?.name==='AbortError')throw e;return null}
 const m=[...candidate.matchAll(/(?<![\p{L}\p{N}-])QZXQ(?![\p{L}\p{N}-])/gu)];
 if(m.length!==1||candidate.match(/qzxq/giu)?.length!==1||/[<>]/u.test(candidate))return null;
 const left=candidate.slice(0,m[0].index).trim(),right=candidate.slice(m[0].index+4).trim();
 if(!/\p{L}/u.test(left)||!/\p{L}/u.test(right)||/[.!?;,:…]$/u.test(left)||/^[,;:.!?]/u.test(right)||/qzx|zxq/iu.test(left+right))return null;
 const mid=(await translate(y.lang,x.lang,Y.core)).trim();
 if(!mid)return null;
 const lower=s=>s.match(/^\p{Lu}/u)&&!/^I(?:\b|['’])/u.test(s)?s.replace(/^\p{L}/u,c=>c.toLowerCase()):s;
 return [result(x,X.lead+strip(left)+mark(X.core)+X.tail,y.lang,'anchored-context'),result(y,Y.lead+strip(lower(mid))+mark(Y.core)+Y.tail,x.lang,'neural'),result(z,Z.lead+strip(lower(right))+mark(Z.core)+Z.tail,y.lang,'anchored-context')];
}
async function grammar(group,translate,a,b){
 if(group.length!==2||isPivot(a,b)||group.some(s=>s.uncertain||s.manual||s.lang==='neutral')||group[0].lang===group[1].lang)return null;
 const [left,right]=group,[L,R]=group.map(s=>peel(s.text)),other=a==='en'?b:a,dict=cues[other];
 if(!dict||!verb(R.core,right.lang)||/[.!?;,:…]$/u.test(L.core)||/[<>\n]/u.test(L.core+R.core)||L.core.length+R.core.length>200)return null;
 const item=dict.find(x=>norm(L.core)===(left.lang==='en'?x[0]:x[1]));
 if(!item)return null;
 const cue=left.lang==='en'?item[1]:item[0],src='<span id="p0">'+esc(cap(cue))+'</span> <span id="p1">'+esc(R.core)+'</span>';
 let rendered;try{rendered=await translate(right.lang,left.lang,src,true)}catch(e){if(e?.name==='AbortError')throw e;return null}
 const split=projectedPair(rendered);
 if(!split||collapseCue(split[0])!==collapseCue(L.core))return null;
 let suffix=strip(split[1]);
 // English models sometimes align the cue's infinitive marker to the verb.
 // It already belongs to the source cue; do not introduce it into the swapped verb span.
 if(left.lang==='en'&&/ to$/u.test(norm(L.core))&&!/ to$/u.test(norm(split[0])))suffix=suffix.replace(/^to\s+/iu,'');
 suffix+=mark(R.core);
 if(!suffix.trim()||suffix.length>Math.max(100,R.core.length*5))return null;
 return [result(left,L.lead+cap(cue)+L.tail,right.lang,'grammar-cue'),result(right,R.lead+suffix+R.tail,left.lang,'aligned-grammar')];
}
export async function translatePair(segments,translate,a,b,current=()=>true){
 if(!validPair(a,b))throw Error('Invalid language pair.');
 if((a==='en'&&b==='et')||(a==='et'&&b==='en'))return original(segments,translate,current);
 let out=[];
 const guarded=async(...args)=>{if(!current())throw new DOMException('Superseded','AbortError');const t=await translate(...args);if(!current())throw new DOMException('Superseded','AbortError');return t};
 for(let i=0;i<segments.length;){
  if(!current())return null;
  const begin=i,group=segments[i].group;if(group===undefined)i++;else while(i<segments.length&&segments[i].group===group)i++;
  const list=segments.slice(begin,i),mixed=new Set(list.filter(s=>s.lang!=='neutral').map(s=>s.lang)).size>1;
  const aligned=mixed?(await grammar(list,guarded,a,b)||await anchored(list,guarded,a,b)):null;if(aligned){out.push(...aligned);continue}
  for(const seg of list){
   const to=seg.lang===a?b:seg.lang===b?a:null;
   if(!to||!seg.text.trim()){out.push(result({...seg,lang:to?seg.lang:'neutral'},seg.text,to,'unchanged'));continue}
   const {lead,core,tail}=peel(seg.text);let value=exactPhrase(core,seg.lang,to),method='phrasebook';
   if(value===null){value=(await guarded(seg.lang,to,normalizeIdioms(core,seg.lang))).trim();method=isPivot(a,b)?'pivot-neural':'neural';if(mixed)value=strip(value)+mark(core)}
   if(mixed&&core.match(/^\p{Ll}/u)&&value.match(/^\p{Lu}/u)&&!(to==='en'&&/^I(?:\b|['’])/u.test(value))&&!/^[A-Z]{2,}\b/u.test(value)&&![...core.matchAll(/\p{Lu}[\p{Ll}]{2,}/gu)].some(m=>value.startsWith(m[0])))value=value.replace(/^\p{L}/u,s=>s.toLowerCase());
   out.push(result(seg,lead+value+tail,to,method));
  }
 }
 return out;
}
