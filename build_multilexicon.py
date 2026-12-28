"""FrequencyWords 2018 independent four-language evidence. CC BY-SA 4.0.
Run with EN, ET, LV, TL input files and output path. TL source is tl_full.txt.
Zero = unseen. Nonzero values quantize log-frequency above the smoothing floor.
"""
from pathlib import Path
import math,json,sys,unicodedata
def read(p):
    d={}
    for line in Path(p).read_text(encoding='utf8').splitlines():
        try:w,n=line.rsplit(' ',1);n=int(n)
        except ValueError:continue
        w=unicodedata.normalize('NFC',w).lower()
        if not w or not all(c.isalpha() for c in w) or n<1:continue
        d[w]=d.get(w,0)+n
    return d
ds=[read(p) for p in sys.argv[1:5]]
tot=[sum(d.values()) for d in ds]
words=sorted(set().union(*ds));floor=.5e-6
def q(d,t,w):return min(140,max(1,round(math.log1p(d[w]/t/floor)*10))) if w in d else 0
rows=[[w,[q(d,t,w) for d,t in zip(ds,tot)]] for w in words]
Path(sys.argv[5]).write_text('// FrequencyWords 2018 four-language derived data; CC BY-SA 4.0; en, et, lv, tl. See ATTRIBUTION.md.\nexport const multiFrequency=new Map('+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+');\n')
print('Entries',len(rows),'per language',[len(d) for d in ds])
