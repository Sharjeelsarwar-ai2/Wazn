import fatihahData from "./data/fatihah.json";

/* ------------------------------------------------------------------ types */
export type SurahMeta = {
  n: number; nameAr: string; nameEn: string; meaning: string;
  revelation: string; ayahs: number; words: number;
};
export type WordT = {
  pos: number; arabic: string; translit: string;
  glossEn: string; glossUr: string; audio: string; // full URL, "" if none
};
export type VerseT = { n: number; g: number; words: WordT[]; en: string; ur: string };
export type SurahData = { n: number; verses: VerseT[]; roots: Record<string, string> };

export const TOTAL_WORDS_FALLBACK = 77429;
export const wordId = (s: number, v: number, p: number) => `${s}:${v}:${p}`;
export const verseAudioUrl = (g: number) =>
  `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${g}.mp3`;

/* ------------------------------------------------------------- data layer */
const surahCache = new Map<number, Promise<SurahData>>();
let indexCache: Promise<SurahMeta[]> | null = null;

export function fetchIndex(): Promise<SurahMeta[]> {
  // Quran Foundation Content API via our serverless proxy (api/quran.js).
  // No bundled Quran Foundation content ships with the app (Developer Terms).
  indexCache ??= fetch("/api/quran?resource=index").then((r) => {
    if (!r.ok) throw new Error(`index ${r.status}`);
    return r.json() as Promise<SurahMeta[]>;
  });
  return indexCache;
}

type RawSurah = {
  n: number;
  verses: { n: number; g: number; words: string[][]; en: string; ur: string }[];
};

export function fetchSurah(n: number): Promise<SurahData> {
  let p = surahCache.get(n);
  if (!p) {
    p = (async () => {
      const [surahRes, rootsRes] = await Promise.all([
        fetch(`/api/quran?resource=surah&n=${n}`),
        fetch(`/data/roots-${n}.json`).catch(() => null),
      ]);
      if (!surahRes.ok) throw new Error(`surah ${n}: ${surahRes.status}`);
      const raw = (await surahRes.json()) as RawSurah;
      const roots: Record<string, string> =
        rootsRes && rootsRes.ok ? await rootsRes.json().catch(() => ({})) : {};
      return {
        n: raw.n,
        roots,
        verses: raw.verses.map((v) => ({
          n: v.n, g: v.g, en: v.en, ur: v.ur,
          words: v.words.map((w, i) => ({
            pos: i + 1, arabic: w[0], translit: w[1],
            glossEn: w[2], glossUr: w[3],
            audio: w[4] ? `https://audio.qurancdn.com/${w[4]}` : "",
          })),
        })),
      };
    })();
    p.catch(() => surahCache.delete(n)); // allow retry after failure
    surahCache.set(n, p);
  }
  return p;
}

/* ------------------------------------------- Fatihah hand-authored extras */
type FatihahExtra = { root: string[] | null; rootMeaning: string; morphology: string };
const fatihahExtras = new Map<string, FatihahExtra>();
for (const v of fatihahData.verses) {
  for (const w of v.words) {
    fatihahExtras.set(w.id, {
      root: w.root, rootMeaning: w.rootMeaning, morphology: w.morphology,
    });
  }
}
export const fatihahExtra = (id: string) => fatihahExtras.get(id);

/** Root letters for a word: Fatihah hand data first, else Quranic Arabic
 *  Corpus roots file. Returns null when the corpus has no root (particles,
 *  pronouns) — callers must omit root UI then, never invent one. */
export function rootLetters(
  surah: number, verse: number, pos: number, roots: Record<string, string>,
): string[] | null {
  const id = wordId(surah, verse, pos);
  if (surah === 1) {
    const extra = fatihahExtras.get(id);
    if (extra) return extra.root;
  }
  const raw = roots[`${verse}:${pos}`];
  if (!raw) return null;
  const letters = raw.split("+").flatMap((part) => [...part.trim()]).filter(Boolean);
  return letters.length ? letters : null;
}

/* ------------------------------------------------------------ persistence */
export type Prefs = { translation: "both" | "ur" | "en"; sound: boolean };
export type LastPos = { surah: number; verse: number; mode: "reader" | "guided" };

const read = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch { return fallback; }
};
const write = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
};

export const store = {
  opened: () => new Set<string>(read<string[]>("wazn:opened", [])),
  saveOpened: (s: Set<string>) => write("wazn:opened", [...s]),
  bookmarks: () => new Set<string>(read<string[]>("wazn:bookmarks", [])),
  saveBookmarks: (s: Set<string>) => write("wazn:bookmarks", [...s]),
  last: () => read<LastPos | null>("wazn:last", null),
  saveLast: (p: LastPos) => write("wazn:last", p),
  prefs: () => read<Prefs>("wazn:prefs", { translation: "both", sound: true }),
  savePrefs: (p: Prefs) => write("wazn:prefs", p),
};

/* ----------------------------------------------------------------- search */
/** Strip Arabic diacritics/tatweel and unify letter variants for matching. */
export const normalizeAr = (s: string) =>
  s.replace(/[ً-ٰٟـ]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .trim();

export const hasArabic = (s: string) => /[؀-ۿ]/.test(s);

export function wordMatches(w: WordT, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return false;
  if (hasArabic(q)) {
    const nq = normalizeAr(q);
    return normalizeAr(w.arabic).includes(nq) || normalizeAr(w.glossUr).includes(nq);
  }
  const variants = [q];
  if (q.endsWith("y") && q.length > 3) variants.push(q.slice(0, -1) + "i"); // mercy → merciful
  const hay = `${w.glossEn} ${w.translit}`.toLowerCase();
  return variants.some((v) => hay.includes(v));
}

/* ---------------------------------------------------------------- hashing */
export const hashStr = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
};
