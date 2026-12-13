import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { SpaceBackdrop, springSoft } from "./field";
import {
  fetchSurah, wordMatches,
  type SurahMeta, type WordT,
} from "./lib";

export type SearchResult = {
  surah: number; verse: number; word: WordT; verseEn: string; verseUr: string;
};

const MAX_RESULTS = 30;
const CONCURRENCY = 6;

export default function Search({ query, index, still, onHome, onOpen, onQuery }: {
  query: string;
  index: SurahMeta[];
  still: boolean;
  onHome: () => void;
  onOpen: (surah: number, verse: number, pos: number) => void;
  onQuery: (q: string) => void;
}) {
  const [input, setInput] = useState(query);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [scanned, setScanned] = useState(0);
  const [scanning, setScanning] = useState(() => query.trim().length > 0);
  const [exhausted, setExhausted] = useState(false);
  const tokenRef = useRef(0);

  useEffect(() => { setInput(query); }, [query]);

  useEffect(() => {
    const q = query.trim();
    const token = ++tokenRef.current;
    setResults([]);
    setScanned(0);
    setExhausted(false);
    if (!q) { setScanning(false); return; }
    setScanning(true);

    const found: SearchResult[] = [];
    let nextSurah = 1;
    let done = 0;

    const worker = async () => {
      while (tokenRef.current === token && found.length < MAX_RESULTS) {
        const n = nextSurah++;
        if (n > 114) break;
        try {
          const data = await fetchSurah(n);
          if (tokenRef.current !== token) return;
          for (const v of data.verses) {
            for (const w of v.words) {
              if (wordMatches(w, q)) {
                found.push({ surah: n, verse: v.n, word: w, verseEn: v.en, verseUr: v.ur });
                if (found.length >= MAX_RESULTS) break;
              }
            }
            if (found.length >= MAX_RESULTS) break;
          }
        } catch { /* skip unreadable surah file, keep scanning */ }
        done++;
        if (tokenRef.current === token) {
          setScanned(done);
          setResults([...found].sort((a, b) => a.surah - b.surah || a.verse - b.verse || a.word.pos - b.word.pos));
        }
      }
    };

    void Promise.all(Array.from({ length: CONCURRENCY }, worker)).then(() => {
      if (tokenRef.current !== token) return;
      setScanning(false);
      setExhausted(nextSurah > 114 && found.length < MAX_RESULTS);
    });

    return () => { tokenRef.current++; };
  }, [query]);

  const metaFor = (n: number) => index.find((s) => s.n === n);

  return (
    <div className="relative min-h-dvh bg-page text-ivory">
      <div className="aurora pointer-events-none fixed inset-0" />
      <div className="grain pointer-events-none fixed inset-0" />
      <header className="relative overflow-hidden">
        <SpaceBackdrop image="galaxy" still={still} opacity={0.55} />
        <div className="relative mx-auto max-w-4xl px-5 pt-6 pb-10 sm:px-8">
          <div className="flex items-center justify-between">
            <button onClick={onHome} className="micro-label text-sage transition hover:text-gold">
              ← All surahs
            </button>
            <span className="font-display text-[15px] font-semibold tracking-[0.14em]">
              WAZN<span className="text-neon">.</span>
            </span>
          </div>
          <h1 className="font-display ivory-glow mt-10 text-center text-4xl font-semibold">
            Search every word
          </h1>
          <p className="mx-auto mt-3 max-w-md text-center text-sm leading-relaxed text-sage">
            Arabic, Urdu gloss or English gloss — across all 114 surahs.
            Try <button className="text-gold underline-offset-4 hover:underline" onClick={() => onQuery("mercy")}>mercy</button>,{" "}
            <button className="text-gold underline-offset-4 hover:underline" onClick={() => onQuery("الرحمن")}>الرحمن</button> or{" "}
            <button className="text-gold underline-offset-4 hover:underline" onClick={() => onQuery("رحمت")}>رحمت</button>.
          </p>
          <form className="mx-auto mt-7 max-w-xl"
            onSubmit={(e) => { e.preventDefault(); if (input.trim()) onQuery(input.trim()); }}>
            <label className="sr-only" htmlFor="word-search">Search words</label>
            <div className="gloss-sheen rim-glow flex items-center gap-3 rounded-full bg-surface/60 py-2 pr-2 pl-6 backdrop-blur-md">
              <input id="word-search" value={input} autoFocus
                onChange={(e) => setInput(e.target.value)}
                placeholder="mercy · الرحمن · رحمت"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-ivory outline-none placeholder:text-sage/60" />
              <button type="submit" disabled={!input.trim()}
                className="micro-label shrink-0 rounded-full bg-gold px-4 py-2.5 text-[#1a1206] transition hover:bg-ivory disabled:opacity-40">
                Search
              </button>
            </div>
          </form>
          <p className="micro-label mt-5 text-center text-sage" aria-live="polite">
            {query.trim() === ""
              ? "Type a word to begin"
              : scanning
                ? `Searching… ${scanned} of 114 surahs scanned · ${results.length} found`
                : exhausted
                  ? `${results.length} ${results.length === 1 ? "match" : "matches"} in the whole Quran`
                  : `First ${results.length} matches — refine the word to narrow down`}
          </p>
        </div>
      </header>

      <main className="relative mx-auto max-w-4xl px-5 pb-24 sm:px-8">
        {!scanning && query.trim() && results.length === 0 && (
          <p className="mt-10 text-center text-sage">
            No word matches “{query}”. Try the Arabic root letters, or a shorter English word.
          </p>
        )}
        <div className="space-y-3">
          {results.map((r, i) => {
            const meta = metaFor(r.surah);
            return (
              <motion.button
                key={`${r.surah}:${r.verse}:${r.word.pos}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...springSoft, delay: Math.min(i, 10) * 0.04 }}
                onClick={() => onOpen(r.surah, r.verse, r.word.pos)}
                className="gloss-sheen rim-glow group block w-full rounded-2xl bg-surface/55 px-5 py-4 text-left backdrop-blur-md transition hover:bg-panel/65"
                aria-label={`Open ${r.word.translit} at ${r.surah}:${r.verse}`}
              >
                <span className="flex items-start justify-between gap-4">
                  <span className="min-w-0">
                    <span className="micro-label text-sage/80">
                      {meta?.nameEn} · {r.surah}:{r.verse} · word {r.word.pos}
                    </span>
                    <span className="mt-1.5 block text-[15px] text-ivory/92">
                      <span className="text-neon">{r.word.translit}</span>
                      {r.word.glossEn && <> — {r.word.glossEn}</>}
                    </span>
                    {r.word.glossUr && (
                      <span dir="rtl" lang="ur" className="urdu mt-0.5 block text-right text-[1.15rem] text-gold sm:text-left">
                        {r.word.glossUr}
                      </span>
                    )}
                  </span>
                  <span dir="rtl" className="arabic gold-text shrink-0 text-[2.2rem] leading-[1.4] group-hover:[filter:drop-shadow(0_0_16px_rgba(227,167,47,0.55))]">
                    {r.word.arabic}
                  </span>
                </span>
                <span className="font-display mt-2 block truncate text-sm text-sage italic">
                  {r.verseEn}
                </span>
              </motion.button>
            );
          })}
        </div>
        {scanning && (
          <p className="pulse-soft micro-label mt-10 text-center text-neon">
            Scanning the remaining surahs…
          </p>
        )}
      </main>
    </div>
  );
}
