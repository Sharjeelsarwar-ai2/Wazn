# Wazn — complete app (Quran Foundation proper data route)

Word-by-word Quran understanding app, Urdu first. All 114 surahs,
77,429 words: home with coverage + continue-reading, surah index with
search/filter, reader (tappable words, Urdu/English translation toggle,
per-verse audio, bookmarks), guided cinematic deconstruction for any
verse (hook → verse → word scenes → assembly → surah complete),
whole-Quran word search (Arabic / Urdu gloss / English gloss),
localStorage persistence (opened words, bookmarks, last position,
preferences), thematic NASA space backdrops, generative canvas fields,
PWA (manifest + service worker + icons), sources/credits modal.
Hash routing: `#/`, `#/surah/36`, `#/surah/36/verse/2/guided?word=1`,
`#/search?q=mercy`.

Run locally:
  npm install
  npm run dev        # or: npm run build && npm run preview
Verify:
  npm run build && npx vite preview --port 4173 &
  node scripts/verify.mjs http://localhost:4173

Data route (Quran Foundation Developer Terms compliant):
Quran data provided by Quran Foundation, fetched live through the
serverless proxy api/quran.js (OAuth2 client credentials, server env
vars only — see .env.example). No Quran Foundation dataset is bundled;
caching capped at 7 days (CDN 1 day + service worker 7-day expiry).
Only bundled data: Quranic Arabic Corpus roots (public/data/roots-*.json,
attributed in public/data/SOURCES.md) + NASA imagery
(public/assets/space/CREDITS.md).
Deploy note: must deploy from source (Vercel git import / `vercel deploy`)
so api/quran.js ships as a Function — a static dist upload has no proxy.
Set QF_CLIENT_ID / QF_CLIENT_SECRET / QF_ENV in Vercel env vars.
Local dev with proxy: `vercel dev` with .env.local (see .env.example).
