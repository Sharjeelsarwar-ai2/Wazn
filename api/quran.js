// Wazn — Quran Foundation Content API proxy (Vercel Function).
//
// Proper data route per Quran Foundation Developer Terms:
// - Credentials live ONLY in server env vars; the browser never sees them.
// - Content is fetched live from the Content API and cached ≤7 days
//   (CDN s-maxage 1 day + service-worker cache capped at 7 days client-side).
// - No build-time bundle / static redistribution of Quran Foundation content.
//
// Required env vars (set in Vercel → Project → Settings → Environment Variables):
//   QF_CLIENT_ID      Backend/server app client id (Developer Console)
//   QF_CLIENT_SECRET  one-time client secret (server only, never commit)
//   QF_ENV            "production" (default) or "prelive" (surahs 1–2 only)
//   QF_SCOPE          optional; default granular scopes below. Set "content"
//                     only if the credentials hold the legacy `content` scope.
//
// Endpoints (same JSON shapes the frontend data layer already consumes):
//   GET /api/quran?resource=index
//   GET /api/quran?resource=surah&n=36

const EN_TRANSLATION = 20; // Saheeh International
const UR_TRANSLATION = 234; // Fatah Muhammad Jalandhari
const PER_PAGE = 50;

// Per-surah word counts (factual metadata, for coverage UI; content itself
// is always fetched live). Total 77,429.
const WORD_COUNTS = [29,6116,3481,3747,2804,3050,3320,1233,2498,1833,1917,1777,853,830,655,1844,1556,1579,961,1335,1169,1274,1050,1316,893,1318,1151,1430,976,817,546,372,1287,883,775,725,860,733,1172,1219,794,860,830,346,488,643,539,560,347,373,360,312,360,342,351,379,574,472,445,348,221,175,180,241,287,249,333,300,258,217,226,285,199,255,164,243,181,173,179,133,104,80,169,107,109,61,72,92,137,82,54,71,40,27,34,72,30,94,36,40,36,28,14,33,23,17,25,10,26,19,23,15,23,20];

const env = () => (process.env.QF_ENV === "prelive" ? "prelive" : "production");
const authBase = () =>
  env() === "prelive" ? "https://prelive-oauth2.quran.foundation" : "https://oauth2.quran.foundation";
const apiBase = () =>
  (env() === "prelive" ? "https://apis-prelive.quran.foundation" : "https://apis.quran.foundation") +
  "/content/api/v4";

let tokenCache = null; // { value, expiresAt }

async function getToken() {
  const id = process.env.QF_CLIENT_ID;
  const secret = process.env.QF_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.value;
  const scope =
    process.env.QF_SCOPE ||
    "content.quran.read content.translations.read content.audio.read content.metadata.read";
  const res = await fetch(`${authBase()}/oauth2/token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"),
      "user-agent": "Wazn/1.0 (Quran Foundation Content API client)",
    },
    body: new URLSearchParams({ grant_type: "client_credentials", scope }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    // Retry once with legacy scope if granular scopes were rejected.
    if (!process.env.QF_SCOPE && scope !== "content") {
      const retry = await fetch(`${authBase()}/oauth2/token`, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"),
          "user-agent": "Wazn/1.0 (Quran Foundation Content API client)",
        },
        body: new URLSearchParams({ grant_type: "client_credentials", scope: "content" }),
      });
      if (retry.ok) {
        const data = await retry.json();
        tokenCache = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
        return tokenCache.value;
      }
      const rbody = await retry.text().catch(() => "");
      throw new Error(`token ${res.status} ${body.slice(0, 160)} | retry ${retry.status} ${rbody.slice(0, 160)}`);
    }
    throw new Error(`token ${res.status} ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  tokenCache = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return tokenCache.value;
}

async function qfGet(path) {
  const token = await getToken();
  if (!token) return null;
  const call = (t) =>
    fetch(`${apiBase()}${path}`, {
      headers: {
        "x-auth-token": t,
        "x-client-id": process.env.QF_CLIENT_ID,
        accept: "application/json",
        "user-agent": "Wazn/1.0 (Quran Foundation Content API client)",
      },
    });
  let res = await call(token);
  if (res.status === 401) {
    tokenCache = null;
    const fresh = await getToken();
    if (fresh) res = await call(fresh);
  }
  if (!res.ok) throw new Error(`QF ${res.status} ${path.split("?")[0]}`);
  return res.json();
}

const stripHtml = (s) => (s ?? "").replace(/<sup[^>]*>.*?<\/sup>/g, "").replace(/<[^>]+>/g, "").trim();

async function fetchVerses(n, language, withTranslations) {
  const verses = [];
  for (let page = 1; ; page++) {
    const qs = new URLSearchParams({
      language, words: "true", word_fields: "text_uthmani",
      per_page: String(PER_PAGE), page: String(page),
      ...(withTranslations ? { translations: `${EN_TRANSLATION},${UR_TRANSLATION}` } : {}),
    });
    const data = await qfGet(`/verses/by_chapter/${n}?${qs}`);
    if (!data) return null;
    verses.push(...data.verses);
    if (!data.pagination || page >= data.pagination.total_pages) break;
  }
  return verses;
}

async function surahPayload(n) {
  const [enVerses, urVerses] = await Promise.all([
    fetchVerses(n, "en", true),
    fetchVerses(n, "ur", false),
  ]);
  if (!enVerses || !urVerses) return null;
  const urGloss = new Map();
  for (const v of urVerses) for (const w of v.words) urGloss.set(w.id, w.translation?.text ?? "");
  return {
    n,
    verses: enVerses.map((v) => {
      const tr = Object.fromEntries((v.translations ?? []).map((t) => [t.resource_id, stripHtml(t.text)]));
      return {
        n: v.verse_number, g: v.id,
        words: v.words
          .filter((w) => w.char_type_name !== "end")
          .map((w) => [
            w.text_uthmani ?? w.text ?? "",
            w.transliteration?.text ?? "",
            w.translation?.text ?? "",
            urGloss.get(w.id) ?? "",
            w.audio_url ?? null,
          ]),
        en: tr[EN_TRANSLATION] ?? "", ur: tr[UR_TRANSLATION] ?? "",
      };
    }),
  };
}

async function indexPayload() {
  const data = await qfGet(`/chapters?language=en`);
  if (!data) return null;
  return data.chapters.map((ch) => ({
    n: ch.id, nameAr: ch.name_arabic, nameEn: ch.name_simple,
    meaning: ch.translated_name?.name ?? "",
    revelation: ch.revelation_place === "makkah" ? "Makki" : "Madani",
    ayahs: ch.verses_count, words: WORD_COUNTS[ch.id - 1] ?? 0,
  }));
}

export default async function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  const resource = url.searchParams.get("resource");
  try {
    let payload = null;
    if (resource === "index") payload = await indexPayload();
    else if (resource === "surah") {
      const n = Number(url.searchParams.get("n"));
      if (!Number.isInteger(n) || n < 1 || n > 114) {
        return res.status(400).json({ error: "bad_request", message: "n must be 1–114" });
      }
      payload = await surahPayload(n);
    } else {
      return res.status(400).json({ error: "bad_request", message: "resource=index|surah" });
    }
    if (!payload) {
      // Graceful: credentials not configured yet.
      res.setHeader("cache-control", "no-store");
      return res.status(503).json({
        error: "not_configured",
        message:
          "Quran Foundation credentials are not configured. Set QF_CLIENT_ID and QF_CLIENT_SECRET (Backend/server app from dev-console.quran.foundation) in the server environment.",
      });
    }
    // Cache ≤7 days per Developer Terms: CDN 1 day, stale-while-revalidate 1 day.
    res.setHeader("cache-control", "public, s-maxage=86400, stale-while-revalidate=86400");
    return res.status(200).json(payload);
  } catch (e) {
    res.setHeader("cache-control", "no-store");
    return res.status(502).json({ error: "upstream", message: String(e?.message ?? e) });
  }
}
