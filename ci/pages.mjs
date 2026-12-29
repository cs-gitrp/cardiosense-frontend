// The built site's pages in a real browser: axe (WCAG 2 A and AA), sideways overflow and console errors, at 390 and
// 1440 px in light and dark. Run by .github/workflows/ci.yml after the build; locally: node ci/pages.mjs <base url>.
// No API runs in CI, so a failed request to it is expected and not counted; anything else in the console is.
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const base = (process.argv[2] ?? "http://127.0.0.1:3410").replace(/\/$/, "");
const PAGES = ["/", "/learn", "/learn/afib", "/guide", "/limits", "/offline", "/evidence", "/changes", "/my-heart/experiments"];
const SIZES = [[390, 844], [1440, 900]];
const THEMES = ["light", "dark"];
const API = /127\.0\.0\.1:8000|ERR_CONNECTION_REFUSED|Failed to fetch|Failed to load resource/;

const browser = await chromium.launch();
let failed = 0;
for (const path of PAGES) for (const [w, h] of SIZES) for (const theme of THEMES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" && !API.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
  await page.goto(base + path, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(500);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const v = axe.violations.map((x) => `${x.id} x${x.nodes.length}: ${x.nodes[0]?.target}`);
  const over = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth);
  const ok = !v.length && over <= 0 && !errors.length;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${path} ${w} ${theme}${ok ? "" : " " + JSON.stringify({ v, over, errors })}`);
  await ctx.close();
}
await browser.close();
console.log(`failed ${failed}`);
process.exit(failed ? 1 : 0);
