import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { runIsolatedRegression } from "./content-regression.mjs";

// Serve a clean checkout of the pre-CMS landing page on a separate loopback port.
const baseline = new URL(process.env.CMS_BASELINE_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(baseline.hostname));
const sections = ["header", ".hero", "#introduction", "#services", "#work", "#capabilities",
  "#about", "#clients-trust", "#project-gallery", "#contact", "footer"];

async function restrictRequests(page, origin) {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    const dir = process.env.CMS_TEST_FONT_DIR;
    if (dir && url.origin === "https://fonts.googleapis.com") {
      return route.fulfill({ path: join(dir, "google-fonts.css"), contentType: "text/css" });
    }
    if (dir && url.origin === "https://fonts.gstatic.com") {
      return route.fulfill({ path: join(dir, basename(url.pathname)), headers: { "access-control-allow-origin": "*", "content-type": "font/woff2" } });
    }
    return route.abort();
  });
}

// Photograph only the visible viewport. Element screenshots can resize the layout
// for tall sections, which also causes the responsive carousel to reinitialize.
async function captureSection(page, box, viewport) {
  const tiles = [];
  for (let offset = 0; offset < box.height; offset += viewport.height) {
    const scroll = await page.evaluate(async y => {
      window.scrollTo(0, y);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return window.scrollY;
    }, box.y + offset);
    const height = Math.min(box.height - offset, viewport.height);
    const top = Math.min(viewport.height - height, Math.max(0, Math.round(box.y + offset - scroll)));
    const frame = await page.screenshot();
    const tile = await sharp(frame).extract({ left: box.x, top, width: box.width, height }).png().toBuffer();
    tiles.push({ input: tile, left: 0, top: offset });
  }
  return sharp({ create: { width: box.width, height: box.height, channels: 3, background: "#fff" } }).composite(tiles).png().toBuffer();
}

async function capture(browser, origin, locale, viewport) {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce", deviceScaleFactor: 1 });
  try {
    await restrictRequests(page, origin);
    const response = await page.goto(origin + "/" + locale, { waitUntil: "networkidle", timeout: 120_000 });
    assert.equal(response.status(), 200);
    await expect(page.locator(".project-gallery__arrow--next")).toBeEnabled({ timeout: 45_000 });
    await page.addStyleTag({ content: "nextjs-portal {display:none!important} * {scroll-behavior:auto!important}" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const image of document.images) image.loading = "eager";
    });
    if (process.env.CMS_TEST_FONT_DIR) {
      assert.ok(await page.evaluate(async () => (await document.fonts.load("400 16px 'DM Sans'")).length > 0));
    }
    for (const selector of sections) await page.locator(selector).first().scrollIntoViewIfNeeded();
    await page.evaluate(async () => {
      await Promise.all([...document.images].filter(image => image.getClientRects().length && image.currentSrc).map(image => image.decode()));
      window.scrollTo(0, 0);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const geometry = await page.evaluate(selectors => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      sections: selectors.map(selector => {
        const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
        return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
      }),
    }), sections);
    assert.ok(geometry.overflow <= 0, "horizontal overflow " + locale + "/" + viewport.width);
    const screenshots = [];
    for (const [index, box] of geometry.sections.entries()) {
      // The sticky navigation is compared at the top of the page. It must not
      // obscure underlying artwork at a scroll position chosen by the test.
      if (index === 1) await page.addStyleTag({ content: ".site-header {visibility:hidden!important}" });
      screenshots.push(await captureSection(page, box, viewport));
    }
    const logos = await page.locator(".logo-marquee__sequence--primary").first().locator(".clients-trust__logo-placeholder").evaluateAll(items => items.map(item => {
      const img = item.querySelector("img");
      const src = new URL(img.currentSrc || img.src);
      return { alt: img.alt, width: parseInt(item.style.width), url: src.searchParams.get("url") || src.pathname };
    }));
    return { screenshots, boxes: geometry.sections, logos };
  } finally { await page.close(); }
}

async function pixels(capture) {
  return sharp(capture).resize({ width: 320 }).removeAlpha().raw().toBuffer();
}

await runIsolatedRegression(async ({ db, origin }) => {
  const browser = await chromium.launch({ executablePath: process.env.CMS_TEST_BROWSER || undefined });
  const differences = [];
  try {
    for (const locale of ["id", "en"]) {
      for (const [width, height] of [[1440, 900], [1024, 900], [768, 1024], [390, 844]]) {
        const viewport = { width, height };
        const before = await capture(browser, baseline.origin, locale, viewport);
        if (locale === "id" && width === 1440) {
          // Match the reference artwork with approved fixtures in the disposable database.
          assert.equal(await db.client.count(), 0);
          for (const [order, logo] of before.logos.entries()) {
            const media = await db.media.create({ data: { url: logo.url, folder: "clients", mimeType: logo.url.endsWith("svg") ? "image/svg+xml" : "image/png" } });
            await db.client.create({ data: { order, name: logo.alt, alt: logo.alt, width: logo.width, mediaId: media.id, isApproved: true } });
          }
        }
        const after = await capture(browser, origin, locale, viewport);
        assert.deepEqual(after.logos, before.logos);
        const metrics = [];
        for (const [index, selector] of sections.entries()) {
          const reference = before.boxes[index], current = after.boxes[index];
          const move = Math.max(...Object.keys(reference).map(key => Math.abs(reference[key] - current[key])));
          if (move > 1) differences.push(`${locale}/${width} ${selector} geometry ${JSON.stringify(reference)} -> ${JSON.stringify(current)}`);
          const [a, b] = await Promise.all([pixels(before.screenshots[index]), pixels(after.screenshots[index])]);
          if (a.length !== b.length) continue;
          let changed = 0;
          for (let offset = 0; offset < a.length; offset += 3) {
            if ([0, 1, 2].some(channel => Math.abs(a[offset + channel] - b[offset + channel]) > 24)) changed++;
          }
          const percentage = 300 * changed / a.length;
          metrics.push(selector + "=" + percentage.toFixed(1) + "%");
          if (percentage > 2) {
            differences.push(`${locale}/${width} ${selector} ${percentage.toFixed(2)}% changed pixels`);
            if (process.env.CMS_VISUAL_DIFF_DIR) {
              const prefix = join(process.env.CMS_VISUAL_DIFF_DIR, `${locale}-${width}-${index}`);
              await writeFile(prefix + "-before.png", before.screenshots[index]);
              await writeFile(prefix + "-after.png", after.screenshots[index]);
            }
          }
        }
        console.log(locale + "/" + width + " " + metrics.join(" "));
      }
      const page = await browser.newPage();
      await restrictRequests(page, origin);
      await page.goto(origin + "/" + locale, { waitUntil: "networkidle", timeout: 90_000 });
      await expect(page.locator(".project-gallery__arrow--next")).toBeEnabled({ timeout: 45_000 });
      const tracks = await page.locator(".logo-marquee__track").evaluateAll(elements => elements.map(el => getComputedStyle(el).animationDuration));
      assert.deepEqual(tracks, ["35s", "43s"]);
      const button = page.locator(".services__card-trigger").first();
      await button.focus();
      await button.press("Enter");
      await expect(page.locator(".services-detail[open]")).toBeVisible({ timeout: 20_000 });
      await page.keyboard.press("Escape");
      await expect(page.locator(".services-detail[open]")).toHaveCount(0);
      const counter = page.locator(".project-gallery__counter");
      const initial = await counter.innerText();
      await page.locator(".project-gallery__arrow--next").click();
      await expect(counter).not.toHaveText(initial);
      await page.close();
      console.log("PASS " + locale + " service interaction, marquee animation and gallery controls");
    }
    assert.deepEqual(differences, [], "Landing visual differences:\n" + differences.join("\n"));
    console.log("PASS all eight landing layouts, section images and overflow");
  } finally { await browser.close(); }
});
