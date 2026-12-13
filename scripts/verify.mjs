// Full-app smoke test + settled screenshots (playwright-core + headless Firefox).
// Usage: node scripts/verify.mjs [baseUrl]   (default http://localhost:4173)
import { firefox } from "playwright-core";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] || "http://localhost:4173";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..");
const exe = join(homedir(), ".cache/ms-playwright/firefox-1490/firefox/firefox");

const browser = await firefox.launch({ executablePath: exe, headless: true });
let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
};
const bodyText = async (page) => (await page.locator("body").innerText()).replace(/\s+/g, " ");
const settle = async (page, ms = 900) => { await page.waitForTimeout(ms); };

async function flow(label, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  /* home: 114 surahs + coverage */
  await page.goto(`${BASE}/#/`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await settle(page, 1200);
  let t = await bodyText(page);
  const surahCards = await page.getByRole("button", { name: /^Open surah \d+,/ }).count();
  check(`${label}: home loads 114 surahs`, surahCards === 114, `${surahCards} cards`);
  check(`${label}: home hero + coverage`, t.includes("Wazn") && /words opened/i.test(t) && t.includes("77,429"));
  const coverageBefore = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("wazn:opened") || "[]").length);

  /* filter narrows the index */
  await page.getByLabel(/Search surahs or words/).fill("Ya-Sin");
  await settle(page, 500);
  const filtered = await page.getByRole("button", { name: /^Open surah \d+,/ }).count();
  check(`${label}: surah filter`, filtered >= 1 && filtered < 114, `${filtered} shown`);
  await page.getByLabel(/Search surahs or words/).fill("");
  await settle(page, 400);

  /* open surah 36 reader */
  await page.getByRole("button", { name: /^Open surah 36,/ }).click();
  await settle(page, 1600);
  t = await bodyText(page);
  check(`${label}: reader Ya-Sin`, t.includes("Ya-Sin") && t.includes("36:1") && t.includes("يس"));
  check(`${label}: reader translations`, t.includes("By the wise") || t.includes("قسم ہے قرآن"));

  /* bookmark verse 36:2, then reload -> persistence */
  await page.getByRole("button", { name: "Bookmark verse 36:2", exact: true }).click();
  await settle(page, 400);
  const pressed = await page.getByRole("button", { name: "Remove bookmark 36:2", exact: true })
    .getAttribute("aria-pressed").catch(() => null);
  check(`${label}: bookmark toggles`, pressed === "true");
  await page.reload({ waitUntil: "networkidle" });
  await settle(page, 1400);
  const stillBookmarked = await page.getByRole("button", { name: "Remove bookmark 36:2", exact: true }).count();
  check(`${label}: bookmark persists after reload`, stillBookmarked === 1);

  /* tap a word in 36:2 -> guided word scene */
  await page.getByRole("button", { name: /wal-qur/ }).first().click();
  await settle(page, 1800);
  t = await bodyText(page);
  check(`${label}: tap word -> guided`, /word 1 of 2/i.test(t) && t.includes("By the Quran"), t.slice(0, 160));
  check(`${label}: guided shows root`, /Root/.test(t));

  /* advance: word 2 -> assembly -> next verse scene */
  await page.getByRole("button", { name: /tap for the next word/ }).click();
  await settle(page, 1500);
  t = await bodyText(page);
  check(`${label}: advance to word 2`, /word 2 of 2/i.test(t) && t.includes("the Wise"));
  await page.getByRole("button", { name: /Put the verse together/ }).click();
  await settle(page, 2000);
  t = await bodyText(page);
  check(`${label}: assembly scene`, /now together/i.test(t) && t.includes("By the wise"));
  await page.keyboard.press(" ");
  await settle(page, 1500);
  t = await bodyText(page);
  check(`${label}: next verse 36:3`, t.includes("36:3") && t.includes("Tap a word"));

  /* exit to reader, coverage incremented */
  await page.getByRole("button", { name: "Reader", exact: true }).click();
  await settle(page, 1400);
  t = await bodyText(page);
  check(`${label}: exit guided -> reader`, t.includes("Ya-Sin") && /words opened/i.test(t));
  const coverageAfter = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("wazn:opened") || "[]").length);
  check(`${label}: coverage increments`, coverageAfter > coverageBefore,
    `${coverageBefore} -> ${coverageAfter} opened`);

  /* home shows bookmark + continue card */
  await page.goto(`${BASE}/#/`, { waitUntil: "networkidle" });
  await settle(page, 1200);
  t = await bodyText(page);
  check(`${label}: home bookmark + continue`, /bookmarked verses/i.test(t) && /continue reading/i.test(t));

  check(`${label}: no page errors`, errors.length === 0, errors.join("; ").slice(0, 200));
  await ctx.close();
}

async function searchFlow() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(`${BASE}/#/search?q=mercy`, { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => /matches|match in/i.test(document.body.innerText), null, { timeout: 30000 });
  let t = await bodyText(page);
  const mercyResults = await page.getByRole("button", { name: /^Open .* at \d+:\d+$/ }).count();
  check("search: 'mercy' finds words", mercyResults > 0, `${mercyResults} results`);
  check("search: mercy gloss visible", /merci/i.test(t));

  /* result jumps to reader with the word highlighted */
  await page.getByRole("button", { name: /^Open .* at \d+:\d+$/ }).first().click();
  await settle(page, 1600);
  check("search: result opens reader verse", /#\/surah\/\d+\/verse\/\d+\?word=\d+/.test(page.url()), page.url());

  await page.goto(`${BASE}/#/search?q=${encodeURIComponent("الرحمن")}`, { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => /matches|match in/i.test(document.body.innerText), null, { timeout: 30000 });
  const arResults = await page.getByRole("button", { name: /^Open .* at \d+:\d+$/ }).count();
  check("search: Arabic الرحمن finds words", arResults > 0, `${arResults} results`);

  check("search: no page errors", errors.length === 0, errors.join("; ").slice(0, 200));
  await ctx.close();
}

async function fatihahFlow() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#/surah/1/verse/1/guided`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await settle(page, 1300);
  let t = await bodyText(page);
  check("fatihah: hook scene", t.includes("Tap to begin") && t.includes("الفاتحة"));
  await page.getByText("Tap to begin").click();
  await settle(page, 1500);
  t = await bodyText(page);
  check("fatihah: verse 1:2 first (reel order)", t.includes("1:2") && t.includes("Tap a word"));
  await page.getByRole("button", { name: /rabbi/ }).first().click();
  await settle(page, 1800);
  t = await bodyText(page);
  check("fatihah: hand-authored root meaning kept",
    t.includes("جو رب ہے") && /Lord|cherish|sustain/i.test(t), t.slice(0, 200));
  await ctx.close();
}

async function longVerseFlow() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  // 2:282 — longest verse in the Quran, 128 words
  await page.goto(`${BASE}/#/surah/2/verse/282/guided?word=60`, { waitUntil: "networkidle" });
  await settle(page, 2200);
  const t = await bodyText(page);
  check("long verse 2:282 word scene", /word 60 of 128/i.test(t), t.slice(0, 140));
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("long verse: no horizontal overflow", overflow <= 1, `${overflow}px`);
  check("long verse: no page errors", errors.length === 0, errors.join("; ").slice(0, 200));
  await ctx.close();
}

async function pwaChecks() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#/`, { waitUntil: "networkidle" });
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) return null;
    const res = await fetch(link.getAttribute("href"));
    return res.ok ? res.json() : null;
  });
  check("pwa: manifest valid", !!manifest && manifest.short_name === "Wazn" && manifest.icons.length >= 2);
  const theme = await page.evaluate(() =>
    document.querySelector('meta[name="theme-color"]')?.getAttribute("content"));
  check("pwa: theme-color", theme === "#010b06", String(theme));
  const iconStatus = await page.evaluate(async () => (await fetch("/icons/icon-512.png")).status);
  check("pwa: icon 512 served", iconStatus === 200);
  const swStatus = await page.evaluate(async () => (await fetch("/sw.js")).status);
  check("pwa: service worker served", swStatus === 200);
  await ctx.close();
}

async function screenshots() {
  const shots = [
    ["screenshot-home-mobile.png", { width: 390, height: 844 }, `${BASE}/?still#/`],
    ["screenshot-reader-mobile.png", { width: 390, height: 844 }, `${BASE}/?still#/surah/36`],
    ["screenshot-word-mobile.png", { width: 390, height: 844 }, `${BASE}/?still#/surah/36/verse/2/guided?word=1`],
    ["screenshot-home-desktop.png", { width: 1280, height: 900 }, `${BASE}/?still#/`],
  ];
  for (const [name, viewport, url] of shots) {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await settle(page, 1800);
    const path = join(OUT, name);
    await page.screenshot({ path });
    console.log(`SHOT  ${path}`);
    await ctx.close();
  }
}

await flow("desktop", { width: 1280, height: 900 });
await flow("mobile", { width: 390, height: 844 });
await searchFlow();
await fatihahFlow();
await longVerseFlow();
await pwaChecks();
await screenshots();

await browser.close();
console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
