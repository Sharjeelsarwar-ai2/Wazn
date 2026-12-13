# Wazn data sources & licensing

## Quran Foundation Content API (proper route — implemented)
Quran data provided by Quran Foundation. Arabic text (Uthmani), word-by-word
glosses (EN + UR), transliteration, word audio paths, chapter metadata and
verse translations are fetched **live** from the Quran Foundation Content API
through Wazn's backend proxy (`api/quran.js`, OAuth2 client credentials,
credentials in server env vars only). Per the Quran Foundation Developer
Terms: content is displayed in-app only, never sold/redistributed, **no
build-time bundle** ships with the app, and caching is capped at **7 days**
(CDN `s-maxage` 1 day; service-worker cache expires after 7 days).

- English verse translation: **Saheeh International** (resource 20).
- Urdu verse translation: **Fatah Muhammad Jalandhari** (resource 234).
- Word audio: `https://audio.qurancdn.com/{audioPath}` (Quran Foundation CDN).
- Verse audio (al-Afasy, per-ayah): `https://cdn.islamic.network/quran/audio/128/ar.alafasy/{globalAyah}.mp3`
  (Islamic Network CDN; `g` in each verse is the global ayah number 1–6236).

## Tanzil
The underlying verified Arabic text tradition is the Tanzil project
(https://tanzil.info). Tanzil text is CC BY-ND 3.0: verbatim copies with
attribution; do not alter the Quranic text.

## Quranic Arabic Corpus (roots-*.json — the only bundled data)
Root letters per word are derived from the **Quranic Arabic Corpus,
morphology version 0.4**, Copyright (C) 2011 Kais Dukes, GNU General Public
License — http://corpus.quran.com. The corpus builds on the Tanzil text.
Its terms: verbatim copies only for the corpus file itself; the annotation
may be used in a website/application provided the source (Quranic Arabic
Corpus) is clearly indicated with a link to http://corpus.quran.com, and the
copyright notice is reproduced in derived works. This notice satisfies that
attribution for this bundle; keep it (and an in-app credit) in any release.
Roots are the corpus's ROOT feature, decoded from Buckwalter transliteration
to Arabic letters; words with two stems join roots with `+`. Words with no
ROOT in the corpus (particles, pronouns, etc.) are absent from roots-*.json.
