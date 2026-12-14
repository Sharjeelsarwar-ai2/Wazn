import { useEffect, useRef } from "react";
import { motion, type Variants } from "motion/react";
import { SPACE_IMAGES, type SpaceImageKey } from "./data/space-images";
import { hashStr, type VerseT } from "./lib";

/* Expo-out style springs — long settle, no bounce, filmic. */
export const spring = { type: "spring", stiffness: 95, damping: 26, mass: 1.1 } as const;
export const springSoft = { type: "spring", stiffness: 64, damping: 24, mass: 1.15 } as const;
export const springSnap = { type: "spring", stiffness: 260, damping: 30, mass: 0.8 } as const;
export const springExit = { type: "spring", stiffness: 150, damping: 32, mass: 1 } as const;
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const GOLD = "#e3a72f";
export const NEON = "#1ff2a6";
export const IVORY = "#f5efe0";

/** Direction-aware cascade: blur + rise + slight rotateX, expo settle. */
export const makeRise = (delay = 0, depth = 0): Variants => ({
  enter: (dir: number) => ({
    opacity: 0, x: dir * -54, y: 22, z: depth - 130,
    rotateX: 9,
  }),
  center: {
    opacity: 1, x: 0, y: 0, z: depth, rotateX: 0,
    transition: { ...spring, delay },
  },
  exit: (dir: number) => ({
    opacity: 0, x: dir * 54, y: -16, z: depth - 160,
    rotateX: -7, transition: springExit,
  }),
});

export const sceneVariants: Variants = {
  enter: (dir: number) => ({
    opacity: 0, x: dir * -72, scale: 0.965, rotateY: dir * 7,
    pointerEvents: "none" as const,
  }),
  center: {
    opacity: 1, x: 0, scale: 1, rotateY: 0,
    pointerEvents: "auto" as const, transition: springSoft,
  },
  exit: (dir: number) => ({
    opacity: 0, x: dir * 84, scale: 1.035, rotateY: dir * -8,
    pointerEvents: "none" as const, transition: springExit,
  }),
};

/* ------------------------------------------------------------------ */
/*  Real space photography backdrop — NASA Image Library, dark-green   */
/*  grade, slow Ken Burns drift. Generative field renders above it.    */
/* ------------------------------------------------------------------ */
export function SpaceBackdrop({ image, still, opacity = 0.62 }: {
  image: SpaceImageKey; still: boolean; opacity?: number;
}) {
  const meta = SPACE_IMAGES[image];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <motion.img
        key={image}
        src={meta.src}
        alt=""
        draggable={false}
        decoding="async"
        initial={{ opacity: 0 }}
        animate={{ opacity }}
        transition={{ duration: still ? 0 : 1.4, ease: EASE_OUT }}
        style={{ objectPosition: meta.position }}
        className={`space-photo absolute inset-0 h-full w-full object-cover ${still ? "" : "ken-burns"}`}
      />
      <div className="space-grade absolute inset-0" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Generative field — full-bleed animated line-art per concept,       */
/*  canvas with depth particles. Original artwork, neon/gold only.     */
/* ------------------------------------------------------------------ */
export type FieldKind = "waves" | "rings" | "orbits" | "orb" | "road" | "rays" | "storm";

const FIELD_BY_WORD: Record<string, FieldKind> = {
  "1:1:1": "rays", "1:1:2": "orb", "1:1:3": "waves", "1:1:4": "waves",
  "1:2:1": "waves", "1:2:2": "orb", "1:2:3": "rings", "1:2:4": "orbits",
  "1:3:1": "waves", "1:3:2": "waves",
  "1:4:1": "rings", "1:4:2": "rays", "1:4:3": "rings",
  "1:5:1": "orbits", "1:5:2": "road", "1:5:3": "orbits", "1:5:4": "orb",
  "1:6:1": "orbits", "1:6:2": "road", "1:6:3": "road",
  "1:7:1": "road", "1:7:2": "rings", "1:7:3": "rays", "1:7:4": "rings",
  "1:7:5": "storm", "1:7:6": "storm", "1:7:7": "rings", "1:7:8": "storm",
  "1:7:9": "waves",
};

export function GenerativeField({ kind, seedKey, still }: { kind: FieldKind; seedKey: string; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let w = 0, h = 0, dpr = 1;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(1, 1100 / Math.max(1, r.width));
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    /* deterministic pseudo-random from seed so each word keeps its field */
    let s = 0;
    for (const c of seedKey) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const dust = Array.from({ length: 70 }, () => ({
      x: rnd(), y: rnd(), z: 0.25 + rnd() * 0.75, r: 0.5 + rnd() * 1.6,
      vx: (rnd() - 0.5) * 0.008, vy: -0.004 - rnd() * 0.01, ph: rnd() * Math.PI * 2,
    }));

    /* Glow orbs: pre-render each colour's radial gradient once to an
       offscreen sprite and blit it scaled. Identical falloff, but no
       gradient creation + full-circle fill on every frame. */
    const glowSprites = new Map<string, HTMLCanvasElement>();
    const glowOrb = (x: number, y: number, r: number, color: string, a: number) => {
      let sprite = glowSprites.get(color);
      if (!sprite) {
        sprite = document.createElement("canvas");
        sprite.width = sprite.height = 128;
        const sctx = sprite.getContext("2d")!;
        const g = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, color);
        g.addColorStop(0.25, color.replace("1)", "0.45)"));
        g.addColorStop(1, "rgba(0,0,0,0)");
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, 128, 128);
        glowSprites.set(color, sprite);
      }
      ctx.save();
      ctx.globalAlpha = a;
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      ctx.restore();
    };

    const draw = (t: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const time = t / 1000;
      /* entrance: field draws itself in over ~1.6s */
      const intro = still || reduced ? 1 : Math.min(1, time / 1.6);
      const easeIntro = 1 - Math.pow(1 - intro, 3);

      ctx.lineCap = "round";

      if (kind === "waves" || kind === "storm") {
        const rows = 26;
        /* Point spacing scales with width: the curve is a smooth sine,
           so ~160 points per row draws the identical line as 320+ did
           on a laptop, at half the trig + path cost. Clip once for the
           intro reveal instead of save/clip/restore per row. */
        const step = Math.max(6, w / 160);
        ctx.save();
        if (easeIntro < 1) { ctx.beginPath(); ctx.rect(0, 0, w * easeIntro, h); ctx.clip(); }
        for (let i = 0; i < rows; i++) {
          const p = i / (rows - 1);
          const yBase = h * (0.34 + p * 0.62);
          const amp = (kind === "storm" ? 26 : 15) * (0.35 + p);
          const phaseA = time * 0.55 + p * 3.4;
          const phaseB = -time * 0.35 + p * 6;
          ctx.beginPath();
          for (let x = -10; x <= w + 10; x += step) {
            const u = x / w;
            const envelope = Math.sin(u * Math.PI);
            const y = yBase
              + Math.sin(u * 5.2 + phaseA) * amp * envelope
              + Math.sin(u * 11 + phaseB) * amp * 0.32 * envelope;
            if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          const gold = i % 7 === 3;
          ctx.strokeStyle = gold
            ? `rgba(227,167,47,${0.10 + p * 0.4})`
            : `rgba(${Math.round(31 + p * 120)},242,${Math.round(166 - p * 40)},${0.06 + p * 0.34})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
        glowOrb(w * 0.24, h * 0.30 + Math.sin(time * 0.7) * 5, 54, "rgba(227,167,47,1)", 0.8 * easeIntro);
        glowOrb(w * 0.80, h * 0.30 + Math.cos(time * 0.6) * 5, 54, "rgba(31,242,166,1)", 0.8 * easeIntro);
      } else if (kind === "rings") {
        const cx = w * 0.78, cy = h * 1.02;
        for (let i = 0; i < 22; i++) {
          const p = i / 21;
          const r = (0.10 + p * 1.05) * w * (0.55 + 0.45 * easeIntro);
          ctx.beginPath();
          for (let a = Math.PI; a <= Math.PI * 2.02; a += 0.045) {
            const wob = 1 + Math.sin(a * 3 + time * 0.4 + p * 5) * 0.018;
            const x = cx + Math.cos(a) * r * wob;
            const y = cy + Math.sin(a) * r * 0.78 * wob;
            if (a === Math.PI) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = i % 6 === 2
            ? `rgba(227,167,47,${0.5 - p * 0.32})`
            : `rgba(31,242,166,${0.55 - p * 0.42})`;
          ctx.lineWidth = i % 6 === 2 ? 1.2 : 1;
          ctx.stroke();
        }
        glowOrb(cx, cy - h * 0.10, 70, "rgba(31,242,166,1)", 0.55 * easeIntro);
      } else if (kind === "orbits") {
        const cx = w * 0.5, cy = h * 0.62;
        for (let i = 0; i < 6; i++) {
          const rx = w * (0.14 + i * 0.085) * (0.6 + 0.4 * easeIntro);
          const ry = rx * 0.34;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, -0.06, 0, Math.PI * 2);
          ctx.strokeStyle = i % 2 ? `rgba(227,167,47,${0.42 - i * 0.05})` : `rgba(31,242,166,${0.5 - i * 0.06})`;
          ctx.lineWidth = 1;
          ctx.stroke();
          const a = time * (0.35 - i * 0.035) + i * 1.7;
          const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry;
          glowOrb(px, py, 16, i % 2 ? "rgba(227,167,47,1)" : "rgba(31,242,166,1)", 0.9 * easeIntro);
          ctx.fillStyle = IVORY;
          ctx.beginPath(); ctx.arc(px, py, 1.8, 0, Math.PI * 2); ctx.fill();
        }
        glowOrb(cx, cy, 64, "rgba(245,239,224,1)", 0.75 * easeIntro);
        ctx.fillStyle = "#fffdf4";
        ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
      } else if (kind === "road") {
        const vx = w * 0.5, vy = h * 0.30;
        for (let i = -7; i <= 7; i++) {
          ctx.beginPath();
          ctx.moveTo(vx + i * w * 0.015, vy);
          ctx.lineTo(vx + i * w * 0.17, h * 1.05);
          ctx.strokeStyle = i === 0 ? "rgba(227,167,47,0.55)" : `rgba(31,242,166,${0.34 - Math.abs(i) * 0.032})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        for (let i = 0; i < 9; i++) {
          const p = ((i / 9 + time * 0.05) % 1);
          const y = vy + Math.pow(p, 2.1) * h * 0.78;
          const half = w * (0.02 + Math.pow(p, 2.1) * 0.62);
          ctx.beginPath();
          ctx.moveTo(vx - half, y); ctx.lineTo(vx + half, y);
          ctx.strokeStyle = `rgba(31,242,166,${0.05 + p * 0.3})`;
          ctx.stroke();
        }
        glowOrb(vx, vy, 78 * easeIntro, "rgba(227,167,47,1)", 0.85);
        ctx.fillStyle = "#fff3d6";
        ctx.beginPath(); ctx.arc(vx, vy, 3, 0, Math.PI * 2); ctx.fill();
      } else if (kind === "rays") {
        const cx = w * 0.5, cy = h * 0.66;
        for (let i = 0; i < 44; i++) {
          const a = Math.PI + (i / 43) * Math.PI + Math.sin(time * 0.3 + i) * 0.012;
          const len = h * (0.34 + ((i * 37) % 10) / 10 * 0.3) * easeIntro;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
          ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
          ctx.strokeStyle = i % 5 === 0 ? "rgba(227,167,47,0.5)" : `rgba(31,242,166,${0.16 + (i % 4) * 0.07})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        glowOrb(cx, cy, 92, "rgba(227,167,47,1)", 0.9 * easeIntro);
        glowOrb(cx, cy, 40, "rgba(255,243,214,1)", 0.9 * easeIntro);
      } else {
        /* orb — concentric light, slow pulse */
        const cx = w * 0.5, cy = h * 0.58;
        for (let i = 0; i < 7; i++) {
          const r = (26 + i * 30 + Math.sin(time * 0.8 - i * 0.7) * 4) * (0.6 + 0.4 * easeIntro);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = i % 2 ? `rgba(227,167,47,${0.4 - i * 0.045})` : `rgba(31,242,166,${0.46 - i * 0.055})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        glowOrb(cx, cy, 84, "rgba(31,242,166,1)", 0.8 * easeIntro);
        glowOrb(cx, cy, 34, "rgba(255,243,214,1)", 0.95 * easeIntro);
      }

      /* depth dust — nearer motes bigger, brighter, faster */
      for (const d of dust) {
        if (!reduced && !still) {
          d.x += d.vx * d.z * 0.016; d.y += d.vy * d.z * 0.016;
          if (d.y < -0.02) { d.y = 1.02; d.x = rnd(); }
          if (d.x < -0.02) d.x = 1.02; if (d.x > 1.02) d.x = -0.02;
        }
        const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + d.ph));
        ctx.fillStyle = `rgba(220,255,238,${(0.10 + d.z * 0.4) * tw * easeIntro})`;
        ctx.beginPath();
        ctx.arc(d.x * w, d.y * h, d.r * d.z, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (still || reduced) {
      const paint = () => { resize(); draw(4000); };
      const id = requestAnimationFrame(paint);
      const t = setTimeout(paint, 350);
      return () => { cancelAnimationFrame(id); clearTimeout(t); ro.disconnect(); };
    }
    const start = performance.now();
    let frames = 0, slowSince = 0, degraded = false;
    /* Pause entirely when scrolled off-screen (home hero canvas kept
       redrawing under the 114-card scroll — pure waste, invisible). */
    let onScreen = true;
    const io = new IntersectionObserver(
      (entries) => { onScreen = entries[0]?.isIntersecting ?? true; },
      { rootMargin: "80px" },
    );
    io.observe(canvas);
    const loop = (now: number) => {
      if (!document.hidden && onScreen) draw(now - start);
      frames++;
      if (!degraded && now - start > 2500) {
        const fps = frames / ((now - start) / 1000);
        if (fps < 42) { if (!slowSince) slowSince = now; }
        else slowSince = 0;
        if (slowSince && now - slowSince > 1200) {
          degraded = true;
          dpr = Math.min(dpr, 1);
          canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
          document.documentElement.classList.add("perf-lite");
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [kind, seedKey, still]);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}

const FIELD_KINDS: FieldKind[] = ["waves", "rings", "orbits", "orb", "road", "rays", "storm"];

/** Generative field per word: Fatihah hand mapping; elsewhere chosen by
 *  root letters when known (same root → same field family), else word id. */
export function fieldForWord(id: string, root: string[] | null): FieldKind {
  if (FIELD_BY_WORD[id]) return FIELD_BY_WORD[id];
  const seed = root ? root.join("") : id;
  return FIELD_KINDS[hashStr(seed) % FIELD_KINDS.length];
}

/* ------------------------------------------------------------------ */
/*  Shared guided-flow pieces                                          */
/* ------------------------------------------------------------------ */

export function WordDots({ verse, active }: { verse: VerseT; active: number }) {
  if (verse.words.length > 24) {
    const pct = Math.min(100, Math.max(0, ((active + 1) / verse.words.length) * 100));
    return (
      <div className="mx-auto h-[3px] w-40 overflow-hidden rounded-full bg-ivory/12" aria-label="Word progress">
        <motion.div className="h-full bg-gradient-to-r from-neon to-gold shadow-[0_0_10px_rgba(31,242,166,0.85)]"
          initial={false} animate={{ width: `${pct}%` }} transition={spring} />
      </div>
    );
  }
  return (
    <div className="flex items-center justify-center gap-2" aria-label="Word progress">
      {verse.words.map((w, i) => (
        <motion.span
          key={w.pos}
          animate={{
            width: i === active ? 30 : 7,
            backgroundColor: i < active ? NEON : i === active ? GOLD : "rgba(245,239,224,0.16)",
            boxShadow: i <= active ? "0 0 12px rgba(31,242,166,0.85)" : "0 0 0 rgba(0,0,0,0)",
          }}
          transition={spring}
          className="h-[3px] rounded-full"
        />
      ))}
    </div>
  );
}

/** Verse strip with hairline ruler + word numbers — reel composition.
 *  Long verses scroll horizontally (RTL) and scale down; the active word
 *  is kept in view. */
export function VerseStrip({ verse, active, surah, onJump }: {
  verse: VerseT; active: number; surah: number; onJump?: (wi: number) => void;
}) {
  const long = verse.words.length > 12;
  const size = verse.words.length > 40 ? "text-[1.25rem]"
    : verse.words.length > 20 ? "text-[1.5rem]"
    : verse.words.length > 12 ? "text-[1.7rem]" : "text-[1.9rem]";
  const activeRef = useRef<HTMLButtonElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    /* scroll only the strip itself — scrollIntoView would also scroll
       the stage sideways and clip the whole scene */
    const strip = stripRef.current;
    const activeEl = activeRef.current;
    if (!strip || !activeEl || strip.scrollWidth <= strip.clientWidth) return;
    const target = activeEl.offsetLeft - (strip.clientWidth - activeEl.offsetWidth) / 2;
    strip.scrollTo({ left: target, behavior: "smooth" });
  }, [active]);
  return (
    <div dir="rtl" ref={stripRef}
      className={long
        ? "scrollbar-none flex max-w-full items-start gap-x-3 overflow-x-auto px-6 py-1 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]"
        : "flex max-w-full flex-wrap items-start justify-center gap-x-3 gap-y-1"}>
      {verse.words.map((w, i) => (
        <button
          key={w.pos}
          ref={i === active ? activeRef : undefined}
          onClick={(e) => { e.stopPropagation(); onJump?.(i); }}
          className="group flex shrink-0 cursor-pointer flex-col items-center"
          aria-label={`${w.translit} — ${w.glossEn}`}
          aria-current={i === active ? "true" : undefined}
        >
          <span
            className={`arabic px-0.5 ${size} leading-[1.55] transition-all duration-500 ${
              i === active
                ? "gold-text [filter:drop-shadow(0_0_16px_rgba(227,167,47,0.55))]"
                : i < active
                  ? "text-ivory/90 group-hover:text-gold"
                  : "text-ivory/38 group-hover:text-gold"
            }`}
          >
            {i === active ? (
              w.arabic
            ) : (
              <motion.span layoutId={`word-${surah}:${verse.n}:${w.pos}`} transition={spring}
                exit={{ opacity: 0, transition: springExit }} className="inline-block">
                {w.arabic}
              </motion.span>
            )}
          </span>
          <span className={`mt-0.5 h-px w-full transition-all duration-500 ${
            i === active ? "bg-gold shadow-[0_0_10px_rgba(227,167,47,0.9)]" : "bg-ivory/22"
          }`} />
          <span dir="ltr" className={`mt-1.5 text-[9px] tracking-[0.3em] uppercase transition-colors duration-500 ${
            i === active ? "font-bold text-gold" : "text-sage/70"
          }`}>
            {i === active ? w.translit : String(i + 1).padStart(2, "0")}
          </span>
        </button>
      ))}
    </div>
  );
}
