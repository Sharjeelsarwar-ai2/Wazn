import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { GenerativeField, SpaceBackdrop, springSoft } from "./field";
import { spaceForSurah } from "./data/space-images";
import { normalizeAr, type LastPos, type SurahMeta } from "./lib";

export type HomeProps = {
  index: SurahMeta[];
  opened: Set<string>;
  bookmarks: Set<string>;
  last: LastPos | null;
  still: boolean;
  onOpenSurah: (n: number) => void;
  onContinue: () => void;
  onSearchWords: (q: string) => void;
  onOpenBookmark: (surah: number, verse: number) => void;
  onSources: () => void;
};

export default function Home(props: HomeProps) {
  const { index, opened, bookmarks, last, still } = props;
  const [filter, setFilter] = useState("");

  const totalWords = useMemo(() => index.reduce((n, s) => n + s.words, 0), [index]);
  const coverage = totalWords ? (opened.size / totalWords) * 100 : 0;

  const openedBySurah = useMemo(() => {
    const map = new Map<number, number>();
    for (const id of opened) {
      const s = Number(id.split(":")[0]);
      map.set(s, (map.get(s) ?? 0) + 1);
    }
    return map;
  }, [opened]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return index;
    const nq = normalizeAr(filter);
    return index.filter((s) =>
      s.nameEn.toLowerCase().includes(q) ||
      s.meaning.toLowerCase().includes(q) ||
      String(s.n) === q ||
      normalizeAr(s.nameAr).includes(nq),
    );
  }, [index, filter]);

  const lastMeta = last ? index.find((s) => s.n === last.surah) : undefined;
  const bookmarkList = [...bookmarks]
    .map((b) => { const [s, v] = b.split(":").map(Number); return { s, v }; })
    .sort((a, b) => a.s - b.s || a.v - b.v);

  return (
    <div className="relative min-h-dvh bg-page text-ivory">
      <div className="aurora pointer-events-none fixed inset-0" />
      <div className="grain pointer-events-none fixed inset-0" />

      {/* hero */}
      <header className="relative overflow-hidden">
        <SpaceBackdrop image="mercy" still={still} opacity={0.66} />
        <div className="absolute inset-x-0 bottom-0 h-[52%] [mask-image:linear-gradient(180deg,transparent,black_42%)]">
          <GenerativeField kind="waves" seedKey="home" still={still} />
        </div>
        <div className="relative mx-auto max-w-6xl px-5 pt-6 pb-14 sm:px-8">
          <div className="flex items-center justify-between">
            <span className="font-display text-[17px] font-semibold tracking-[0.14em]">
              WAZN<span className="text-neon">.</span>
            </span>
            <button onClick={props.onSources}
              className="micro-label text-sage transition hover:text-gold">
              Sources &amp; credits
            </button>
          </div>

          <div className="mt-14 text-center sm:mt-20">
            <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
              transition={springSoft} className="micro-label text-neon">
              Word by word · <span style={{ textTransform: "none", letterSpacing: "0.14em" }}>Urdu first</span>
            </motion.p>
            <motion.h1 initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }}
              transition={{ ...springSoft, delay: 0.1 }}
              className="font-display ivory-glow mt-4 text-[4.6rem] leading-none font-semibold tracking-[0.05em] sm:text-[7rem]">
              Wazn
            </motion.h1>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              transition={{ delay: 0.28 }}
              className="mx-auto mt-6 h-px w-28 bg-gradient-to-r from-transparent via-gold to-transparent" />
            <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ ...springSoft, delay: 0.34 }}
              className="mx-auto mt-6 max-w-md text-[15px] leading-relaxed text-sage">
              Understand every word of the Quran — all {totalWords.toLocaleString()} of them,
              one tap, one word, opened completely.
            </motion.p>
            <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ ...springSoft, delay: 0.44 }}
              dir="rtl" lang="ur" className="urdu mt-3 text-[1.45rem] text-gold">
              ہر لفظ سمجھ کر پڑھیں
            </motion.p>
          </div>

          {/* coverage + continue */}
          <div className="mx-auto mt-12 grid max-w-3xl gap-3 sm:grid-cols-2">
            <div className="gloss-sheen rim-glow rounded-2xl bg-surface/55 px-6 py-5 backdrop-blur-md">
              <p className="micro-label text-sage">Words opened</p>
              <p className="font-display mt-2 text-3xl text-ivory">
                {opened.size.toLocaleString()}
                <span className="text-lg text-sage"> / {totalWords.toLocaleString()}</span>
                <span className="ml-3 text-lg text-neon">{coverage.toFixed(coverage < 1 && opened.size > 0 ? 2 : 1)}%</span>
              </p>
              <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-ivory/12">
                <motion.div className="h-full bg-gradient-to-r from-neon to-gold shadow-[0_0_12px_rgba(31,242,166,0.9)]"
                  initial={false} animate={{ width: `${Math.max(coverage, opened.size ? 0.6 : 0)}%` }}
                  transition={springSoft} />
              </div>
              <p className="mt-2.5 text-xs text-sage/80">
                {opened.size === 0
                  ? "Open your first word below — Al-Fatihah is a beautiful place to start."
                  : "Every opened word stays lit. Keep going."}
              </p>
            </div>

            {last && lastMeta ? (
              <button onClick={props.onContinue}
                className="gloss-sheen rim-glow group rounded-2xl bg-surface/55 px-6 py-5 text-left backdrop-blur-md transition hover:bg-panel/60">
                <p className="micro-label text-gold">Continue reading</p>
                <p className="mt-2 flex items-baseline justify-between gap-3">
                  <span className="font-display text-2xl text-ivory group-hover:text-gold">
                    {lastMeta.nameEn} · {last.surah}:{last.verse}
                  </span>
                  <span dir="rtl" className="arabic gold-text text-3xl leading-none">{lastMeta.nameAr}</span>
                </p>
                <p className="mt-2.5 text-xs text-sage/80">
                  {last.mode === "guided" ? "Word by word" : "Reader"} · {lastMeta.meaning} · {lastMeta.ayahs} verses →
                </p>
              </button>
            ) : (
              <button onClick={() => props.onOpenSurah(1)}
                className="gloss-sheen rim-glow group rounded-2xl bg-surface/55 px-6 py-5 text-left backdrop-blur-md transition hover:bg-panel/60">
                <p className="micro-label text-gold">Begin</p>
                <p className="mt-2 flex items-baseline justify-between gap-3">
                  <span className="font-display text-2xl text-ivory group-hover:text-gold">
                    Al-Fatihah, word by word
                  </span>
                  <span dir="rtl" className="arabic gold-text text-3xl leading-none">الفاتحة</span>
                </p>
                <p className="mt-2.5 text-xs text-sage/80">
                  The Opener · 7 verses · 29 words →
                </p>
              </button>
            )}
          </div>

          {/* search */}
          <div className="mx-auto mt-8 max-w-3xl">
            <label className="sr-only" htmlFor="surah-filter">Search surahs or words</label>
            <div className="gloss-sheen rim-glow flex items-center gap-3 rounded-full bg-surface/60 py-2 pr-2 pl-6 backdrop-blur-md">
              <input
                id="surah-filter"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && filter.trim()) props.onSearchWords(filter.trim()); }}
                placeholder="Search a surah — or any word, e.g. mercy · رحم"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-ivory outline-none placeholder:text-sage/60"
              />
              <button
                onClick={() => filter.trim() && props.onSearchWords(filter.trim())}
                className="micro-label shrink-0 rounded-full bg-gold px-4 py-2.5 text-[#1a1206] transition hover:bg-ivory disabled:opacity-40"
                disabled={!filter.trim()}>
                Search words
              </button>
            </div>
            <p className="mt-2.5 text-center text-xs text-sage/70">
              Typing filters the 114 surahs below. “Search words” looks inside every verse —
              Arabic, Urdu gloss or English gloss.
            </p>
          </div>
        </div>
      </header>

      {/* bookmarks */}
      {bookmarkList.length > 0 && (
        <section className="relative mx-auto max-w-6xl px-5 pt-10 sm:px-8" aria-label="Bookmarked verses">
          <h2 className="micro-label text-gold">Bookmarked verses</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {bookmarkList.map(({ s, v }) => {
              const meta = index.find((x) => x.n === s);
              return (
                <button key={`${s}:${v}`} onClick={() => props.onOpenBookmark(s, v)}
                  className="gloss-sheen rim-glow rounded-full bg-surface/60 px-4 py-2 text-sm text-ivory/90 backdrop-blur transition hover:text-gold">
                  <span className="text-gold">◆</span> {meta?.nameEn ?? `Surah ${s}`} {s}:{v}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* surah index */}
      <main className="relative mx-auto max-w-6xl px-5 pt-12 pb-20 sm:px-8">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-2xl font-semibold">The 114 surahs</h2>
          <p className="micro-label text-sage">{filtered.length} shown</p>
        </div>
        {filtered.length === 0 && (
          <p className="mt-10 text-center text-sage">
            No surah matches “{filter}”. Try “Search words” to look inside the verses.
          </p>
        )}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s, i) => {
            const openedHere = openedBySurah.get(s.n) ?? 0;
            const pct = s.words ? (openedHere / s.words) * 100 : 0;
            return (
              <motion.button
                key={s.n}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ ...springSoft, delay: Math.min(i % 9, 6) * 0.04 }}
                onClick={() => props.onOpenSurah(s.n)}
                className="gloss-sheen rim-glow group relative overflow-hidden rounded-2xl bg-surface/55 px-5 py-4 text-left backdrop-blur-md transition hover:bg-panel/65"
                aria-label={`Open surah ${s.n}, ${s.nameEn}, ${s.meaning}`}
              >
                <img src={`/assets/space/${spaceForSurah(s.n)}.jpg`} alt="" draggable={false}
                  loading="lazy"
                  className="space-photo pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.16] transition duration-700 group-hover:opacity-[0.3]" />
                <div className="space-grade pointer-events-none absolute inset-0" />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="micro-label text-sage/80">
                      {String(s.n).padStart(3, "0")} · {s.revelation}
                    </p>
                    <p className="font-display mt-1.5 truncate text-[19px] font-semibold text-ivory group-hover:text-gold">
                      {s.nameEn}
                    </p>
                    <p className="truncate text-[13px] text-sage">{s.meaning}</p>
                  </div>
                  <p dir="rtl" className="arabic gold-text shrink-0 text-[1.9rem] leading-[1.4]">{s.nameAr}</p>
                </div>
                <div className="relative mt-3 flex items-center gap-3">
                  <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-ivory/12">
                    <div className="h-full bg-gradient-to-r from-neon to-gold shadow-[0_0_10px_rgba(31,242,166,0.85)] transition-all duration-700"
                      style={{ width: `${Math.max(pct, openedHere ? 2 : 0)}%` }} />
                  </div>
                  <p className="shrink-0 text-[11px] tracking-wide text-sage">
                    {s.ayahs} verses · {openedHere > 0 ? `${pct.toFixed(pct < 1 ? 1 : 0)}% opened` : `${s.words.toLocaleString()} words`}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>

        <footer className="mt-16 text-center">
          <button onClick={props.onSources}
            className="micro-label text-sage transition hover:text-gold">
            Sources &amp; credits
          </button>
          <p className="mx-auto mt-4 max-w-xl text-[11px] leading-relaxed text-sage/55">
            Quran data provided by Quran Foundation · English: Saheeh International ·
            Urdu: Fateh Muhammad Jalandhari · Roots: Quranic Arabic Corpus ·
            Space imagery: NASA Image Library
          </p>
        </footer>
      </main>
    </div>
  );
}
