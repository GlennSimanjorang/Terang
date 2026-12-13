import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { chromium, expect as playwrightExpect } from "@playwright/test";
import bcrypt from "bcryptjs";
import { runIsolatedRegression } from "./content-regression.mjs";

const expect = playwrightExpect.configure({ timeout: 15_000 });

async function verifyNavigationSpacing(navigation) {
  const violations = await navigation.evaluate(nav => {
    const items = [...nav.querySelectorAll("a, p")].map(element => ({
      label: element.getAttribute("aria-label") ?? element.textContent,
      link: element.matches("a"),
      bounds: element.getBoundingClientRect(),
    }));
    return items.flatMap((item, index) => {
      const previous = items[index - 1];
      return ((item.link && item.bounds.height < 39.5) ||
        (previous && item.bounds.top < previous.bounds.bottom - .5))
        ? [item.label] : [];
    });
  });
  assert.deepEqual(violations, [], "Navigation rows and group headings must stay in flow");
}

async function verifyNavigationScroll(page, sidebar, nav) {
  const scroller = nav;
  await scroller.evaluate(el => { el.scrollTop = 0; });
  const position = await scroller.evaluate(el => ({
    viewport: innerHeight, height: el.clientHeight, content: el.scrollHeight,
    gutter: el.offsetWidth - el.clientWidth, documentTop: window.scrollY,
  }));
  assert.ok(position.content > position.height, "Fixture must produce real navigation overflow");
  const scroll = await scroller.boundingBox();
  const getTop = () => scroller.evaluate(el => el.scrollTop);
  const logo = sidebar.locator(".cms-rail-brand");
  const footer = nav.locator(".cms-nav-bottom");
  const website = footer.locator('a[target="_blank"]');
  const logoBox = await logo.boundingBox();
  const footerBox = await footer.boundingBox();
  const scrollEnd = () => scroller.evaluate(el => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Navigation scroll did not settle")), 3000);
    el.addEventListener("scrollend", () => { clearTimeout(timeout); resolve(); }, { once: true });
  }));

  await page.mouse.move(scroll.x + 28, scroll.y + 70);
  await Promise.all([scrollEnd(), page.mouse.wheel(0, 260)]);
  await expect.poll(getTop).toBeGreaterThan(0);
  assert.ok((await footer.boundingBox()).y < footerBox.y, "Footer follows the original navigation scroll flow");
  await scroller.evaluate(el => { el.scrollTop = 0; });
  await scroller.locator("a").first().focus();
  await Promise.all([scrollEnd(), page.keyboard.press("PageDown")]);
  await expect.poll(getTop).toBeGreaterThan(0);
  if (position.gutter > 0) {
    await scroller.evaluate(el => { el.scrollTop = 0; });
    const x = scroll.x + scroll.width - position.gutter / 2;
    const start = scroll.y + 10;
    await page.mouse.move(x, start);
    await page.mouse.down();
    await page.mouse.move(x, start + Math.min(90, scroll.height - 20), { steps: 8 });
    await page.mouse.up();
    await expect.poll(getTop).toBeGreaterThan(0);
  }
  assert.equal(await page.evaluate(() => window.scrollY), position.documentTop);
  assert.equal((await logo.boundingBox()).y, logoBox.y);
  await verifyNavigationSpacing(nav);
  await scroller.evaluate(el => { el.scrollTop = 0; });
  const links = await scroller.locator("a").all();
  await links[0].focus();
  for (const [index, link] of links.entries()) {
    if (index > 0) await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport();
  }
  await expect(website).toBeInViewport();
}

async function verifyShell(page, origin, restorationOnly = false) {
  const sidebar = page.locator(".cms-sidebar");
  const nav = sidebar.getByRole("navigation", { name: "Main navigation" });
  const scroller = nav;
  const topbar = page.locator(".cms-topbar");
  const language = topbar.getByRole("group", { name: "Interface language" });
  const profile = topbar.getByRole("button", { name: /^Account menu/ });
  const folder = process.env.CMS_SHELL_SCREENSHOTS;
  if (folder) await mkdir(folder, { recursive: true });
  await expect(nav.locator('[href="/cms/testimonials"]')).toHaveCount(0);
  const capture = async name => {
    if (folder) await page.screenshot({
      path: join(folder, name + ".png"), animations: "disabled", style: "nextjs-portal{display:none!important}",
    });
  };
  const viewports = restorationOnly ? [[1366, 768], [1280, 720], [390, 844]]
    : [[1920, 1080], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [768, 1024], [430, 932], [390, 844], [360, 640]];
  for (const [width, height] of viewports) {
    const compact = width < 768 || (width <= 1100 && height >= width);
    await page.setViewportSize({ width, height });
    await expect.poll(() => topbar.evaluate(element => element.getBoundingClientRect().height)).toBe(64);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await expect(language.getByRole("button", { name: "EN" })).toHaveAttribute("aria-pressed", "true");
    await profile.click();
    const account = topbar.getByRole("link", { name: "My Account", exact: true });
    await expect(profile).toHaveAttribute("aria-expanded", "true");
    await expect(account).toBeVisible();
    const compactIdentity = topbar.locator(".cms-compact-account-identity");
    if (compact) {
      await expect(compactIdentity).toBeVisible();
      await expect(compactIdentity).toContainText("Administrator");
      await expect(profile.locator(".cms-account-identity")).toBeHidden();
    } else await expect(compactIdentity).toBeHidden();
    assert.ok(await account.evaluate(element => element.getBoundingClientRect().right <= innerWidth));
    await profile.press("Tab");
    await expect(account).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(profile).toBeFocused();
    await profile.click();
    if (compact) await page.mouse.click(12, 100);
    else await topbar.locator(".cms-breadcrumb").click();
    await expect(profile).toHaveAttribute("aria-expanded", "false");
    if (!compact) {
      if (width === 1024) {
        await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(72);
        await capture("tablet-landscape");
        await topbar.getByRole("button", { name: "Expand sidebar" }).click();
      }
      await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(232);
      await expect(sidebar.locator("img.cms-brand-wordmark")).toBeVisible();
      await expect(sidebar.locator("img.cms-brand-wordmark")).toHaveAttribute("src", /logo-wordmark/);
      await expect(nav.getByRole("link", { name: "View website" })).toBeInViewport();
      const rail = await sidebar.boundingBox();
      assert.ok(Math.abs(rail.y) <= 1 && Math.abs(rail.height - height) <= 1, "Sidebar fills the viewport");
      await verifyNavigationSpacing(nav);
      if (width === 1440 || width === 1366) await capture("desktop-expanded");
      if (width === 1366 && restorationOnly) {
        await language.getByRole("button", { name: "ID" }).click();
        const localized = sidebar.getByRole("navigation", { name: "Navigasi utama" });
        await verifyNavigationSpacing(localized);
        await expect(localized.getByRole("link", { name: "Ringkasan" })).toBeVisible();
        await capture("desktop-restored-id");
        await topbar.getByRole("group", { name: "Bahasa antarmuka" }).getByRole("button", { name: "EN" }).click();
      }
      await topbar.getByRole("button", { name: "Collapse sidebar" }).click();
      await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(72);
      await expect(sidebar.locator("img.cms-brand-icon")).toBeVisible();
      await verifyNavigationSpacing(nav);
      await expect(sidebar.locator("img.cms-brand-icon")).toHaveAttribute("src", /logo-icon/);
      if (width === 1440 || width === 1366) await capture("desktop-collapsed");
      const overview = sidebar.getByRole("link", { name: "Overview" });
      await overview.focus();
      await expect(page.locator(".cms-sidebar-tip")).toHaveText("Overview");
      await page.keyboard.press("Escape");
      await expect(page.locator(".cms-sidebar-tip")).toHaveCount(0);
      if (width === 1440) {
        await page.reload();
        await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(72);
      }
      await topbar.getByRole("button", { name: "Expand sidebar" }).click();
      await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(232);
      if (width === 1280) {
        assert.ok(await scroller.evaluate(el => el.scrollHeight <= el.clientHeight + 1), "Normal text fits at 1280×720");
        const largerText = await page.addStyleTag({ content: ".cms-sidebar .cms-navigation a{font-size:18px;line-height:2.2}" });
        try {
          await verifyNavigationScroll(page, sidebar, nav);
          await topbar.getByRole("button", { name: "Collapse sidebar" }).click();
          await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(72);
          await verifyNavigationScroll(page, sidebar, nav);
          await topbar.getByRole("button", { name: "Expand sidebar" }).click();
          await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(232);
        } finally { await largerText.evaluate(el => el.remove()); }
      }
      if (width === 1366) {
        assert.ok(await scroller.evaluate(el => el.scrollHeight <= el.clientHeight + 1), "Normal text fits at 1366×768");
        const largerText = await page.addStyleTag({ content: ".cms-sidebar .cms-navigation a{font-size:18px;line-height:2.2}" });
        try {
          assert.ok(await scroller.evaluate(el => el.scrollHeight > el.clientHeight), "1366×768 must scroll when navigation text needs more room");
          await verifyNavigationScroll(page, sidebar, nav);
          await capture("1366-sidebar-scroll-large-text");
        } finally {
          await largerText.evaluate(el => el.remove());
        }
        await page.setViewportSize({ width, height: 720 });
        assert.ok(await scroller.evaluate(el => el.scrollHeight <= el.clientHeight + 1), "Original 1366×720 fixture fits");
        await page.setViewportSize({ width, height: 500 });
        assert.ok(await scroller.evaluate(el => el.scrollHeight > el.clientHeight), "Short-height navigation scrolls at 1366px");
        await verifyNavigationScroll(page, sidebar, nav);
        await capture("desktop-short-height");
        await topbar.getByRole("button", { name: "Collapse sidebar" }).click();
        await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(72);
        await verifyNavigationScroll(page, sidebar, nav);
        await topbar.getByRole("button", { name: "Expand sidebar" }).click();
        await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(232);
        await page.setViewportSize({ width, height: 220 });
        assert.ok(await nav.evaluate(el => el.scrollHeight > el.clientHeight), "Very short viewports must scroll all links");
        await nav.getByRole("link", { name: "View website" }).focus();
        await expect(nav.getByRole("link", { name: "View website" })).toBeInViewport();
        await expect(sidebar.locator("img.cms-brand-wordmark")).toBeInViewport();
        await verifyNavigationSpacing(nav);
      }
    } else {
      await expect(sidebar).toBeHidden();
      await expect(topbar.locator(".cms-breadcrumb")).toBeHidden();
      await expect(topbar.getByRole("link", { name: "TERANG" })).toBeVisible();
      const launcher = topbar.getByRole("button", { name: "Open navigation" });
      if (width === 390) await capture("mobile-navigation-closed");
      await launcher.click();
      const dialog = page.getByRole("dialog", { name: "Navigation" });
      await expect(dialog.getByRole("link", { name: "Media Library" })).toBeVisible();
      await expect(dialog.getByRole("heading")).toHaveCount(0);
      await expect(dialog.locator(".cms-dialog-head").getByRole("link", { name: "TERANG" })).toBeVisible();
      await expect(dialog).toHaveCSS("width", "288px");
      await verifyNavigationSpacing(dialog.locator("nav"));
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
      if (width === 390) await capture("mobile-navigation-open");
      if (width === 768) await capture("tablet-portrait");
      await expect(dialog.getByRole("button", { name: "Close" })).toBeInViewport();
      await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
      if (width === 360) {
        const navigation = dialog.getByRole("navigation");
        await expect.poll(async () => Math.abs((await dialog.boundingBox()).x)).toBeLessThan(1);
        const bounds = await navigation.boundingBox();
        const pageTop = await page.evaluate(() => window.scrollY);
        await page.mouse.move(bounds.x + 24, bounds.y + 40);
        await page.mouse.wheel(0, 240);
        await expect.poll(() => navigation.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        assert.equal(await page.evaluate(() => window.scrollY), pageTop);
        await expect(dialog.getByRole("button", { name: "Close" })).toBeInViewport();
      }
      await dialog.getByRole("link", { name: "View website" }).focus();
      await expect(dialog.getByRole("link", { name: "View website" })).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(launcher).toBeFocused();
      assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
    }
  }
  if (restorationOnly) {
    console.log("PASS restored sidebar: specified viewports, natural and enlarged-text scrolling, footer reachability, both modes and locales");
    return;
  }
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto(origin + "/cms/content?section=hero");
  const content = page.getByRole("group", { name: "Content language" });
  await content.getByRole("button", { name: "EN" }).click();
  const location = page.url();
  await language.getByRole("button", { name: "ID" }).click();
  await expect(page.getByRole("group", { name: "Bahasa konten" }).getByRole("button", { name: "EN" })).toHaveAttribute("aria-pressed", "true");
  assert.equal(page.url(), location);
  await topbar.getByRole("group", { name: "Bahasa antarmuka" }).getByRole("button", { name: "EN" }).click();
  console.log("PASS shell at nine sizes, text and short-height scrolling, fixed logo and reachable footer, brand switch, profile and mobile focus, and independent languages");
}

async function verifyResponsiveNavigation({ page, origin, api }) {
  const sidebar = page.locator(".cms-sidebar");
  const topbar = page.locator(".cms-topbar");
  const railToggle = topbar.locator(".cms-sidebar-toggle");
  const launcher = topbar.getByRole("button", { name: "Open navigation" });
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  const close = drawer.getByRole("button", { name: "Close" });
  const railWidth = () => sidebar.evaluate(el => el.getBoundingClientRect().width);
  const desktopPreference = () => page.evaluate(() => localStorage.getItem("terang-sidebar"));

  await page.goto(origin + "/cms");
  await expect(railToggle).toHaveAccessibleName("Collapse sidebar");
  await railToggle.click();
  await expect.poll(railWidth).toBe(72);
  assert.equal(await desktopPreference(), "collapsed");

  await page.setViewportSize({ width: 768, height: 1024 });
  await launcher.focus();
  await launcher.press("Enter");
  await expect(close).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(drawer.getByRole("link", { name: "Overview" })).toBeFocused();
  await expect(drawer.locator('a[href="/cms/users"],a[href="/cms/settings"]')).toHaveCount(2);
  await page.mouse.click(748, 140);
  await expect(drawer).toHaveCount(0);
  await expect(launcher).toBeFocused();

  await launcher.click();
  await page.setViewportSize({ width: 1024, height: 500 });
  await expect(drawer).toHaveCount(0);
  await expect(railToggle).toBeFocused();
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
  await expect(railToggle).toHaveAccessibleName("Expand sidebar");
  const railNavigation = sidebar.getByRole("navigation", { name: "Main navigation" });
  await verifyNavigationScroll(page, sidebar, railNavigation);
  await railToggle.click();
  await expect.poll(railWidth).toBe(232);
  await verifyNavigationScroll(page, sidebar, railNavigation);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await desktopPreference(), "collapsed");
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect.poll(railWidth).toBe(72);
  await railToggle.click();
  await expect.poll(railWidth).toBe(232);
  assert.equal(await desktopPreference(), "expanded");
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(railToggle).toHaveAccessibleName("Collapse sidebar");
  await railToggle.click();
  await expect.poll(railWidth).toBe(72);
  assert.equal(await desktopPreference(), "expanded");

  await page.setViewportSize({ width: 390, height: 844 });
  await launcher.click();
  await drawer.getByRole("link", { name: "My Account" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(origin + "/cms/account");
  await launcher.click();
  await page.goBack();
  await expect(page).toHaveURL(origin + "/cms");
  await expect(drawer).toHaveCount(0);
  await page.goForward();
  await expect(drawer).toHaveCount(0);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect.poll(railWidth).toBe(232);
  await expect(topbar.locator(".cms-breadcrumb")).toBeVisible();
  await expect(topbar.locator(".cms-account-identity")).toBeVisible();

  const email = "navigation-editor@example.invalid";
  const password = "isolated responsive navigation fixture";
  const name = "Nama editor TERANG dengan teks panjang untuk navigasi";
  assert.equal((await api("admin/users", "POST", { name, email, role: "editor", password })).status(), 201);
  const editor = await page.context().browser().newContext({ viewport: { width: 360, height: 640 } });
  try {
    const login = await editor.request.post(origin + "/api/cms/auth/login", { headers: { Origin: origin }, data: { email, password } });
    assert.equal(login.status(), 200);
    await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const editorPage = await editor.newPage();
    await editorPage.goto(origin + "/cms/account");
    const editorTopbar = editorPage.locator(".cms-topbar");
    const editorProfile = editorTopbar.getByRole("button", { name: /^Menu akun/ });
    await editorProfile.click();
    const dropdown = editorTopbar.locator(".cms-account-actions");
    await expect(dropdown).toContainText(name);
    await expect(dropdown).toContainText("Editor");
    await expect(dropdown.getByRole("button", { name: "Keluar" })).toBeVisible();
    await editorProfile.press("Tab");
    await expect(dropdown.getByRole("link", { name: "Akun saya" })).toBeFocused();
    await editorPage.keyboard.press("Escape");
    await expect(editorProfile).toBeFocused();
    await expect(dropdown).toBeHidden();
    await editorTopbar.getByRole("button", { name: "Buka navigasi" }).click();
    const editorDrawer = editorPage.getByRole("dialog", { name: "Navigasi" });
    await expect(editorDrawer.getByRole("link", { name: "Akun saya" })).toHaveAttribute("aria-current", "page");
    await expect(editorDrawer.locator('a[href="/cms/users"],a[href="/cms/settings"],a[href="/cms/testimonials"]')).toHaveCount(0);
    await editorPage.keyboard.press("Escape");
    await expect(editorDrawer).toHaveCount(0);
    await editorTopbar.getByRole("button", { name: "EN", exact: true }).click();
    await expect(editorTopbar.getByRole("button", { name: /^Account menu/ })).toBeVisible();
    assert.ok(await editorPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await editorTopbar.getByRole("button", { name: "Open navigation" }).click();
    const translatedDrawer = editorPage.getByRole("dialog", { name: "Navigation" });
    await expect(translatedDrawer.getByRole("link", { name: "My Account" })).toHaveAttribute("aria-current", "page");
    await translatedDrawer.getByRole("button", { name: "Close" }).click();
    await expect(translatedDrawer).toHaveCount(0);
    await expect(editorTopbar.getByRole("button", { name: "Open navigation" })).toBeFocused();
  } finally { await editor.close(); }
  console.log("PASS responsive navigation resizing, independent sidebar preferences, drawer keyboard and backdrop dismissal, route changes, and localized role-based controls");
}

async function verifyNavigationDrawerMotion(page, origin) {
  const drawer = page.locator("dialog.cms-mobile-drawer");
  const launcher = page.getByRole("button", { name: "Open navigation" });
  const inspect = (opening, followLink = false) => page.evaluate(async ({ opening, followLink }) => {
    const topbar = document.querySelector(".cms-topbar");
    const initialWidth = topbar.getBoundingClientRect().width;
    const action = opening ? ".cms-mobile-toggle" : followLink
      ? '.cms-mobile-drawer a[href="/cms/account"]' : ".cms-mobile-drawer .cms-dialog-head button";
    document.querySelector(action).click();
    for (let frame = 0; frame < 12; frame++) {
      await new Promise(requestAnimationFrame);
      const dialog = document.querySelector("dialog.cms-mobile-drawer");
      const animations = dialog?.getAnimations({ subtree: true }) ?? [];
      const slide = animations.find(animation => animation.transitionProperty === "transform");
      const backdrop = animations.find(animation => animation.transitionProperty === "background-color"
        && animation.effect.pseudoElement === "::backdrop");
      if (!slide || !backdrop) continue;
      slide.pause();
      backdrop.pause();
      const xOffset = () => new DOMMatrixReadOnly(getComputedStyle(dialog).transform).m41;
      slide.currentTime = 0;
      const from = xOffset();
      slide.currentTime = 249.9;
      const to = xOffset();
      slide.currentTime = backdrop.currentTime = 125;
      const { x, width } = dialog.getBoundingClientRect();
      const backdropColors = backdrop.effect.getKeyframes().map(keyframe => keyframe.backgroundColor);
      const hidden = dialog.open && getComputedStyle(document.documentElement).overflowY === "hidden";
      const overflow = document.documentElement.scrollWidth > innerWidth;
      const layoutShift = topbar.getBoundingClientRect().width - initialWidth;
      const timing = getComputedStyle(dialog).transitionTimingFunction;
      const duration = slide.effect.getTiming().duration;
      slide.finish();
      await new Promise(requestAnimationFrame);
      const retained = dialog.isConnected && dialog.open;
      const path = location.pathname;
      backdrop.finish();
      return { x, width, timing, duration, hidden, overflow, layoutShift, retained, path, backdropColors, from, to };
    }
    throw new Error("Navigation drawer transitions were not running");
  }, { opening, followLink });

  for (const [width, height] of [[390, 844], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + "/cms");
    await expect(launcher).toBeVisible();
    if (width === 768) await page.addStyleTag({ content: "#cms-main>*{display:none}" });
    const opening = await inspect(true);
    await expect(drawer).toBeVisible();
    assert.ok(Math.abs((await drawer.boundingBox()).x) < 1);
    const closing = await inspect(false, width === 390);
    for (const transition of [opening, closing]) {
      assert.equal(transition.duration, 250);
      assert.ok(transition.x > -transition.width && transition.x < 0);
      assert.ok(transition.hidden && transition.retained && !transition.overflow);
      assert.equal(transition.layoutShift, 0);
      assert.equal(transition.path, "/cms");
    }
    assert.equal(opening.timing, "ease-out");
    assert.equal(closing.timing, "ease-in");
    assert.ok(Math.abs(opening.from + opening.width) < 1);
    assert.ok(Math.abs(opening.to) < 1);
    assert.ok(Math.abs(closing.from) < 1);
    assert.ok(Math.abs(closing.to + closing.width) < 1);
    assert.notEqual(opening.backdropColors[0], opening.backdropColors[1]);
    assert.deepEqual(closing.backdropColors, opening.backdropColors.toReversed());
    await expect(drawer).toHaveCount(0);
    await expect(page).toHaveURL(origin + (width === 390 ? "/cms/account" : "/cms"));
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await launcher.click();
  await expect(drawer).toHaveCSS("transition-duration", "0s");
  assert.equal(await drawer.evaluate(el => getComputedStyle(el, "::backdrop").transitionDuration), "0s");
  assert.ok(Math.abs((await drawer.boundingBox()).x) < 1);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(launcher).toBeFocused();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  console.log("PASS left-edge drawer motion, backdrop fading, mount through exit, deferred navigation, and reduced motion");
}

async function seedResponsiveClientLogos(db) {
  const clientNames = ["ResponsiveLayoutFixtureWithAnUnbrokenClientNameForNarrowCards", "Apple", "Coldplay", "Sony"];
  for (const [order, file] of ["nike.svg", "apple.svg", "coldplay.png", "sony.svg"].entries()) {
    const media = await db.media.create({ data: { url: "/assets/demo-logos/" + file, folder: "clients",
      mimeType: file.endsWith(".svg") ? "image/svg+xml" : "image/png" } });
    await db.client.create({ data: { order, name: clientNames[order], alt: clientNames[order], mediaId: media.id,
      isApproved: order > 0, isPublished: order > 0 } });
  }
}

async function verifyTargetedVisualFixes({ page, origin, db }) {
  const baseline = process.env.CMS_VISUAL_BASELINE === "1";
  const folder = process.env.CMS_VISUAL_SCREENSHOTS;
  const capture = async name => {
    if (!folder) return;
    await mkdir(folder, { recursive: true });
    await page.screenshot({ path: join(folder, (baseline ? "before-" : "after-") + name + ".png"),
      style: "nextjs-portal{display:none!important}" });
  };
  const responseError = (status, details) => ({
    status, json: { success: false, error: { code: status === 422 ? "VALIDATION_ERROR" : "INTERNAL_ERROR", details } },
  });
  const visit = path => page.goto(origin + "/cms/" + path, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await seedResponsiveClientLogos(db);
  const squarePath = "/assets/demo-logos/phase32-square.svg";
  const square = await db.media.create({ data: { url: squarePath, folder: "clients", mimeType: "image/svg+xml" } });
  await db.client.create({ data: { order: 4, name: "Square fixture", alt: "Square fixture", mediaId: square.id } });
  await page.route(url => url.pathname === squarePath, route => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="46" fill="white"/></svg>',
  }));
  await visit("clients");
  const logos = page.locator(".cms-client-card-image img.cms-client-logo");
  await expect(logos).toHaveCount(5);
  await expect.poll(() => logos.evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
  for (const [width, height] of [[390, 844], [1024, 768], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    const bounds = await logos.evaluateAll(images => images.map(image => {
      const frame = image.parentElement.getBoundingClientRect();
      const box = image.getBoundingClientRect();
      const css = getComputedStyle(image);
      return { name: image.alt, frame: [frame.width, frame.height], image: [box.width, box.height],
        inside: box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1
          && box.left >= frame.left - 1 && box.right <= frame.right + 1,
        fit: css.objectFit, padding: css.padding, intrinsic: [image.naturalWidth, image.naturalHeight] };
    }));
    console.log(width, JSON.stringify(bounds));
    assert.ok(bounds.every(item => item.fit === "contain" && item.padding === (width === 390 ? "12px" : "24px")));
    if (!baseline) assert.ok(bounds.every(item => item.inside && Math.abs(item.frame[0] / item.frame[1] - 16 / 9) < .02));
    await capture("clients-" + width);
  }

  await page.getByRole("button", { name: "Edit client Apple", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Edit client", exact: true });
  const name = drawer.getByRole("textbox", { name: "Name", exact: true });
  const border = () => name.evaluate(field => getComputedStyle(field).borderTopColor);
  const normal = await border();
  await name.focus();
  await expect(name).toHaveCSS("outline-color", "rgb(230, 240, 0)");
  assert.equal(await border(), normal);
  const client = url => url.pathname.startsWith("/api/cms/admin/clients/");
  const invalid = route => route.request().method() === "PUT"
    ? route.fulfill(responseError(422, [{ path: "name", message: "Fixture validation" }])) : route.fallback();
  await page.route(client, invalid);
  await drawer.getByRole("button", { name: "Save changes" }).click();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await name.blur();
  const invalidBorder = await border();
  await name.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(name).toBeFocused();
  await expect(name).toHaveCSS("outline-width", "2px");
  await expect(name).toHaveCSS("outline-color", "rgb(230, 240, 0)");
  const invalidFocused = await border();
  console.log({ normal, invalidBorder, invalidFocused });
  assert.equal(normal, "rgb(48, 48, 48)");
  if (!baseline) assert.equal(invalidBorder, "rgb(255, 163, 163)");
  assert.equal(invalidFocused, invalidBorder);
  await drawer.evaluate(element => { element.scrollLeft = 0; });
  await capture("drawer-invalid-focus");
  await page.unroute(client, invalid);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await page.goto(origin + "/cms", { waitUntil: "domcontentloaded" });

  const file = { name: "compact-retry.webp", mimeType: "image/webp",
    buffer: await readFile(new URL("../public/assets/hero/terang-hero-placeholder-desktop.webp", import.meta.url)) };
  const media = url => url.pathname === "/api/cms/admin/media";
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [language, title, retryLabel, discardLabel] of [
    ["EN", "Upload images", "Retry", "Discard queue"],
    ["ID", "Unggah gambar", "Ulangi", "Buang antrean"],
  ]) {
    await page.locator(".cms-topbar").getByRole("button", { name: language, exact: true }).click();
    await visit("media?upload=1");
    const upload = page.getByRole("dialog", { name: title, exact: true });
    let request = 0;
    let releaseInitial;
    let releaseRetry;
    const initial = new Promise(resolve => { releaseInitial = resolve; });
    const retrying = new Promise(resolve => { releaseRetry = resolve; });
    const handler = async route => {
      if (route.request().method() !== "POST") return route.fallback();
      await (++request === 1 ? initial : retrying);
      await route.fulfill(responseError(503));
    };
    await page.route(media, handler);
    try {
      await upload.locator('input[type="file"]').setInputFiles(file);
      await upload.getByRole("button", { name: title, exact: true }).click();
      const initialLabel = upload.locator(".cms-asset-drawer-foot button[data-pending=true] .cms-pending-content>span:last-child");
      await expect(initialLabel).toBeVisible();
      assert.ok(await initialLabel.evaluate(text => text.scrollWidth <= text.clientWidth));
      releaseInitial();
      const retry = upload.getByRole("button", { name: retryLabel, exact: true });
      await expect(retry).toBeVisible();
      const width = (await retry.boundingBox()).width;
      await retry.click();
      const pending = upload.locator(".cms-asset-queue-actions button[data-pending=true]");
      await expect(pending).toBeDisabled();
      const fit = await pending.evaluate(button => {
        const text = button.querySelector(".cms-pending-content>span:not(.cms-spinner)");
        const spinner = button.querySelector(".cms-spinner");
        return { text: text?.textContent, available: text?.clientWidth, required: text?.scrollWidth,
          spinner: spinner.getBoundingClientRect().width, width: button.getBoundingClientRect().width };
      });
      console.log(language, JSON.stringify(fit));
      assert.ok(Math.abs(width - fit.width) <= 1 && fit.spinner > 0);
      if (!baseline) {
        assert.equal(fit.text, undefined, "Upload retry should show only the spinner");
        await expect(pending).toHaveAccessibleName(language === "EN" ? "Retrying upload…" : "Mengulang unggahan…");
      }
      await capture("upload-retry-" + language.toLowerCase());
      releaseRetry();
      await expect(retry).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: discardLabel, exact: true }).click();
      await expect(upload).toHaveCount(0);
    } finally {
      releaseInitial();
      releaseRetry();
      await page.unroute(media, handler);
    }
    await page.goto(origin + "/cms", { waitUntil: "domcontentloaded" });
  }
}

async function verifyStandardConfirmationScroll({ page, origin }) {
  const baseline = process.env.CMS_SCROLL_BASELINE === "1";
  for (const [width, height, module] of [[1366, 768, "settings"], [390, 844, "seo"]]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + "/cms/" + module, { waitUntil: "domcontentloaded", timeout: 120_000 });
    const main = page.locator("#cms-main");
    if (module === "settings") {
      const phone = main.getByLabel("Phone number", { exact: true });
      await phone.fill((await phone.inputValue()) + "7");
    } else {
      await main.locator('[name="seo.title"]').fill("Phase 3.3 scroll fixture");
      await main.getByRole("button", { name: "Save draft", exact: true }).click();
    }
    const trigger = main.getByRole("button", { name: module === "settings" ? "Save settings" : "Publish", exact: true });
    await expect(trigger).toBeEnabled();
    const maxScroll = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    assert.ok(await maxScroll() > 30, module + " must be scrollable");
    await page.evaluate(() => window.scrollTo({ top: 70, behavior: "instant" }));
    await trigger.scrollIntoViewIfNeeded();
    const readY = () => page.evaluate(() => scrollY);
    const readMainWidth = () => main.evaluate(element => element.getBoundingClientRect().width);
    const before = await readY();
    const beforeWidth = await readMainWidth();
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: module === "settings" ? "Apply these settings to the website now?" : /^Publish all/ });
    await expect(dialog).toBeVisible();
    const atOpen = await readY();
    const overflow = await page.evaluate(() => getComputedStyle(document.documentElement).overflowY);
    const direction = atOpen > 0 ? -1 : 1;
    await page.mouse.move(width / 2, height - 8);
    await page.mouse.wheel(0, direction * 400);
    if (baseline) {
      await expect.poll(readY).not.toBe(atOpen);
    } else {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await readY(), atOpen);
      assert.equal(overflow, "hidden");
      assert.equal(await readMainWidth(), beforeWidth);
      await page.mouse.click(width / 2, height - 8);
      await expect(dialog).toBeVisible();
    }
    console.log(module, width, { before, atOpen, afterWheel: await readY(), overflow });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    if (!baseline) assert.equal(await readY(), before);
    if (module === "settings") {
      const phone = main.getByLabel("Phone number", { exact: true });
      await phone.fill((await phone.inputValue()).slice(0, -1));
    }
  }
}

async function verifyNestedConfirmationScroll({ page, origin }) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/cms/seo", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.getByRole("button", { name: "Version history", exact: true }).click();
  const history = page.getByRole("dialog", { name: "Version history", exact: true });
  const restore = history.getByRole("button", { name: "Restore", exact: true }).first();
  await expect(restore).toBeEnabled();
  await history.evaluate(el => { el.style.maxHeight = "100px"; });
  assert.ok(await history.evaluate(el => el.scrollHeight > el.clientHeight));
  const box = await history.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => history.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await restore.click();
  const inner = page.getByRole("dialog", { name: /^Restore version / });
  await expect(inner).toBeVisible();
  assert.equal(await page.locator(".cms dialog:modal").count(), 2);
  await page.keyboard.press("Escape");
  await expect(inner).toHaveCount(0);
  await expect(restore).toBeFocused();
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
  await page.keyboard.press("Escape");
  await expect(history).toHaveCount(0);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
  console.log("PASS internal modal scroll, nested lock lifetime and focus return to Restore");
}

async function verifyInteractionFocus({ page, origin, db }) {
  const visit = workspace => page.goto(origin + "/cms/" + workspace, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await seedResponsiveClientLogos(db);
  const initialFocus = [];
  for (const workspace of ["gallery", "clients"]) {
    await visit(workspace);
    const card = page.locator(".cms-gallery-card").first();
    const trigger = card.locator(".cms-gallery-more-trigger");
    await trigger.press("Enter");
    await expect(card.getByRole("menu")).toBeVisible();
    initialFocus.push([workspace, await card.getByRole("menuitem").first().evaluate(item => item === document.activeElement)]);
  }
  assert.deepEqual(initialFocus, [["gallery", true], ["clients", true]], "Opening either menu with Enter should focus the first action");

  for (const [width, height] of [[1366, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const [workspace, noun] of [["gallery", "photo"], ["clients", "client"]]) {
      await visit(workspace);
      const card = page.locator(".cms-gallery-card").first();
      const trigger = card.locator(".cms-gallery-more-trigger");
      const menu = card.getByRole("menu");
      const first = menu.getByRole("menuitem").first();
      const last = menu.getByRole("menuitem").last();
      await trigger.press("Space");
      await expect(first).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(last).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(first).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await expect(last).toBeFocused();
      await page.keyboard.press("Home");
      await expect(first).toBeFocused();
      await page.keyboard.press("End");
      await expect(last).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.press("Enter");
      await page.keyboard.press("Tab");
      await expect(menu).toHaveCount(0);
      await expect(page.locator(".cms-gallery-card").nth(1).getByRole("button", { name: new RegExp("^Edit " + noun) })).toBeFocused();
      await trigger.press("Enter");
      await page.keyboard.press("Shift+Tab");
      const edit = card.getByRole("button", { name: new RegExp("^Edit " + noun) });
      await expect(edit).toBeFocused();
      await edit.press("Space");
      const drawer = page.getByRole("dialog", { name: "Edit " + noun, exact: true });
      await expect(drawer.locator(":focus")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(drawer).toHaveCount(0);
      await expect(edit).toBeFocused();
      for (const key of ["Enter", "Space"]) {
        await trigger.press("Enter");
        await page.keyboard.press("End");
        await page.keyboard.press(key);
        const confirmation = page.getByRole("dialog", { name: "Delete " + noun + "?", exact: true });
        await expect(confirmation.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(confirmation).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }
      await trigger.click();
      await expect(menu).toBeVisible();
      await page.locator("h1").click();
      await expect(menu).toHaveCount(0);
      if (width === 390) {
        const title = await card.getByRole("heading").innerText();
        const deletedTrigger = page.getByRole("button", { name: (noun === "photo" ? "Photo" : "Client") + " actions " + title, exact: true });
        await trigger.click();
        await last.click();
        const confirmation = page.getByRole("dialog", { name: "Delete " + noun + "?", exact: true });
        await confirmation.getByRole("button", { name: "Delete " + noun, exact: true }).click();
        await expect(confirmation).toHaveCount(0);
        await expect(deletedTrigger).toHaveCount(0);
      }
    }

    await visit("seo");
    const launcher = page.getByRole("button", { name: "Version history", exact: true });
    const history = page.getByRole("dialog", { name: "Version history", exact: true });
    const versions = url => url.pathname.endsWith("/versions");
    let release;
    const held = new Promise(resolve => { release = resolve; });
    let requests = 0;
    await page.route(versions, async route => {
      requests++;
      if (requests === 1) {
        await held;
        await route.fulfill({ status: 503, json: { success: false, error: { code: "INTERNAL_ERROR" } } });
      } else await route.continue();
    });
    try {
      await expect(launcher).toBeEnabled();
      await launcher.press("Enter");
      await expect.poll(() => requests).toBe(1);
      await expect(page.locator('button[aria-busy="true"]')).toBeDisabled();
      await expect(history).toHaveCount(0);
      release();
      await expect(page.getByText("Could not load version history", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Try again", exact: true }).press("Enter");
      const restore = history.getByRole("button", { name: "Restore", exact: true }).first();
      await restore.press("Enter");
      const nested = page.getByRole("dialog", { name: /^Restore version / });
      await expect(nested).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(nested).toHaveCount(0);
      await expect(restore).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(history).toHaveCount(0);
      await expect(launcher).toBeFocused();
      const scrollBefore = await page.evaluate(() => window.scrollY);
      await launcher.press("Space");
      await history.getByRole("button", { name: "Close", exact: true }).click();
      await expect(history).toHaveCount(0);
      await expect(launcher).toBeFocused();
      assert.equal(await page.evaluate(() => window.scrollY), scrollBefore);
    } finally {
      release();
      await page.unroute(versions);
    }
    console.log(`PASS keyboard collection menus, overlay focus, pointer dismissal and async Version History at ${width}px`);
  }
}

async function verifyPublicationTerminology({ page, origin, db }) {
  const main = page.locator("#cms-main");
  const visit = module => page.goto(origin + "/cms/" + module, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await seedResponsiveClientLogos(db);
  const gallery = await db.galleryItem.findFirstOrThrow({ orderBy: { order: "asc" } });
  for (const [language, width, projects, draft, published, publish, publishing, success] of [
    ["EN", 1366, "Selected Projects", "Draft", "Published", "Publish", "Publishing...", "Published successfully"],
    ["ID", 390, "Proyek Pilihan", "Draf", "Terbit", "Terbitkan", "Menerbitkan...", "Berhasil diterbitkan"],
  ]) {
    if (process.env.CMS_TERMINOLOGY_LANGUAGE && process.env.CMS_TERMINOLOGY_LANGUAGE !== language) continue;
    await page.setViewportSize({ width, height: 844 });
    await page.locator(".cms-topbar").getByRole("button", { name: language, exact: true }).click();
    await visit("projects");
    await expect(main.getByRole("heading", { name: projects, exact: true })).toBeVisible();
    await expect(page.locator(".cms-breadcrumb")).toContainText(projects);
    if (language === "ID") {
      await expect(main.locator(".cms-visual-collection-grid:not([data-skeleton]) article").first()).toBeVisible();
      await page.getByRole("button", { name: "Buka navigasi", exact: true }).click();
      const mobileNav = page.getByRole("dialog", { name: "Navigasi", exact: true });
      await expect(mobileNav.getByRole("link", { name: projects, exact: true })).toHaveAttribute("aria-current", "page");
      await page.keyboard.press("Escape");
      await expect(mobileNav).toHaveCount(0);
    } else {
      await expect(page.locator(".cms-sidebar").getByRole("link", { name: projects, exact: true })).toHaveAttribute("aria-current", "page");
    }

    await db.galleryItem.update({ where: { id: gallery.id }, data: { isPublished: false } });
    for (const workspace of ["gallery", "clients"]) {
      if (workspace === "clients") {
        await db.client.updateMany({ where: { name: { startsWith: "ResponsiveLayoutFixture" } }, data: { isPublished: false } });
      }
      await visit(workspace);
      const filter = main.getByRole("combobox");
      await expect(filter.locator('option[value="published"]')).toHaveText(published);
      await filter.selectOption("hidden");
      const card = main.locator(".cms-collection-grid:not([data-skeleton]) .cms-gallery-card").first();
      await expect(card.locator(".cms-gallery-status")).toHaveText(language === "ID" ? "Disembunyikan" : "Hidden");
      await card.getByRole("button", { name: /^(Photo actions|Client actions|Aksi foto|Aksi klien)/ }).click();
      await card.getByRole("menuitem", { name: publish, exact: true }).click();
      await expect(page.locator(".cms-asset-toast")).toContainText(success);
      await filter.selectOption("published");
      await expect(card.locator(".cms-gallery-status")).toHaveText(published);
    }

    await visit("seo");
    await main.locator('[name="seo.title"]').fill("Phase 3.3 publication " + language);
    await main.getByRole("button", { name: language === "ID" ? "Simpan draf" : "Save draft", exact: true }).click();
    const launch = main.getByRole("button", { name: publish, exact: true });
    await expect(launch).toBeEnabled();
    await expect(main.locator(".cms-content-draft")).toHaveText(draft);
    await launch.click();
    const dialog = page.getByRole("dialog", { name: /^(Publish all|Terbitkan seluruh konten)/ });
    const confirm = dialog.getByRole("button", { name: language === "ID" ? "Konfirmasi" : "Confirm", exact: true });
    const idle = await confirm.boundingBox();
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const match = url => url.pathname === "/api/cms/admin/content/id/publish";
    let writes = 0;
    const handler = async route => {
      writes++;
      await gate;
      await route.continue();
    };
    await page.route(match, handler);
    try {
      await confirm.click();
      const pending = dialog.getByRole("button", { name: publishing, exact: true });
      await expect(pending).toBeDisabled();
      const box = await pending.boundingBox();
      assert.deepEqual([box.width, box.height], [idle.width, idle.height]);
      await expect(pending.locator(".cms-spinner")).toBeVisible();
      await expect.poll(() => writes).toBe(1);
      release();
      await expect(dialog).toHaveCount(0);
      await expect(page.locator(".cms-asset-toast")).toContainText(success);
      await expect(main.locator(".cms-content-draft")).toHaveText(published);
    } finally {
      release();
      await page.unroute(match, handler);
    }
    console.log("PASS", language, width, "project navigation and publication terminology, stable pending button");
  }
}

async function verifyCollectionInlineRefinements({ page, origin, db }) {
  const folder = process.env.CMS_INLINE_SCREENSHOTS;
  const capture = async name => {
    if (!folder) return;
    await mkdir(folder, { recursive: true });
    await page.screenshot({ path: join(folder, name + ".png"), style: "nextjs-portal{display:none!important}" });
  };
  const visit = path => page.goto(origin + "/cms/" + path, { waitUntil: "domcontentloaded", timeout: 120_000 });
  const languageButton = language => page.locator(".cms-topbar").getByRole("button", { name: language, exact: true });
  const fail = (status, code, details) => ({ status, json: { success: false, error: { code, details } } });
  await seedResponsiveClientLogos(db);
  await page.setViewportSize({ width: 1366, height: 768 });
  await visit("clients");
  await page.getByRole("button", { name: "Edit client Apple", exact: true }).click();
  let drawer = page.getByRole("dialog", { name: "Edit client", exact: true });
  let name = drawer.getByRole("textbox", { name: "Name", exact: true });
  const alt = drawer.getByRole("textbox", { name: "Alternative text", exact: true });
  const submit = drawer.getByRole("button", { name: "Save changes", exact: true });
  const clientRoute = url => url.pathname.startsWith("/api/cms/admin/clients/");
  let writes = 0;
  const clientResponse = route => {
    if (route.request().method() !== "PUT") return route.fallback();
    if (++writes === 1) return route.fulfill(fail(422, "VALIDATION_ERROR", [
      { path: "alt", message: "raw fixture detail" },
    ]));
    if (writes === 2) return route.fulfill(fail(503, "INTERNAL_ERROR"));
    return route.continue();
  };
  await page.route(clientRoute, clientResponse);
  await expect(drawer.locator("form")).toHaveAttribute("novalidate", "");
  await name.fill("   ");
  await submit.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription("Client name is required.");
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveCSS("border-top-color", "rgb(255, 163, 163)");
  await expect(name).toHaveCSS("outline-width", "2px");
  await expect(name).toHaveCSS("outline-color", "rgb(230, 240, 0)");
  assert.equal(await name.evaluate(input => getComputedStyle(input.closest("label")).outlineStyle), "none");
  assert.equal(writes, 0);
  await name.fill(" ");
  await expect(name).toHaveAccessibleDescription("Client name is required.");
  await name.fill("Apple");
  await expect(name).not.toHaveAttribute("aria-invalid");
  await submit.click();
  await expect(alt).toBeFocused();
  await expect(alt).toHaveAccessibleDescription(/Check the value for Alternative text/);
  await expect(alt).toHaveValue("Apple");
  await expect(drawer.getByRole("alert")).toHaveCount(0);
  await expect(drawer.getByText("raw fixture detail")).toHaveCount(0);
  await drawer.evaluate(element => { element.scrollLeft = 0; });
  await capture("collection-inline-validation");
  await alt.fill("Updated Apple alternative text");
  await expect(alt).not.toHaveAttribute("aria-invalid");
  await expect(alt).not.toHaveAccessibleDescription(/Check the value/);
  await submit.click();
  await expect(drawer.getByRole("alert")).toContainText("Something went wrong");
  await expect(alt).toHaveValue("Updated Apple alternative text");
  await submit.click();
  await expect(drawer).toHaveCount(0);
  assert.equal(writes, 3);
  await page.unroute(clientRoute, clientResponse);

  await languageButton("ID").click();
  await page.getByRole("button", { name: "Edit klien Apple", exact: true }).click();
  drawer = page.getByRole("dialog", { name: "Edit klien", exact: true });
  name = drawer.getByRole("textbox", { name: "Nama", exact: true });
  await name.fill("");
  await drawer.getByRole("button", { name: "Simpan perubahan", exact: true }).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription("Nama klien wajib diisi.");
  await name.fill("Apple");
  await expect(name).not.toHaveAttribute("aria-invalid");
  await drawer.getByRole("button", { name: "Simpan perubahan", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await visit("gallery");
  await expect(page.locator(".cms-collection-grid:not([data-skeleton]) .cms-gallery-card").first()).toBeVisible();
  await page.getByRole("button", { name: "Tambah foto", exact: true }).click();
  const create = page.getByRole("dialog", { name: "Tambah foto", exact: true });
  await create.getByRole("button", { name: "Tambah foto", exact: true }).click();
  const imagePicker = create.getByRole("button", { name: "Pilih dari pustaka media", exact: true });
  await expect(imagePicker).toBeFocused();
  await expect(imagePicker).toHaveAccessibleDescription("Pilih foto galeri.");
  await expect(create.getByRole("textbox", { name: "Judul", exact: true })).toHaveAccessibleDescription("Judul wajib diisi.");
  await page.keyboard.press("Escape");
  await expect(create).toHaveCount(0);
  console.log("PASS bilingual required validation, inline server mapping, focus treatment, correction, and resubmission");

  const file = { name: "compact-retry.webp", mimeType: "image/webp",
    buffer: await readFile(new URL("../public/assets/hero/terang-hero-placeholder-desktop.webp", import.meta.url)) };
  const mediaRoute = url => url.pathname === "/api/cms/admin/media";
  for (const [language, width, title, idleLabel, pendingLabel, discardLabel] of [
    ["EN", 390, "Upload images", "Retry", "Retrying upload…", "Discard queue"],
    ["ID", 1366, "Unggah gambar", "Ulangi", "Mengulang unggahan…", "Buang antrean"],
  ]) {
    await page.setViewportSize({ width, height: 844 });
    await languageButton(language).click();
    await page.emulateMedia({ reducedMotion: language === "ID" ? "reduce" : "no-preference" });
    await visit("media?upload=1");
    const upload = page.getByRole("dialog", { name: title, exact: true });
    let uploads = 0;
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const respond = async route => {
      if (route.request().method() !== "POST") return route.fallback();
      if (++uploads === 2) await held;
      await route.fulfill(fail(503, "INTERNAL_ERROR"));
    };
    await page.route(mediaRoute, respond);
    try {
      await upload.locator('input[type="file"]').setInputFiles(file);
      await upload.getByRole("button", { name: title, exact: true }).click();
      const retry = upload.getByRole("button", { name: idleLabel, exact: true });
      await expect(retry).toBeEnabled();
      const idle = await retry.boundingBox();
      if (language === "EN") await capture("upload-retry-idle");
      await retry.evaluate(button => { button.click(); button.click(); });
      const pending = upload.getByRole("button", { name: pendingLabel, exact: true });
      await expect(pending).toBeDisabled();
      await expect(pending).toHaveAttribute("aria-busy", "true");
      const box = await pending.boundingBox();
      assert.deepEqual([box.width, box.height], [idle.width, idle.height]);
      const content = pending.locator(".cms-pending-content");
      await expect(content).toHaveText("");
      await expect(content.locator(".cms-spinner")).toBeVisible();
      await expect(content).toHaveCSS("justify-content", "center");
      if (language === "ID") await expect(content.locator(".cms-spinner")).toHaveCSS("animation-name", "none");
      await expect(upload.locator(".cms-asset-upload-queue progress")).toBeVisible();
      await expect.poll(() => uploads).toBe(2);
      if (language === "EN") await capture("upload-retry-pending");
      release();
      await expect(retry).toBeEnabled();
      assert.equal(uploads, 2);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: discardLabel, exact: true }).click();
      await expect(upload).toHaveCount(0);
      console.log(`PASS ${language} spinner-only retry at ${width}px, dimensions ${idle.width}×${idle.height}, single retry request`);
    } finally {
      release();
      await page.unroute(mediaRoute, respond);
    }
  }
}

async function verifyResponsiveCollections({ page, origin, db }) {
  const folder = process.env.CMS_COLLECTION_SCREENSHOTS;
  if (folder) await mkdir(folder, { recursive: true });
  await seedResponsiveClientLogos(db);
  const seedPhoto = await db.galleryItem.findFirstOrThrow({ where: { mediaId: { not: null } } });
  await db.galleryItem.create({ data: { order: 0, mediaId: seedPhoto.mediaId, isPublished: false,
    translations: {
      id: { title: "Foto pengujian tata letak yang panjang untuk menguji baris judul pada kartu galeri", alt: "Foto uji" },
      en: { title: "Responsive layout fixture with a longer gallery title for narrow screens", alt: "Test photo" },
    } } });

  const grid = page.locator(".cms-collection-grid");
  const toolbar = page.locator(".cms-collection-toolbar");
  const menu = page.getByRole("menu");
  const viewports = [[360, 640], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 768]];
  for (const kind of ["gallery", "clients"]) {
    const clients = kind === "clients";
    await page.goto(origin + "/cms/" + kind);
    await expect(grid.locator("article").nth(2)).toBeVisible();
    if (clients) await expect(grid.locator(".cms-client-logo")).toHaveCount(clientNames.length);
    await expect.poll(() => grid.locator("img").first().evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    for (const language of ["ID", "EN"]) {
      await page.locator(".cms-interface-language").getByRole("button", { name: language, exact: true }).click();
      const localized = language === "ID";
      const addName = clients ? localized ? "Tambah klien" : "Add client" : localized ? "Tambah foto" : "Add photo";
      await expect(page.getByRole("button", { name: addName, exact: true })).toBeVisible();
      for (const [width, height] of viewports) {
        await page.setViewportSize({ width, height });
        if (width === 1024) await expect(page.locator(".cms-sidebar")).toHaveCSS("width", "72px");
        const mobile = width < 768;
        const desktop = width > 1100;
        const expectedColumns = desktop ? 3 : mobile ? clients ? 2 : 1 : clients ? 3 : 2;
        const boxes = await grid.evaluate(element => {
          const one = selector => document.querySelector(selector);
          const box = el => el.getBoundingClientRect().toJSON();
          const bar = one(".cms-collection-toolbar");
          const headerAdd = one(".cms-collection-head .cms-gallery-add");
          const toolbarAdd = one(".cms-collection-actions .cms-gallery-add");
          const image = element.querySelector("img");
          const frame = box(image.parentElement);
          return {
            columns: getComputedStyle(element).gridTemplateColumns.split(" ").length,
            fit: getComputedStyle(image).objectFit, position: getComputedStyle(image).objectPosition,
            aspect: frame.width / frame.height,
            documentOverflow: document.documentElement.scrollWidth - innerWidth,
            controls: [bar.querySelector("label"), bar.querySelector("select"), one(".cms-gallery-reorder"),
              toolbarAdd.getClientRects().length ? toolbarAdd : headerAdd].map(el => ({
              ...box(el), overflowing: el.scrollWidth > el.clientWidth + 1,
            })),
            headerAdd: Boolean(headerAdd.getClientRects().length), toolbarAdd: Boolean(toolbarAdd.getClientRects().length),
            titlesOverflow: Array.from(element.querySelectorAll("h3")).some(el => el.scrollWidth > el.clientWidth + 1),
            logoOverflow: Array.from(element.querySelectorAll("img.cms-client-logo")).filter(logo => {
              const imageBox = box(logo);
              const logoFrame = box(logo.parentElement);
              return imageBox.top < logoFrame.top - 1 || imageBox.bottom > logoFrame.bottom + 1
                || imageBox.left < logoFrame.left - 1 || imageBox.right > logoFrame.right + 1;
            }).map(logo => logo.alt),
          };
        });
        const [search, filter, reorder, add] = boxes.controls;
        const label = `${kind} ${language} at ${width}×${height}`;
        assert.equal(boxes.columns, expectedColumns, label);
        assert.equal(boxes.fit, clients ? "contain" : "cover", label);
        if (clients) assert.equal(boxes.position, "50% 50%", label);
        if (!desktop) assert.deepEqual(boxes.logoOverflow, [], label + " logo containment");
        if (desktop && clients && boxes.logoOverflow.length && localized) {
          console.log("Existing desktop logo frame overflow with isolated fixtures:", boxes.logoOverflow.join(", "));
        }
        assert.ok(Math.abs(boxes.aspect - 16 / 9) < 0.02, label);
        assert.ok(boxes.documentOverflow <= 0 && !boxes.titlesOverflow, label);
        assert.ok(boxes.controls.every(control => !control.overflowing && control.left >= 0 && control.right <= width), label);
        assert.equal(boxes.headerAdd, desktop, label);
        assert.equal(boxes.toolbarAdd, !desktop, label);
        if (mobile) {
          assert.ok(Math.abs(reorder.width - add.width) < 1 && Math.abs(reorder.top - add.top) < 1, label);
          assert.ok(reorder.top > Math.max(search.bottom, filter.bottom), label);
          assert.ok(boxes.controls.every(control => control.height === 44), label);
        } else if (!desktop) {
          assert.ok(boxes.controls.every(control => Math.abs(control.top - search.top) < 1), label + " " + JSON.stringify(boxes.controls));
        } else {
          assert.ok(add.bottom < search.top && search.width === 350 && filter.width === 160, label);
        }
        if (folder) await page.screenshot({ path: join(folder, `${kind}-${width}-${language}.png`),
          animations: "disabled", style: "nextjs-portal{display:none!important}" });
      }
    }

    await page.setViewportSize({ width: 768, height: 600 });
    const rail = page.locator(".cms-sidebar");
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expect(rail).toHaveCSS("width", "232px");
    const wrap = await toolbar.evaluate(el => ({
      filters: el.querySelector(".cms-gallery-toolbar-left").getBoundingClientRect().bottom,
      actions: el.querySelector(".cms-collection-actions").getBoundingClientRect().top,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
    }));
    assert.ok(wrap.actions > wrap.filters && wrap.pageOverflow <= 0, kind + " wraps with the expanded tablet rail");
    await page.getByRole("button", { name: "Collapse sidebar" }).click();

    await page.setViewportSize({ width: 360, height: 640 });
    const trigger = grid.locator(".cms-gallery-more-trigger").first();
    await trigger.evaluate(el => el.scrollIntoView({ block: "center" }));
    await trigger.press("Enter");
    await expect(menu).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Tab");
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    const search = toolbar.getByRole("textbox");
    await search.fill(clients ? "ResponsiveLayoutFixture" : "Responsive layout fixture");
    await expect(grid.locator("article")).toHaveCount(1);
    const status = toolbar.getByRole("combobox");
    await status.selectOption("published");
    await expect(grid.locator("article")).toHaveCount(0);
    await status.selectOption(clients ? "approval" : "hidden");
    await expect(grid.locator("article")).toHaveCount(1);
    await search.clear();
    await status.selectOption("");

    await toolbar.getByRole("button", { name: "Reorder", exact: true }).click();
    const order = page.locator(".cms-gallery-order");
    const second = await order.locator("li strong").nth(1).innerText();
    const moveDown = order.getByRole("button", { name: "Move down" }).first();
    await moveDown.evaluate(el => el.scrollIntoView({ block: "center" }));
    await expect(moveDown).toBeInViewport({ ratio: 1 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await moveDown.click();
    await expect(order.locator("li strong").first()).toHaveText(second);
    const saved = page.waitForResponse(response => new URL(response.url()).pathname === `/api/cms/admin/${kind}/reorder`);
    await order.getByRole("button", { name: "Save order" }).click();
    assert.equal((await saved).status(), 200);
    await expect(grid.locator("h3").first()).toHaveText(second);
    console.log(`PASS ${kind} at all six sizes in ID and EN, image framing, keyboard menus, combined filters and persistent reorder`);
  }
}

async function verifySkeletonLoading(page, origin) {
  const folder = process.env.CMS_SKELETON_SCREENSHOTS;
  if (folder) await mkdir(folder, { recursive: true });
  const main = page.locator("#cms-main");
  const shapes = main.locator("[data-skeleton]");
  const topbar = page.locator(".cms-topbar");
  const capture = async name => {
    if (folder) await page.screenshot({ path: join(folder, name + ".png"), style: "nextjs-portal{display:none!important}" });
  };
  async function held(resource, check, outcome) {
    const match = url => url.pathname === "/api/cms/" + resource && url.searchParams.get("limit") !== "1";
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const tasks = new Set();
    const handler = route => {
      const task = gate.then(() => outcome === "error"
        ? route.fulfill({ status: 503, json: { success: false, error: { code: "INTERNAL_ERROR" } } })
        : route.continue());
      tasks.add(task);
      return task.finally(() => tasks.delete(task));
    };
    await page.route(match, handler);
    try { await check(); }
    finally { release(); await Promise.allSettled(tasks); await page.unroute(match, handler); }
  }
  async function check(kind) {
    await expect(main.locator(".cms-skel-route")).toHaveCount(0);
    const skeleton = main.locator(`[data-skeleton="${kind}"]`).first();
    await expect(skeleton).toBeVisible();
    await expect(skeleton).toHaveAttribute("aria-busy", "true");
    await expect(skeleton.locator("a,button,input,select,textarea,[tabindex]")).toHaveCount(0);
    await expect(skeleton.locator(".cms-skel-block").first()).toHaveAttribute("aria-hidden", "true");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    return skeleton;
  }
  const visit = path => page.goto(origin + "/cms" + path, { waitUntil: "domcontentloaded" });
  for (const [width, height] of [[390, 844], [768, 1024], [1024, 768], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    for (const kind of ["gallery", "clients"]) {
      await held("admin/" + kind, async () => {
        await visit("/" + kind);
        await expect(main.getByRole("heading", { level: 1, name: kind === "gallery" ? "Project Gallery" : "Clients & Trust" })).toBeVisible();
        const skeleton = await check(kind);
        const columns = kind === "gallery" ? width < 768 ? 1 : width <= 1100 ? 2 : 3 : width < 768 ? 2 : 3;
        assert.equal(await skeleton.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length), columns);
        if (width === 390 || width === 1024) await capture(kind + "-" + width);
      });
      await expect(shapes).toHaveCount(0);
      if (kind === "gallery") await expect(main.locator(".cms-gallery-card").first()).toBeVisible();
      else await expect(main.getByText("No clients yet", { exact: true })).toBeVisible();
    }
  }
  await held("admin/services", async () => {
    await visit("");
    const metric = main.locator('.cms-overview-metric-value[aria-busy="true"]').first();
    await expect(metric.locator(".cms-skel-block")).toBeVisible();
    await capture("dashboard");
  });
  await expect(main.locator('.cms-overview-metric-value[aria-busy="true"]')).toHaveCount(0);

  for (const [path, request, kind] of [
    ["/services", "admin/services", "services"], ["/projects", "admin/projects", "projects"],
    ["/settings", "admin/settings", "settings"], ["/seo", "admin/content/id", "seo"],
    ["/content?section=hero", "admin/content/id", "editor"], ["/users", "admin/users", "users"],
  ]) {
    await held(request, async () => {
      await visit(path);
      await check(kind);
      await capture(kind);
    });
    await expect(main.locator(`[data-skeleton="${kind}"]`)).toHaveCount(0);
  }

  await visit("/seo");
  await expect(main.locator(".cms-seo-workspace form")).toBeVisible();
  await held("admin/content/en", async () => {
    await main.getByRole("button", { name: "EN", exact: true }).click();
    await check("seo");
    await expect(main.locator(".cms-seo-workspace form")).toHaveCount(0);
  });
  await expect(main.locator(".cms-seo-workspace form")).toBeVisible();
  await main.getByRole("button", { name: "ID", exact: true }).click();
  await expect(main.locator(".cms-seo-workspace form")).toBeVisible();
  await expect(shapes).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await topbar.getByRole("button", { name: "ID", exact: true }).click();
  await held("admin/media", async () => {
    await visit("/media");
    const skeleton = await check("media");
    await expect(main.getByRole("status").filter({ hasText: "Memuat…" })).toHaveCount(1);
    await expect(skeleton.locator(".cms-skel-block").first()).toHaveCSS("animation-name", "none");
    await expect(skeleton.locator(".cms-skel-block").first()).toHaveCSS("background-image", "none");
    await capture("media-390-id-reduced");
  });
  await expect(shapes).toHaveCount(0);
  await expect(main.locator(".cms-asset-card").first()).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await topbar.getByRole("button", { name: "EN", exact: true }).click();
  await main.getByRole("button", { name: "List view" }).click();
  await held("admin/media", async () => {
    await main.getByRole("textbox", { name: "Search media" }).fill("phase-21-no-matching-asset");
    const skeleton = await check("media");
    await expect(skeleton).toHaveAttribute("data-list", "true");
    await expect(skeleton.locator(".cms-skel-block").first()).toHaveCSS("animation-duration", "1.6s");
    await expect(main.locator('.cms-asset-grid:not([data-skeleton])')).toHaveCount(0);
    await capture("media-list");
  });
  await expect(main.getByText("No assets match your search.")).toBeVisible();
  await expect(shapes).toHaveCount(0);
  await held("admin/media", async () => {
    await main.getByRole("button", { name: "Clear search" }).click();
    await check("media");
  }, "error");
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(shapes).toHaveCount(0);
  await main.getByRole("button", { name: "Try again" }).click();
  await expect(main.locator(".cms-asset-card").first()).toBeVisible();
  await expect(shapes).toHaveCount(0);

  await page.setViewportSize({ width: 1366, height: 768 });
  await visit("/gallery");
  await expect(main.locator(".cms-collection-grid:not([data-skeleton]) .cms-gallery-card").first()).toBeVisible();
  await main.getByRole("button", { name: "Add photo" }).click();
  const drawer = page.getByRole("dialog", { name: "Add photo" });
  const picker = page.getByRole("dialog", { name: "Choose a photo" });
  await held("admin/media", async () => {
    await drawer.getByRole("button", { name: "Choose from Media Library" }).click();
    const skeleton = picker.locator('[data-skeleton="picker"]');
    await expect(skeleton).toBeVisible();
    await expect(skeleton).toHaveAttribute("aria-busy", "true");
    await expect(skeleton.locator("button")).toHaveCount(0);
    await capture("media-picker");
  });
  await expect(picker.locator("[data-skeleton]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await topbar.evaluate(el => { window.loadingCheckTopbar = el; });
  await held("admin/clients", async () => {
    await page.locator(".cms-sidebar").getByRole("link", { name: "Clients & Trust" }).click();
    await check("clients");
    assert.ok(await topbar.evaluate(el => window.loadingCheckTopbar === el));
  });
  await expect(main.getByText("No clients yet", { exact: true })).toBeVisible();
  await page.locator(".cms-sidebar").getByRole("link", { name: "Page Content" }).click();
  await expect(main.locator(".cms-content-card").first()).toBeVisible();
  await expect(shapes).toHaveCount(0);
  await page.locator(".cms-sidebar").getByRole("link", { name: "My Account" }).click();
  await expect(main.locator(".cms-account-profile")).toBeVisible();
  await expect(main.getByRole("heading", { name: "Account security" })).toBeVisible();
  assert.ok(await topbar.evaluate(el => window.loadingCheckTopbar === el));
  await expect(shapes).toHaveCount(0);
  console.log("PASS localized skeletons at four viewports, guarded refreshes, errors and empty data, reduced motion and persistent shell");
}

async function verifyPendingActions({ page, origin, adminPassword }) {
  const main = page.locator("#cms-main");
  const toast = page.locator(".cms-asset-toast");
  const pending = root => root.locator("button[data-pending=true]");
  const visit = path => page.goto(origin + "/cms/" + path);
  const screenshots = process.env.CMS_ACTION_SCREENSHOTS;
  if (screenshots) await mkdir(screenshots, { recursive: true });
  const capture = async name => {
    if (screenshots) await page.screenshot({ path: join(screenshots, name + ".png"), style: "nextjs-portal{display:none!important}" });
  };
  const failure = { status: 503, json: { success: false, error: { code: "INTERNAL_ERROR", message: "private fixture detail" } } };

  async function hold(method, path, check, outcome) {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const target = url => new URL(url).pathname === "/api/cms/" + path;
    const tasks = new Set();
    let requests = 0;
    const handler = route => {
      if (route.request().method() !== method) return route.fallback();
      requests++;
      const task = gate.then(() => outcome ? route.fulfill(outcome) : route.continue());
      tasks.add(task);
      return task.finally(() => tasks.delete(task));
    };
    await page.route(target, handler);
    try {
      await check();
      await expect.poll(() => requests).toBe(1);
    } finally {
      release();
      await Promise.allSettled(tasks);
      await page.unroute(target, handler);
    }
  }

  await page.setViewportSize({ width: 1366, height: 768 });
  await visit("gallery");
  const reorder = main.getByRole("button", { name: "Reorder", exact: true });
  await expect(reorder).toBeEnabled();
  await reorder.click();
  const order = main.getByRole("button", { name: "Save order", exact: true });
  await expect(order).toBeVisible();
  const idleWidth = (await order.boundingBox()).width;
  let failRefresh = false;
  const listing = url => url.pathname === "/api/cms/admin/gallery";
  const read = route => failRefresh ? route.fulfill(failure) : route.continue();
  await page.route(listing, read);
  await hold("PATCH", "admin/gallery/reorder", async () => {
    await order.evaluate(button => { button.click(); button.click(); });
    await expect(pending(main)).toHaveText(/Saving/);
    await expect(pending(main)).toBeDisabled();
    assert.ok(Math.abs((await pending(main).boundingBox()).width - idleWidth) < 1);
    await pending(main).scrollIntoViewIfNeeded();
    await capture("desktop-reorder-pending");
    failRefresh = true;
  });
  await expect(toast).toContainText("Order saved.");
  const refreshError = main.locator(".cms-workspace-state[data-inline=true]");
  await expect(refreshError).toContainText("Could not refresh collection");
  await expect(main.locator(".cms-success")).toHaveCount(0);
  await expect(main.locator(".cms-collection-grid:not([data-skeleton])")).toHaveAttribute("inert", "");
  await refreshError.scrollIntoViewIfNeeded();
  await capture("desktop-saved-refresh-failed");
  failRefresh = false;
  await refreshError.getByRole("button", { name: "Try again" }).click();
  await expect(refreshError).toHaveCount(0);
  await toast.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(toast).toHaveCount(0);
  await page.unroute(listing, read);
  console.log("PASS duplicate reorder, fixed pending width, saved toast, and refresh-only recovery");

  await page.setViewportSize({ width: 1024, height: 768 });
  await visit("services");
  const firstCard = main.locator(".cms-visual-collection-grid:not([data-skeleton]) article").first();
  await firstCard.getByRole("button", { name: "Edit", exact: true }).click();
  const service = page.getByRole("dialog", { name: "Edit service", exact: true });
  const title = service.getByLabel("Title", { exact: true });
  const serviceRequest = await page.request.get(origin + "/api/cms/admin/services");
  const serviceId = (await serviceRequest.json()).data[0].id;
  const servicePath = "admin/services/" + serviceId;
  const serviceTitle = (await title.inputValue()) + " fixture";
  await title.fill(serviceTitle);
  await hold("PUT", servicePath, async () => {
    await service.locator("form").evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
    await expect(pending(service)).toContainText("Saving");
    await page.keyboard.press("Escape");
    await expect(service).toBeVisible();
  }, failure);
  await expect(service.getByRole("alert")).toContainText("Something went wrong.");
  await expect(service.getByRole("alert")).not.toContainText("private fixture detail");
  await expect(title).toHaveValue(serviceTitle);
  await hold("PUT", servicePath, async () => {
    await service.getByRole("button", { name: "Save changes" }).click();
    await expect(pending(service)).toBeVisible();
  });
  await expect(service).toHaveCount(0);
  await expect(toast).toContainText("Changes saved.");
  console.log("PASS fixed collection keyboard deduplication, safe errors, and retry with preserved input");

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await visit("seo");
  const seoTitle = main.locator('[name="seo.title"]');
  await expect(seoTitle).toBeVisible();
  await seoTitle.fill("Phase 2.3 SEO fixture");
  await hold("PATCH", "admin/content/id", async () => {
    await main.getByRole("button", { name: "Save draft" }).click();
    await expect(pending(main)).toContainText("Saving");
    await expect(pending(main).locator(".cms-spinner")).toHaveCSS("animation-name", "none");
  });
  await expect(toast).toContainText("Draft updated.");
  await main.getByRole("button", { name: "Publish", exact: true }).click();
  const publish = page.getByRole("dialog", { name: /^Publish all/ });
  await hold("POST", "admin/content/id/publish", async () => {
    await publish.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(pending(publish)).toContainText("Publishing");
    await expect(publish.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
  await expect(publish).toHaveCount(0);
  await expect(toast).toContainText("Published successfully");
  console.log("PASS SEO draft and publish, pending confirmation, and reduced-motion spinner");

  await visit("settings");
  const phone = main.getByLabel("Phone number", { exact: true });
  await phone.fill("+62 812 3456 7788");
  await main.getByRole("button", { name: "Save settings" }).click();
  const settings = page.getByRole("dialog", { name: "Apply these settings to the website now?" });
  await hold("PUT", "admin/settings", async () => {
    await settings.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(pending(settings)).toContainText("Saving");
  }, failure);
  await expect(settings.getByRole("alert")).toContainText("Something went wrong.");
  await expect(phone).toHaveValue("+62 812 3456 7788");
  await hold("PUT", "admin/settings", async () => {
    await settings.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(pending(settings)).toBeVisible();
  });
  await expect(settings).toHaveCount(0);
  await expect(toast).toContainText("Website settings updated.");
  console.log("PASS settings confirmation recovery and preserved unsaved value");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator(".cms-topbar").getByRole("button", { name: "ID", exact: true }).click();
  await visit("media?upload=1");
  const upload = page.getByRole("dialog", { name: "Unggah gambar", exact: true });
  const buffer = await readFile(new URL("../public/assets/hero/terang-hero-placeholder-desktop.webp", import.meta.url));
  await upload.locator('input[type=file]').setInputFiles([
    { name: "phase23-first.webp", mimeType: "image/webp", buffer },
    { name: "phase23-second.webp", mimeType: "image/webp", buffer },
  ]);
  const endpoint = url => url.pathname === "/api/cms/admin/media";
  let uploadRequests = 0;
  const intercept = route => route.request().method() !== "POST" ? route.fallback()
    : ++uploadRequests === 2 ? route.fulfill(failure) : route.continue();
  await page.route(endpoint, intercept);
  await upload.getByRole("button", { name: "Unggah 2 gambar" }).click();
  await expect(upload.locator("[data-status=done]")).toHaveCount(1);
  await expect(upload.locator("[data-status=failed]")).toHaveCount(1);
  await expect(toast).toHaveAttribute("data-tone", "warning");
  await expect(toast).toContainText("1 gambar diunggah.");
  await capture("mobile-partial-upload");
  await upload.getByRole("button", { name: "Ulangi", exact: true }).click();
  await expect(upload.locator("[data-status=done]")).toHaveCount(2);
  assert.equal(uploadRequests, 3);
  await expect(toast).toHaveAttribute("data-tone", "success");
  await toast.getByRole("button", { name: "Tutup notifikasi" }).click();
  await expect(toast).toHaveCount(0);
  await page.unroute(endpoint, intercept);
  await page.keyboard.press("Escape");
  await expect(upload).toHaveCount(0);
  console.log("PASS localized partial upload, inline failure, scoped toast, and retry of only the failed file");

  await page.locator(".cms-topbar").getByRole("button", { name: "EN", exact: true }).click();
  await visit("account");
  await expect(main.getByRole("heading", { name: "Account security" })).toBeVisible();
  const security = main.locator(".cms-account-security");
  await security.getByLabel("Current password", { exact: true }).fill(adminPassword);
  await security.getByLabel("New password", { exact: true }).fill("phase23 replacement password");
  await security.getByLabel("Confirm new password", { exact: true }).fill("phase23 replacement password");
  const save = security.getByRole("button", { name: "Save password", exact: true });
  await hold("PATCH", "auth/password", async () => {
    await expect(save).toBeEnabled();
    await save.click();
    await expect(pending(security)).toContainText("Saving");
  }, failure);
  await expect(security.getByRole("alert")).toContainText("Something went wrong.");
  await expect(security.getByLabel("Confirm new password", { exact: true })).toHaveValue("phase23 replacement password");
  await expect(save).toBeEnabled();
  await hold("PATCH", "auth/password", async () => {
    await save.click();
    await expect(pending(security)).toBeVisible();
  });
  await expect(toast).toContainText("Password changed.");
  await expect(security.getByLabel("Confirm new password", { exact: true })).toHaveValue("");
  console.log("PASS password change recovery preserves failed input and clears it after success");
}

async function verifyWorkspaceStates({ page, origin, api }) {
  const main = page.locator("#cms-main");
  const state = (kind, container = main) => container.locator(`.cms-workspace-state[data-state="${kind}"]`);
  const screenshots = process.env.CMS_STATE_SCREENSHOTS;
  const empty = { json: { success: true, data: [], meta: { pagination: { page: 1, total: 0, totalPages: 1 } } } };
  const failure = status => ({ status, json: { success: false, error: { code: "INTERNAL_ERROR", message: "private fixture details" } } });
  const matches = (resource, where = () => true) => url =>
    url.pathname === "/api/cms/admin/" + resource && url.searchParams.get("limit") !== "1" && where(url.searchParams);
  const visit = path => page.goto(origin + "/cms/" + path, { waitUntil: "domcontentloaded" });
  const resize = (width, height) => page.setViewportSize({ width, height });
  const cards = main.locator(".cms-collection-grid:not([data-skeleton]) .cms-gallery-card");
  async function capture(name) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: join(screenshots, name + ".png"), animations: "disabled", style: "nextjs-portal{display:none!important}" });
  }
  async function checkFocus(input, composite) {
    const expected = "2px solid rgb(230, 240, 0)";
    const read = () => input.evaluate(el => ({
      input: getComputedStyle(el).outline,
      wrapper: getComputedStyle(el.parentElement).outline,
    }));
    await input.click();
    if (composite) assert.match((await read()).wrapper, /2px solid rgb\(230, 240, 0\)/);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(input).toBeFocused();
    const styles = await read();
    assert.equal(composite ? styles.wrapper : styles.input, expected);
    assert.match(composite ? styles.input : styles.wrapper, /none/);
  }

  await resize(360, 640);
  const gallery = matches("gallery");
  const emptyResponse = route => route.fulfill(empty);
  await page.route(gallery, emptyResponse);
  await visit("gallery");
  await expect(state("empty").getByRole("heading", { name: "No photos yet" })).toBeVisible();
  await expect(state("empty").getByRole("button", { name: "Add photo" })).toBeEnabled();
  await expect(main.getByRole("button", { name: "Reorder" })).toBeDisabled();
  await expect(main.locator("[data-skeleton]")).toHaveCount(0);
  await capture("gallery-empty-mobile");
  await page.unroute(gallery, emptyResponse);
  await visit("gallery");
  await expect(cards.first()).toBeVisible();
  const search = main.getByRole("textbox", { name: "Search photos" });
  const filter = main.getByRole("combobox");
  await checkFocus(search, true);
  await page.keyboard.press("Tab");
  await expect(filter).toBeFocused();
  await expect(filter).toHaveCSS("outline-color", "rgb(230, 240, 0)");
  await expect(filter).toHaveCSS("outline-width", "2px");
  await filter.selectOption("published");
  await search.fill("phase-22-unmatched-photo");
  await expect(state("results")).toBeVisible();
  await expect(search).toHaveValue("phase-22-unmatched-photo");
  await expect(filter).toHaveValue("published");
  await state("results").getByRole("button", { name: "Clear filters" }).press("Enter");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(filter).toHaveValue("");
  await expect(cards.first()).toBeVisible();
  console.log("PASS successful empty Gallery, filtered Gallery and keyboard filter reset");

  await resize(390, 844);
  const clientsFolder = matches("media", query => query.get("folder") === "clients");
  await page.route(clientsFolder, emptyResponse);
  await visit("media");
  const asset = main.locator(".cms-asset-grid:not([data-skeleton]) .cms-asset-card").first();
  await expect(asset).toBeVisible();
  await main.getByRole("button", { name: "List view" }).click();
  const folders = main.getByRole("combobox", { name: "Media folders" });
  const desktopFolders = main.getByRole("group", { name: "Media folders" });
  const mediaSearch = main.getByRole("textbox", { name: "Search media" });
  const assetViews = main.getByRole("group", { name: "Asset view" });
  const upload = main.locator(".cms-asset-page-head").getByRole("button", { name: "Upload images" });
  const uploadDialog = page.getByRole("dialog", { name: "Upload images" });
  for (const [width, height] of [[360, 640], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 768]]) {
    await resize(width, height);
    if (width < 600) {
      await expect(folders).toBeVisible();
      await expect(desktopFolders).toBeHidden();
      await expect(folders.locator('option[value="clients"]')).toHaveText("Clients & Trust · 0");
      await expect(folders.locator('option[value="gallery"]')).toHaveText(/Project Gallery · [1-9]\d*/);
      const [uploadRect, folderRect, searchRect, viewsRect] = await Promise.all(
        [upload, folders, mediaSearch, assetViews].map(locator => locator.boundingBox()),
      );
      assert.ok(Math.abs(uploadRect.width - folderRect.width) <= 1 && uploadRect.y < folderRect.y);
      assert.ok(searchRect.y >= folderRect.y + folderRect.height && Math.abs(searchRect.y - viewsRect.y) <= 8);
    } else {
      await expect(folders).toBeHidden();
      await expect(desktopFolders.getByRole("button", { name: /^All media/ })).toBeVisible();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  await capture("media-desktop");
  await resize(390, 844);
  await upload.click();
  await expect(uploadDialog).toBeVisible();
  await uploadDialog.getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(uploadDialog).toHaveCount(0);
  await folders.selectOption("clients");
  await expect(folders).toHaveValue("clients");
  await expect(state("folder").getByRole("heading", { name: "This folder is empty" })).toBeVisible();
  const emptyUpload = state("folder").getByRole("button", { name: "Upload images" });
  await emptyUpload.click();
  await expect(uploadDialog.getByRole("combobox", { name: "Upload folder" })).toHaveValue("clients");
  await page.keyboard.press("Escape");
  await expect(uploadDialog).toHaveCount(0);
  await capture("media-folder-mobile");
  await folders.click();
  if (await folders.evaluate(() => CSS.supports("appearance", "base-select"))) {
    await expect(main.locator(".cms-asset-folder-select select:open")).toBeVisible();
    await capture("media-folder-options-mobile");
  }
  await page.keyboard.press("Escape");
  await folders.selectOption("gallery");
  await expect(asset).toBeVisible();
  await folders.selectOption("clients");
  await expect(state("folder")).toBeVisible();
  await checkFocus(mediaSearch, true);
  await mediaSearch.fill("phase-22-unmatched-media");
  await expect(state("results")).toBeVisible();
  await state("results").getByRole("button", { name: "Clear filters" }).click();
  await expect(mediaSearch).toBeFocused();
  await expect(main.locator('.cms-asset-grid[data-list="true"]:not([data-skeleton]) .cms-asset-card').first()).toBeVisible();
  await page.locator(".cms-topbar").getByRole("button", { name: "ID", exact: true }).click();
  const indonesianFolders = main.getByRole("combobox", { name: "Folder media" });
  await indonesianFolders.selectOption("clients");
  await expect(indonesianFolders.locator(":checked")).toHaveText("Klien & Kepercayaan · 0");
  await expect(state("folder").getByRole("button", { name: "Unggah gambar" })).toBeVisible();
  await page.locator(".cms-topbar").getByRole("button", { name: "EN", exact: true }).click();
  await page.unroute(clientsFolder, emptyResponse);
  console.log("PASS empty media folder, combined filter reset, and preserved list mode");

  await resize(768, 1024);
  const settings = matches("settings");
  const forbidden = route => route.fulfill(failure(403));
  await page.route(settings, forbidden);
  await page.locator(".cms-topbar").getByRole("button", { name: "ID", exact: true }).click();
  await visit("settings");
  await expect(state("error").getByRole("alert")).toContainText("Anda tidak memiliki akses ke data ini.");
  await expect(state("error").getByRole("button")).toHaveCount(0);
  await expect(main.getByText("private fixture details")).toHaveCount(0);
  await capture("settings-access-error-tablet");
  await page.unroute(settings, forbidden);
  await page.locator(".cms-topbar").getByRole("button", { name: "EN", exact: true }).click();
  const services = matches("services");
  await page.route(services, emptyResponse);
  await visit("services");
  await expect(state("error").getByRole("heading", { name: "Services are unavailable" })).toBeVisible();
  await expect(state("error").getByRole("button")).toHaveCount(0);
  await page.unroute(services, emptyResponse);
  console.log("PASS localized access error and fixed-collection configuration error");

  await resize(1024, 768);
  let outcome = "unavailable";
  let releaseRetry;
  const retryReady = new Promise(resolve => { releaseRetry = resolve; });
  const pendingRoutes = new Set();
  const flaky = route => {
    const task = outcome === "unavailable" ? route.fulfill(failure(503))
      : outcome === "network" ? retryReady.then(() => route.abort("failed"))
      : route.continue();
    pendingRoutes.add(task);
    return task.finally(() => pendingRoutes.delete(task));
  };
  await page.route(gallery, flaky);
  try {
    await visit("gallery");
    const tryAgain = state("error").getByRole("button", { name: "Try again" });
    await expect(tryAgain).toBeVisible();
    await expect(state("error")).not.toHaveAttribute("data-inline");
    await expect(main.getByText("private fixture details")).toHaveCount(0);
    await capture("gallery-retry-tablet");
    outcome = "network";
    await tryAgain.click();
    await expect(main.locator('[data-skeleton="gallery"]')).toBeVisible();
    await expect(tryAgain).toHaveCount(0);
    releaseRetry();
    await expect(tryAgain).toBeVisible();
    outcome = "success";
    await tryAgain.click();
    await expect(cards.first()).toBeVisible();
    await expect(main.locator("[data-skeleton], .cms-workspace-state")).toHaveCount(0);
  } finally {
    releaseRetry();
    await Promise.allSettled(pendingRoutes);
    await page.unroute(gallery, flaky);
  }
  console.log("PASS failed network retry followed by successful recovery");

  await resize(1366, 768);
  await visit("gallery");
  await expect(cards.first()).toBeVisible();
  const backgroundFailure = route => route.fulfill(failure(503));
  await page.route(gallery, backgroundFailure);
  await main.getByRole("button", { name: "Reorder" }).click();
  await main.getByRole("button", { name: "Save order" }).click();
  await expect(state("error").getByRole("alert")).toContainText("The last loaded data is still shown.");
  await expect(cards.first()).toBeVisible();
  await expect(cards.first().locator("..")).toHaveAttribute("inert", "");
  await expect(state("error")).toHaveAttribute("data-compact", "true");
  await expect(state("error")).toHaveAttribute("data-inline", "true");
  await expect(state("error").getByRole("heading", { name: "Could not refresh collection" })).toBeVisible();
  await state("error").scrollIntoViewIfNeeded();
  await capture("gallery-background-error-desktop");
  const retry = state("error").getByRole("button", { name: "Try again" });
  await Promise.all([page.waitForResponse(response => gallery(new URL(response.url())) && response.status() === 503), retry.click()]);
  await expect(state("error")).toHaveAttribute("data-inline", "true");
  await resize(390, 844);
  await capture("gallery-background-error-mobile");
  await Promise.all([page.waitForResponse(response => gallery(new URL(response.url())) && response.status() === 503), retry.click()]);
  await expect(state("error")).toHaveAttribute("data-inline", "true");
  await page.unroute(gallery, backgroundFailure);
  await retry.click();
  await expect(cards.first().locator("..")).not.toHaveAttribute("inert");
  await expect(state("error")).toHaveCount(0);
  await resize(1366, 768);

  const pickerFolder = matches("media", query => query.get("folder") === "gallery");
  await page.route(pickerFolder, emptyResponse);
  await main.getByRole("button", { name: "Add photo" }).click();
  const drawer = page.getByRole("dialog", { name: "Add photo" });
  await drawer.getByRole("button", { name: "Choose from Media Library" }).click();
  const picker = page.getByRole("dialog", { name: "Choose a photo" });
  await expect(state("folder", picker)).toHaveAttribute("data-compact", "true");
  await checkFocus(picker.getByRole("textbox", { name: "Search media" }), false);
  await capture("nested-picker-empty-desktop");
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await page.unroute(pickerFolder, emptyResponse);
  console.log("PASS retained background results and nested media picker");

  const versions = matches("content/id/versions");
  const failedHistory = route => route.fulfill(failure(503));
  await page.route(versions, failedHistory);
  await visit("seo");
  await expect(main.locator(".cms-seo-workspace form")).toBeVisible();
  await main.getByRole("button", { name: "Version history" }).click();
  await expect(state("error").getByRole("alert")).toContainText("Could not load version history");
  await expect(main.locator(".cms-seo-workspace form")).toBeVisible();
  await page.unroute(versions, failedHistory);
  await state("error").getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("dialog", { name: "Version history" })).toBeVisible();
  console.log("PASS version history recovery without replacing the SEO form");

  await visit("clients");
  await expect(state("empty")).toBeVisible();
  await checkFocus(main.getByRole("textbox", { name: "Search clients" }), true);
  await capture("focus-after");
  await visit("users");
  await expect(main.locator(".cms-users-table")).toBeVisible();
  await checkFocus(main.getByRole("searchbox", { name: "Search users" }), true);
  await visit("account");
  const password = main.getByLabel("Confirm new password", { exact: true });
  await expect(password).toBeVisible();
  await checkFocus(password, true);
  const invalid = await password.evaluate(input => {
    input.setAttribute("aria-invalid", "true");
    const style = getComputedStyle(input);
    const result = { border: style.borderTopColor, outline: getComputedStyle(input.parentElement).outline };
    input.removeAttribute("aria-invalid");
    return result;
  });
  assert.deepEqual(invalid, { border: "rgb(255, 163, 163)", outline: "2px solid rgb(230, 240, 0)" });
  await expect(main.getByRole("button", { name: "Save password", exact: true })).toBeDisabled();
  console.log("PASS composite and standalone focus rings, validation border, and disabled controls");

  const credentials = { email: "phase22-editor@example.com", password: "Disposable editor password" };
  assert.equal((await api("admin/users", "POST", { ...credentials, name: "Phase 22 editor", role: "editor" })).status(), 201);
  const editor = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  try {
    assert.equal((await editor.request.post(origin + "/api/cms/auth/login", { headers: { Origin: origin }, data: credentials })).status(), 200);
    await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const view = await editor.newPage();
    await view.route(matches("clients"), emptyResponse);
    await view.goto(origin + "/cms/clients");
    const editorMain = view.locator("#cms-main");
    await expect(state("empty", editorMain).getByRole("heading", { name: "Belum ada klien" })).toBeVisible();
    await expect(state("empty", editorMain).getByRole("button", { name: "Tambah klien" })).toBeEnabled();
    await view.goto(origin + "/cms/gallery");
    await editorMain.getByRole("button", { name: /^Aksi foto/ }).first().click();
    await expect(editorMain.getByRole("menu")).toBeVisible();
    await expect(editorMain.getByRole("menuitem", { name: "Hapus foto" })).toHaveCount(0);
  } finally {
    await editor.close();
  }
  console.log("PASS Editor creation permissions and existing Admin-only destructive actions");
}

async function verifyShellRoutes({ page, origin, api }) {
  const folder = process.env.CMS_SHELL_SCREENSHOTS;
  const topbar = page.locator(".cms-topbar");
  const sidebar = page.locator(".cms-sidebar");
  const collapse = topbar.getByRole("button", { name: "Collapse sidebar" });
  const expand = topbar.getByRole("button", { name: "Expand sidebar" });
  const original = page.locator('input[name="hero.headingLine1"]');
  await expect(original).toBeVisible();
  const initial = await original.inputValue();
  const localEdit = "LOCAL EDIT";
  await original.fill(localEdit);
  await collapse.click();
  await expect.poll(() => sidebar.evaluate(el => el.getBoundingClientRect().width)).toBe(72);
  await expect(original).toHaveValue(localEdit);
  await expand.click();
  await expect(original).toHaveValue(localEdit);
  await original.fill(initial);
  await page.setViewportSize({ width: 1366, height: 540 });
  await page.goto(origin + "/cms/settings", { waitUntil: "domcontentloaded" });
  const actions = page.locator(".cms-settings-actions");
  await expect(actions).toBeInViewport();
  const logoTop = (await sidebar.locator(".cms-rail-brand").boundingBox()).y;
  await page.mouse.move(1000, 390);
  await page.mouse.wheel(0, 430);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  assert.equal((await topbar.boundingBox()).y, 0);
  assert.equal((await sidebar.locator(".cms-rail-brand").boundingBox()).y, logoTop);
  await expect(actions).toBeInViewport();
  if (folder) await page.screenshot({
    path: join(folder, "long-page-sticky-topbar.png"), animations: "disabled", style: "nextjs-portal{display:none!important}",
  });
  const skip = page.getByRole("link", { name: "Skip to content" });
  await skip.focus();
  await expect(skip).toBeInViewport();
  await skip.press("Enter");
  await expect(page.locator("#cms-main")).toBeFocused();

  for (const [route, heading] of [
    ["", "Overview"], ["/content", "Page Content"], ["/content?section=hero", "Page Content"], ["/services", "Services"],
    ["/projects", "Selected Projects"], ["/gallery", "Project Gallery"], ["/clients", "Clients & Trust"],
    ["/media", "Media Library"], ["/seo", "SEO"], ["/settings", "Website settings"], ["/users", "Users"], ["/account", "My account"],
  ]) {
    await page.goto(origin + "/cms" + route, { waitUntil: "domcontentloaded" });
    const main = page.locator("#cms-main");
    await expect(main.locator("h1").first(), heading).toBeVisible();
    if (process.env.CMS_VISUAL_AUDIT === "1") await page.waitForLoadState("networkidle");
    for (const [width, height] of [[1366, 768], [1024, 768], [390, 844], [360, 640]]) {
      await page.setViewportSize({ width, height });
      const geometry = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth - innerWidth,
        workspace: document.querySelector(".cms-workspace").scrollWidth - document.querySelector(".cms-workspace").clientWidth,
      }));
      assert.ok(geometry.document <= 1 && geometry.workspace <= 1, route + " overflow at " + width + ": " + JSON.stringify(geometry));
      if (folder && process.env.CMS_VISUAL_AUDIT === "1" && (width === 1366 || width === 390)) {
        const name = route.slice(1).replace("?section=", "-") || "overview";
        await page.screenshot({ path: join(folder, name + "-" + width + ".png"), animations: "disabled",
          style: "nextjs-portal{display:none!important}" });
      }
    }
  }

  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto(origin + "/cms/gallery");
  const launch = topbar.getByRole("button", { name: "Open navigation" });
  await launch.click();
  const mobile = page.getByRole("dialog", { name: "Navigation" });
  await mobile.getByRole("link", { name: "TERANG", exact: true }).click();
  await expect(mobile).toHaveCount(0);
  await expect(page).toHaveURL(origin + "/cms");
  await launch.click();
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(mobile).toHaveCount(0);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");

  await page.goto(origin + "/cms/gallery");
  const add = page.getByRole("button", { name: "Add photo", exact: true });
  await add.click();
  const drawer = page.getByRole("dialog", { name: "Add photo" });
  await expect(drawer).toBeVisible();
  assert.ok(await drawer.evaluate(el => el.matches(":modal")));
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
  const choose = drawer.getByRole("button", { name: "Choose from Media Library" });
  await choose.click();
  const picker = page.getByRole("dialog", { name: "Choose a photo" });
  await expect(picker).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await expect(choose).toBeFocused();
  await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(add).toBeFocused();
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");

  const email = "shell-editor@example.invalid";
  const password = "isolated shell passphrase";
  const name = "A long editorial name for responsive navigation verification";
  assert.equal((await api("admin/users", "POST", { name, email, role: "editor", password })).status(), 201);
  const editor = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  try {
    const loggedIn = await editor.request.post(origin + "/api/cms/auth/login", {
      headers: { Origin: origin }, data: { email, password }, timeout: 60_000,
    });
    assert.equal(loggedIn.status(), 200);
    await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const editorPage = await editor.newPage();
    await editorPage.goto(origin + "/cms/account");
    const editorTopbar = editorPage.locator(".cms-topbar");
    const menu = editorTopbar.getByRole("button", { name: "Menu akun — " + name });
    await menu.click();
    await expect(editorTopbar.getByRole("link", { name: "Akun saya" })).toBeInViewport();
    await editorPage.keyboard.press("Escape");
    await editorTopbar.getByRole("button", { name: "Buka navigasi" }).click();
    const mobileNav = editorPage.getByRole("dialog", { name: "Navigasi" });
    await expect(mobileNav.getByText("Konfigurasi", { exact: true })).toBeVisible();
    await verifyNavigationSpacing(mobileNav.locator("nav"));
    await expect(mobileNav.locator('[href="/cms/users"],[href="/cms/settings"],[href="/cms/testimonials"]')).toHaveCount(0);
    await expect(mobileNav.getByRole("link", { name: "Akun saya" })).toHaveAttribute("aria-current", "page");
    await editorPage.keyboard.press("Escape");
    await expect(mobileNav).toHaveCount(0);
    await editorPage.setViewportSize({ width: 1024, height: 768 });
    await expect(editorTopbar.getByRole("button", { name: "Perluas navigasi" })).toBeVisible();
    const account = editorPage.locator(".cms-sidebar").getByRole("link", { name: "Akun saya" });
    await account.focus();
    await expect(editorPage.locator(".cms-sidebar-tip")).toHaveText("Akun saya");
    await editorPage.emulateMedia({ reducedMotion: "reduce" });
    await editorTopbar.getByRole("button", { name: "Perluas navigasi" }).click();
    await expect.poll(() => editorPage.locator(".cms-sidebar").evaluate(el => getComputedStyle(el.closest(".cms-shell")).transitionDuration)).toBe("0s");
  } finally { await editor.close(); }
  console.log("PASS all approved workspace routes, sticky topbar and save bar, unsaved editor state, mobile routing, nested overlays, roles and localization");
}

async function verifySidebarMotion(page, collapse) {
  const samples = await page.locator(".cms-sidebar-toggle").evaluate(async toggle => {
    const sidebar = document.querySelector(".cms-sidebar");
    const link = sidebar.querySelector(".cms-navigation a");
    const label = link.querySelector("span");
    const icon = link.querySelector("svg");
    const assets = [...sidebar.querySelectorAll(".cms-rail-brand img")];
    const sample = () => ({
      width: sidebar.getBoundingClientRect().width,
      iconX: icon.getBoundingClientRect().left,
      iconY: icon.getBoundingClientRect().top,
      logoWidths: assets.map(asset => asset.getBoundingClientRect().width),
      labelVisible: getComputedStyle(label).visibility === "visible" && Number(getComputedStyle(label).opacity) > .02,
      workspaceLeft: document.querySelector(".cms-topbar").getBoundingClientRect().left,
    });
    const frames = [sample()];
    toggle.click();
    const start = performance.now();
    while (performance.now() - start < 360) {
      await new Promise(requestAnimationFrame);
      frames.push(sample());
    }
    return frames;
  });
  const first = samples[0];
  assert.equal(first.width, collapse ? 232 : 72);
  assert.equal(samples.at(-1).width, collapse ? 72 : 232);
  assert.ok(samples.some(frame => frame.width > 72 && frame.width < 232), "Sidebar width should interpolate");
  for (const frame of samples) {
    assert.equal(frame.iconX, first.iconX);
    assert.equal(frame.iconY, first.iconY);
    assert.deepEqual(frame.logoWidths, first.logoWidths);
    assert.equal(frame.workspaceLeft, frame.width);
    if (frame.width < 205) assert.equal(frame.labelVisible, false);
  }
}

async function verifyOverviewDensity(page) {
  const dimensions = await page.locator(".cms-overview").evaluate(overview => {
    const topbar = document.querySelector(".cms-topbar");
    const toggle = document.querySelector(".cms-sidebar-toggle");
    const navigation = toggle.parentElement;
    const breadcrumb = document.querySelector(".cms-breadcrumb");
    const panel = overview.querySelector(".cms-overview-middle");
    const metrics = [...overview.querySelectorAll(".cms-overview-metric")];
    const bounds = element => element.getBoundingClientRect();
    return {
      toggleSize: [bounds(toggle).width, bounds(toggle).height],
      iconWidth: bounds(toggle.querySelector("svg")).width,
      topbarHeight: bounds(topbar).height,
      inset: bounds(toggle).left - bounds(topbar).left,
      toggleGap: bounds(navigation).right - bounds(toggle).right - 1,
      breadcrumbGap: bounds(breadcrumb).left - bounds(navigation).right,
      dividerHeight: getComputedStyle(navigation, "::after").height,
      metrics: metrics.map(card => bounds(card).height),
      panels: [...panel.children].map(card => bounds(card).height),
      actionBottom: Math.max(...[...overview.querySelectorAll(".cms-overview-action")].map(card => bounds(card).bottom)),
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  assert.deepEqual(dimensions.toggleSize, [32, 32]);
  assert.equal(dimensions.iconWidth, 18);
  assert.equal(dimensions.topbarHeight, 64);
  assert.equal(dimensions.inset, 16);
  assert.equal(dimensions.toggleGap, 10);
  assert.equal(dimensions.breadcrumbGap, 10);
  assert.equal(dimensions.dividerHeight, "24px");
  assert.ok(dimensions.metrics.every(height => height >= 136 && height <= 148), JSON.stringify(dimensions));
  assert.ok(dimensions.panels.every(height => height >= 220 && height <= 240), JSON.stringify(dimensions));
  assert.equal(dimensions.panels[0], dimensions.panels[1]);
  assert.equal(dimensions.overflow, false);
  console.log("PASS Overview desktop proportions " + JSON.stringify(dimensions));
}

async function verifyOverview({ page, origin, api, db }) {
  await page.goto(origin + "/cms", { waitUntil: "domcontentloaded" });
  await page.setViewportSize({ width: 1366, height: 900 });
  const summary = page.locator(".cms-overview-metric");
  const counts = [await db.service.count(), await db.project.count(), await db.galleryItem.count(), await db.media.count()];
  await expect(summary.locator(".cms-count")).toHaveText(counts.map(String));
  const records = await db.staticContent.findMany({ orderBy: { locale: "desc" } });
  const rows = page.locator(".cms-publication-row");
  for (const row of records) {
    const language = row.locale === "id" ? "Indonesian" : "English";
    await expect(rows.filter({ hasText: language })).toContainText("v" + row.publishedVersion);
    await expect(rows.filter({ hasText: language }).locator(".cms-publication-status")).toHaveAttribute("data-status", "published");
  }
  const content = (await (await api("admin/content/en")).json()).data;
  assert.equal((await api("admin/content/en", "PATCH", {
    baseVersion: content.status.draftVersion,
    content: { hero: { ...content.draft.hero, eyebrow: "Overview verification draft" } },
  })).status(), 200);
  await page.reload();
  await expect(rows.filter({ hasText: "English" })).toContainText("Draft");
  await expect(rows.filter({ hasText: "English" })).toContainText("v" + content.status.publishedVersion);
  await verifySidebarMotion(page, true);
  await verifySidebarMotion(page, false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await page.locator(".cms-shell").evaluate(element => getComputedStyle(element).transitionDuration), "0s");
  await page.emulateMedia({ reducedMotion: "no-preference" });

  const screenshotDir = process.env.CMS_OVERVIEW_SCREENSHOTS;
  await page.setViewportSize({ width: 1366, height: 768 });
  await verifyOverviewDensity(page);
  if (screenshotDir) {
    await mkdir(screenshotDir, { recursive: true });
    await page.getByRole("group", { name: "Interface language" }).getByRole("button", { name: "ID" }).click();
    await expect(rows.filter({ hasText: "Bahasa Inggris" })).toContainText("Perubahan belum terbit");
    await page.evaluate(() => document.fonts.ready);
    if (process.env.CMS_TEST_FONT_DIR) {
      assert.ok(await page.evaluate(async () => (await document.fonts.load("600 32px Manrope")).length > 0));
      assert.ok(await page.evaluate(async () => (await document.fonts.load("500 14px 'DM Sans'")).length > 0));
    }
    const screenshot = { style: "nextjs-portal{display:none!important}" };
    await page.screenshot({ ...screenshot, path: join(screenshotDir, "terang-ringkasan-expanded.png") });
    await page.screenshot({ ...screenshot, fullPage: true, path: join(screenshotDir, "terang-ringkasan-expanded-full.png") });
    await page.getByRole("button", { name: "Ciutkan navigasi" }).click();
    await expect.poll(() => page.locator(".cms-sidebar").evaluate(el => el.getBoundingClientRect().width)).toBe(72);
    await page.mouse.move(900, 72);
    await verifyOverviewDensity(page);
    await page.screenshot({ ...screenshot, path: join(screenshotDir, "terang-ringkasan-collapsed.png") });
    await page.screenshot({ ...screenshot, fullPage: true, path: join(screenshotDir, "terang-ringkasan-collapsed-full.png") });
    await page.getByRole("button", { name: "Perluas navigasi" }).click();
    await page.getByRole("group", { name: "Bahasa antarmuka" }).getByRole("button", { name: "EN" }).click();
  }

  for (const width of [1920, 1440, 1366, 1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    const layout = await page.locator(".cms-overview").evaluate(el => ({
      count: getComputedStyle(el.querySelector(".cms-overview-grid")).gridTemplateColumns.split(" ").length,
      columns: getComputedStyle(el.querySelector(".cms-overview-middle")).gridTemplateColumns.split(" ").length,
      right: el.getBoundingClientRect().right,
      document: document.documentElement.scrollWidth,
      window: innerWidth,
    }));
    assert.equal(layout.count, width >= 1280 ? 4 : width === 320 ? 1 : 2);
    assert.equal(layout.columns, width >= 1024 ? 2 : 1);
    assert.ok(layout.right <= width && layout.document <= layout.window);
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  for (const [index, module] of ["services", "projects", "gallery", "media"].entries()) {
    await summary.nth(index).click();
    await expect(page).toHaveURL(origin + "/cms/" + module);
    await page.goto(origin + "/cms");
  }
  const sections = page.locator(".cms-overview-sections a");
  await expect(sections).toHaveCount(5);
  assert.deepEqual(await sections.evaluateAll(links => links.map(link => link.getAttribute("href"))),
    ["hero", "introduction", "capabilities", "contactCtaSection", "footer"].map(section => "/cms/content?section=" + section));
  await expect(page.locator(".cms-overview-website")).toHaveAttribute("href", "/en");
  await sections.filter({ hasText: "Capabilities" }).click();
  await expect(page).toHaveURL(origin + "/cms/content?section=capabilities");
  await page.goto(origin + "/cms");
  await page.getByRole("link", { name: /Add project/ }).click();
  await expect(page.getByRole("dialog", { name: "Add item" })).toBeVisible();
  await page.goto(origin + "/cms");
  await page.getByRole("link", { name: /Upload media/ }).click();
  await expect(page.getByLabel("Choose images")).toBeVisible();
  for (const [label, url] of [[/Manage gallery/, "/cms/gallery"], [/Edit page content/, "/cms/content"]]) {
    await page.goto(origin + "/cms");
    await page.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(origin + url);
  }
  const email = "overview-editor@example.invalid";
  const password = "isolated overview passphrase";
  assert.equal((await api("admin/users", "POST", { name: "Overview editor", email, password, role: "editor" })).status(), 201);
  const editor = await page.context().browser().newContext();
  try {
    const accepted = await editor.request.post(origin + "/api/cms/auth/login", {
      headers: { Origin: origin }, data: { email, password },
    });
    assert.equal(accepted.status(), 200);
    await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const editorPage = await editor.newPage();
    await editorPage.goto(origin + "/cms", { waitUntil: "domcontentloaded" });
    await expect(editorPage.locator(".cms-overview-metric .cms-count")).toHaveText(counts.map(String));
    await expect(editorPage.locator('.cms-sidebar :is([href="/cms/users"], [href="/cms/settings"])')).toHaveCount(0);
  } finally {
    await editor.close();
  }
  console.log("PASS Overview counters, draft status, animation, responsive grids, actual routes and Editor access");
}

async function verifyOverviewRetry({ page, origin, db }) {
  let releaseProjectRequest;
  const projectGate = new Promise(resolve => { releaseProjectRequest = resolve; });
  const resource = "**/api/cms/admin/projects";
  await page.route(resource, async route => {
    await projectGate;
    await route.abort("failed");
  });
  const pendingProject = page.waitForRequest(resource);
  await page.goto(origin + "/cms");
  await pendingProject;
  const summary = page.locator(".cms-overview-metric");
  const projects = summary.nth(1);
  try {
    await expect(projects.getByRole("status")).toHaveText("Loading…");
    await expect(summary.first().locator(".cms-count")).toHaveText(String(await db.service.count()));
  } finally {
    releaseProjectRequest();
  }
  await expect(projects.getByRole("alert")).toBeVisible();
  await page.unroute(resource);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(projects.locator(".cms-count")).toHaveText(String(await db.project.count()));
  console.log("PASS Overview independent loading, partial failure and retry");
}

async function expectFullscreen(dialog) {
  await expect(dialog).toBeVisible();
  const bounds = await dialog.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const workspace = element.closest(".cms").getBoundingClientRect();
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
      workspaceRight: workspace.right, width: innerWidth, height: innerHeight };
  });
  assert.ok(Math.abs(bounds.left) <= 1 && Math.abs(bounds.top) <= 1 &&
    bounds.right >= bounds.workspaceRight - 1 && bounds.right <= bounds.width + 1 &&
    Math.abs(bounds.bottom - bounds.height) <= 1, JSON.stringify(bounds));
}

async function verifyContentWorkspace({ page, origin, api }) {
  const keys = ["navigation", "hero", "introduction", "services", "selectedProjects", "capabilities", "whyTerang", "clientsTrust", "projectGallery", "contactCtaSection", "footer"];
  const targets = [".site-header", ".hero", "section[id=introduction]", "#services", "#work", "#capabilities", "#about", "#clients-trust", "#project-gallery", "#contact", ".site-footer"];
  const totalFields = [11, 16, 11, 8, 3, 9, 6, 5, 6, 7, 7];
  const screenshots = process.env.CMS_CONTENT_SCREENSHOTS;
  async function capture(name) {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(async () => {
      const frame = document.querySelector(".cms-section-viewport iframe");
      if (frame?.contentDocument) await frame.contentDocument.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.screenshot({ path: join(screenshots, name + ".png"), fullPage: name === "konten-halaman", style: "nextjs-portal{display:none!important}" });
  }
  const toolbar = page.locator(".cms-content-toolbar");
  const resize = page.getByRole("separator", { name: "Content panel width" });
  const form = page.locator(".cms-content-form form");
  const language = toolbar.getByRole("group", { name: "Content language" });
  const preview = page.getByRole("region", { name: "Website preview" });
  const frame = page.frameLocator("iframe[title='TERANG website preview']");
  const docs = page.locator("iframe[title='TERANG website preview']");
  const mode = page.getByRole("group", { name: "Editor view" });
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  for (const width of [1920, 1440, 1366, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(origin + "/cms/content", { waitUntil: "domcontentloaded" });
    const grid = page.locator(".cms-content-grid");
    await expect.poll(async () => grid.evaluate(el => ({
      columns: getComputedStyle(el).gridTemplateColumns.split(" ").length,
      expected: el.clientWidth > 960 ? 3 : el.clientWidth > 460 ? 2 : 1,
      viewport: innerWidth,
    }))).toEqual({ columns: width >= 1366 ? 3 : width === 390 ? 1 : 2, expected: width >= 1366 ? 3 : width === 390 ? 1 : 2, viewport: width });
    assert.ok(await noOverflow());
  }

  await page.setViewportSize({ width: 1366, height: 900 });
  const cards = page.locator(".cms-content-card");
  await expect(cards).toHaveCount(11);
  assert.deepEqual(await cards.evaluateAll(links => links.map(link => new URL(link.href).searchParams.get("section"))), keys);
  await expect(cards.locator(".cms-content-order")).toHaveText(keys.map((_, i) => String(i + 1).padStart(2, "0")));
  await page.getByRole("group", { name: "Interface language" }).getByRole("button", { name: "ID" }).click();
  await capture("konten-halaman");
  await page.getByRole("group", { name: "Bahasa antarmuka" }).getByRole("button", { name: "EN" }).click();
  await page.getByRole("link", { name: "Capabilities", exact: true }).click();
  await expect(page).toHaveURL(origin + "/cms/content?section=capabilities");
  await expect(frame.locator(".site-header")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole("heading", { name: "Capabilities", exact: true })).toBeVisible();

  async function sectionInFrame(selector) {
    await expect.poll(() => frame.locator(selector).evaluate((element, target) => {
      const rect = element.getBoundingClientRect();
      const header = document.querySelector(".site-header").getBoundingClientRect();
      const inView = target === ".site-header" ? window.scrollY <= 3 :
        rect.top <= Math.max(header.bottom + 5, window.innerHeight - 70) && rect.bottom > header.bottom;
      return inView ? true : { target, top: rect.top, bottom: rect.bottom, header: header.bottom, height: window.innerHeight, scroll: window.scrollY };
    }, selector, { timeout: 5000 }), { message: "Preview should position " + selector }).toBe(true);
  }
  await sectionInFrame("#capabilities");
  await capture("editor-kapabilitas");
  for (const [index, key] of keys.entries()) {
    await toolbar.getByRole("combobox", { name: "Section" }).selectOption(key);
    await expect.poll(async () => form.locator("input[name], textarea[name], [data-field-path$='.imageMediaId']").count())
      .toBeGreaterThanOrEqual(totalFields[index]);
    await sectionInFrame(targets[index]);
    await expect(form.locator(".cms-content-group[open]").first()).toBeVisible();
    assert.ok(await noOverflow());
  }
  await toolbar.getByRole("combobox", { name: "Section" }).selectOption("capabilities");
  await sectionInFrame("#capabilities");
  await capture("editor-kapabilitas");
  await expect(resize).toHaveAttribute("aria-valuenow", "40");
  const drag = await resize.boundingBox();
  await page.mouse.move(drag.x + drag.width / 2, drag.y + drag.height / 2);
  await page.mouse.down();
  await page.mouse.move(drag.x + 60, drag.y + drag.height / 2, { steps: 8 });
  await page.mouse.up();
  const ratio = await resize.getAttribute("aria-valuenow");
  assert.ok(Number(ratio) > 40);
  await page.reload();
  await expect(resize).toHaveAttribute("aria-valuenow", ratio);
  await resize.press("Home");
  await expect(resize).toHaveAttribute("aria-valuenow", "40");
  await expect(docs).toBeVisible({ timeout: 60000 });
  await sectionInFrame("#capabilities");

  const workStages = form.locator(".cms-content-group").filter({ has: page.getByText("Work stages", { exact: true }) });
  await workStages.locator("summary").first().click();
  const initialItems = await workStages.locator(".cms-content-item").count();
  await workStages.getByRole("button", { name: "Add item" }).click();
  const item = workStages.locator(".cms-content-item").last();
  await item.locator("input[name$='.title']").fill("Fixture studio review");
  await item.locator("textarea[name$='.description']").fill("Review and deliver the final production.");
  await capture("editor-kapabilitas-tahapan");
  await item.getByRole("button", { name: /Remove item/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(workStages.locator(".cms-content-item")).toHaveCount(initialItems + 1);
  await item.getByRole("button", { name: /Remove item/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(workStages.locator(".cms-content-item")).toHaveCount(initialItems);
  assert.ok(await form.evaluate(element => element.scrollHeight > element.clientHeight));
  await form.evaluate(element => { element.scrollTop = 150; });
  assert.ok(await form.evaluate(element => element.scrollTop > 0));
  await form.getByRole("button", { name: "Discard edits" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();

  for (const [label, width] of [["Tablet", "768"], ["Mobile", "390"], ["Desktop", "1440"]]) {
    await preview.getByRole("button", { name: label, exact: true }).click();
    await expect(docs).toHaveAttribute("width", width);
    assert.equal(await docs.evaluate(element => element.contentWindow.innerWidth), Number(width));
  }
  await sectionInFrame("#capabilities");
  const position = await docs.evaluate(element => {
    const viewport = element.contentWindow;
    viewport.scrollTo({ top: viewport.scrollY + 160, behavior: "instant" });
    return viewport.scrollY;
  });
  const previous = await docs.getAttribute("src");
  await preview.getByRole("button", { name: "Refresh preview" }).click();
  await expect(docs).not.toHaveAttribute("src", previous);
  await expect.poll(async () => Math.abs(await docs.evaluate(element => element.contentWindow.scrollY) - position)).toBeLessThan(4);
  const expand = preview.getByRole("button", { name: "Expand preview" });
  await expand.click();
  await expectFullscreen(page.getByRole("dialog", { name: "Draft preview" }));
  await page.keyboard.press("Escape");
  await expect(expand).toBeFocused();

  await toolbar.getByRole("combobox", { name: "Section" }).selectOption("hero");
  await sectionInFrame(".hero");
  const heading = form.locator('[name="hero.headingLine1"]');
  const before = await heading.inputValue();
  await heading.fill("");
  await form.locator(".cms-content-group").first().locator("summary").click();
  await toolbar.getByRole("button", { name: "Save draft" }).click();
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAttribute("aria-invalid", "true");
  await heading.fill("STUDIO EDIT");
  await language.getByRole("button", { name: "EN" }).click();
  await expect(heading).not.toHaveValue("STUDIO EDIT");
  await language.getByRole("button", { name: "ID" }).click();
  await expect(heading).toHaveValue("STUDIO EDIT");
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("link", { name: "Back to page content" }).click();
  await expect(heading).toHaveValue("STUDIO EDIT");
  await expect(frame.locator("#hero-title")).not.toContainText("STUDIO EDIT");
  const latest = (await (await api("admin/content/id")).json()).data;
  assert.equal((await api("admin/content/id", "PATCH", {
    baseVersion: latest.status.draftVersion,
    content: { hero: { ...latest.draft.hero, headingLine2: "SECOND LINE" } },
  })).status(), 200);
  await toolbar.getByRole("button", { name: "Save draft" }).click();
  await page.getByRole("button", { name: "Load latest version" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(form.locator('[name="hero.headingLine2"]')).toHaveValue("SECOND LINE");
  await expect(heading).toHaveValue("STUDIO EDIT");
  await toolbar.getByRole("button", { name: "Save draft" }).click();
  await expect(frame.locator("#hero-title")).toContainText("STUDIO EDIT", { timeout: 60000 });
  await expect(docs).toBeVisible({ timeout: 60000 });
  await expect(toolbar).toContainText("Draft");
  await capture("editor-hero");
  await toolbar.getByRole("button", { name: "Publish", exact: true }).click();
  const publish = page.getByRole("dialog", { name: "Publish all ID content?" });
  await publish.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(toolbar).toContainText("Matches published version");
  await page.getByRole("button", { name: "Version history" }).click();
  const history = page.getByRole("dialog", { name: "Version history" });
  await expect(history.locator("time").first()).toBeVisible();
  await history.getByRole("button", { name: "Restore", exact: true }).last().click();
  await page.getByRole("dialog", { name: /Restore version/ }).getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(heading).toHaveValue(before);
  assert.equal((await (await api("admin/content/id")).json()).data.published.hero.headingLine1, "STUDIO EDIT");
  await toolbar.getByRole("combobox", { name: "Section" }).selectOption("capabilities");
  const media = form.locator(".cms-content-group").filter({ has: page.getByText("Media and annotations", { exact: true }) });
  await media.locator("summary").click();
  await media.getByRole("button", { name: /image/i }).first().click();
  await expect(page.getByRole("dialog", { name: "Choose image" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect.poll(() => page.locator(".cms-sidebar").evaluate(el => el.getBoundingClientRect().width)).toBe(72);
  await capture("editor-kapabilitas-sidebar-ciut");
  for (const width of [1920, 1440, 1366, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 768 });
    assert.ok(await noOverflow());
    if (width >= 1024) await expect(resize).toBeVisible();
    else {
      await expect(mode).toBeVisible();
      await mode.getByRole("button", { name: "Preview", exact: true }).click();
      await expect(preview).toBeVisible();
      await expect(toolbar.getByRole("button", { name: "Save draft" })).toBeVisible();
      if (width === 390) await capture("editor-mobile-pratinjau");
      await mode.getByRole("button", { name: "Content", exact: true }).click();
      await expect(form).toBeVisible();
      if (width === 390) await capture("editor-mobile-konten");
    }
  }
  const email = "content-editor@example.invalid";
  const password = "isolated content editor passphrase";
  assert.equal((await api("admin/users", "POST", { name: "Content editor", email, password, role: "editor" })).status(), 201);
  const editor = await page.context().browser().newContext({ viewport: { width: 1366, height: 900 } });
  try {
    await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const accepted = await editor.request.post(origin + "/api/cms/auth/login", {
      headers: { Origin: origin }, data: { email, password },
    });
    assert.equal(accepted.status(), 200);
    const editorPage = await editor.newPage();
    await editorPage.goto(origin + "/cms/content?section=hero");
    await editorPage.getByRole("group", { name: "Bahasa antarmuka" }).getByRole("button", { name: "EN" }).click();
    await editorPage.getByRole("group", { name: "Content language" }).getByRole("button", { name: "EN" }).click();
    await expect(editorPage.locator('.cms-sidebar :is([href="/cms/users"], [href="/cms/settings"])')).toHaveCount(0);
    await editorPage.locator('[name="hero.headingLine1"]').fill("EDITOR EN");
    await editorPage.getByRole("button", { name: "Save draft" }).click();
    await expect(editorPage.frameLocator("iframe").locator("#hero-title")).toContainText("EDITOR EN", { timeout: 60000 });
    await expect(editorPage.locator(".cms-section-viewport iframe")).toBeVisible({ timeout: 60000 });
    await editorPage.getByRole("button", { name: "Publish", exact: true }).click();
    await editorPage.getByRole("dialog", { name: "Publish all EN content?" }).getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(editorPage.locator(".cms-content-toolbar")).toContainText("Matches published version");
  } finally {
    await editor.close();
  }
  console.log("PASS content overview, all 11 field groups and preview targets, resizer, arrays, validation, locale buffers, preview refresh, draft publication and restore");
  console.log("PASS version conflict resolution, Editor permissions and EN publication");
}

async function verifyRecovery({ page, origin, db }) {
  let releaseRequest;
  const gate = new Promise(resolve => { releaseRequest = resolve; });
  const resource = "**/api/cms/admin/projects";
  await page.route(resource, async route => { await gate; await route.abort("failed"); });
  const pending = page.waitForRequest(resource);
  await page.goto(origin + "/cms", { waitUntil: "domcontentloaded" });
  await pending;
  const projectCount = page.locator('a.cms-overview-metric[href="/cms/projects"]');
  try { await expect(projectCount.getByRole("status")).toHaveText("Loading…"); }
  finally { releaseRequest(); }
  await expect(projectCount.getByRole("alert")).toBeVisible();
  await page.unroute(resource);
  await expect(page.locator('a.cms-overview-metric[href="/cms/services"] .cms-count')).toHaveText(String(await db.service.count()));
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(projectCount.locator(".cms-count")).toHaveText(String(await db.project.count()));
  console.log("PASS real dashboard loading, partial network failure and recovery");

  await page.goto(origin + "/cms/content");
  await expect(page.locator('a.cms-content-card[href^="/cms/content?section="]')).toHaveCount(11);
  // Compile the separate website root before mounting the editor in the dev harness.
  for (const locale of ["id", "en"]) {
    const landing = await page.request.get(origin + "/" + locale, { timeout: 90_000 });
    assert.equal(landing.status(), 200);
    const html = await landing.text();
    assert.match(html, /class="site-header__/);
    assert.doesNotMatch(html, /<html[^>]+class="[^"]*cms-document/);
  }
  await page.clock.install();
  await page.goto(origin + "/cms/seo");
  await page.getByRole("button", { name: "Open preview" }).click();
  const frame = page.frameLocator("iframe");
  await expect(frame.locator("#hero-title")).toBeVisible({ timeout: 60_000 });
  const sessionOnly = await page.context().browser().newContext();
  try {
    await sessionOnly.addCookies((await page.context().cookies()).filter(cookie => cookie.name === "terang-cms"));
    const expired = await sessionOnly.request.get(new URL(await page.locator("iframe").getAttribute("src"), origin).href);
    assert.equal(expired.status(), 200);
    const html = await expired.text();
    assert.match(html, /Otorisasi pratinjau berakhir/);
    assert.doesNotMatch(html, /<h1[^>]+id="hero-title"/);
  } finally { await sessionOnly.close(); }
  await page.clock.fastForward(901_000);
  await expect(page.getByRole("status").filter({ hasText: "Authorization expired" })).toBeVisible();
  await page.clock.setSystemTime(new Date());
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(frame.locator("#hero-title")).toBeVisible({ timeout: 30_000 });
  console.log("PASS expired preview rejected, editor expiry notice and renewed iframe");
  const previewRequests = page.waitForResponse(response => new URL(response.url()).pathname === "/api/cms/preview");
  await page.locator('[name="seo.title"]').fill("Saved preview metadata");
  await page.getByRole("button", { name: "Save draft" }).click();
  assert.equal((await previewRequests).status(), 200);
  await expect(frame.locator("#hero-title")).toBeVisible();
  await page.getByRole("group", { name: "Content language" }).getByRole("button", { name: "EN" }).click();
  await expect(frame.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: "Mobile", exact: true }).click();
  await expect(page.locator("iframe")).toHaveAttribute("width", "390");
  const expand = page.getByRole("button", { name: "Fullscreen", exact: true });
  await expand.click();
  const fullscreen = page.getByRole("dialog", { name: "Draft preview" });
  await expectFullscreen(fullscreen);
  await expect(fullscreen.frameLocator("iframe").locator("#hero-title")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(fullscreen).toHaveCount(0);
  await expect(expand).toBeFocused();
  console.log("PASS eleven section cards, expired preview recovery, post-save refresh, locale and mobile viewport");
}

async function verifyMobileMediaAndUsers({ page, origin, api, db }) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(origin + "/cms/seo");
  const imageField = page.getByRole("group", { name: "Open Graph image" });
  await imageField.getByRole("button", { name: "Replace image" }).click();
  const picker = page.getByRole("dialog", { name: "Choose image" });
  await expectFullscreen(picker);
  assert.equal(await picker.evaluate(el => getComputedStyle(el).animationName), "none");
  await picker.getByLabel("Filter by folder").selectOption("hero");
  await picker.locator(".cms-media-card").first().click();
  await picker.getByRole("button", { name: "Use image" }).click();
  await expect(picker).toHaveCount(0);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft updated" })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin + "/cms/media?upload=1");
  const asset = { name: "recovery.webp", mimeType: "image/webp", buffer: await readFile(new URL("../public/assets/hero/terang-hero-placeholder-desktop.webp", import.meta.url)) };
  await page.route("**/api/cms/admin/media", route => route.abort("failed"), { times: 1 });
  await page.getByLabel("Choose images").setInputFiles(asset);
  await page.getByRole("button", { name: "Retry upload" }).click();
  await expect(page.getByText("Uploaded", { exact: true })).toBeVisible();
  await page.getByLabel("Choose images").setInputFiles({ ...asset, name: "invalid.webp", buffer: Buffer.from("not an image") });
  await expect(page.getByRole("alert")).toBeVisible();
  assert.equal(await db.media.count({ where: { originalFilename: "invalid.webp" } }), 0);
  console.log("PASS mobile picker, reduced motion, OG image selection, upload retry and real image validation");

  await page.goto(origin + "/cms/users");
  const email = "verification-admin@example.invalid";
  const password = "isolated verification passphrase";
  assert.equal((await api("admin/users", "POST", { name: "Verification account", email, password, role: "editor" })).status(), 201);
  const row = page.getByRole("row").filter({ hasText: email });
  const newUser = await page.context().browser().newContext();
  try {
    const accepted = await newUser.request.post(origin + "/api/cms/auth/login", {
      headers: { Origin: origin }, data: { email, password },
    });
    assert.equal(accepted.status(), 200);
    await page.getByLabel("Filter by status").selectOption("active");
    await row.getByRole("button", { name: /^Actions for/ }).click();
    await row.getByRole("menuitem", { name: "Edit user" }).click();
    const edit = page.getByRole("dialog", { name: "Edit user" });
    await expect(edit).toBeVisible();
    await edit.getByRole("radio", { name: /^Administrator/ }).check();
    await edit.getByRole("button", { name: "Save changes" }).click();
    await expect(edit).toHaveCount(0);
    await expect(row).toContainText("Administrator");
    await row.getByRole("button", { name: /^Actions for/ }).click();
    await row.getByRole("menuitem", { name: "Deactivate user" }).click();
    await page.getByRole("dialog", { name: "Deactivate user?" }).getByRole("button", { name: "Deactivate user", exact: true }).click();
    await page.getByLabel("Filter by role").selectOption("admin");
    await page.getByLabel("Filter by status").selectOption("inactive");
    await expect(row).toContainText("Inactive");
    assert.equal((await newUser.request.get(origin + "/api/cms/auth/me")).status(), 401);
    const saved = await db.user.findUniqueOrThrow({ where: { email } });
    assert.equal(saved.role, "admin");
    assert.equal(saved.status, "disabled");
  } finally { await newUser.close(); }
  console.log("PASS direct account creation, admin role/status change, filtering and immediate session revocation");
}

async function verifyDirectOnboarding({ page, origin, db, mail, browser }) {
  const email = "cms-editor@example.invalid";
  await page.goto(origin + "/cms/users");
  await page.getByRole("button", { name: "Add user" }).click();
  const form = page.getByRole("dialog", { name: "Add user" });
  await form.getByLabel("Full name", { exact: true }).fill("Studio editor");
  await form.getByLabel("Email").fill(email);
  await expect(form.getByRole("radio", { name: /^Editor/ })).toBeChecked();
  const initialPassword = "assigned editor passphrase";
  const password = form.getByLabel("Password", { exact: true });
  const confirmation = form.getByLabel("Confirm password");
  await password.fill(initialPassword);
  await form.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "text");
  await form.getByRole("button", { name: "Hide password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "password");
  await confirmation.fill("mismatched");
  await form.getByRole("button", { name: "Create user" }).click();
  await expect(form.getByRole("alert")).toHaveText("Passwords do not match.");
  assert.equal(await db.user.count({ where: { email } }), 0);
  await confirmation.fill(initialPassword);
  await form.getByRole("button", { name: "Create user" }).click();
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row).toContainText("Active");
  await expect(row.getByRole("button", { name: "Resend invitation" })).toHaveCount(0);
  assert.equal(mail.filter(message => message.to === email).length, 0);
  const editor = await browser.newContext();
  await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const editorPage = await editor.newPage();
  async function login(password) {
    await editorPage.goto(origin + "/cms/login");
    await editorPage.getByLabel("Email").fill(email);
    await editorPage.getByLabel("Kata sandi", { exact: true }).fill(password);
    await editorPage.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(editorPage).toHaveURL(origin + "/cms");
  }
  await login(initialPassword);
  await row.getByRole("button", { name: /^Actions for/ }).click();
  await row.getByRole("menuitem", { name: "Reset password" }).click();
  const reset = page.getByRole("dialog", { name: "Reset password" });
  const assigned = "admin reset editor passphrase";
  await reset.getByLabel("New password", { exact: true }).fill(assigned);
  await reset.getByLabel("Confirm new password").fill(assigned);
  await reset.getByRole("button", { name: "Reset password" }).click();
  await expect(reset).toHaveCount(0);
  assert.equal((await editor.request.get(origin + "/api/cms/auth/me")).status(), 401);
  await login(assigned);
  await expect(editorPage.getByRole("heading", { name: "Ringkasan" })).toBeVisible();
  await expect(editorPage.locator('nav a[href="/cms/users"]')).toHaveCount(0);
  await editorPage.goto(origin + "/cms/settings");
  await expect(editorPage).toHaveURL(origin + "/cms");
  await editorPage.goto(origin + "/cms/services");
  await expect(editorPage.getByRole("button", { name: "Hapus" })).toHaveCount(0);
  await editorPage.getByRole("button", { name: /^Menu akun/ }).click();
  await editorPage.locator("#cms-profile-actions").getByRole("link", { name: "Akun saya" }).click();
  await expect(editorPage).toHaveURL(origin + "/cms/account");
  const credential = "new temporary account password";
  await editorPage.locator('[name="currentPassword"]').fill(assigned);
  await editorPage.locator('[name="newPassword"]').fill(credential);
  await editorPage.locator('[name="confirmation"]').fill(credential);
  await editorPage.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(editorPage.getByRole("status")).toContainText("Kata sandi diperbarui");
  await editorPage.getByRole("button", { name: /^Menu akun/ }).click();
  await editorPage.locator("#cms-profile-actions").getByRole("button", { name: "Keluar", exact: true }).click();
  await editorPage.getByRole("link", { name: "Lupa kata sandi?" }).click();
  await expect(editorPage.getByRole("heading", { name: "Lupa kata sandi?", exact: true })).toBeVisible();
  await editorPage.getByLabel("Email").fill(email);
  const [forgot] = await Promise.all([
    editorPage.waitForResponse(response => new URL(response.url()).pathname === "/api/cms/auth/forgot-password"),
    editorPage.getByRole("button", { name: "Kirim tautan" }).click(),
  ]);
  assert.equal(forgot.status(), 202);
  await expect(editorPage.getByRole("status")).toContainText("petunjuk akan dikirim");
  const recovery = new URL(mail.findLast(message => message.to === email).text.match(/https?:\/\/\S+/)[0]);
  assert.match(recovery.pathname, /reset-password$/);
  await editorPage.goto(origin + recovery.pathname + recovery.search);
  const replacement = "reset editor account password";
  await editorPage.getByLabel("Kata sandi baru", { exact: true }).fill(replacement);
  await editorPage.getByLabel("Konfirmasi kata sandi baru", { exact: true }).fill(replacement);
  await editorPage.getByRole("button", { name: "Simpan kata sandi" }).click();
  await editorPage.waitForURL(url => url.pathname === "/cms/login" && url.searchParams.get("reset") === "success");
  await editorPage.getByLabel("Email").fill(email);
  await editorPage.getByLabel("Kata sandi", { exact: true }).fill(replacement);
  await editorPage.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(editorPage.getByRole("heading", { name: "Ringkasan" })).toBeVisible();
  const editorUser = await db.user.findUniqueOrThrow({ where: { email } });
  await db.session.updateMany({ where: { userId: editorUser.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await editorPage.goto(origin + "/cms/account");
  await editorPage.waitForURL("**/cms/login");
  await editor.close();
  console.log("PASS account password change, logout, forgot/reset via mocked Resend, login and session expiry");
  console.log("PASS direct creation, password confirmation, password visibility and admin reset, editor navigation, direct route guard and action visibility");
}

async function verifyUserManagement({ page, origin, adminEmail, db }) {
  const captures = process.env.CMS_USER_SCREENSHOTS;
  if (captures) await mkdir(captures, { recursive: true });
  const capture = async name => {
    if (captures) await page.screenshot({
      path: join(captures, name + ".png"), animations: "disabled", style: "nextjs-portal{display:none!important}",
    });
  };
  const longEmail = "long.address.for.responsive.user.management.verification@example.invalid";
  const baseline = await db.user.count();
  const fixtureHash = await bcrypt.hash("isolated responsive credential", 4);
  await db.user.createMany({ data: Array.from({ length: 21 }, (_, i) => ({
    name: i === 0 ? "Distant Pagination Sentinel" : "Studio regression " + (i + 1),
    email: i === 0 ? longEmail : "studio-" + i + "@example.invalid",
    role: "editor", status: i === 0 ? "disabled" : "active",
    passwordHash: fixtureHash,
    createdAt: new Date(Date.now() - (i === 0 ? 60_000 : i) * 1000),
  })) });
  await page.goto(origin + "/cms/users");
  const search = page.getByRole("searchbox");
  const role = page.getByLabel("Filter by role");
  const status = page.getByLabel("Filter by status");
  const summary = page.locator(".cms-users-summary dd");
  const totals = [String(baseline + 21).padStart(2, "0"), String(baseline + 20).padStart(2, "0"), "01"];
  await expect(summary).toHaveText(totals);
  await expect(page.getByRole("status").filter({ hasText: /Showing 20 of/ })).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("2 / 2")).toBeVisible();
  await expect(page.getByText(longEmail, { exact: true })).toBeVisible();
  await search.fill("PAGINATION sentinel");
  await expect(page.getByRole("status").filter({ hasText: "Showing 1 of 1 user." })).toBeVisible();
  await expect(page.getByText(longEmail, { exact: true })).toBeVisible();
  await search.fill("LONG.ADDRESS");
  await role.selectOption("editor");
  await status.selectOption("inactive");
  const sentinel = page.getByRole("row").filter({ hasText: longEmail });
  await expect(sentinel).toBeVisible();
  await expect(summary).toHaveText(totals);
  await role.selectOption("admin");
  await expect(page.getByText("No users match your filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(search).toHaveValue("");
  await expect(role).toHaveValue("");
  await expect(status).toHaveValue("");
  await expect(page.getByRole("status").filter({ hasText: /Showing 20 of/ })).toBeVisible();

  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 720], [768, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole("heading", { name: "Users", exact: true })).toBeVisible();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Users overflows at " + width);
    if (width >= 1280) {
      const dimensions = await Promise.all([search, role, status].map(control => control.boundingBox()));
      for (const [index, target] of [240, 140, 130].entries()) {
        assert.ok(Math.abs(dimensions[index].width - target) <= 4 && Math.abs(dimensions[index].height - 36) <= 2);
      }
      assert.equal(new Set(dimensions.map(rect => Math.round(rect.y))).size, 1);
    }
    if (width === 1440) await capture("desktop-users-en");
    const add = page.getByRole("button", { name: "Add user" });
    await add.click();
    const dialog = page.getByRole("dialog", { name: "Add user" });
    await expect(dialog.getByRole("button", { name: "Create user" })).toBeInViewport();
    await expect(dialog.getByRole("heading", { name: "Add user" })).toBeInViewport();
    await expect(dialog.getByLabel("Full name")).toBeFocused();
    const geometry = await dialog.evaluate(element => ({
      top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom,
      closeWidth: element.querySelector(".cms-dialog-head button").getBoundingClientRect().width,
    }));
    assert.ok(geometry.top >= 0 && geometry.bottom <= height && geometry.closeWidth <= 34, JSON.stringify(geometry));
    if (width === 1366) await capture("laptop-add-user-en");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(add).toBeFocused();
  }

  await page.getByRole("group", { name: "Interface language" }).getByRole("button", { name: "ID" }).click();
  await expect(page.getByRole("heading", { name: "Pengguna", exact: true })).toBeVisible();
  await expect(page.getByPlaceholder("Cari nama atau email...")).toBeVisible();
  await capture("mobile-users-id");
  await page.getByRole("button", { name: "Tambah pengguna" }).click();
  const mobileAdd = page.getByRole("dialog", { name: "Tambah pengguna" });
  await expect(mobileAdd.getByRole("button", { name: "Buat pengguna" })).toBeInViewport();
  await expect(mobileAdd.getByRole("radio", { name: /^Editor/ })).toBeChecked();
  await capture("mobile-add-user-id");
  await mobileAdd.getByRole("button", { name: "Batal" }).click();
  await expect(mobileAdd).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("group", { name: "Bahasa antarmuka" }).getByRole("button", { name: "EN" }).click();
  await expect(page.getByRole("heading", { name: "Users", exact: true })).toBeVisible();
  await search.fill(adminEmail);
  const own = page.getByRole("row").filter({ hasText: adminEmail });
  await expect(own.getByText("You", { exact: true })).toBeVisible();
  const ownTrigger = own.getByRole("button", { name: /^Actions for/ });
  await ownTrigger.press("ArrowDown");
  const ownEdit = own.getByRole("menuitem", { name: "Edit user" });
  await expect(ownEdit).toBeFocused();
  await expect(own.getByRole("menuitem")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(ownTrigger).toBeFocused();
  await ownTrigger.click();
  await ownEdit.click();
  const ownForm = page.getByRole("dialog", { name: "Edit user" });
  await expect(ownForm.getByRole("radio", { name: /^Administrator/ })).toBeDisabled();
  await expect(ownForm.getByLabel("Email")).toHaveAttribute("readonly", "");
  await ownForm.getByRole("button", { name: "Cancel" }).click();
  await expect(ownForm).toHaveCount(0);

  await search.fill(longEmail);
  const trigger = sentinel.getByRole("button", { name: /^Actions for/ });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const activateAction = sentinel.getByRole("menuitem", { name: "Activate user" });
  await page.keyboard.press("End");
  await expect(activateAction).toBeFocused();
  await page.getByRole("heading", { name: "Users", exact: true }).click();
  await expect(activateAction).toBeHidden();
  await trigger.click();
  await activateAction.click();
  const activation = page.getByRole("dialog", { name: "Activate user?" });
  await expect(activation.getByRole("button", { name: "Cancel" })).toBeFocused();
  await activation.getByRole("button", { name: "Activate user" }).click();
  await expect(page.getByText("User activated.", { exact: true })).toBeVisible();
  await expect(summary).toHaveText([totals[0], String(baseline + 21), "00"]);
  await expect(sentinel.getByText("Active", { exact: true })).toBeVisible();

  await trigger.click();
  await sentinel.getByRole("menuitem", { name: "Edit user" }).click();
  const edit = page.getByRole("dialog", { name: "Edit user" });
  await expect(edit.locator('input[type="password"]')).toHaveCount(0);
  await edit.getByLabel("Full name").fill("Pagination sentinel updated");
  await edit.getByRole("radio", { name: /^Administrator/ }).check();
  await capture("desktop-edit-user-en");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("User information updated.", { exact: true })).toBeVisible();
  await expect(sentinel).toContainText("Pagination sentinel updated");
  await expect(sentinel).toContainText("Administrator");
  await page.setViewportSize({ width: 390, height: 844 });
  await trigger.click();
  await sentinel.getByRole("menuitem", { name: "Reset password" }).click();
  const reset = page.getByRole("dialog", { name: "Reset password" });
  await expect(reset.getByText(longEmail, { exact: true })).toBeInViewport();
  await expect(reset.getByLabel("New password", { exact: true })).toBeFocused();
  await capture("mobile-reset-password-en");
  await reset.getByRole("button", { name: "Cancel" }).click();
  await expect(reset).toHaveCount(0);
  await trigger.click();
  await sentinel.getByRole("menuitem", { name: "Deactivate user" }).click();
  const deactivate = page.getByRole("dialog", { name: "Deactivate user?" });
  await expect(deactivate.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expect(deactivate.getByText("Pagination sentinel updated", { exact: true })).toBeVisible();
  await capture("mobile-deactivate-user-en");
  await deactivate.getByRole("button", { name: "Deactivate user", exact: true }).click();
  await expect(page.getByText("User deactivated.", { exact: true })).toBeVisible();
  await expect(summary).toHaveText(totals);
  await expect(sentinel.getByText("Inactive", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log("PASS User Management counts, pagination, combined filters, keyboard actions, role editing, activation, localization and six responsive viewports");
}

async function verifyMyAccount({ page, origin, adminEmail, adminPassword, otherSession, api, db }) {
  const captures = process.env.CMS_ACCOUNT_SCREENSHOTS;
  if (captures) await mkdir(captures, { recursive: true });
  const capture = async name => {
    if (captures) await page.screenshot({
      path: join(captures, name + ".png"), animations: "disabled", style: "nextjs-portal{display:none!important}",
      fullPage: name === "mobile-account-id",
    });
  };
  const accountId = (await db.user.findUniqueOrThrow({ where: { email: adminEmail }, select: { id: true } })).id;
  await page.goto(origin + "/cms/account");
  const profile = page.locator(".cms-account-profile");
  const security = page.locator(".cms-account-security");
  const sessions = page.locator(".cms-account-sessions");
  const current = security.getByLabel("Current password", { exact: true });
  const newPassword = security.getByLabel("New password", { exact: true });
  const confirmation = security.getByLabel("Confirm new password", { exact: true });
  const save = security.getByRole("button", { name: "Save password" });
  await expect(profile.getByText(adminEmail, { exact: true })).toBeVisible();
  await expect(profile.getByText("Administrator", { exact: true })).toBeVisible();
  await expect(profile.getByText("Active", { exact: true })).toBeVisible();
  await expect(profile.locator(".cms-account-profile-identity .cms-user-avatar")).toHaveText("CA");
  await expect(current).toHaveAttribute("autocomplete", "current-password");
  await expect(newPassword).toHaveAttribute("autocomplete", "new-password");
  await expect(confirmation).toHaveAttribute("autocomplete", "new-password");
  await expect(save).toBeDisabled();
  await expect(security.getByRole("alert")).toHaveCount(0);

  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 720], [820, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const [left, right, lower] = await Promise.all([profile, security, sessions].map(card => card.boundingBox()));
    const identity = await profile.evaluate(card => {
      const box = selector => card.querySelector(selector).getBoundingClientRect();
      const avatar = card.querySelector(".cms-account-profile-identity .cms-user-avatar");
      const bounds = avatar.getBoundingClientRect();
      const center = rect => rect.left + rect.width / 2;
      const middle = center(box(".cms-account-profile-identity"));
      const name = box(".cms-account-profile-identity strong");
      const email = box(".cms-account-profile-identity small");
      const role = box(".cms-account-role");
      return {
        width: bounds.width, height: bounds.height,
        round: getComputedStyle(avatar).borderRadius === "50%",
        accent: getComputedStyle(avatar).color === "rgb(230, 240, 0)",
        centered: [bounds, name, email, role].every(rect => Math.abs(center(rect) - middle) <= 1),
        stacked: bounds.bottom <= name.top && name.bottom <= email.top + 1 && email.bottom <= role.top,
        compactRole: role.width <= card.querySelector(".cms-account-role").scrollWidth + 2 &&
          role.width < box(".cms-account-profile-identity").width * .7,
      };
    });
    assert.deepEqual(identity, { width: 68, height: 68, round: true, accent: true, centered: true, stacked: true, compactRole: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Account overflows at " + width);
    if (width >= 1280) {
      assert.ok(Math.abs(left.y - right.y) < 3 && Math.abs(left.x - lower.x) < 3);
      assert.ok(Math.abs(left.width / (left.width + right.width) - 0.4) < 0.02);
      const bottom = Math.max(lower.y + lower.height, right.y + right.height);
      assert.ok(bottom <= height, "Account bottom at " + width + "×" + height + " was " + bottom);
      await expect(save).toBeInViewport();
    } else {
      assert.ok(left.y < right.y && right.y < lower.y);
      assert.ok(Math.abs(left.x - right.x) < 3 && Math.abs(right.x - lower.x) < 3);
    }
    if (width === 1440) await capture("desktop-account-en");
    if (width === 390) {
      await page.getByRole("group", { name: "Interface language" }).getByRole("button", { name: "ID" }).click();
      await expect(page.getByRole("heading", { name: "Akun saya", exact: true })).toBeVisible();
      await expect(security.getByLabel("Kata sandi saat ini", { exact: true })).toBeVisible();
      await capture("mobile-account-id");
      await page.getByRole("group", { name: "Bahasa antarmuka" }).getByRole("button", { name: "EN" }).click();
    }
  }

  await page.setViewportSize({ width: 900, height: 820 });
  const expand = page.getByRole("button", { name: "Expand sidebar" });
  if (await expand.isVisible()) await expand.click();
  await expect.poll(async () => (await security.boundingBox()).y - (await profile.boundingBox()).y).toBeGreaterThan(3);
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect.poll(async () => Math.abs((await security.boundingBox()).y - (await profile.boundingBox()).y)).toBeLessThan(3);
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await page.setViewportSize({ width: 1440, height: 900 });

  const editorEmail = "long.test.identity.for.responsive.account.verification@example.invalid";
  const editorPassword = "isolated editor verification";
  const editorName = "Ruang Produksi TERANG dari Tim Editorial";
  assert.equal((await api("admin/users", "POST", { name: editorName, email: editorEmail, role: "editor", password: editorPassword })).status(), 201);
  const browser = page.context().browser();
  const editor = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const logIn = (context, email, password) => context.request.post(origin + "/api/cms/auth/login", {
    headers: { Origin: origin }, data: { email, password }, timeout: 60_000,
  });
  const me = context => context.request.get(origin + "/api/cms/auth/me");
  try {
    assert.equal((await logIn(editor, editorEmail, editorPassword)).status(), 200);
    await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const editorPage = await editor.newPage();
    await editorPage.goto(origin + "/cms/account");
    const card = editorPage.locator(".cms-account-profile");
    await expect(card.getByText(editorName, { exact: true })).toBeVisible();
    await expect(card.getByText(editorEmail, { exact: true })).toBeVisible();
    await expect(card.getByText("Editor", { exact: true })).toBeVisible();
    await expect(card.locator(".cms-account-profile-identity .cms-user-avatar")).toHaveText("RE");
    assert.ok(await editorPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally {
    await editor.close();
  }

  await current.focus();
  await current.press("Tab");
  await expect(security.getByText("Enter your current password.", { exact: true })).toBeVisible();
  await current.fill("incorrect password");
  await newPassword.fill("12345");
  await newPassword.press("Tab");
  await expect(security.getByText("Use 6–64 characters.", { exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  const replacement = "😀".repeat(64);
  await newPassword.fill(replacement);
  await confirmation.fill("mismatch");
  await confirmation.press("Tab");
  await expect(security.getByText("Passwords do not match.", { exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  await capture("desktop-password-validation-en");
  await confirmation.fill(replacement);
  await save.click();
  await expect(security.getByText("The current password is incorrect.", { exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  await current.fill(adminPassword);

  await security.getByRole("button", { name: "Show current password", exact: true }).click();
  await expect(current).toHaveAttribute("type", "text");
  await expect(newPassword).toHaveAttribute("type", "password");
  await security.getByRole("button", { name: "Show new password", exact: true }).click();
  await expect(newPassword).toHaveAttribute("type", "text");
  await expect(confirmation).toHaveAttribute("type", "password");
  await security.getByRole("button", { name: "Show password confirmation", exact: true }).click();
  await expect(confirmation).toHaveAttribute("type", "text");

  const path = "**/api/cms/auth/password";
  await page.route(path, route => route.fulfill({ status: 503, json: { success: false, error: { code: "INTERNAL_ERROR" } } }), { times: 1 });
  await save.click();
  await expect(security.getByRole("alert").filter({ hasText: "Something went wrong. Try again." })).toBeVisible();
  await expect(save).toBeEnabled();
  let passwordRequests = 0;
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route(path, async route => { passwordRequests++; await pending; await route.continue(); });
  try {
    await save.click();
    await expect(security.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await security.locator("form").evaluate(form => form.requestSubmit());
    await expect.poll(() => passwordRequests).toBe(1);
  } finally {
    release();
  }
  await expect(page.locator(".cms-asset-toast").getByRole("status")).toHaveText("Password changed.");
  await page.unroute(path);
  for (const input of [current, newPassword, confirmation]) {
    await expect(input).toHaveValue("");
    await expect(input).toHaveAttribute("type", "password");
  }
  await expect(save).toBeDisabled();
  await expect(page).toHaveURL(origin + "/cms/account");
  assert.equal((await me(page.context())).status(), 200);
  assert.equal((await me(otherSession)).status(), 401);

  const sessionCount = () => db.session.count({ where: { userId: accountId, revokedAt: null } });
  const peer = await browser.newContext();
  const peerTwo = await browser.newContext();
  try {
    assert.equal((await logIn(peer, adminEmail, replacement)).status(), 200);
    const currentAction = sessions.getByRole("button", { name: "Sign out", exact: true });
    await currentAction.press("Enter");
    const currentDialog = page.getByRole("dialog", { name: "Sign out?", exact: true });
    await expect(currentDialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expect(currentDialog.getByRole("button", { name: "Sign out", exact: true })).toHaveClass("cms-primary");
    await page.keyboard.press("Shift+Tab");
    await expect(currentDialog.getByRole("button", { name: "Close" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(currentDialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await capture("desktop-current-logout-en");
    await page.keyboard.press("Escape");
    await expect(currentDialog).toHaveCount(0);
    await expect(currentAction).toBeFocused();
    assert.equal(await sessionCount(), 2);
    await currentAction.click();
    await page.route("**/api/cms/auth/logout", route => route.fulfill({ status: 503, json: { success: false, error: { code: "INTERNAL_ERROR" } } }), { times: 1 });
    const currentConfirm = currentDialog.getByRole("button", { name: "Sign out", exact: true });
    await currentConfirm.click();
    await expect(currentDialog.getByRole("alert")).toContainText("Something went wrong");
    assert.equal(await sessionCount(), 2);
    await currentConfirm.click();
    await page.waitForURL("**/cms/login");
    assert.equal((await me(page.context())).status(), 401);
    assert.equal((await me(peer)).status(), 200);
    assert.equal(await sessionCount(), 1);

    assert.equal((await logIn(page.context(), adminEmail, replacement)).status(), 200);
    assert.equal((await logIn(peerTwo, adminEmail, replacement)).status(), 200);
    await page.goto(origin + "/cms/account");
    await page.getByRole("group", { name: "Interface language" }).getByRole("button", { name: "ID" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    const allAction = sessions.getByRole("button", { name: "Keluar dari semua sesi", exact: true });
    await allAction.click();
    const allDialog = page.getByRole("dialog", { name: "Keluar dari semua sesi?", exact: true });
    const cancel = allDialog.getByRole("button", { name: "Batal", exact: true });
    await expect(cancel).toBeFocused();
    await capture("mobile-all-logout-id");
    await cancel.click();
    await expect(allAction).toBeFocused();
    assert.equal(await sessionCount(), 3);
    await allAction.click();
    const allConfirm = allDialog.getByRole("button", { name: "Keluar semua sesi", exact: true });
    await expect(allConfirm).toHaveClass("cms-destructive");
    const allPath = "**/api/cms/auth/logout-all";
    await page.route(allPath, route => route.fulfill({ status: 503, json: { success: false, error: { code: "INTERNAL_ERROR", message: "Layanan tidak tersedia." } } }), { times: 1 });
    await allConfirm.click();
    await expect(allDialog.getByRole("alert")).toContainText("Layanan tidak tersedia.");
    assert.equal(await sessionCount(), 3);
    let logoutRequests = 0;
    let releaseLogout;
    const pendingLogout = new Promise(resolve => { releaseLogout = resolve; });
    await page.route(allPath, async route => { logoutRequests++; await pendingLogout; await route.continue(); });
    try {
      await allConfirm.click();
      await expect(allDialog.getByRole("button", { name: "Memproses…" })).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(allDialog).toBeVisible();
      await expect.poll(() => logoutRequests).toBe(1);
    } finally {
      releaseLogout();
    }
    await page.waitForURL("**/cms/login");
    await expect(page.getByRole("heading", { name: "Selamat datang." })).toBeVisible();
    assert.equal(await sessionCount(), 0);
    for (const context of [page.context(), peer, peerTwo]) assert.equal((await me(context)).status(), 401);
  } finally {
    await peer.close();
    await peerTwo.close();
  }
  console.log("PASS My Account six viewports, sidebar widths, both locales and roles, inline password validation and visibility, duplicate-submit protection, password change, and both session confirmations");
}

await runIsolatedRegression(async ({ request, origin, adminEmail, adminPassword, token, mail, db }) => {
  const browser = await chromium.launch({
    ignoreDefaultArgs: process.argv.includes("--visual-restoration-only") ? ["--hide-scrollbars"] : undefined,
    executablePath: process.env.CMS_TEST_BROWSER || undefined,
    headless: true,
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      const directory = process.env.CMS_TEST_FONT_DIR;
      if (directory && url.origin === "https://fonts.googleapis.com") {
        return route.fulfill({ path: join(directory, "google-fonts.css"), contentType: "text/css" });
      }
      if (directory && url.origin === "https://fonts.gstatic.com") {
        return route.fulfill({ path: join(directory, basename(url.pathname)), headers: { "access-control-allow-origin": "*", "content-type": "font/woff2" } });
      }
      return route.abort();
    });
    const page = await context.newPage();
    const browserErrors = [];
    page.on("pageerror", error => browserErrors.push(error.message));
    page.on("console", message => {
      if (["error", "warning"].includes(message.type()) && /hydrat|server rendered/i.test(message.text())) browserErrors.push(message.text());
    });
    page.setDefaultTimeout(60_000);
    if (["--pending-actions-only", "--users-only", "--responsive-collections-only"].some(flag => process.argv.includes(flag))) {
      page.setDefaultNavigationTimeout(120_000);
    }
    await page.goto(origin + "/cms", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForURL("**/cms/login");
    const auth = await page.request.post(origin + "/api/cms/auth/login", {
      headers: { Origin: "https://unrelated.invalid" },
      data: { email: adminEmail, password: adminPassword },
      timeout: 90_000,
    });
    assert.equal(auth.status(), 403);
    await page.getByRole("textbox", { name: "Email" }).fill(adminEmail);
    await page.getByLabel("Kata sandi", { exact: true }).fill(adminPassword);
    const [login] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === "/api/cms/auth/login"),
      page.getByRole("button", { name: "Masuk", exact: true }).click(),
    ]);
    assert.equal(login.status(), 200);
    const otherSession = await browser.newContext();
    const independentLogin = await otherSession.request.post(origin + "/api/cms/auth/login", {
      headers: { Origin: origin }, data: { email: adminEmail, password: adminPassword },
      timeout: 90_000,
    });
    assert.equal(independentLogin.status(), 200);
    const loginPayload = await independentLogin.json();
    assert.equal("accessToken" in loginPayload.data, false);
    assert.equal("refreshToken" in loginPayload.data, false);
    await page.getByRole("heading", { name: "Ringkasan", exact: true }).waitFor({ timeout: 60_000 });
    const cookies = await context.cookies();
    assert.ok(cookies.some(cookie => cookie.name === "terang-cms" && cookie.httpOnly && cookie.sameSite === "Lax"));
    await page.getByRole("group", { name: "Bahasa antarmuka" }).getByRole("button", { name: "EN" }).click();
    await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => /token|credential/i.test(key))), false);
    console.log("PASS login, protected redirect, CSRF, HttpOnly session and language restoration");

    const api = (path, method = "GET", data) => page.request.fetch(origin + "/api/cms/" + path, {
      method, data, headers: { Origin: origin },
    });
    if (process.argv.includes("--interaction-focus-only")) {
      await verifyInteractionFocus({ page, origin, db });
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--interaction-terminology-only") || process.argv.includes("--terminology-only")) {
      if (process.argv.includes("--interaction-terminology-only")) await verifyStandardConfirmationScroll({ page, origin });
      if (process.env.CMS_SCROLL_BASELINE !== "1") {
        if (process.argv.includes("--interaction-terminology-only")) await verifyNestedConfirmationScroll({ page, origin });
        await verifyPublicationTerminology({ page, origin, db });
      }
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--collection-inline-only")) {
      try {
        await verifyCollectionInlineRefinements({ page, origin, db });
        assert.deepEqual(browserErrors, []);
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await context.unrouteAll({ behavior: "ignoreErrors" });
      }
      return;
    }
    if (process.argv.includes("--targeted-visual-only")) {
      try {
        await verifyTargetedVisualFixes({ page, origin, db });
        assert.deepEqual(browserErrors, []);
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await context.unrouteAll({ behavior: "ignoreErrors" });
      }
      return;
    }
    if (process.argv.includes("--pending-actions-only")) {
      try {
        await verifyPendingActions({ page, origin, adminPassword });
        assert.deepEqual(browserErrors, []);
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await context.unrouteAll({ behavior: "ignoreErrors" });
      }
      return;
    }
    if (process.argv.includes("--workspace-states-only")) {
      try {
        await verifyWorkspaceStates({ page, origin, api });
        assert.deepEqual(browserErrors, []);
      } finally {
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await context.unrouteAll({ behavior: "ignoreErrors" });
      }
      return;
    }
    if (process.argv.includes("--skeleton-only")) {
      await verifySkeletonLoading(page, origin);
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--responsive-collections-only")) {
      await verifyResponsiveCollections({ page, origin, db });
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--navigation-only")) {
      await verifyShell(page, origin);
      await verifyResponsiveNavigation({ page, origin, api });
      await verifyNavigationDrawerMotion(page, origin);
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--visual-restoration-only")) {
      await verifyShell(page, origin, true);
      await verifyMyAccount({ page, origin, adminEmail, adminPassword, otherSession, api, db });
      await otherSession.close();
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--shell-only")) {
      await verifyShell(page, origin);
      await verifyShellRoutes({ page, origin, api });
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--account-only")) {
      await verifyMyAccount({ page, origin, adminEmail, adminPassword, otherSession, api, db });
      await otherSession.close();
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--users-only")) {
      await verifyUserManagement({ page, origin, adminEmail, db });
      await verifyDirectOnboarding({ page, origin, db, mail, browser });
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--direct-onboarding-only")) {
      await verifyDirectOnboarding({ page, origin, db, mail, browser });
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--content-workspace-only")) {
      await verifyContentWorkspace({ page, origin, api, mail });
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (process.argv.includes("--overview-retry-only")) {
      await verifyOverviewRetry({ page, origin, db });
      assert.deepEqual(browserErrors, []);
      return;
    }
    if (!process.argv.includes("--core-only")) {
      await page.locator(".cms-topbar").getByRole("button", { name: "Collapse sidebar" }).click();
      await page.locator(".cms-topbar").getByRole("button", { name: "Expand sidebar" }).click();
      await verifyShell(page, origin);
      assert.deepEqual(browserErrors, []);

      if (process.argv.includes("--overview-only")) {
        await verifyOverview({ page, origin, api, db, mail });
        await verifyOverviewRetry({ page, origin, db });
        assert.deepEqual(browserErrors, []);
        return;
      }
      const mediaAndUsersOnly = process.argv.includes("--media-users-only");
      if (!mediaAndUsersOnly) await verifyRecovery({ page, origin, db });
      await verifyMobileMediaAndUsers({ page, origin, api, mail, db });
      if (mediaAndUsersOnly || process.argv.includes("--recovery-only")) return;
    }
    await page.goto(origin + "/cms");
    const sidebar = page.locator(".cms-sidebar");
    const expanded = await sidebar.boundingBox();
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect.poll(async () => (await sidebar.boundingBox()).width).toBeLessThan(expanded.width);
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    for (const resource of ["services", "projects", "gallery", "media"]) {
      const actual = (await (await api("admin/" + resource)).json());
      await expect(page.locator(`a.cms-overview-metric[href="/cms/${resource}"] .cms-count`)).toHaveText(String(actual.meta?.pagination?.total ?? actual.data.length));
    }
    await expect(page.getByRole("link", { name: "Edit page content" })).toBeVisible();
    const colors = await page.locator(".cms").evaluate(element => {
      const style = getComputedStyle(element);
      return ["--base", "--accent", "--ink", "--muted"].map(name => style.getPropertyValue(name).trim().toLowerCase());
    });
    assert.deepEqual(colors, ["#111", "#e6f000", "#f4f2ed", "#a3a3a3"]);
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect.poll(async () => (await sidebar.boundingBox()).width).toBeLessThan(100);
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expect.poll(async () => (await sidebar.boundingBox()).width).toBeGreaterThan(100);
    await page.setViewportSize({ width: 1440, height: 950 });
    assert.ok((await Promise.all(Array.from({ length: 6 }, () => api("auth/me")))).every(response => response.ok()));
    console.log("PASS live dashboard totals, quick actions, sidebar collapse and concurrent session access");
    for (const locale of ["id", "en"]) {
      const legacy = await db.staticContent.findUniqueOrThrow({ where: { locale } });
      const original = structuredClone(legacy.published);
      delete original.hero.headingLine1;
      delete original.hero.headingLine2;
      await db.staticContent.update({ where: { locale }, data: { draft: original, published: original } });
      await db.contentVersion.update({ where: { locale_version: { locale, version: legacy.publishedVersion } }, data: { content: original } });
      const initial = (await (await api("admin/content/" + locale)).json()).data;
      assert.equal(initial.draft.hero.headingLine1, "WE SHAPE");
      const heading = locale === "id" ? "CAHAYA TERANG" : "BRIGHT LIGHT";
      const patched = await api("admin/content/" + locale, "PATCH", { baseVersion: initial.status.draftVersion, content: { hero: { ...initial.draft.hero, headingLine1: heading } } });
      assert.equal(patched.status(), 200);
      const stale = await api("admin/content/" + locale, "PATCH", { baseVersion: initial.status.draftVersion, content: { hero: initial.draft.hero } });
      assert.equal(stale.status(), 409);
      assert.equal((await api("preview", "POST", { locale })).status(), 200);
      const previewPage = await context.newPage();
      await previewPage.goto(origin + "/" + locale + "?cmsPreview=1", { waitUntil: "domcontentloaded", timeout: 90_000 });
      assert.match(await previewPage.locator("#hero-title").innerText(), new RegExp(heading));
      await expect(previewPage.locator(".project-gallery__arrow--next")).toBeEnabled({ timeout: 60_000 });
      for (const width of [1440, 1024, 768, 390]) {
        await previewPage.setViewportSize({ width, height: 900 });
        await expect.poll(() => previewPage.locator("[data-fit-title]").first().evaluate(el => {
          const text = el.getBoundingClientRect(), line = el.parentElement.getBoundingClientRect();
          return Math.max(text.right - line.right, text.right - innerWidth);
        }), { message: "Hero text overflow at " + locale + "/" + width }).toBeLessThanOrEqual(1);
      }
      await previewPage.close();
      const publicContext = await browser.newContext();
      await publicContext.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const publicPage = await publicContext.newPage();
      await publicPage.goto(origin + "/" + locale, { waitUntil: "domcontentloaded" });
      assert.doesNotMatch(await publicPage.locator("#hero-title").innerText(), new RegExp(heading));
      const version = (await patched.json()).data.draftVersion;
      assert.equal((await api("admin/content/" + locale + "/publish", "POST", { baseVersion: version })).status(), 200);
      await publicPage.reload();
      assert.match(await publicPage.locator("#hero-title").innerText(), new RegExp(heading));
      await publicContext.close();
    }
    console.log("PASS ID/EN save, stale writes, authenticated preview, public isolation and publication");

    await page.goto(origin + "/cms/content?section=hero");
    await page.locator('input[name="hero.headingLine1"]').waitFor();
    await page.locator('input[name="hero.headingLine1"]').fill("LOCAL INPUT");
    const contentLanguage = page.getByRole("group", { name: "Content language" });
    await contentLanguage.getByRole("button", { name: "EN" }).click();
    await page.locator('input[name="hero.headingLine1"]').waitFor();
    await contentLanguage.getByRole("button", { name: "ID" }).click();
    assert.equal(await page.locator('input[name="hero.headingLine1"]').inputValue(), "LOCAL INPUT");
    await page.getByRole("button", { name: "Discard edits" }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    const firstLine = page.locator('input[name="hero.headingLine1"]');
    await firstLine.fill("SAVED TITLE");
    const currentDraft = (await (await api("admin/content/id")).json()).data;
    const competing = { ...currentDraft.draft.hero, headingLine2: "SECOND LINE" };
    assert.equal((await api("admin/content/id", "PATCH", { baseVersion: currentDraft.status.draftVersion, content: { hero: competing } })).status(), 200);
    page.once("dialog", dialog => dialog.dismiss());
    await page.getByRole("link", { name: "Back to page content" }).click();
    await expect(firstLine).toHaveValue("SAVED TITLE");
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.getByRole("button", { name: "Load latest version" }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.locator('input[name="hero.headingLine2"]')).toHaveValue("SECOND LINE");
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.getByRole("button", { name: "Discard draft" }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(firstLine).toHaveValue("CAHAYA TERANG");
    console.log("PASS unsaved navigation guard, conflicting edits, merge, save and discard in editor");
    for (const width of [1440, 1024, 390, 320]) {
      await page.setViewportSize({ width, height: 850 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    }
    await page.getByRole("button", { name: "Open navigation" }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Open navigation" }).evaluate(element => element === document.activeElement), true);
    console.log("PASS desktop, tablet and mobile editor layout, bilingual buffers and keyboard drawer focus");

    const seeded = (await (await api("admin/services")).json()).data;
    const upload = await page.request.post(origin + "/api/cms/admin/media", {
      headers: { Origin: origin },
      multipart: { folder: "services", file: { name: "cahaya-光.webp", mimeType: "image/webp", buffer: await readFile(new URL("../public/assets/hero/terang-hero-placeholder-desktop.webp", import.meta.url)) } },
    });
    assert.equal(upload.status(), 201);
    const media = (await upload.json()).data;
    assert.equal(media.originalFilename, "cahaya-光.webp");
    assert.equal((await (await api("admin/media?search=" + encodeURIComponent("光"))).json()).data[0].id, media.id);
    const service = await api("admin/services", "POST", { mediaId: media.id, translations: seeded[0].translations });
    assert.equal(service.status(), 201);
    const item = (await service.json()).data;
    assert.equal((await api("admin/media/" + media.id, "DELETE")).status(), 409);
    assert.equal((await api("admin/services/reorder", "PATCH", { orderedIds: [item.id, ...seeded.map(entry => entry.id)] })).status(), 200);
    const publicServices = await request("/api/v1/services?locale=en", { token });
    assert.equal(publicServices.body.data.items[0].imageUrl, media.url);
    assert.equal((await api("admin/services/" + item.id, "PUT", { mediaId: null })).status(), 200);
    assert.equal((await api("admin/media/" + media.id, "DELETE")).status(), 200);
    assert.equal((await api("admin/services/" + item.id, "DELETE")).status(), 200);
    console.log("PASS media filename search, service CRUD/reorder, public service image and media integrity");

    await page.setViewportSize({ width: 1440, height: 950 });
    await page.goto(origin + "/cms/media?upload=1");
    const buffer = await readFile(new URL("../public/assets/hero/terang-hero-placeholder-desktop.webp", import.meta.url));
    await page.getByLabel("Choose images").setInputFiles(["studio-a.webp", "studio-b.webp"].map(name => ({ name, mimeType: "image/webp", buffer })));
    await expect(page.getByText("Uploaded", { exact: true })).toHaveCount(2, { timeout: 30_000 });
    await page.getByLabel("Search media").fill("studio-b.webp");
    const searchResponse = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname === "/api/cms/admin/media" && url.searchParams.get("search") === "studio-b.webp";
    });
    await page.getByRole("button", { name: "Search", exact: true }).click();
    assert.equal((await searchResponse).status(), 200);
    await expect(page.locator(".cms-media-card")).toHaveCount(1);
    await page.locator(".cms-media-card").click();
    await expect(page.getByRole("dialog", { name: "studio-b.webp" })).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByText("No matching images.")).toBeVisible();
    console.log("PASS browser multiple uploads, search, details and deletion");

    await page.goto(origin + "/cms/services");
    await page.getByRole("row").nth(1).getByRole("button", { name: "Edit" }).click();
    const serviceForm = page.getByRole("dialog", { name: "Edit item" });
    await serviceForm.getByRole("button", { name: "Choose image" }).click();
    const servicePicker = page.getByRole("dialog", { name: "Choose image" });
    await servicePicker.getByLabel("Filter by folder").selectOption("gallery");
    await servicePicker.locator(".cms-media-card").filter({ hasText: "studio-a.webp" }).click();
    await servicePicker.getByRole("button", { name: "Use image" }).click();
    await serviceForm.getByRole("button", { name: "Save", exact: true }).click();
    await expect(serviceForm).toHaveCount(0);
    const landing = await context.newPage();
    await landing.goto(origin + "/id");
    const linked = (await (await api("admin/media?search=studio-a.webp")).json()).data[0];
    await expect(landing.locator(".services__image img").first()).toHaveAttribute("src", linked.url);
    await landing.close();

    await page.goto(origin + "/cms/gallery?new=1");
    const entry = page.getByRole("dialog", { name: "Add item" });
    for (const language of ["ID", "EN"]) {
      await entry.getByRole("button", { name: language, exact: true }).click();
      await entry.getByLabel("Title", { exact: true }).fill("Lighting " + language);
      await entry.getByLabel("Alternative text").fill("Stage under amber light");
    }
    await entry.getByRole("button", { name: "Choose image" }).click();
    await servicePicker.locator(".cms-media-card").first().click();
    await servicePicker.getByRole("button", { name: "Use image" }).click();
    await entry.getByRole("button", { name: "Save", exact: true }).click();
    const galleryCard = page.locator(".cms-panel").filter({ has: page.getByRole("heading", { name: "Lighting EN" }) });
    await galleryCard.getByRole("button", { name: "Unpublish" }).click();
    await expect(galleryCard.getByText("Unpublished", { exact: true })).toBeVisible();
    await galleryCard.getByRole("button", { name: "Edit" }).click();
    const galleryForm = page.getByRole("dialog", { name: "Edit item" });
    await galleryForm.getByLabel("Image position").fill("center top");
    await galleryForm.getByRole("button", { name: "Save", exact: true }).click();
    await expect(galleryForm).toHaveCount(0);
    await galleryCard.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(galleryCard).toHaveCount(0);
    console.log("PASS service image edit renders on public site, gallery CRUD and visibility");
    await page.goto(origin + "/cms/projects?new=1");
    const project = page.getByRole("dialog", { name: "Add item" });
    for (const language of ["ID", "EN"]) {
      await project.getByRole("button", { name: language, exact: true }).click();
      await project.getByLabel("Title", { exact: true }).fill("Studio " + language);
      await project.getByLabel("Category", { exact: true }).fill("Production");
      await project.getByLabel("Image alt text", { exact: true }).fill("Concert lighting");
    }
    await project.getByRole("button", { name: "Choose image" }).click();
    const picker = page.getByRole("dialog", { name: "Choose image" });
    await picker.locator(".cms-media-card").first().click();
    await picker.getByRole("button", { name: "Use image" }).click();
    await expect(project).toBeVisible();
    await project.getByLabel("Featured", { exact: true }).check();
    await project.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("cell", { name: "Studio EN" })).toBeVisible();
    await page.getByLabel("Filter by status").selectOption("featured");
    await expect(page.getByRole("row").filter({ hasText: "Studio EN" })).toContainText("Featured");
    await page.getByRole("button", { name: "Reorder", exact: true }).click();
    const last = page.locator("ol li").last();
    const finalName = await last.locator(".spread > span").innerText();
    await last.getByRole("button", { name: "Move up" }).click();
    await page.getByRole("button", { name: "Save order" }).click();
    await expect(page.locator("ol li")).toHaveCount(0);
    const ordered = (await (await api("admin/projects")).json()).data;
    assert.ok(finalName.includes(ordered.at(-2).translations.en.title));
    await page.goto(origin + "/cms/clients");
    await page.getByRole("button", { name: "Add item" }).click();
    const client = page.getByRole("dialog", { name: "Add item" });
    await client.getByLabel("Name", { exact: true }).fill("Studio client");
    await client.getByLabel("Alternative text").fill("Studio mark");
    await client.getByRole("button", { name: "Choose image" }).click();
    await picker.getByLabel("Filter by folder").selectOption("");
    await picker.locator(".cms-media-card").first().click();
    await picker.getByRole("button", { name: "Use image" }).click();
    await client.getByLabel("Approved").check();
    await client.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator("section.cms-panel").filter({ hasText: "Studio client" })).toContainText("Approved");
    await page.goto(origin + "/cms/testimonials?new=1");
    const testimonial = page.getByRole("dialog", { name: "Add item" });
    for (const [label, value] of [["Quote", "CMS-only testimonial"], ["Client name", "Studio client"], ["Role", "Producer"], ["Project name", "Studio project"]]) {
      await testimonial.getByLabel(label, { exact: true }).fill(value);
    }
    await testimonial.getByLabel("Approved").check();
    await testimonial.getByRole("button", { name: "Save", exact: true }).click();
    const review = page.getByRole("row").filter({ hasText: "Studio client" });
    await expect(review).toContainText("Approved");
    const publicLanding = await context.newPage();
    await publicLanding.goto(origin + "/en");
    assert.doesNotMatch(await publicLanding.locator("body").innerText(), /CMS-only testimonial/);
    await publicLanding.close();
    await review.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(review).toHaveCount(0);
    console.log("PASS project featured filter and reorder, client approval, CMS-only testimonial CRUD");
    await page.goto(origin + "/cms/seo");
    await page.getByRole("button", { name: "Open preview" }).click();
    await expect(page.frameLocator("iframe").locator("#hero-title")).toContainText("CAHAYA");
    await page.getByRole("button", { name: "Tablet", exact: true }).click();
    await expect(page.locator("iframe")).toHaveAttribute("width", "768");
    await page.goto(origin + "/cms/settings");
    await page.getByLabel("Phone", { exact: true }).fill("021 123456");
    await page.getByRole("button", { name: "Save settings" }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Website settings updated");
    console.log("PASS bilingual project create, nested media picker, preview iframe and website settings");

    await page.goto(origin + "/cms/seo");
    await page.getByRole("button", { name: "Version history" }).click();
    const history = page.getByRole("dialog", { name: "Version history" });
    await history.getByRole("button", { name: "Restore", exact: true }).last().click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(history).toHaveCount(0);
    const restored = (await (await api("admin/content/id")).json()).data;
    assert.equal(restored.draft.hero.headingLine1, "WE SHAPE");
    assert.equal(restored.published.hero.headingLine1, "CAHAYA TERANG");
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Published successfully");
    console.log("PASS legacy hero compatibility, version restore and explicit republication");
    await page.locator('input[name="seo.title"]').fill("Metadata studio ID");
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Published successfully");
    const seo = await context.newPage();
    await seo.goto(origin + "/id");
    await expect(seo).toHaveTitle("Metadata studio ID");
    await seo.close();
    console.log("PASS localized SEO saved, published and rendered as public metadata");

    await verifyDirectOnboarding({ page, origin, db, mail, browser });

    await page.goto(origin + "/cms/account");
    await page.getByRole("button", { name: "Sign out of all sessions" }).click();
    await page.getByRole("dialog", { name: "Sign out of all sessions?" }).getByRole("button", { name: "Sign out of all sessions", exact: true }).click();
    await page.waitForURL("**/cms/login");
    assert.equal((await api("admin/services")).status(), 401);
    assert.equal((await otherSession.request.get(origin + "/api/cms/auth/me")).status(), 401);
    await otherSession.close();
    assert.deepEqual(browserErrors, []);
    console.log("PASS global logout revokes CMS access");
  } finally {
    await browser.close();
  }
});
