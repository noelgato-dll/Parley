// Public language and routing metadata. All inference is local.
export const LANG=Object.freeze({en:'English',et:'Estonian',lv:'Latvian',tl:'Tagalog',neutral:'Keep original'});
export const LANGS=Object.freeze(['en','et','lv','tl']);
export const isLanguage=x=>LANGS.includes(x);
export const validPair=(a,b)=>isLanguage(a)&&isLanguage(b)&&a!==b;
export const pairName=(a,b)=>LANG[a]+' ↔ '+LANG[b];
export const isPivot=(a,b)=>a!=='en'&&b!=='en';
export const directionKeys=(a,b)=>{if(!validPair(a,b))throw Error('Select two different languages.');return isPivot(a,b)?[a+'en','en'+b,b+'en','en'+a]:[a+b,b+a]};
export const route=(a,b)=>{if(!validPair(a,b))throw Error('Select two different languages.');return isPivot(a,b)?[[a,'en'],['en',b]]:[[a,b]]};
