import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import Home from "./Home";
import Reader from "./Reader";
import Guided from "./Guided";
import Search from "./Search";
import { GenerativeField, SpaceBackdrop, springSoft } from "./field";
import {
  fetchIndex, fetchSurah, store,
  type LastPos, type Prefs, type SurahData, type SurahMeta,
} from "./lib";

/* Hash routing — static-hosting friendly, back button works.
   #/                              home
   #/surah/36                      reader
   #/surah/36/verse/5?word=2       reader, anchored + highlighted
   #/surah/36/verse/5/guided?word=2 guided cinematic flow
   #/search?q=mercy                word search                        */
type Route =
  | { name: "home" }
  | { name: "reader"; surah: number; verse: number | null; word: number | null }
  | { name: "guided"; surah: number; verse: number; word: number | null }
  | { name: "search"; q: string };

function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  const params = new URLSearchParams(query);
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "search") return { name: "search", q: params.get("q") ?? "" };
  if (parts[0] === "surah") {
    const surah = Math.min(114, Math.max(1, Number(parts[1]) || 1));
    const word = params.get("word") ? Math.max(1, Number(params.get("word"))) : null;
    if (parts[2] === "verse") {
      const verse = Math.max(1, Number(parts[3]) || 1);
      if (parts[4] === "guided") return { name: "guided", surah, verse, word };
      return { name: "reader", surah, verse, word };
    }
    return { name: "reader", surah, verse: null, word: null };
  }
  return { name: "home" };
}

const navigate = (hash: string) => { location.hash = hash; };

export default function App() {
  const still = useMemo(() => new URLSearchParams(location.search).has("still"), []);
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [index, setIndex] = useState<SurahMeta[] | null>(null);
  const [indexError, setIndexError] = useState(false);
  const [surahData, setSurahData] = useState<{ n: number; data: SurahData } | null>(null);
  const [surahError, setSurahError] = useState<number | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const [opened, setOpened] = useState<Set<string>>(() => store.opened());
  const [bookmarks, setBookmarks] = useState<Set<string>>(() => store.bookmarks());
  const [last, setLast] = useState<LastPos | null>(() => store.last());
  const [prefs, setPrefs] = useState<Prefs>(() => store.prefs());
  const lastSavedRef = useRef<string>("");

  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    fetchIndex().then(setIndex).catch(() => setIndexError(true));
  }, [retryTick]);

  const activeSurah = route.name === "reader" || route.name === "guided" ? route.surah : null;
  useEffect(() => {
    if (!activeSurah) return;
    if (surahData?.n === activeSurah) return;
    setSurahError(null);
    let live = true;
    fetchSurah(activeSurah)
      .then((data) => { if (live) setSurahData({ n: activeSurah, data }); })
      .catch(() => { if (live) setSurahError(activeSurah); });
    return () => { live = false; };
  }, [activeSurah, surahData?.n, retryTick]);

  const saveLast = useCallback((pos: LastPos) => {
    const key = `${pos.surah}:${pos.verse}:${pos.mode}`;
    if (lastSavedRef.current === key) return;
    lastSavedRef.current = key;
    setLast(pos);
    store.saveLast(pos);
  }, []);

  const markOpened = useCallback((id: string) => {
    setOpened((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev).add(id);
      store.saveOpened(next);
      return next;
    });
  }, []);

  const toggleBookmark = useCallback((surah: number, verse: number) => {
    setBookmarks((prev) => {
      const next = new Set(prev);
      const key = `${surah}:${verse}`;
      if (next.has(key)) next.delete(key); else next.add(key);
      store.saveBookmarks(next);
      return next;
    });
  }, []);

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      store.savePrefs(next);
      return next;
    });
  }, []);

  const meta = activeSurah && index ? index.find((s) => s.n === activeSurah) : undefined;
  const data = surahData && surahData.n === activeSurah ? surahData.data : null;
  const openedInSurah = useMemo(() => {
    if (!activeSurah) return 0;
    let n = 0;
    for (const id of opened) if (Number(id.split(":")[0]) === activeSurah) n++;
    return n;
  }, [opened, activeSurah]);

  let body: React.ReactNode;
  if (indexError) {
    body = (
      <StatusScreen still={still} title="The surah index could not load"
        detail="Check your connection, then try again."
        actionLabel="Try again" onAction={() => { setIndexError(false); setRetryTick((t) => t + 1); }} />
    );
  } else if (!index) {
    body = <StatusScreen still={still} title="Wazn" detail="Opening the Quran, word by word…" loading />;
  } else if (route.name === "home") {
    body = (
      <Home
        index={index} opened={opened} bookmarks={bookmarks} last={last} still={still}
        onOpenSurah={(n) => navigate(`#/surah/${n}/verse/1/guided`)}
        onContinue={() => {
          if (!last) return;
          navigate(last.mode === "guided"
            ? `#/surah/${last.surah}/verse/${last.verse}/guided`
            : `#/surah/${last.surah}/verse/${last.verse}`);
        }}
        onSearchWords={(q) => navigate(`#/search?q=${encodeURIComponent(q)}`)}
        onOpenBookmark={(s, v) => navigate(`#/surah/${s}/verse/${v}`)}
        onSources={() => setSourcesOpen(true)}
      />
    );
  } else if (route.name === "search") {
    body = (
      <Search
        query={route.q} index={index} still={still}
        onHome={() => navigate("#/")}
        onOpen={(s, v, pos) => navigate(`#/surah/${s}/verse/${v}?word=${pos}`)}
        onQuery={(q) => navigate(`#/search?q=${encodeURIComponent(q)}`)}
      />
    );
  } else if (!meta || surahError === activeSurah) {
    body = (
      <StatusScreen still={still} title="This surah could not load"
        detail="Its data file did not arrive. Check your connection, then try again."
        actionLabel="Try again" onAction={() => setRetryTick((t) => t + 1)}
        secondaryLabel="All surahs" onSecondary={() => navigate("#/")} />
    );
  } else if (!data) {
    body = (
      <StatusScreen still={still} title={meta.nameEn}
        detail={`Loading ${meta.ayahs} verses, ${meta.words.toLocaleString()} words…`} loading />
    );
  } else if (route.name === "reader") {
    body = (
      <Reader
        key={`reader-${meta.n}`}
        meta={meta} data={data}
        anchorVerse={route.verse} highlightWord={route.word}
        opened={opened} bookmarks={bookmarks}
        translation={prefs.translation} still={still}
        onTranslation={(t) => updatePrefs({ translation: t })}
        onToggleBookmark={toggleBookmark}
        onWord={(verse, pos) => navigate(`#/surah/${meta.n}/verse/${verse}/guided?word=${pos}`)}
        onGuided={(verse) => navigate(`#/surah/${meta.n}/verse/${verse}/guided`)}
        onHome={() => navigate("#/")}
        onVerseSeen={(verse) => saveLast({ surah: meta.n, verse, mode: "reader" })}
      />
    );
  } else {
    body = (
      <Guided
        key={`guided-${meta.n}-${route.verse}-${route.word ?? 0}`}
        meta={meta} data={data}
        startVerse={Math.min(route.verse, meta.ayahs)} startWord={route.word}
        still={still} sound={prefs.sound}
        onToggleSound={() => updatePrefs({ sound: !prefs.sound })}
        openedInSurah={openedInSurah}
        onMarkOpened={markOpened}
        onExitReader={(verse) => navigate(`#/surah/${meta.n}/verse/${verse}`)}
        onExitHome={() => navigate("#/")}
        onVerseChange={(verse) => {
          saveLast({ surah: meta.n, verse, mode: "guided" });
          history.replaceState(null, "", `#/surah/${meta.n}/verse/${verse}/guided`);
        }}
        nextSurah={index.find((s) => s.n === meta.n + 1) ?? null}
        onNextSurah={() => navigate(`#/surah/${meta.n + 1}/verse/1/guided`)}
      />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {body}
      <AnimatePresence>
        {sourcesOpen && <SourcesModal onClose={() => setSourcesOpen(false)} />}
      </AnimatePresence>
    </MotionConfig>
  );
}

function StatusScreen({ still, title, detail, loading, actionLabel, onAction, secondaryLabel, onSecondary }: {
  still: boolean; title: string; detail: string; loading?: boolean;
  actionLabel?: string; onAction?: () => void;
  secondaryLabel?: string; onSecondary?: () => void;
}) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-page text-ivory">
      <SpaceBackdrop image="stars" still={still} opacity={0.66} />
      <div className="absolute inset-x-0 bottom-0 h-[46%] [mask-image:linear-gradient(180deg,transparent,black_40%)]">
        <GenerativeField kind="orbits" seedKey="status" still={still} />
      </div>
      <div className="relative px-8 text-center">
        <p className="micro-label text-neon">Word by word · Urdu first</p>
        <h1 className="font-display ivory-glow mt-4 text-5xl font-semibold">{title}</h1>
        <p className={`mt-4 text-sm text-sage ${loading && !still ? "pulse-soft" : ""}`}>{detail}</p>
        <div className="mt-8 flex items-center justify-center gap-8">
          {actionLabel && (
            <button onClick={onAction} className="group">
              <span className="font-display text-lg text-gold italic transition group-hover:text-ivory">
                {actionLabel} →
              </span>
              <span className="mt-1 block h-px w-full bg-gradient-to-r from-transparent via-gold/80 to-transparent" />
            </button>
          )}
          {secondaryLabel && (
            <button onClick={onSecondary} className="micro-label text-neon transition hover:text-ivory">
              {secondaryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SourcesModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rows: [string, React.ReactNode][] = [
    ["Arabic text, glosses, transliteration, word audio", <>
      Quran data provided by{" "}
      <a className="text-gold underline-offset-4 hover:underline" href="https://quran.foundation" target="_blank" rel="noreferrer">Quran Foundation</a>,
      served live through Wazn's backend proxy. The underlying verified Arabic text tradition is the{" "}
      <a className="text-gold underline-offset-4 hover:underline" href="https://tanzil.info" target="_blank" rel="noreferrer">Tanzil</a>{" "}
      project (CC BY-ND 3.0 — verbatim copies with attribution; the Quranic text is never altered here).
    </>],
    ["English translation", "Saheeh International, via Quran Foundation (resource 20)."],
    ["Urdu translation", "Fateh Muhammad Jalandhari, via Quran Foundation (resource 234)."],
    ["Word roots", <>
      <a className="text-gold underline-offset-4 hover:underline" href="http://corpus.quran.com" target="_blank" rel="noreferrer">Quranic Arabic Corpus</a>,
      morphology version 0.4, Copyright © 2011 Kais Dukes, GNU General Public License.
      Root letters are shown only where the corpus annotates them; words without a root
      (particles, pronouns) show none — nothing is invented.
    </>],
    ["Verse audio", "Mishari Rashid al-Afasy, per-ayah, via the Islamic Network CDN."],
    ["Space imagery", <>
      NASA Image Library (images.nasa.gov) — Hubble, Webb, Spitzer, Cassini, Perseverance
      and ISS photography, credited per image in the bundle. NASA material is generally not
      copyrighted in the United States unless noted; NASA is acknowledged as the source and
      no endorsement is implied. Imagery is an atmospheric backdrop for reflection only.
    </>],
    ["Licensing note", <>
      Quran Foundation content is fetched live through a backend proxy and cached for at
      most seven days, per the Quran Foundation Developer Terms. No Quran Foundation
      dataset is bundled with or redistributed by this app.
    </>],
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-md"
      onClick={onClose} role="dialog" aria-modal="true" aria-label="Sources and credits"
    >
      <motion.div
        initial={{ opacity: 0, y: 44, rotateX: 5, filter: "blur(6px)" }}
        animate={{ opacity: 1, y: 0, rotateX: 0, filter: "blur(0px)" }}
        exit={{ opacity: 0, y: 44, rotateX: 5, filter: "blur(6px)" }}
        transition={springSoft}
        className="gloss-sheen rim-glow relative mx-auto my-10 w-[min(92vw,42rem)] overflow-hidden rounded-3xl bg-surface/90 px-7 py-8 backdrop-blur-xl sm:px-10"
        onClick={(e) => e.stopPropagation()}
      >
        <SpaceBackdrop image="galaxy" still={false} opacity={0.22} />
        <div className="relative">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="micro-label text-neon">— Sources &amp; credits</p>
              <h2 className="font-display ivory-glow mt-2 text-3xl font-semibold">Where Wazn's words come from</h2>
            </div>
            <button onClick={onClose} aria-label="Close sources"
              className="micro-label shrink-0 text-gold transition hover:text-ivory">
              Close ✕
            </button>
          </div>
          <dl className="mt-7 space-y-5">
            {rows.map(([term, def]) => (
              <div key={term} className="border-t border-ivory/10 pt-4">
                <dt className="micro-label text-gold">{term}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-ivory/88">{def}</dd>
              </div>
            ))}
          </dl>
          <p dir="rtl" lang="ur" className="urdu mt-8 text-center text-[1.3rem] text-gold">
            جزاکم اللہ خیرا
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
