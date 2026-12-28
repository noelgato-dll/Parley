# PARLEY v0.2.0 DEV — third-party notices

## Bergamot Translator
- Package: @browsermt/bergamot-translator, version 0.4.9.
- Upstream source and build instructions: https://github.com/browsermt/bergamot-translator/tree/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98
- Original package: https://registry.npmjs.org/@browsermt/bergamot-translator/-/bergamot-translator-0.4.9.tgz
- License: Mozilla Public License 2.0. See ../vendor/bergamot/LICENSE.
- The worker JavaScript and WebAssembly files are distributed unchanged from the npm package. PARLEY's separate modules implement worker orchestration and the interface. Upstream corresponding source, build instructions, source dependencies and their respective notices are in the repository linked above. Marian NMT, SentencePiece, and other upstream engine components retain their own applicable licenses.
- No claim of endorsement by Mozilla, Bergamot, or their contributors.

## Models
- Mozilla Remote Settings translations-models (quantized Bergamot format): English↔Estonian v2.0; English→Latvian v2.0, Latvian→English v1.0; English↔Tagalog v2.0. Non-English pairs use the English intermediate locally.
- Original official registry: https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-models/records
- Source, training pipeline and model license: https://github.com/mozilla/translations (MPL 2.0).
- Exact remote records (including attachment hash, size, and original location) are preserved in ../models/provenance.json. Original file bytes are unchanged; each larger model is divided into upload-sized files and reassembled byte-for-byte in browser memory. SHA-256 and byte counts are verified for each chunk and for the original model.

## TinyLD
- tinyld 1.3.4, https://github.com/komodojp/tinyld; MIT license, see ../vendor/tinyld/LICENSE.
- Browser ESM distribution copied unmodified. It is used with PARLEY’s local lexical and contextual segmentation logic for the selected language pair.
- Lingua was researched but not bundled; the full upstream all-language WASM build was too large for the initial mobile version, and no two-language custom WASM compiler was present in the build environment.

## FrequencyWords
- Hermit Dave and contributors, FrequencyWords 2018 English, Estonian and Latvian 50,000-word lists and Tagalog full list, pinned source revision 525f9b560de45753a5ea01069454e72e9aa541c6.
- The derived, normalized bilingual and four-language frequency data modules is an adaptation distributed under CC BY-SA 4.0. Original source URLs, file hashes, upstream attribution, license, and reproducible conversion script are provided in ../vendor/frequencywords/.
- The independent frequency data is used to score candidate languages; no subtitle lines, full dialogue, or external detection service is included.

## PARLEY
- Original application UI, logic, and generated icon prepared for Serge Noel A. Escota (noelgato-dll).
- RELAY Core's owner-provided header styling and color palette were used as references. No RELAY executable or unrelated assets are distributed.
- v0.2.0 DEV only; not a Stable release. Review third-party source and dependency notices before commercial or broad redistribution.
