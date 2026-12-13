// Wazn data pipeline — fetches all 114 surahs from Quran.com API v4 (public,
// no auth), word-by-word EN+UR glosses, transliteration, word audio paths,
// EN (Saheeh International, id 20) + UR (Fatah Muhammad Jalandhari, id 234)
// verse translations, chapter metadata, and Quranic Arabic Corpus v0.4 roots.
//
// Output (minified JSON) in public/data/:
//   index.json          [{n,nameAr,nameEn,meaning,revelation,ayahs,words}]
//   surah-{n}.json      {n,verses:[{n,g,words:[[ar,translit,glossEn,glossUr,audioPath|null]],en,ur}]}
//                       g = global ayah number (1..6236) for verse audio:
//                       https://cdn.islamic.network/quran/audio/128/ar.alafasy/{g}.mp3
//                       word audio full URL = https://audio.qurancdn.com/{audioPath}
//   roots-{n}.json      {"verse:position":"rootLetters"}  (QAC v0.4, Buckwalter decoded)
//   SOURCES.md          licensing / attribution notes
//
// Polite rate: sequential requests, small delay, retry w/ backoff on 5xx/network.
// HTTP 429 = hard stop (throws, nothing partial is written for that surah).
// NOTE: Quran.com API terms restrict long-term caching / static redistribution;
// this bundle is for local build/preview approval only. See SOURCES.md.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data');
const API = 'https://api.quran.com/api/v4';
const EN_TRANSLATION = 20; // Saheeh International (verified via /resources/translations)
const UR_TRANSLATION = 234; // Fatah Muhammad Jalandhari (verified)
const PER_PAGE = 50;
const DELAY_MS = 120;
const QAC_URL = 'http://textminingthequran.com/data/quranic-corpus-morphology-0.4.txt';
const VERSE_AUDIO = (g) => `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${g}.mp3`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { headers: { accept: 'application/json' } });
    } catch (e) {
      if (attempt >= 5) throw e;
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (res.status === 429) throw new Error(`429 rate-limited (hard stop): ${url}`);
    if (res.status >= 500 && attempt < 5) { await sleep(1000 * 2 ** attempt); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
    await sleep(DELAY_MS);
    return res.json();
  }
}

const stripHtml = (s) => (s ?? '').replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '').trim();

async function fetchChapterVerses(n, language, withTranslations) {
  const verses = [];
  for (let page = 1; ; page++) {
    const qs = new URLSearchParams({
      language, words: 'true', word_fields: 'text_uthmani',
      per_page: String(PER_PAGE), page: String(page),
      ...(withTranslations ? { translations: `${EN_TRANSLATION},${UR_TRANSLATION}` } : {}),
    });
    const data = await getJSON(`${API}/verses/by_chapter/${n}?${qs}`);
    verses.push(...data.verses);
    if (!data.pagination || page >= data.pagination.total_pages) break;
  }
  return verses;
}

// --- Quranic Arabic Corpus v0.4 roots (Buckwalter -> Arabic) ---
const BUCKWALTER = {
  "'": 'ء', '|': 'آ', '>': 'أ', '&': 'ؤ', '<': 'إ', '}': 'ئ', A: 'ا', b: 'ب',
  p: 'ة', t: 'ت', v: 'ث', j: 'ج', H: 'ح', x: 'خ', d: 'د', '*': 'ذ', r: 'ر',
  z: 'ز', s: 'س', $: 'ش', S: 'ص', D: 'ض', T: 'ط', Z: 'ظ', E: 'ع', g: 'غ',
  f: 'ف', q: 'ق', k: 'ك', l: 'ل', m: 'م', n: 'ن', h: 'ه', w: 'و', Y: 'ى', y: 'ي',
};
const decodeRoot = (bw) => [...bw].map((c) => BUCKWALTER[c] ?? c).join('');

async function fetchRoots() {
  // corpus.quran.com/download gates the file behind an email form; this mirror
  // serves the verbatim file with its copyright block intact (verified).
  const res = await fetch(QAC_URL);
  if (res.status === 429) throw new Error('429 rate-limited (hard stop): QAC morphology');
  if (!res.ok) throw new Error(`QAC morphology HTTP ${res.status}`);
  const text = await res.text();
  if (!text.includes('Quranic Arabic Corpus (morphology, version 0.4)'))
    throw new Error('QAC file header not recognised — refusing to parse');
  const bySurah = new Map(); // n -> { "verse:position": root }
  const wordCounts = new Map(); // "s:v" -> max word position in QAC
  for (const line of text.split('\n')) {
    if (!line.startsWith('(')) continue;
    const [loc, , , features] = line.split('\t');
    const m = loc.match(/\((\d+):(\d+):(\d+):(\d+)\)/);
    if (!m || !features) continue;
    const [, s, v, w] = m.map(Number);
    const vk = `${s}:${v}`;
    wordCounts.set(vk, Math.max(wordCounts.get(vk) ?? 0, w));
    const rm = features.match(/ROOT:([^|]+)/);
    if (!rm) continue;
    if (!bySurah.has(s)) bySurah.set(s, {});
    const key = `${v}:${w}`;
    const root = decodeRoot(rm[1]);
    // A word can carry two stems/roots (compound); keep both, '+'-joined.
    bySurah.get(s)[key] = bySurah.get(s)[key] ? `${bySurah.get(s)[key]}+${root}` : root;
  }
  return { bySurah, wordCounts };
}

async function verifyVerseAudio() {
  for (const g of [1, 262, 6236]) {
    const res = await fetch(VERSE_AUDIO(g), { method: 'HEAD' });
    if (res.status !== 200) throw new Error(`Verse audio HEAD ${g}: HTTP ${res.status}`);
    console.log(`verse audio verified: ayah ${g} -> 200 ${res.headers.get('content-type')}`);
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });

  // Verify translation IDs against the live resource list.
  const { translations } = await getJSON(`${API}/resources/translations?language=en`);
  for (const [id, expect] of [[EN_TRANSLATION, 'Saheeh'], [UR_TRANSLATION, 'Jalandhari']]) {
    const t = translations.find((x) => x.id === id);
    if (!t || !t.name.includes(expect)) throw new Error(`Translation id ${id} mismatch: ${t?.name}`);
    console.log(`translation ${id} verified: ${t.name} (${t.language_name})`);
  }

  await verifyVerseAudio();

  const { chapters } = await getJSON(`${API}/chapters?language=en`);
  if (chapters.length !== 114) throw new Error(`Expected 114 chapters, got ${chapters.length}`);

  const roots = await fetchRoots().catch((e) => { console.error('ROOTS FAILED:', e.message); return null; });

  const index = [];
  let totalVerses = 0, totalWords = 0, missingEn = 0, missingUr = 0, missingAudio = 0;
  const rootMismatchVerses = [];

  for (const ch of chapters) {
    const enVerses = await fetchChapterVerses(ch.id, 'en', true);
    const urVerses = await fetchChapterVerses(ch.id, 'ur', false);
    const urGloss = new Map();
    for (const v of urVerses) for (const w of v.words) urGloss.set(w.id, w.translation?.text ?? '');

    let wordCount = 0;
    const verses = enVerses.map((v) => {
      const words = v.words
        .filter((w) => w.char_type_name !== 'end')
        .map((w) => {
          const glossEn = w.translation?.text ?? '';
          const glossUr = urGloss.get(w.id) ?? '';
          if (!glossEn) missingEn++;
          if (!glossUr) missingUr++;
          if (!w.audio_url) missingAudio++;
          return [w.text_uthmani ?? w.text ?? '', w.transliteration?.text ?? '', glossEn, glossUr, w.audio_url ?? null];
        });
      wordCount += words.length;
      if (roots) {
        const qacCount = roots.wordCounts.get(v.verse_key);
        if (qacCount !== words.length) rootMismatchVerses.push(`${v.verse_key} quran.com=${words.length} qac=${qacCount}`);
      }
      const tr = Object.fromEntries((v.translations ?? []).map((t) => [t.resource_id, stripHtml(t.text)]));
      return { n: v.verse_number, g: v.id, words, en: tr[EN_TRANSLATION] ?? '', ur: tr[UR_TRANSLATION] ?? '' };
    });

    if (verses.length !== ch.verses_count)
      throw new Error(`Surah ${ch.id}: fetched ${verses.length} verses, metadata says ${ch.verses_count}`);

    await writeFile(join(OUT, `surah-${ch.id}.json`), JSON.stringify({ n: ch.id, verses }));
    if (roots?.bySurah.has(ch.id))
      await writeFile(join(OUT, `roots-${ch.id}.json`), JSON.stringify(roots.bySurah.get(ch.id)));

    index.push({
      n: ch.id, nameAr: ch.name_arabic, nameEn: ch.name_simple,
      meaning: ch.translated_name?.name ?? '',
      revelation: ch.revelation_place === 'makkah' ? 'Makki' : 'Madani',
      ayahs: ch.verses_count, words: wordCount,
    });
    totalVerses += verses.length;
    totalWords += wordCount;
    console.log(`surah ${ch.id} ${ch.name_simple}: ${verses.length} verses, ${wordCount} words`);
  }

  await writeFile(join(OUT, 'index.json'), JSON.stringify(index));
  await writeFile(join(OUT, 'SOURCES.md'), SOURCES_MD);

  console.log(JSON.stringify({
    surahs: index.length, totalVerses, totalWords, missingEn, missingUr, missingAudio,
    roots: roots ? 'included' : 'FAILED',
    rootMismatchVerses: rootMismatchVerses.length, rootMismatchSample: rootMismatchVerses.slice(0, 10),
  }, null, 2));
}

const SOURCES_MD = `# Wazn data sources & licensing

Generated ${new Date().toISOString().slice(0, 10)} by \`scripts/fetch-data.mjs\`.
**This bundle is for local build / preview approval only — not for public deploy.**

## Quran.com API v4 (api.quran.com)
Arabic text (Uthmani), word-by-word glosses (EN + UR), transliteration, word
audio paths, chapter metadata, and verse translations were fetched from the
public Quran.com API v4 endpoints. Quran.com's API terms restrict long-term
caching (cache up to ~1 week) and static redistribution of the full dataset;
a production deployment must use a backend proxy / Quran Foundation Content
Sync (or another licensed source) instead of shipping these static files.

- English verse translation: **Saheeh International** (Quran.com resource 20).
- Urdu verse translation: **Fatah Muhammad Jalandhari** (Quran.com resource 234).
- Word audio: \`https://audio.qurancdn.com/{audioPath}\` (Quran.com CDN).
- Verse audio (al-Afasy, per-ayah): \`https://cdn.islamic.network/quran/audio/128/ar.alafasy/{globalAyah}.mp3\`
  (Islamic Network CDN; \`g\` in each verse is the global ayah number 1–6236).

## Tanzil
The underlying verified Arabic text tradition is the Tanzil project
(https://tanzil.info). Tanzil text is CC BY-ND 3.0: verbatim copies with
attribution; do not alter the Quranic text.

## Quranic Arabic Corpus (roots-*.json)
Root letters per word are derived from the **Quranic Arabic Corpus,
morphology version 0.4**, Copyright (C) 2011 Kais Dukes, GNU General Public
License — http://corpus.quran.com. The corpus builds on the Tanzil text.
Its terms: verbatim copies only for the corpus file itself; the annotation
may be used in a website/application provided the source (Quranic Arabic
Corpus) is clearly indicated with a link to http://corpus.quran.com, and the
copyright notice is reproduced in derived works. This notice satisfies that
attribution for this bundle; keep it (and an in-app credit) in any release.
Roots are the corpus's ROOT feature, decoded from Buckwalter transliteration
to Arabic letters; words with two stems join roots with \`+\`. Words with no
ROOT in the corpus (particles, pronouns, etc.) are absent from roots-*.json.
`;

main().catch((e) => { console.error('FATAL:', e.message); process.exit(1); });
