import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  motion, useMotionValue, useSpring, useTransform,
} from "motion/react";
import {
  GenerativeField, SpaceBackdrop, VerseStrip, WordDots, fieldForWord,
  makeRise, sceneVariants, spring, springExit, springSnap, springSoft, EASE_OUT,
} from "./field";
import {
  SPACE_IMAGES, spaceForSurah, spaceForVerse, spaceForWord, type SpaceImageKey,
} from "./data/space-images";
import {
  fatihahExtra, rootLetters, verseAudioUrl, wordId,
  type SurahData, type SurahMeta, type VerseT, type WordT,
} from "./lib";

/* Scene flow — hook → verse → word scenes → assembly → next verse →
   surah complete. The word itself is the button. Forward travels
   right→left (reading direction) through Z-space. */
type Scene =
  | { kind: "hook" }
  | { kind: "verse"; vi: number }
  | { kind: "word"; vi: number; wi: number }
  | { kind: "assembly"; vi: number }
  | { kind: "complete" };

const sceneKey = (s: Scene) =>
  s.kind === "word" ? `word-${s.vi}-${s.wi}`
  : s.kind === "verse" || s.kind === "assembly" ? `${s.kind}-${s.vi}` : s.kind;

export type GuidedProps = {
  meta: SurahMeta;
  data: SurahData;
  startVerse: number;
  startWord: number | null; // 1-based position, null = verse/hook entry
  still: boolean;
  sound: boolean;
  onToggleSound: () => void;
  openedInSurah: number;
  onMarkOpened: (id: string) => void;
  onExitReader: (verse: number) => void;
  onExitHome: () => void;
  onVerseChange: (verse: number) => void;
  nextSurah: SurahMeta | null;
  onNextSurah: () => void;
};

export default function Guided(props: GuidedProps) {
  const { meta, data, still: stillProp, sound } = props;
  const still = stillProp;
  const verseByNum = useMemo(
    () => new Map(data.verses.map((v) => [v.n, v])), [data]);

  /* Fatihah from the top keeps the approved reel order (1:2 … 1:7, then
     1:1); every other entry walks sequentially to the end of the surah. */
  const order = useMemo<number[]>(() => {
    if (meta.n === 1 && props.startVerse === 1 && props.startWord === null) {
      return [2, 3, 4, 5, 6, 7, 1];
    }
    return data.verses.filter((v) => v.n >= props.startVerse).map((v) => v.n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.n, data]);

  const [scene, setScene] = useState<Scene>(() => {
    if (props.startWord !== null) return { kind: "word", vi: 0, wi: props.startWord - 1 };
    if (props.startVerse === 1) return { kind: "hook" };
    return { kind: "verse", vi: 0 };
  });
  const [exiting, setExiting] = useState<{ scene: Scene; dir: number } | null>(null);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [direction, setDirection] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const interactedRef = useRef(false);

  const vi = scene.kind === "verse" || scene.kind === "word" || scene.kind === "assembly"
    ? scene.vi : scene.kind === "complete" ? order.length - 1 : 0;
  const verse = verseByNum.get(order[vi]) ?? data.verses[0];
  const word = scene.kind === "word" ? verse.words[scene.wi] : null;

  const scenePos = useCallback((s: Scene): number => {
    if (s.kind === "hook") return -1;
    if (s.kind === "complete") return 999999;
    let base = 0;
    for (let i = 0; i < s.vi; i++) base += (verseByNum.get(order[i])?.words.length ?? 0) + 2;
    if (s.kind === "verse") return base;
    if (s.kind === "word") return base + 1 + s.wi;
    return base + 1 + (verseByNum.get(order[s.vi])?.words.length ?? 0);
  }, [order, verseByNum]);

  const play = useCallback((url: string) => {
    if (!url) return;
    try {
      audioRef.current?.pause();
      const a = new Audio(url);
      audioRef.current = a;
      void a.play().catch(() => undefined);
    } catch { /* audio is enhancement only */ }
  }, []);

  /* mark opened + autoplay + report position on word scenes */
  useEffect(() => {
    if (scene.kind !== "word") return;
    const v = verseByNum.get(order[scene.vi]);
    const w = v?.words[scene.wi];
    if (!v || !w) return;
    props.onMarkOpened(wordId(meta.n, v.n, w.pos));
    props.onVerseChange(v.n);
    if (sound && interactedRef.current) play(w.audio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  useEffect(() => {
    if (scene.kind === "verse" || scene.kind === "assembly") {
      props.onVerseChange(order[scene.vi]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  const go = useCallback((nextScene: Scene) => {
    if (sceneKey(nextScene) === sceneKey(scene)) return;
    const dir = scenePos(nextScene) >= scenePos(scene) ? 1 : -1;
    setDirection(dir);
    setExiting({ scene, dir });
    setScene(nextScene);
    if (exitTimer.current) clearTimeout(exitTimer.current);
    exitTimer.current = setTimeout(() => setExiting(null), 520);
  }, [scene, scenePos]);

  const next = useCallback(() => {
    if (scene.kind === "hook") go({ kind: "verse", vi: 0 });
    else if (scene.kind === "verse") go({ kind: "word", vi: scene.vi, wi: 0 });
    else if (scene.kind === "word") {
      if (scene.wi < verse.words.length - 1) go({ kind: "word", vi: scene.vi, wi: scene.wi + 1 });
      else go({ kind: "assembly", vi: scene.vi });
    } else if (scene.kind === "assembly") {
      if (scene.vi < order.length - 1) go({ kind: "verse", vi: scene.vi + 1 });
      else go({ kind: "complete" });
    }
  }, [scene, verse, order, go]);

  const prev = useCallback(() => {
    if (scene.kind === "complete") go({ kind: "assembly", vi: order.length - 1 });
    else if (scene.kind === "assembly") go({ kind: "word", vi: scene.vi, wi: verse.words.length - 1 });
    else if (scene.kind === "word") {
      if (scene.wi > 0) go({ kind: "word", vi: scene.vi, wi: scene.wi - 1 });
      else go({ kind: "verse", vi: scene.vi });
    } else if (scene.kind === "verse") {
      if (scene.vi > 0) go({ kind: "assembly", vi: scene.vi - 1 });
      else if (props.startVerse === 1 && props.startWord === null) go({ kind: "hook" });
      else props.onExitReader(verse.n);
    }
  }, [scene, verse, order, go, props]);

  /* preload the next scene's space photograph */
  useEffect(() => {
    const img = new Image();
    img.src = SPACE_IMAGES[spaceForNext()].src;
    function spaceForNext(): SpaceImageKey {
      if (scene.kind === "hook") return spaceForVerse(meta.n, order[0]);
      if (scene.kind === "verse") return spaceForWord(meta.n, verse.n, 1);
      if (scene.kind === "word") {
        return scene.wi < verse.words.length - 1
          ? spaceForWord(meta.n, verse.n, scene.wi + 2)
          : spaceForVerse(meta.n, verse.n);
      }
      if (scene.kind === "assembly") {
        return scene.vi < order.length - 1
          ? spaceForVerse(meta.n, order[scene.vi + 1]) : "aurora";
      }
      return "aurora";
    }
  }, [scene, meta.n, order, verse]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") {
        e.preventDefault(); interactedRef.current = true; next();
      } else if (e.key === "ArrowLeft" || e.key === "Backspace") {
        e.preventDefault(); interactedRef.current = true; prev();
      } else if (e.key === "Escape") {
        props.onExitReader(verse.n);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, props, verse.n]);

  /* pointer tilt — the whole stage leans toward the hand */
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(useTransform(tiltY, [-0.5, 0.5], [2.0, -2.0]), { stiffness: 55, damping: 18 });
  const rotateY = useSpring(useTransform(tiltX, [-0.5, 0.5], [-2.6, 2.6]), { stiffness: 55, damping: 18 });
  const bgX = useSpring(useTransform(tiltX, [-0.5, 0.5], [22, -22]), { stiffness: 42, damping: 20 });
  const bgY = useSpring(useTransform(tiltY, [-0.5, 0.5], [16, -16]), { stiffness: 42, damping: 20 });
  const glowX = useSpring(useTransform(tiltX, [-0.5, 0.5], [-14, 14]), { stiffness: 48, damping: 20 });
  const tiltRaf = useRef(0);
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (still || e.pointerType !== "mouse" || tiltRaf.current) return;
    const { clientX, clientY, currentTarget } = e;
    tiltRaf.current = requestAnimationFrame(() => {
      tiltRaf.current = 0;
      const r = currentTarget.getBoundingClientRect();
      tiltX.set((clientX - r.left) / r.width - 0.5);
      tiltY.set((clientY - r.top) / r.height - 0.5);
    });
    return;
    if (still) return;
    const r = e.currentTarget.getBoundingClientRect();
    tiltX.set((e.clientX - r.left) / r.width - 0.5);
    tiltY.set((e.clientY - r.top) / r.height - 0.5);
  };

  const segmentFill = (i: number) => {
    if (scene.kind === "complete" || i < vi) return "100%";
    if (i > vi || scene.kind === "hook") return "0%";
    if (scene.kind === "verse") return "8%";
    if (scene.kind === "assembly") return "100%";
    return `${(((scene as { wi: number }).wi + 1) / (verse.words.length + 1)) * 100}%`;
  };
  const overallPct = scene.kind === "complete" ? 100
    : Math.round(((vi + (scene.kind === "word" ? (scene.wi + 1) / (verse.words.length + 1) : scene.kind === "assembly" ? 1 : 0.05)) / order.length) * 100);
  const nextLabel =
    scene.kind === "hook" ? "Begin" :
    scene.kind === "verse" ? "Open the first word" :
    scene.kind === "word" ? (scene.wi < verse.words.length - 1 ? "Next word" : "Put the verse together") :
    scene.kind === "assembly" ? (scene.vi < order.length - 1 ? `Next verse · ${meta.n}:${order[scene.vi + 1]}` : "Complete the surah") : "";

  const sceneContent = (s: Scene, frozen = false) => {
    const still = stillProp || frozen;
    const v = s.kind === "verse" || s.kind === "word" || s.kind === "assembly"
      ? verseByNum.get(order[s.vi]) ?? verse : verse;
    const w = s.kind === "word" ? v.words[s.wi] : null;
    if (s.kind === "hook") return <HookScene meta={meta} still={still} />;
    if (s.kind === "verse") return (
      <VerseScene meta={meta} verse={v} still={still}
        onWord={(wi) => go({ kind: "word", vi: s.vi, wi })}
        onListen={() => play(verseAudioUrl(v.g))} />
    );
    if (s.kind === "word" && w) return (
      <WordScene meta={meta} verse={v} word={w} wi={s.wi} still={still}
        roots={data.roots} onAdvance={next}
        onJump={(wi) => go({ kind: "word", vi: s.vi, wi })}
        onReplay={() => play(w.audio)} />
    );
    if (s.kind === "assembly") return (
      <AssemblyScene meta={meta} verse={v} still={still} roots={data.roots}
        onListen={() => play(verseAudioUrl(v.g))} />
    );
    return (
      <CompleteScene meta={meta} still={still} openedInSurah={props.openedInSurah}
        nextSurah={props.nextSurah}
        onRead={() => props.onExitReader(order[order.length - 1])}
        onHome={props.onExitHome}
        onNextSurah={props.onNextSurah}
        onRestart={() => go({ kind: "verse", vi: 0 })} />
    );
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-page text-ivory">
      <div className="aurora aurora-drift pointer-events-none absolute inset-[-6%]" />
      <div className="grain pointer-events-none absolute inset-0" />
      <div className="vignette pointer-events-none absolute inset-0" />

      <div
        className="stage-3d relative flex h-dvh w-full flex-col overflow-hidden"
        onPointerDownCapture={() => { interactedRef.current = true; }}
        onPointerMove={onPointerMove}
        onPointerLeave={() => { tiltX.set(0); tiltY.set(0); }}
      >
        <motion.div className="relative flex flex-1 flex-col"
          style={still ? undefined : { rotateX, rotateY }}>
          <motion.div className="z-back pointer-events-none absolute inset-[-4%]" style={still ? undefined : { x: bgX, y: bgY }}>
            <div className="aurora aurora-drift absolute inset-0" />
            <motion.div
              className="absolute top-[10%] left-1/2 h-96 w-96 -translate-x-1/2 rounded-full" style={{background:"radial-gradient(circle, rgba(31,242,166,0.16), transparent 70%)"}}
              animate={{
                backgroundColor: word ? "rgba(31,242,166,0.17)" : "rgba(227,167,47,0.12)",
                scale: scene.kind === "word" ? 1.12 : 1,
              }}
              transition={springSoft}
            />
            <motion.div className="absolute -bottom-32 left-1/2 h-80 w-[30rem] -translate-x-1/2 rounded-full" style={{background:"radial-gradient(circle, rgba(0,166,118,0.20), transparent 70%)", x: still ? undefined : glowX}} />
          </motion.div>
          
          
          
          

          <header className="z-front absolute inset-x-0 top-0 z-20 mx-auto w-full max-w-[1180px] px-6 pt-5 sm:px-10">
            <div className="flex items-center justify-between">
              <button onClick={props.onExitHome}
                className="font-display text-[17px] font-semibold tracking-[0.14em] text-ivory/95 transition hover:text-gold"
                aria-label="Wazn home">
                WAZN<span className="text-neon">.</span>
              </button>
              <div className="flex items-center gap-5">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!sound && word) play(word.audio);
                    props.onToggleSound();
                  }}
                  className={`micro-label transition ${sound ? "text-neon" : "text-sage/70"}`}
                  aria-label={sound ? "Mute word audio" : "Unmute word audio"}
                >
                  {sound ? "Sound on" : "Muted"}
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); props.onExitReader(verse.n); }}
                  className="micro-label text-gold transition hover:text-ivory"
                >
                  Reader
                </button>
              </div>
            </div>
            {order.length <= 30 ? (
              <div className="mt-4 flex items-center gap-1.5" aria-label="Surah progress">
                {order.map((vn, i) => (
                  <div key={vn} className="h-px flex-1 overflow-hidden bg-ivory/12">
                    <motion.div
                      className="h-full bg-gradient-to-r from-neon to-gold shadow-[0_0_8px_rgba(31,242,166,0.9)]"
                      initial={false}
                      animate={{ width: segmentFill(i) }}
                      transition={springSoft}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 h-px overflow-hidden bg-ivory/12" aria-label="Surah progress">
                <motion.div
                  className="h-full bg-gradient-to-r from-neon to-gold shadow-[0_0_8px_rgba(31,242,166,0.9)]"
                  initial={false}
                  animate={{ width: `${overallPct}%` }}
                  transition={springSoft}
                />
              </div>
            )}
          </header>

          <main
            className="absolute inset-0 z-10 cursor-pointer select-none"
            style={{ transform: "translateZ(40px)" }}
            onClick={next} role="button" aria-label="Tap to continue"
          >
            {exiting && (
              <motion.div
                key={`exit-${sceneKey(exiting.scene)}`}
                custom={exiting.dir}
                variants={sceneVariants}
                initial="center"
                animate="exit"
                className="scene-layer pointer-events-none absolute inset-0 flex flex-col"
                aria-hidden="true"
              >
                {sceneContent(exiting.scene, true)}
              </motion.div>
            )}
            <motion.div
              key={sceneKey(scene)}
              custom={direction}
              variants={sceneVariants}
              initial="enter"
              animate="center"
              className="scene-layer absolute inset-0 flex flex-col"
            >
              {sceneContent(scene)}
            </motion.div>
          </main>

          <footer className="z-front absolute inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[1180px] px-6 pb-4 sm:px-10">
            {scene.kind !== "hook" && scene.kind !== "complete" ? (
              <div className="flex items-end justify-between gap-4">
                <button onClick={prev} className="micro-label rounded-full bg-black/45 px-5 py-3 text-[13px] text-ivory ring-1 ring-ivory/25 transition hover:text-gold">
                  ← Back
                </button>
                <motion.button onClick={next} whileTap={{ scale: 0.97 }}
                  transition={springSnap} className="group rounded-full bg-black/45 px-5 py-3 ring-1 ring-gold/30">
                  <span className="font-display block text-[17px] text-gold italic transition group-hover:text-ivory">
                    {nextLabel} →
                  </span>
                  <span className="mt-1 block h-px w-full origin-right bg-gradient-to-l from-gold/80 to-transparent" />
                </motion.button>
              </div>
            ) : (
              <p className="micro-label text-center text-sage/80">
                {scene.kind === "hook"
                  ? "One tap opens one word"
                  : `${props.openedInSurah} of ${meta.words} words opened in ${meta.nameEn}`}
              </p>
            )}
            <p className="mt-3 text-center text-[8.5px] leading-relaxed tracking-wide text-sage/45">
              Quran data provided by Quran Foundation · Translations:
              Saheeh International, Fateh Muhammad Jalandhari · Roots: Quranic Arabic Corpus ·
              Space imagery: NASA Image Library
            </p>
          </footer>
        </motion.div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function HookScene({ meta, still }: { meta: SurahMeta; still: boolean }) {
  return (
    <div className="relative flex flex-1 flex-col">
      <SpaceBackdrop image={spaceForSurah(meta.n)} still={still} opacity={0.72} />
      <div className="absolute inset-x-0 bottom-0 h-[46%] [mask-image:linear-gradient(180deg,transparent,black_38%)]">
        <GenerativeField kind="waves" seedKey={`hook-${meta.n}`} still={still} />
      </div>
      <div className="relative flex flex-1 flex-col items-center justify-center px-8 pb-[16%] text-center">
        <motion.p variants={makeRise(0, 30)} className="micro-label text-neon">
          Word by word · <span style={{ textTransform: "none", letterSpacing: "0.14em" }}>Urdu first</span>
        </motion.p>
        <motion.h1 variants={makeRise(0.12, 70)}
          className="font-display ivory-glow mt-5 text-[5.2rem] leading-none font-semibold tracking-[0.06em]">
          Wazn
        </motion.h1>
        <motion.div variants={makeRise(0.24, 50)} className="mt-6 h-px w-24 bg-gradient-to-r from-transparent via-gold to-transparent" />
        <motion.p variants={makeRise(0.32, 40)} className="mt-6 max-w-[16rem] text-[15px] leading-relaxed text-sage">
          Understand every word of the Quran — one tap, one word, opened completely.
        </motion.p>
        <motion.div variants={makeRise(0.46, 60)} className="float-y mt-10">
          <p dir="rtl" className="arabic gold-text text-6xl [filter:drop-shadow(0_0_26px_rgba(227,167,47,0.4))]">
            {meta.nameAr}
          </p>
          <p className="micro-label mt-2 text-sage">
            {meta.nameEn} · {meta.meaning} · {meta.ayahs} verses
          </p>
        </motion.div>
        <motion.p variants={makeRise(0.62, 40)} className="micro-label mt-14 text-neon">
          <span className={`inline-block ${still ? "" : "pulse-soft"}`} style={{ textTransform: "none", letterSpacing: "0.22em" }}>Tap to begin</span>
        </motion.p>
      </div>
    </div>
  );
}

function VerseScene({ meta, verse, still, onWord, onListen }: {
  meta: SurahMeta; verse: VerseT; still: boolean;
  onWord: (wi: number) => void; onListen: () => void;
}) {
  const count = verse.words.length;
  const size = count > 60 ? "text-[1.7rem]" : count > 30 ? "text-[2.1rem]"
    : count > 16 ? "text-[2.6rem]" : count > 9 ? "text-[3.1rem]"
    : "text-[clamp(2.9rem,15vw,4.4rem)]";
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <SpaceBackdrop image={spaceForVerse(meta.n, verse.n)} still={still} opacity={0.78} />
      <div className="absolute inset-x-0 bottom-0 h-[40%] opacity-80 [mask-image:linear-gradient(180deg,transparent,black_45%)]">
        <GenerativeField kind="rings" seedKey={`verse-${meta.n}:${verse.n}`} still={still} />
      </div>
      <div className="scrollbar-none relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-8 text-center">
        <motion.p variants={makeRise(0, 30)} className="micro-label text-neon">
          — The whole verse first
        </motion.p>
        <div dir="rtl" className="mt-8 flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2">
          {verse.words.map((w, i) => (
            <motion.button
              key={w.pos}
              variants={makeRise(0.1 + Math.min(i, 14) * 0.07, 40 + Math.min(i, 8) * 10)}
              onClick={(e) => { e.stopPropagation(); onWord(i); }}
              whileHover={{ scale: 1.06, y: -3 }}
              whileTap={{ scale: 0.95 }}
              transition={springSnap}
              className={`arabic ivory-glow cursor-pointer px-1 ${size} leading-[1.5] text-ivory transition-colors hover:text-gold`}
              aria-label={`${w.translit} — ${w.glossEn}`}
            >
              <motion.span layoutId={`word-${meta.n}:${verse.n}:${w.pos}`} transition={spring}
                exit={{ opacity: 0, transition: springExit }} className="inline-block">
                {w.arabic}
              </motion.span>
            </motion.button>
          ))}
          <motion.span variants={makeRise(0.3, 30)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full ring-1 ring-gold/60 shadow-[0_0_22px_rgba(227,167,47,0.3)]">
            <span className="font-display text-sm text-gold">{verse.n}</span>
          </motion.span>
        </div>
        <motion.p variants={makeRise(0.4, 30)} className="micro-label mt-8 text-sage">
          {meta.nameEn} · {meta.n}:{verse.n}
        </motion.p>
        <motion.button variants={makeRise(0.46, 30)}
          onClick={(e) => { e.stopPropagation(); onListen(); }}
          className="micro-label mt-5 text-gold transition hover:text-ivory"
          aria-label={`Listen to verse ${meta.n}:${verse.n}`}>
          ▶ Listen to the verse
        </motion.button>
        <motion.p variants={makeRise(0.52, 30)} className="font-display mt-8 text-[15px] text-sage italic">
          Tap a word to open it — or tap anywhere to start
        </motion.p>
        <motion.div variants={makeRise(0.62, 30)} className="mt-6">
          <WordDots verse={verse} active={-1} />
        </motion.div>
      </div>
    </div>
  );
}

function WordScene({ meta, verse, word, wi, still, roots, onAdvance, onJump, onReplay }: {
  meta: SurahMeta; verse: VerseT; word: WordT; wi: number; still: boolean;
  roots: Record<string, string>;
  onAdvance: () => void; onJump: (wi: number) => void; onReplay: () => void;
}) {
  const id = wordId(meta.n, verse.n, word.pos);
  const root = rootLetters(meta.n, verse.n, word.pos, roots);
  const extra = meta.n === 1 ? fatihahExtra(id) : undefined;
  const meaning = extra
    ? (extra.root
        ? `From the root ${extra.root.join(" · ")} — ${extra.rootMeaning}.`
        : `${extra.rootMeaning}.`)
    : root
      ? `From the root ${root.join(" · ")}.`
      : null;
  const field = fieldForWord(id, root);
  const heroSize = word.arabic.length > 14 ? "text-[clamp(2.6rem,min(13vw,10vh),4rem)]"
    : word.arabic.length > 10 ? "text-[clamp(3.4rem,min(17vw,12vh),5.2rem)]"
    : "text-[clamp(4.2rem,min(21vw,14vh),6.4rem)]";
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <SpaceBackdrop
        image={spaceForWord(meta.n, verse.n, word.pos)}
        still={still}
        opacity={0.84}
      />
      <motion.div
        variants={makeRise(0.05, -60)}
        className="absolute inset-x-[-6%] bottom-[-2%] h-[54%] [mask-image:linear-gradient(180deg,transparent,black_34%)]"
      >
        <GenerativeField kind={field} seedKey={id} still={still} />
      </motion.div>

      <div className="relative mx-auto flex w-full max-w-[1180px] flex-1 flex-col px-6 pt-24 pb-24 sm:px-10">
        <motion.div variants={makeRise(0, 26)} className="flex items-baseline justify-between">
          <span className="micro-label text-sage">
            — Word {wi + 1} of {verse.words.length}
          </span>
          <span className="micro-label text-sage/70">{meta.nameEn} {meta.n}:{verse.n}</span>
        </motion.div>

        <motion.div variants={makeRise(0.08, 44)} className="mt-3">
          <VerseStrip verse={verse} active={wi} surah={meta.n}
            onJump={(i) => { if (i !== wi) onJump(i); }} />
        </motion.div>

        <motion.div variants={makeRise(0.2, 36)} className="mt-4 text-right">
          {root ? (
            <p dir="ltr" className="flex items-center justify-end gap-3">
              <span className="micro-label text-ivory/85">Root · <span dir="rtl">{root.join("-")}</span></span>
              <span dir="rtl" className="arabic text-[20px] leading-[1.3] text-gold">
                {root.join(" ")}
              </span>
            </p>
          ) : (
            <p className="micro-label text-ivory/85">{word.translit}</p>
          )}
          {meaning && (
            <p className="font-display mt-1.5 ml-auto max-w-[15.5rem] text-[15px] leading-snug text-ivory/88 italic">
              {meaning.split(/(\s[\u0600-\u06FF](?:\s·\s[\u0600-\u06FF])+)/).map((part, i) =>
                /[\u0600-\u06FF]/.test(part)
                  ? <span key={i} dir="rtl">{part.trim()}</span>
                  : part)}
            </p>
          )}
        </motion.div>

        <div className="mt-1 flex justify-center">
          <motion.button
            onClick={(e) => { e.stopPropagation(); onAdvance(); }}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94, rotateX: 8 }}
            transition={springSnap}
            className={`arabic gold-text cursor-pointer px-4 ${heroSize} leading-[1.45] ${still ? "" : "breathe"}`}
            style={{ transform: "translateZ(80px)" }}
            aria-label={`${word.translit} — tap for the next word`}
          >
            <motion.span layoutId={`word-${id}`} transition={spring}
              exit={{ opacity: 0, transition: springExit }} className="inline-block">
              {word.arabic}
            </motion.span>
          </motion.button>
        </div>

        <div className="mt-auto pb-1">
          <motion.p variants={makeRise(0.34, 64)} dir="rtl" lang="ur"
            className="urdu text-left text-[2.1rem] font-semibold text-ivory [text-shadow:0_0_30px_rgba(31,242,166,0.4)]">
            {word.glossUr || word.glossEn || word.translit}
          </motion.p>
          <motion.p variants={makeRise(0.44, 56)}
            className="font-display -mt-1 text-[1.65rem] leading-tight text-gold italic [text-shadow:0_0_26px_rgba(227,167,47,0.35)]">
            {word.glossEn || word.translit}
          </motion.p>

          <motion.div variants={makeRise(0.56, 48)}
            className="mt-4 flex items-center gap-4 border-t border-ivory/10 pt-3.5">
            {root && (
              <span dir="rtl" className="flex gap-1.5" style={{ perspective: 500 }}>
                {root.map((letter, i) => (
                  <motion.span
                    key={`${id}-${i}`}
                    initial={{ opacity: 0, y: 26, rotateX: 84, scale: 0.75 }}
                    animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
                    transition={{ ...springSnap, delay: 0.62 + i * 0.11 }}
                    className="arabic grid h-10 w-10 place-items-center rounded-lg text-[1.35rem] leading-none text-gold ring-1 ring-gold/45"
                    style={{
                      background: "linear-gradient(160deg, rgba(227,167,47,0.22), rgba(227,167,47,0.04) 60%)",
                      boxShadow: "0 10px 26px rgba(0,0,0,0.45), 0 0 18px rgba(227,167,47,0.28), inset 0 1px 0 rgba(255,243,214,0.35)",
                    }}
                  >
                    {letter}
                  </motion.span>
                ))}
              </span>
            )}
            <span className="micro-label text-neon">{word.translit}</span>
            {word.audio && (
              <button
                onClick={(e) => { e.stopPropagation(); onReplay(); }}
                className="micro-label ml-auto text-gold transition hover:text-ivory"
                aria-label={`Play pronunciation of ${word.translit}`}
              >
                ▶ Listen
              </button>
            )}
          </motion.div>
          <motion.p variants={makeRise(0.66, 40)} className="mt-2.5 text-[10.5px] leading-relaxed tracking-wide text-sage/85">
            {extra ? `${extra.morphology} · ` : ""}word {wi + 1} of {verse.words.length} — tap the word to flow on
          </motion.p>
          <div className="mt-2.5">
            <WordDots verse={verse} active={wi} />
          </div>
        </div>
      </div>
    </div>
  );
}

function AssemblyScene({ meta, verse, still, roots, onListen }: {
  meta: SurahMeta; verse: VerseT; still: boolean;
  roots: Record<string, string>; onListen: () => void;
}) {
  const urWords = verse.ur.split(" ").filter(Boolean);
  const enWords = verse.en.split(" ").filter(Boolean);
  const count = verse.words.length;
  const urStart = 0.5 + Math.min(count, 12) * 0.08;
  const enStart = urStart + Math.min(urWords.length, 20) * 0.04 + 0.18;
  const size = count > 60 ? "text-[1.5rem]" : count > 30 ? "text-[1.9rem]"
    : count > 16 ? "text-[2.3rem]" : "text-[clamp(2.4rem,12.5vw,3.6rem)]";
  return (
    <div className="relative mx-auto flex w-full max-w-[1180px] flex-1 flex-col overflow-hidden px-6 pt-24 pb-24 sm:px-10">
      <SpaceBackdrop image={spaceForVerse(meta.n, verse.n)} still={still} opacity={0.68} />
      <motion.div variants={makeRise(0, 26)} className="relative flex items-baseline justify-between">
        <span className="micro-label text-neon">— Now together</span>
        <span className="micro-label text-sage/70">{meta.nameEn} {meta.n}:{verse.n}</span>
      </motion.div>

      <div className="scrollbar-none relative mt-6 overflow-y-auto">
        <div dir="rtl" className="flex max-w-full flex-wrap items-center justify-center gap-x-3.5 gap-y-1">
          {verse.words.map((w, i) => (
            <motion.span
              key={w.pos}
              initial={{ opacity: 0.18, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springSoft, delay: 0.18 + Math.min(i, 16) * 0.09 }}
              className={`arabic ivory-glow ${size} leading-[1.5] text-ivory`}
            >
              <motion.span layoutId={`word-${meta.n}:${verse.n}:${w.pos}`} transition={spring}
                exit={{ opacity: 0, transition: springExit }} className="inline-block">
                {w.arabic}
              </motion.span>
            </motion.span>
          ))}
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-gold/60">
            <span className="font-display text-xs text-gold">{verse.n}</span>
          </span>
        </div>

        {count <= 12 ? (
          <motion.div variants={makeRise(0.3, 20)} className="relative mt-7 flex gap-2" dir="rtl">
            {verse.words.map((w, i) => (
              <motion.div
                key={w.pos}
                initial={{ opacity: 0, y: 30, rotateX: 24 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{ ...spring, delay: 0.35 + i * 0.1 }}
                className="relative h-28 flex-1 overflow-hidden rounded-xl ring-1 ring-ivory/10"
                style={{ background: "linear-gradient(180deg, rgba(4,24,15,0.4), rgba(1,9,5,0.85))" }}
              >
                <img
                  src={SPACE_IMAGES[spaceForWord(meta.n, verse.n, w.pos)].src}
                  alt="" draggable={false}
                  className="space-photo absolute inset-0 h-full w-full object-cover opacity-60"
                />
                <div className="space-grade absolute inset-0" />
                <GenerativeField
                  kind={fieldForWord(wordId(meta.n, verse.n, w.pos), rootLetters(meta.n, verse.n, w.pos, roots))}
                  seedKey={wordId(meta.n, verse.n, w.pos)} still={still} />
                <span dir="ltr" className="micro-label absolute bottom-2 left-0 w-full text-center text-[8px] text-ivory/75">
                  {w.translit}
                </span>
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <div className="relative mt-6 h-24 overflow-hidden rounded-xl ring-1 ring-ivory/10 [mask-image:linear-gradient(180deg,transparent,black_30%)]">
            <GenerativeField kind="waves" seedKey={`assembly-${meta.n}:${verse.n}`} still={still} />
          </div>
        )}
      </div>

      <div className="relative mt-auto pb-2 pt-4">
        <p dir="rtl" lang="ur" className="urdu text-right text-[1.6rem] font-semibold text-ivory [text-shadow:0_0_26px_rgba(31,242,166,0.35)]">
          {urWords.map((w, i) => (
            <motion.span key={i} className="inline-block"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: urStart + Math.min(i, 24) * 0.04, ease: EASE_OUT }}>
              {w}&nbsp;
            </motion.span>
          ))}
        </p>
        <p className="font-display mt-2 max-w-[21rem] text-[1.3rem] leading-snug text-gold italic">
          {enWords.map((w, i) => (
            <motion.span key={i} className="inline-block"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: enStart + Math.min(i, 24) * 0.04, ease: EASE_OUT }}>
              {w}&nbsp;
            </motion.span>
          ))}
        </p>
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: enStart + 0.5 }}
          className="mt-5 flex items-center justify-between"
        >
          <button onClick={(e) => { e.stopPropagation(); onListen(); }}
            className="micro-label text-gold transition hover:text-ivory"
            aria-label={`Listen to verse ${meta.n}:${verse.n}`}>
            ▶ Listen to the verse
          </button>
          <WordDots verse={verse} active={verse.words.length} />
        </motion.div>
      </div>
    </div>
  );
}

function CompleteScene({ meta, still, openedInSurah, nextSurah, onRead, onHome, onNextSurah, onRestart }: {
  meta: SurahMeta; still: boolean; openedInSurah: number;
  nextSurah: SurahMeta | null;
  onRead: () => void; onHome: () => void; onNextSurah: () => void; onRestart: () => void;
}) {
  return (
    <div className="relative flex flex-1 flex-col">
      <SpaceBackdrop image="aurora" still={still} opacity={0.72} />
      <div className="absolute inset-x-0 bottom-0 h-[48%] [mask-image:linear-gradient(180deg,transparent,black_40%)]">
        <GenerativeField kind="orbits" seedKey={`complete-${meta.n}`} still={still} />
      </div>
      <div className="relative flex flex-1 flex-col items-center justify-center px-8 pb-[14%] text-center">
        <motion.p variants={makeRise(0, 30)} className="micro-label text-neon">— Surah complete</motion.p>
        <motion.p variants={makeRise(0.08, 50)} dir="rtl"
          className="arabic gold-text mt-5 text-6xl [filter:drop-shadow(0_0_26px_rgba(227,167,47,0.4))]">
          {meta.nameAr}
        </motion.p>
        <motion.h2 variants={makeRise(0.16, 60)}
          className="font-display ivory-glow mt-4 text-[2.3rem] leading-[1.12] font-semibold">
          {meta.nameEn},<br />word by word
        </motion.h2>
        <motion.p variants={makeRise(0.26, 50)} dir="rtl" lang="ur"
          className="urdu mt-2 text-[1.7rem] text-gold">
          ہر لفظ سمجھ کر پڑھا
        </motion.p>
        <motion.p variants={makeRise(0.36, 40)} className="mt-4 max-w-[17rem] text-sm leading-relaxed text-sage">
          You have opened {openedInSurah} of {meta.words} words in this surah —
          every meaning, root and sound, one tap at a time.
        </motion.p>
        <motion.div variants={makeRise(0.5, 50)} className="mt-9 flex flex-col items-center gap-5">
          {nextSurah && (
            <button onClick={(e) => { e.stopPropagation(); onNextSurah(); }} className="group">
              <span className="font-display text-xl text-gold italic transition group-hover:text-ivory">
                Next surah · {nextSurah.nameEn} →
              </span>
              <span className="mt-1.5 block h-px w-full bg-gradient-to-r from-transparent via-gold/80 to-transparent" />
            </button>
          )}
          <div className="flex items-center gap-7">
            <button onClick={(e) => { e.stopPropagation(); onRestart(); }}
              className="micro-label text-neon transition hover:text-ivory">
              Walk it again
            </button>
            <button onClick={(e) => { e.stopPropagation(); onRead(); }}
              className="micro-label text-neon transition hover:text-ivory">
              Read the surah
            </button>
            <button onClick={(e) => { e.stopPropagation(); onHome(); }}
              className="micro-label text-neon transition hover:text-ivory">
              All surahs
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
