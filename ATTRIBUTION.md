# FrequencyWords lexical evidence
PARLEY R2 contains a separately licensed **adapted dataset** generated from the English and Estonian 2018 50,000-word frequency lists in [FrequencyWords](https://github.com/hermitdave/FrequencyWords), by Hermit Dave and contributors.
- Source revision: 525f9b560de45753a5ea01069454e72e9aa541c6.
- English: https://github.com/hermitdave/FrequencyWords/blob/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/en/en_50k.txt
- Estonian: https://github.com/hermitdave/FrequencyWords/blob/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/et/et_50k.txt
- Source data is attributed upstream to OPUS OpenSubtitles2018. The upstream README identifies its content license as CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/.
- Adaptations: retained single alphabetic words, normalized Unicode and case, coalesced counts, computed normalized smoothed log-frequency differences, quantized and exported the independent bilingual `frequency.mjs` dataset. This adapted dataset is distributed under CC BY-SA 4.0. No subtitle text or dialogue is redistributed. The other application source files remain separately licensed/owned.
- No endorsement by FrequencyWords or OPUS is implied.
- `build_lexicon.py` documents the conversion and can reproduce the module from the two source files. `UPSTREAM-README.md` records the upstream license declaration.
5351ff405b1126ef555791dd4d9798a48e3e9a501a9fc481a9da957752cfb458  en_50k.txt
ede602b6d0569606692e91bdf8fd5fe66cf281547d21640d92b2ed2ef73c4270  et_50k.txt

## v0.2.0 expansion (same pinned source revision)
- Latvian 2018: https://github.com/hermitdave/FrequencyWords/blob/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/lv/lv_50k.txt ; SHA-256 22ed7023c0d49d1a79a1ff81ccaec8aeca224cb75f49b43bfb8f89b162f93ad0.
- multi-frequency.mjs is a separately licensed CC BY-SA 4.0 adaptation of the three retained lists. build_multilexicon.py reproduces it; normalized log-frequency bins, no sentence data. v0.2.0 DEV R2 removes Tagalog from the bundled adaptation; scores for the retained languages are unchanged.
