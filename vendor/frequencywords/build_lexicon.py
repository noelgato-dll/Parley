"""Create a compact bilingual log-frequency lexicon from FrequencyWords 2018.
Adapted data licensed CC BY-SA 4.0; see ATTRIBUTION.md.
Run: python build_lexicon.py en_50k.txt et_50k.txt frequency.mjs
"""
import sys, math, json, re, unicodedata
from pathlib import Path
def read(path):
    counts={}
    for line in Path(path).read_text(encoding='utf-8').splitlines():
        try: word,count=line.rsplit(' ',1); count=int(count)
        except ValueError: continue
        word=unicodedata.normalize('NFC',word).lower().replace('’',"'")
        if not word or not all(c.isalpha() for c in word) or not count: continue
        counts[word]=counts.get(word,0)+count
    return counts
a,b=read(sys.argv[1]),read(sys.argv[2])
sa,sb=sum(a.values()),sum(b.values())
# Smoothing at 0.5 per million words reduces confidence on rare words.
floor=.5e-6
rows=[]
for w in sorted(a.keys()|b.keys()):
    en=a.get(w,0)/sa;et=b.get(w,0)/sb
    ratio=math.log((en+floor)/(et+floor))
    # Quantization to a tenth of a log-odds unit; flags distinguish overlap.
    q=round(max(-7,min(7,ratio))*10)
    flags=(1 if w in a else 0)|(2 if w in b else 0)
    rows.append([w,q,flags])
Path(sys.argv[3]).write_text('// FrequencyWords 2018 EN/ET-derived log-frequency index, CC BY-SA 4.0. See ATTRIBUTION.md.\nexport const frequency = new Map('+json.dumps([[w,[q,f]] for w,q,f in rows],ensure_ascii=False,separators=(',',':'))+');\n',encoding='utf-8')
print(f'{len(rows)} normalized entries, {len(a)} English, {len(b)} Estonian')
