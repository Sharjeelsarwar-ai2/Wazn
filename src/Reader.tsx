import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { SpaceBackdrop, springSoft } from "./field";
import { spaceForSurah } from "./data/space-images";
import {
  verseAudioUrl, wordId,
  type Prefs, type SurahData, type SurahMeta,
} from "./lib";

export type ReaderProps = {
  meta: SurahMeta;
  data: SurahData;
  anchorVerse: number | null;
  highlightWord: number | null; // 1-based position in anchor verse
  opened: Set<string>;
  bookmarks: Set<string>;
  translation: Prefs["translation"];
  still: boolean;
  onTranslation: (t: Prefs["translation"]) => void;
  onToggleBookmark: (surah: number, verse: number) => void;
  onWord: (verse: number, pos: number) => void;
  onGuided: (verse: number) => void;
  onHome: () => void;
  onVerseSeen: (verse: number) => void;
};

const PAGE = 40;

export default function Reader(props: ReaderProps) {
  const { meta, data, opened, bookmarks, translation, still } = props;
  const [showCount, setShowCount] = useState(() =>
    Math.min(data.verses.length,
      Math.max(PAGE, Math.ceil(((props.anchorVerse ?? 1) + 10) / PAGE) * PAGE)));
  const [playing, setPlaying] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (props.anchorVerse && props.anchorVerse > 1) {
      const t = setTimeout(() =>
        anchorRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" }), 250);
      return () => clearTimeout(t);
    }
  }, [props.anchorVerse, still]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setShowCount((c) => Math.min(data.verses.length, c + PAGE));
      }
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [data.verses.length]);

  useEffect(() => () => { audioRef.current?.pause(); }, []);

  const toggleAudio = (verse: number, g: number) => {
    if (playing === verse) {
      audioRef.current?.pause();
      setPlaying(null);
      return;
    }
    try {
      audioRef.current?.pause();
      const a = new Audio(verseAudioUrl(g));
      audioRef.current = a;
      a.onended = () => setPlaying(null);
      void a.play().catch(() => setPlaying(null));
      setPlaying(verse);
    } catch { setPlaying(null); }
  };

  const openedHere = data.verses.reduce(
    (n, v) => n + v.words.filter((w) => opened.has(wordId(meta.n, v.n, w.pos))).length, 0);

  return (
    <div className="relative min-h-dvh bg-page text-ivory">
      <div className="aurora pointer-events-none fixed inset-0" />
      <div className="grain pointer-events-none fixed inset-0" />

      <header className="relative overflow-hidden">
        <SpaceBackdrop image={spaceForSurah(meta.n)} still={still} opacity={0.6} />
        <div className="relative mx-auto max-w-4xl px-5 pt-6 pb-10 sm:px-8">
          <div className="flex items-center justify-between">
            <button onClick={props.onHome}
              className="micro-label text-sage transition hover:text-gold">
              ← All surahs
            </button>
            <span className="font-display text-[15px] font-semibold tracking-[0.14em]">
              WAZN<span className="text-neon">.</span>
            </span>
          </div>
          <div className="mt-10 text-center">
            <motion.p dir="rtl" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
              transition={springSoft}
              className="arabic gold-text text-6xl [filter:drop-shadow(0_0_26px_rgba(227,167,47,0.4))] sm:text-7xl">
              {meta.nameAr}
            </motion.p>
            <h1 className="font-display ivory-glow mt-3 text-3xl font-semibold sm:text-4xl">
              {meta.nameEn}
            </h1>
            <p className="micro-label mt-3 text-sage">
              {meta.meaning} · {meta.revelation} · {meta.ayahs} verses · {meta.words.toLocaleString()} words
            </p>
            <p className="mt-3 text-sm text-neon">
              {openedHere > 0
                ? `${openedHere.toLocaleString()} of ${meta.words.toLocaleString()} words opened (${((openedHere / meta.words) * 100).toFixed(1)}%)`
                : "Tap any word to open it, word by word."}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button onClick={() => props.onGuided(props.anchorVerse ?? 1)}
                className="group">
                <span className="font-display text-lg text-gold italic transition group-hover:text-ivory">
                  Open word by word →
                </span>
                <span className="mt-1 block h-px w-full bg-gradient-to-r from-transparent via-gold/80 to-transparent" />
              </button>
              <div className="gloss-sheen rim-glow ml-2 flex rounded-full bg-surface/60 p-1 backdrop-blur"
                role="group" aria-label="Translation language">
                {([["both", "Urdu + English"], ["ur", "Urdu"], ["en", "English"]] as const).map(([value, label]) => (
                  <button key={value} onClick={() => props.onTranslation(value)}
                    aria-pressed={translation === value}
                    className={`micro-label rounded-full px-3.5 py-2 transition ${
                      translation === value ? "bg-gold text-[#1a1206]" : "text-sage hover:text-ivory"}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-4xl px-5 pb-24 sm:px-8">
        {meta.n !== 1 && meta.n !== 9 && (
          <p dir="rtl" className="arabic ivory-glow py-8 text-center text-4xl text-ivory/95">
            بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
          </p>
        )}
        {data.verses.slice(0, showCount).map((v) => {
          const bookmarked = bookmarks.has(`${meta.n}:${v.n}`);
          const isAnchor = props.anchorVerse === v.n;
          return (
            <motion.section
              key={v.n}
              ref={isAnchor ? anchorRef : undefined}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-30px" }}
              transition={springSoft}
              className={`scroll-mt-6 border-t pt-7 pb-2 ${isAnchor ? "border-gold/40" : "border-ivory/10"}`}
              aria-label={`Verse ${meta.n}:${v.n}`}
              onViewportEnter={() => props.onVerseSeen(v.n)}
            >
              <div className="flex items-center gap-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-gold/50">
                  <span className="font-display text-[13px] text-gold">{v.n}</span>
                </span>
                <span className="micro-label text-sage/70">{meta.n}:{v.n}</span>
                <span className="ml-auto flex items-center gap-5">
                  <button onClick={() => toggleAudio(v.n, v.g)}
                    className={`micro-label transition ${playing === v.n ? "text-neon" : "text-gold hover:text-ivory"}`}
                    aria-label={playing === v.n ? `Stop verse ${meta.n}:${v.n}` : `Play verse ${meta.n}:${v.n}`}>
                    {playing === v.n ? "■ Stop" : "▶ Listen"}
                  </button>
                  <button onClick={() => props.onGuided(v.n)}
                    className="micro-label text-neon transition hover:text-ivory"
                    aria-label={`Open verse ${meta.n}:${v.n} word by word`}>
                    Word by word
                  </button>
                  <button onClick={() => props.onToggleBookmark(meta.n, v.n)}
                    aria-pressed={bookmarked}
                    aria-label={bookmarked ? `Remove bookmark ${meta.n}:${v.n}` : `Bookmark verse ${meta.n}:${v.n}`}
                    className={`text-base transition ${bookmarked ? "text-gold [text-shadow:0_0_14px_rgba(227,167,47,0.8)]" : "text-sage/60 hover:text-gold"}`}>
                    {bookmarked ? "◆" : "◇"}
                  </button>
                </span>
              </div>

              <div dir="rtl" className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {v.words.map((w) => {
                  const id = wordId(meta.n, v.n, w.pos);
                  const isOpened = opened.has(id);
                  const isHighlight = isAnchor && props.highlightWord === w.pos;
                  return (
                    <button
                      key={w.pos}
                      onClick={() => props.onWord(v.n, w.pos)}
                      className={`arabic relative cursor-pointer rounded-lg px-1.5 py-0.5 text-[2.05rem] leading-[1.6] transition sm:text-[2.3rem] ${
                        isHighlight
                          ? "gold-text bg-gold/10 shadow-[0_0_28px_rgba(227,167,47,0.35)] ring-1 ring-gold/50"
                          : "text-ivory hover:text-gold hover:[text-shadow:0_0_24px_rgba(227,167,47,0.65)]"
                      }`}
                      aria-label={`${w.translit} — ${w.glossEn}`}
                      title={`${w.translit} · ${w.glossUr} · ${w.glossEn}`}
                    >
                      {w.arabic}
                      {isOpened && (
                        <span className="absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-neon shadow-[0_0_9px_rgba(31,242,166,0.95)]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {translation !== "en" && (
                <p dir="rtl" lang="ur" className="urdu mt-3 text-right text-[1.3rem] text-ivory/90">
                  {v.ur}
                </p>
              )}
              {translation !== "ur" && (
                <p className="font-display mt-1.5 max-w-2xl text-[16px] leading-relaxed text-sage italic">
                  {v.en}
                </p>
              )}
            </motion.section>
          );
        })}

        {showCount < data.verses.length && (
          <div ref={sentinelRef} className="py-10 text-center">
            <button onClick={() => setShowCount((c) => Math.min(data.verses.length, c + PAGE))}
              className="micro-label text-gold transition hover:text-ivory">
              Load more verses · {showCount} of {data.verses.length}
            </button>
          </div>
        )}

        <footer className="mt-14 border-t border-ivory/10 pt-8 text-center">
          <p dir="rtl" lang="ur" className="urdu text-[1.4rem] text-gold">صدق اللہ العظیم</p>
          <div className="mt-5 flex items-center justify-center gap-8">
            <button onClick={props.onHome} className="micro-label text-neon transition hover:text-ivory">
              All surahs
            </button>
            <button onClick={() => props.onGuided(1)} className="micro-label text-neon transition hover:text-ivory">
              Walk it word by word
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
}
