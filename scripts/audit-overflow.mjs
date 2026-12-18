/**
 * Dev-only audit: opens the app in headless Chrome, walks the main views and
 * reports elements whose text overflows their box ("vỡ chữ").
 * Usage: node scripts/audit-overflow.mjs [url]
 */
import { chromium } from "playwright-core";

const URL = process.argv[2] || "http://localhost:8080";
const DECOR = /weather|aurora|shooting|snow|rain|pet-aura|fx-layer/i;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
page.on("console", (m) => {
  if (m.type() === "error") console.log("CONSOLE:", m.text().slice(0, 300));
});

await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60000 });

// Boot past the Welcome screen: retry the click until the Home Hub renders
// (first load in dev can take a while to hydrate).
for (let i = 0; i < 30; i++) {
  await page.waitForTimeout(1000);
  if (
    await page
      .getByText("Vào không gian làm việc")
      .first()
      .isVisible()
      .catch(() => false)
  )
    break;
  const offline = page.getByText("Dùng thử không cần file");
  if (await offline.count())
    await offline
      .first()
      .click()
      .catch(() => {});
}
await page.waitForTimeout(1500);

const OVERFLOW_FN = `(() => {
  const bad = [];
  const seen = new Set();
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest(".sr-only")) continue;
    const cls = (el.className?.toString?.() || "");
    if (/${DECOR.source}/.test(cls)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const clipsX = cs.overflowX === "hidden" || cs.overflowX === "clip";
    const clipsY = cs.overflowY === "hidden" || cs.overflowY === "clip";
    if (clipsX && el.scrollWidth > el.clientWidth + 2) {
      const key = el.tagName + "." + cls.slice(0, 60);
      if (seen.has(key)) continue;
      seen.add(key);
      bad.push({
        kind: "x", tag: el.tagName.toLowerCase(), cls: cls.slice(0, 120),
        text: (el.textContent || "").trim().slice(0, 80),
        sw: el.scrollWidth, cw: el.clientWidth,
      });
    }
    if (clipsY && el.scrollHeight > el.clientHeight + 4 && r.height < 400) {
      const key = "v" + el.tagName + "." + cls.slice(0, 60);
      if (seen.has(key)) continue;
      seen.add(key);
      bad.push({
        kind: "y", tag: el.tagName.toLowerCase(), cls: cls.slice(0, 120),
        text: (el.textContent || "").trim().slice(0, 80),
        sh: el.scrollHeight, ch: el.clientHeight,
      });
    }
  }
  return bad.slice(0, 200);
})()`;

async function audit(label) {
  await page.waitForTimeout(1000);
  const bad = await page.evaluate(OVERFLOW_FN);
  console.log(`\n===== ${label}: ${bad.length} overflow suspects =====`);
  for (const b of bad) {
    console.log(
      `[${b.kind}] <${b.tag} class="${b.cls}"> "${b.text}" (${b.sw ?? b.sh}>${b.cw ?? b.ch})`,
    );
  }
  await page.screenshot({ path: `audit-${label.replace(/[^\w]+/g, "_")}.png` });
}

await audit("home-hub");

// Enter the workspace.
const enter = page.getByText("Vào không gian làm việc");
if (await enter.count()) {
  await enter.first().click();
  await page.waitForTimeout(1500);
}
await audit("workspace");

// Walk every sidebar tab button (they carry title=label).
const titles = await page.$$eval("button[title]", (els) => [
  ...new Set(
    els
      .filter((e) => e.offsetParent !== null)
      .map((e) => e.getAttribute("title"))
      .filter((t) => t && t !== "Về Home Hub" && t.length > 1),
  ),
]);
console.log("\nTABS:", JSON.stringify(titles));

for (const t of titles) {
  try {
    await page
      .locator(`button[title="${t.replace(/"/g, '\\"')}"]`)
      .first()
      .click({ timeout: 2000 });
    await audit(`tab-${t.slice(0, 24)}`);
  } catch (e) {
    console.log(`skip ${t}: ${e.message.slice(0, 80)}`);
  }
}

await browser.close();
console.log("\nDONE");
