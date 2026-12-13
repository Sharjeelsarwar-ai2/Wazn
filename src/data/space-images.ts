/**
 * Real space photography from the NASA Image Library (images.nasa.gov).
 * NASA material is generally not copyrighted in the United States unless
 * noted; NASA asks that it be acknowledged as the source and not used to
 * imply endorsement. Full credits: public/assets/space/CREDITS.md.
 *
 * Mapping is intentionally restrained and respectful: cosmic creation
 * imagery only, used as an atmospheric backdrop for reflection on the
 * verse/word — never as a depiction of the Divine or of unseen matters.
 */
import { hashStr } from "../lib";

export type SpaceImageKey =
  | "stars" | "galaxy" | "mercy" | "sunrise"
  | "earth" | "path" | "aurora" | "storm"
  | "moon" | "eclipse" | "jupiter" | "saturn" | "mars"
  | "pillars" | "cluster" | "comet" | "lightning" | "dunes";

export const SPACE_IMAGES: Record<SpaceImageKey, { src: string; title: string; credit: string; position: string }> = {
  stars: {
    src: "/assets/space/stars.jpg",
    position: "50% 62%",
    title: "Star trails glitter above Earth's atmosphere (ISS072-E-10734)",
    credit: "NASA/JSC",
  },
  galaxy: {
    src: "/assets/space/galaxy.jpg",
    position: "50% 16%",
    title: "Hubble's High-Definition Panoramic View of the Andromeda Galaxy",
    credit: "NASA/GSFC",
  },
  mercy: {
    src: "/assets/space/mercy.jpg",
    position: "50% 42%",
    title: "Webb NIRCam Image of the Cosmic Cliffs in Carina Nebula",
    credit: "NASA/STScI",
  },
  sunrise: {
    src: "/assets/space/sunrise.jpg",
    position: "50% 46%",
    title: "An orbital sunrise illuminates Earth's atmosphere (ISS071-E-439624)",
    credit: "NASA/JSC",
  },
  earth: {
    src: "/assets/space/earth.jpg",
    position: "50% 55%",
    title: "Earth Observation from the International Space Station (ISS045-E-13851)",
    credit: "NASA/JSC",
  },
  path: {
    src: "/assets/space/path.jpg",
    position: "50% 50%",
    title: "A Glimpse of the Milky Way (Spitzer)",
    credit: "NASA/JPL-Caltech/University of Wisconsin",
  },
  aurora: {
    src: "/assets/space/aurora.jpg",
    position: "50% 68%",
    title: "Aurora Borealis from the International Space Station (ISS006-E-18372)",
    credit: "NASA/JSC",
  },
  storm: {
    src: "/assets/space/storm.jpg",
    position: "50% 45%",
    title: "Where Galactic Snakes Live (Spitzer)",
    credit: "NASA/JPL-Caltech",
  },
  moon: {
    src: "/assets/space/moon.jpg",
    position: "50% 42%",
    title: "Waxing lunar crescent with earthshine above Earth's atmosphere (ISS071-E-67326)",
    credit: "NASA/JSC",
  },
  eclipse: {
    src: "/assets/space/eclipse.jpg",
    position: "50% 40%",
    title: "2017 Total Solar Eclipse, diamond-ring effect and corona",
    credit: "NASA/Carla Thomas",
  },
  jupiter: {
    src: "/assets/space/jupiter.jpg",
    position: "50% 45%",
    title: "Cassini Jupiter Portrait",
    credit: "NASA/JPL/Space Science Institute",
  },
  saturn: {
    src: "/assets/space/saturn.jpg",
    position: "50% 45%",
    title: "The Greatest Saturn Portrait (Cassini mosaic)",
    credit: "NASA/JPL/Space Science Institute",
  },
  mars: {
    src: "/assets/space/mars.jpg",
    position: "50% 55%",
    title: "Perseverance's Office on Mars, Jezero Crater panorama",
    credit: "NASA/JPL-Caltech/ASU/MSSS",
  },
  pillars: {
    src: "/assets/space/pillars.jpg",
    position: "50% 42%",
    title: "Hubble Revisits the Pillars of Creation (near-infrared)",
    credit: "NASA/GSFC",
  },
  cluster: {
    src: "/assets/space/cluster.jpg",
    position: "50% 45%",
    title: "Hubble Sees an Ancient Globular Cluster (NGC 6535)",
    credit: "NASA/GSFC",
  },
  comet: {
    src: "/assets/space/comet.jpg",
    position: "50% 40%",
    title: "Comet NEOWISE Over Washington",
    credit: "NASA/Bill Ingalls",
  },
  lightning: {
    src: "/assets/space/lightning.jpg",
    position: "50% 45%",
    title: "Gigantic Jet electrical discharge above a thunderstorm (ISS073-E-281502)",
    credit: "NASA/JSC",
  },
  dunes: {
    src: "/assets/space/dunes.jpg",
    position: "50% 55%",
    title: "Namib Desert sand dunes near the Atlantic coast (ISS073-E-511487)",
    credit: "NASA/JSC",
  },
};

/** One backdrop per Fatihah verse — praise/worlds, mercy, judgement dawn,
 *  worship on Earth, the path, favour's aurora. */
export const SPACE_BY_VERSE: Record<number, SpaceImageKey> = {
  1: "stars",
  2: "galaxy",
  3: "mercy",
  4: "sunrise",
  5: "earth",
  6: "path",
  7: "aurora",
};

/** One backdrop per Fatihah word, following the word's meaning. */
export const SPACE_BY_WORD: Record<string, SpaceImageKey> = {
  // 1:1 — In the name of Allah, the Most Gracious, the Most Merciful
  "1:1:1": "stars", "1:1:2": "galaxy", "1:1:3": "mercy", "1:1:4": "aurora",
  // 1:2 — All praise, Lord of the worlds
  "1:2:1": "galaxy", "1:2:2": "stars", "1:2:3": "galaxy", "1:2:4": "galaxy",
  // 1:3 — the Most Gracious, the Most Merciful
  "1:3:1": "mercy", "1:3:2": "aurora",
  // 1:4 — Master of the Day of Judgement
  "1:4:1": "galaxy", "1:4:2": "sunrise", "1:4:3": "sunrise",
  // 1:5 — You alone we worship, You alone we ask for help
  "1:5:1": "earth", "1:5:2": "earth", "1:5:3": "stars", "1:5:4": "earth",
  // 1:6 — Guide us along the straight path
  "1:6:1": "stars", "1:6:2": "path", "1:6:3": "path",
  // 1:7 — path of the favoured; not wrath, not astray
  "1:7:1": "path", "1:7:2": "aurora", "1:7:3": "aurora", "1:7:4": "aurora",
  "1:7:5": "storm", "1:7:6": "storm", "1:7:7": "storm", "1:7:8": "storm",
  "1:7:9": "storm",
};

/* ------------------------------------------------------- thematic mapping */
/** Surahs whose name/theme has an obvious cosmic counterpart. */
const THEME_BY_SURAH: Record<number, SpaceImageKey> = {
  54: "moon",        // Al-Qamar — the Moon
  91: "eclipse",     // Ash-Shams — the Sun
  75: "eclipse",     // Al-Qiyamah
  13: "lightning",   // Ar-Ra'd — the Thunder
  46: "dunes",       // Al-Ahqaf — the Sand Dunes
  53: "comet",       // An-Najm — the Star
  85: "pillars",     // Al-Buruj — the Constellations
  51: "cluster",     // Adh-Dhariyat — the Scattering Winds
  57: "mars",        // Al-Hadid — Iron (red earth)
  37: "saturn",      // As-Saffat
  93: "sunrise",     // Ad-Duha — the Morning Brightness
  89: "sunrise",     // Al-Fajr — the Dawn
  67: "earth",       // Al-Mulk — the Dominion over the earth
  36: "path",        // Ya-Sin
  18: "path",        // Al-Kahf — the journey
  55: "mercy",       // Ar-Rahman
  19: "mercy",       // Maryam
  56: "galaxy",      // Al-Waqi'ah
  97: "aurora",      // Al-Qadr — the Night of Decree
  77: "storm",       // Al-Mursalat
  69: "storm",       // Al-Haqqah
  86: "stars",       // At-Tariq — the Night Star
  71: "storm",       // Nuh
  99: "earth",       // Az-Zalzalah — the Earthquake
  81: "eclipse",     // At-Takwir — the sun wrapped up
  82: "galaxy",      // Al-Infitar
  84: "galaxy",      // Al-Inshiqaq
  92: "moon",        // Al-Layl — the Night
  113: "sunrise",    // Al-Falaq — the Daybreak
  114: "stars",      // An-Nas
  112: "cluster",    // Al-Ikhlas
  110: "aurora",     // An-Nasr
  108: "mercy",      // Al-Kawthar
  105: "dunes",      // Al-Fil
  106: "path",       // Quraysh — the caravan journey
  2: "earth",        // Al-Baqarah
  3: "pillars",      // Ali 'Imran
  12: "stars",       // Yusuf — the dream of stars
  17: "moon",        // Al-Isra — the night journey
  20: "lightning",   // Ta-Ha
  24: "aurora",      // An-Nur — the Light
  27: "dunes",       // An-Naml
  34: "earth",       // Saba
  35: "aurora",      // Fatir
  38: "pillars",     // Sad
  40: "galaxy",      // Ghafir
  41: "lightning",   // Fussilat
  42: "storm",       // Ash-Shura
  44: "storm",       // Ad-Dukhan — the Smoke
  50: "pillars",     // Qaf
  52: "pillars",     // At-Tur — the Mount
  58: "stars",       // Al-Mujadila
  59: "cluster",     // Al-Hashr
  62: "sunrise",     // Al-Jumu'ah
  63: "storm",       // Al-Munafiqun
  65: "moon",        // At-Talaq
  66: "moon",        // At-Tahrim
  68: "comet",       // Al-Qalam — the Pen
  70: "galaxy",      // Al-Ma'arij — the Ways of Ascent
  72: "stars",       // Al-Jinn
  73: "moon",        // Al-Muzzammil
  74: "eclipse",     // Al-Muddaththir
  76: "earth",       // Al-Insan
  78: "galaxy",      // An-Naba
  79: "comet",       // An-Nazi'at
  80: "sunrise",     // 'Abasa
  83: "cluster",     // Al-Mutaffifin
  87: "aurora",      // Al-A'la
  88: "storm",       // Al-Ghashiyah
  90: "dunes",       // Al-Balad
  94: "sunrise",     // Ash-Sharh
  95: "earth",       // At-Tin
  96: "comet",       // Al-'Alaq
  100: "dunes",      // Al-'Adiyat
  101: "storm",      // Al-Qari'ah
  102: "cluster",    // At-Takathur
  103: "sunrise",    // Al-'Asr
  104: "storm",      // Al-Humazah
  107: "mercy",      // Al-Ma'un
  109: "stars",      // Al-Kafirun
  111: "storm",      // Al-Masad
};

/** Calm default rotation for surahs without a specific theme. */
const DEFAULT_ROTATION: SpaceImageKey[] = [
  "stars", "galaxy", "path", "aurora", "cluster", "mercy", "pillars", "earth",
];

export function spaceForSurah(n: number): SpaceImageKey {
  return THEME_BY_SURAH[n] ?? DEFAULT_ROTATION[n % DEFAULT_ROTATION.length];
}

/** Verse backdrop: Fatihah keeps its hand mapping; elsewhere the surah
 *  theme, with a gentle per-verse variation every few verses. */
export function spaceForVerse(surah: number, verse: number): SpaceImageKey {
  if (surah === 1) return SPACE_BY_VERSE[verse] ?? "stars";
  const base = spaceForSurah(surah);
  const h = hashStr(`${surah}:${verse}`);
  if (h % 4 === 0) return DEFAULT_ROTATION[(h >>> 3) % DEFAULT_ROTATION.length];
  return base;
}

/** Word backdrop: Fatihah hand mapping; elsewhere mostly the verse image,
 *  with position-hash variation so long verses still breathe. */
export function spaceForWord(surah: number, verse: number, pos: number): SpaceImageKey {
  const id = `${surah}:${verse}:${pos}`;
  if (surah === 1 && SPACE_BY_WORD[id]) return SPACE_BY_WORD[id];
  const h = hashStr(id);
  if (h % 3 === 0) {
    const pool: SpaceImageKey[] = [
      spaceForSurah(surah), "stars", "galaxy", "aurora", "cluster", "mercy", "path",
    ];
    return pool[(h >>> 4) % pool.length];
  }
  return spaceForVerse(surah, verse);
}
