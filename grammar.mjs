// R3 bounded grammatical context. The source-language cue is an ordinary
// incomplete grammatical construction, not a complete test-sentence mapping.
// Use an existing Bergamot HTML alignment path with strictly escaped input.
// The markup is never passed to the DOM; parse only expected data tags.
// Context candidates require a complete ordered projection with nonempty spans.
const norm=s=>s.normalize('NFC').trim().toLowerCase().replace(/’/gu,"'").replace(/\s+/gu,' ');
const peel=s=>{const m=s.match(/^(\s*)([\s\S]*?)(\s*)$/u);return {lead:m[1],body:m[2],tail:m[3]}};
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const unesc=s=>s.replace(/&(amp|lt|gt|quot|apos|#39|#x27);/g,(_,e)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",'#39':"'",'#x27':"'"}[e]));
// Only these unambiguous incomplete first-person modal/desire constructions
// are handled. Other subjects, negations, tense forms etc. use R2 unchanged.
const pairs=[
 ["i would like to","ma tahaksin"],["i want to","ma tahan"],["i need to","ma pean"],
 ["i have to","ma pean"],["i must","ma pean"],["i can","ma saan"],["i could","ma võiksin"],
 ["i should","ma peaksin"],["i may","ma võin"],
 ["i plan to","ma kavatsen"],["i am trying to","ma proovin"],["i'm trying to","ma proovin"]
];
const en=new Map(pairs.map(([a,b])=>[a,b]));
const et=new Map();for(const [a,b] of pairs)if(!et.has(b))et.set(b,a);
// “Ma pean” expresses obligation; “I have to” is natural. The other
// mappings represent intended modal meanings, not universal word glosses.
et.set('ma pean','i have to');
const nounEn=new Map([['i want','ma tahan'],['i would like','ma tahaksin']]);
const nounEt=new Map([['ma tahan','i want'],['ma tahaksin','i would like']]);
const enNouns=new Set('tea coffee water milk juice bread food dinner breakfast lunch cake soup sugar salt rice fruit apples bananas ice chocolate'.split(' '));
const etNouns=new Set('teed kohvi vett piima mahla leiba toitu õhtusööki hommikusööki lõunat kooki suppi suhkrut soola riisi puuvilju õunu banaane jäätist šokolaadi'.split(' '));
const beginsNoun=(s,lang)=>{const w=norm(s).match(/^\p{L}+/u)?.[0]||'';return (lang==='en'?enNouns:etNouns).has(w)};
const verbs=new Set(('ask answer arrive bake be befriend believe borrow break bring buy call carry change clean close come cook dance decide do drink drive eat exercise explain find finish fix fly forget get give go grow have hear help hope keep know learn leave listen live look make meet move need open order pay play practice read remember rest return ride run say see sell send share shop show sing sit sleep speak spend stand start stay stop study take talk teach tell think travel try turn use visit wait walk wash watch wear work write').split(' '));
const etVerbs=/^(?:[\p{L}-]+(?:da|ta)|olla|minna|tulla|teha|näha|juua|süüa|saada|jääda|panna|surra|tuua|viia|käia)$/u;
const beginsVerb=(s,lang)=>{const first=norm(s).match(/^\p{L}+[\p{L}-]*/u)?.[0]||'';return lang==='en'?verbs.has(first):etVerbs.test(first)};
const cap=s=>s.replace(/\p{L}/u,ch=>ch.toUpperCase());
// Parse only the exact expected tag grammar; do not interpret arbitrary HTML.
// The model may move/repeat tags or leave text outside the spans. Reject all of
// those cases. Punctuation outside a tag is permitted only at sentence end.
export function projectedPair(value){
 const m=value.trim().match(/^<span id="p0">([^<>]+)<\/span>\s*<span id="p1">([^<>]+)<\/span>([.!?…]*)$/u);
 if(!m||!m[1].trim()||!m[2].trim()||!/[\p{L}]/u.test(m[1])||!/[\p{L}]/u.test(m[2]))return null;
 return [unesc(m[1]).trim(),unesc(m[2]+m[3]).trim()];
}
export async function grammaticalPair(group,translate){
 if(group.length!==2||group.some(s=>s.manual||s.uncertain||s.lang==='neutral')||group[0].lang===group[1].lang)return null;
 const [left,right]=group,[L,R]=group.map(s=>peel(s.text));
 if(!L.body||!R.body||/[.!?;,:…\n]$/u.test(L.body)||/[\n<>]/u.test(L.body+R.body)||L.body.length+R.body.length>200)return null;
 let cue=null;
 if(beginsVerb(R.body,right.lang))cue=(left.lang==='en'?en:et).get(norm(L.body));
 else if(beginsNoun(R.body,right.lang))cue=(left.lang==='en'?nounEn:nounEt).get(norm(L.body));
 if(!cue)return null;
 // Translate the full sentence in the second span's source language using a
 // semantically matched cue. Preserve source order and opposite directions.
 const full='<span id="p0">'+esc(cap(cue))+'</span> <span id="p1">'+esc(R.body)+'</span>';
 const target=left.lang;
 let output;try{output=await translate(right.lang,target,full,true)}catch(e){if(e?.name==='AbortError')throw e;return null}
 const pair=projectedPair(output);
 if(!pair)return null;
 // Check the projected prefix is compatible with the original grammatical
 // cue. A changed or dropped prefix makes the candidate untrustworthy.
 const original=norm(L.body),projected=norm(pair[0]);
 const contractions=s=>s.replace(/^i'd like(?: to)?$/,"i would like to").replace(/^i'm trying(?: to)?$/,"i am trying to").replace(/^i'll$/,"i will").replace(/^i have to$/,"i need to").replace(/^i must$/,"i need to").replace(/^i want$/,"i want to").replace(/^i would like$/,"i would like to");
 if(contractions(projected)!==contractions(original))return null;
 // Keep grammar-specific prefix translation. In mixed output it may carry an
 // infinitive marker that the opposite language expresses through inflection.
 let suffix=pair[1],mark=R.body.match(/[.!?;,:…]+$/u)?.[0]||'';
 suffix=suffix.replace(/[.!?;,:…]+$/u,'')+mark;
 if(!suffix.trim()||suffix.length>Math.max(100,R.body.length*5))return null;
 // Preserve the case of a copied proper name even if Estonian attaches a
 // grammatical ending to it, e.g. Noel → Noeliga.
 const first=suffix.match(/^\p{L}+/u)?.[0]||'';
 const proper=[...R.body.matchAll(/\p{Lu}[\p{Ll}]{2,}/gu)].some(m=>m.index>0&&first.startsWith(m[0]));
 if(!proper&&R.body.match(/^\p{Ll}/u)&&suffix.match(/^\p{Lu}/u)&&!/^I(?:\b|['’])/u.test(suffix))suffix=suffix.replace(/^\p{L}/u,ch=>ch.toLowerCase());
 return [
  {...left,result:L.lead+cap(cue)+L.tail,resultLang:right.lang,method:'grammar-cue',contextUsed:true},
  {...right,result:R.lead+suffix+R.tail,resultLang:left.lang,method:'aligned-grammar',contextUsed:true}
 ];
}
