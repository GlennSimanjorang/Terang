import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { chromium, expect as playwrightExpect } from "@playwright/test";
import { runIsolatedRegression } from "./content-regression.mjs";

const expect = playwrightExpect.configure({ timeout: 15_000 });

async function verifyShell(page, origin) {
  const sidebar = page.locator(".cms-sidebar");
  const topbar = page.locator(".cms-topbar");
  const language = topbar.getByRole("group", { name: "Interface language" });
  const profile = topbar.getByRole("button", { name: /^Account menu/ });
  for (const width of [1920, 1440, 1366, 1280, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 720 });
    await expect.poll(() => topbar.evaluate(element => element.getBoundingClientRect().height)).toBe(64);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await expect(language.getByRole("button", { name: "EN" })).toHaveAttribute("aria-pressed", "true");
    await profile.click();
    const account = topbar.getByRole("link", { name: "My Account", exact: true });
    await expect(profile).toHaveAttribute("aria-expanded", "true");
    await expect(account).toBeVisible();
    assert.ok(await account.evaluate(element => element.getBoundingClientRect().right <= innerWidth));
    await profile.press("Tab");
    await expect(account).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(profile).toBeFocused();
    await profile.click();
    await topbar.locator(".cms-breadcrumb").click();
    await expect(profile).toHaveAttribute("aria-expanded", "false");
    if (width >= 768) {
      await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(232);
      await expect(sidebar.locator("img.cms-brand-wordmark")).toBeVisible();
      await expect(sidebar.locator("img.cms-brand-wordmark")).toHaveAttribute("src", /logo-wordmark/);
      await topbar.getByRole("button", { name: "Collapse sidebar" }).click();
      await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().width)).toBe(72);
      await expect(sidebar.locator("img.cms-brand-icon")).toBeVisible();
      await expect(sidebar.locator("img.cms-brand-icon")).toHaveAttribute("src", /logo-icon/);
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
      if (width === 1366) {
        const navigation = sidebar.getByRole("navigation");
        assert.ok(await navigation.evaluate(el => el.scrollHeight > el.clientHeight));
        await navigation.getByRole("link", { name: "View website" }).focus();
        await expect(navigation.getByRole("link", { name: "View website" })).toBeInViewport();
      }
    } else {
      await expect(sidebar).toBeHidden();
      await topbar.getByRole("button", { name: "Open navigation" }).click();
      await expect(page.getByRole("dialog", { name: "Navigation" }).getByRole("link", { name: "Media Library" })).toBeVisible();
      await page.keyboard.press("Escape");
    }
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
  console.log("PASS 1920/1440/1366/1280/1024/768/390 shell, wordmark/icon, rail persistence, profile focus/dismissal and independent languages");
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

async function verifyOverview({ page, origin, api, db, mail }) {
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
  await expect(rows.filter({ hasText: "English" })).toContainText("Unpublished changes");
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
  assert.equal((await api("admin/users", "POST", { name: "Overview editor", email, role: "editor" })).status(), 201);
  const invite = new URL(mail.findLast(entry => entry.to === email).text.match(/https?:\/\/\S+/)[0]);
  const editor = await page.context().browser().newContext();
  try {
    const accepted = await editor.request.post(origin + "/api/cms/auth/accept-invite", {
      headers: { Origin: origin }, data: { token: invite.searchParams.get("token"), password: "isolated overview passphrase" },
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

async function verifyContentWorkspace({ page, origin, api, mail }) {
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
  await expect(toolbar).toContainText("Unpublished draft");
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
  assert.equal((await api("admin/users", "POST", { name: "Content editor", email, role: "editor" })).status(), 201);
  const invite = new URL(mail.findLast(entry => entry.to === email).text.match(/https?:\/\/\S+/)[0]);
  const editor = await page.context().browser().newContext({ viewport: { width: 1366, height: 900 } });
  try {
    await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const accepted = await editor.request.post(origin + "/api/cms/auth/accept-invite", {
      headers: { Origin: origin }, data: { token: invite.searchParams.get("token"), password: "isolated content editor passphrase" },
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

async function verifyMobileMediaAndUsers({ page, origin, api, mail, db }) {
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
  assert.equal((await api("admin/users", "POST", { name: "Verification account", email, role: "editor" })).status(), 201);
  await page.getByLabel("Filter by status").selectOption("invited");
  const row = page.getByRole("row").filter({ hasText: email });
  const sends = mail.filter(entry => entry.to === email).length;
  await row.getByRole("button", { name: "Resend invitation" }).click();
  await expect.poll(() => mail.filter(entry => entry.to === email).length).toBe(sends + 1);
  const invite = new URL(mail.findLast(entry => entry.to === email).text.match(/https?:\/\/\S+/)[0]);
  const newUser = await page.context().browser().newContext();
  try {
    const accepted = await newUser.request.post(origin + "/api/cms/auth/accept-invite", {
      headers: { Origin: origin }, data: { token: invite.searchParams.get("token"), password: "isolated verification passphrase" },
    });
    assert.equal(accepted.status(), 200);
    await page.getByLabel("Filter by status").selectOption("active");
    await row.getByRole("button", { name: "Edit" }).click();
    const edit = page.getByRole("dialog", { name: "Edit user" });
    await expect(edit).toBeVisible();
    await edit.getByRole("combobox", { name: /^Role/ }).selectOption("admin");
    await edit.getByRole("combobox", { name: /^Status/ }).selectOption("disabled");
    await edit.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(edit).toHaveCount(0);
    await page.getByLabel("Filter by role").selectOption("admin");
    await page.getByLabel("Filter by status").selectOption("disabled");
    await expect(row).toContainText("Disabled");
    assert.equal((await newUser.request.get(origin + "/api/cms/auth/me")).status(), 401);
    const saved = await db.user.findUniqueOrThrow({ where: { email } });
    assert.equal(saved.role, "admin");
    assert.equal(saved.status, "disabled");
  } finally { await newUser.close(); }
  console.log("PASS invitation resend, admin role/status change, filtering and immediate session revocation");
}

await runIsolatedRegression(async ({ request, origin, adminEmail, adminPassword, token, mail, db }) => {
  const browser = await chromium.launch({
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
    page.setDefaultTimeout(30_000);
    await page.goto(origin + "/cms", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForURL("**/cms/login");
    const auth = await page.request.post(origin + "/api/cms/auth/login", {
      headers: { Origin: "https://unrelated.invalid" },
      data: { email: adminEmail, password: adminPassword },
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
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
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
    await expect(page.getByRole("status")).toContainText("Locale published");
    console.log("PASS legacy hero compatibility, version restore and explicit republication");
    await page.locator('input[name="seo.title"]').fill("Metadata studio ID");
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Locale published");
    const seo = await context.newPage();
    await seo.goto(origin + "/id");
    await expect(seo).toHaveTitle("Metadata studio ID");
    await seo.close();
    console.log("PASS localized SEO saved, published and rendered as public metadata");

    const email = "cms-editor@example.invalid";
    await page.goto(origin + "/cms/users");
    await page.getByRole("button", { name: "Invite user" }).click();
    const inviteForm = page.getByRole("dialog");
    await inviteForm.getByLabel("Name", { exact: true }).fill("Studio editor");
    await inviteForm.getByLabel("Email").fill(email);
    await inviteForm.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByRole("row").filter({ hasText: email })).toContainText("Invited");
    const link = mail.findLast(message => message.to === email).text.match(/https?:\/\/\S+/)[0];
    const editor = await browser.newContext();
    await editor.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const editorPage = await editor.newPage();
    const inviteUrl = new URL(link);
    await editorPage.goto(origin + inviteUrl.pathname + inviteUrl.search);
    await editorPage.getByLabel("Kata sandi", { exact: true }).fill("temporary editor passphrase");
    await editorPage.getByLabel("Konfirmasi kata sandi").fill("temporary editor passphrase");
    await editorPage.getByRole("button", { name: "Simpan kata sandi" }).click();
    await expect(editorPage.getByRole("heading", { name: "Ringkasan" })).toBeVisible();
    await expect(editorPage.locator('nav a[href="/cms/users"]')).toHaveCount(0);
    await editorPage.goto(origin + "/cms/settings");
    await expect(editorPage).toHaveURL(origin + "/cms");
    await editorPage.goto(origin + "/cms/services");
    await expect(editorPage.getByRole("table")).toBeVisible();
    await expect(editorPage.getByRole("button", { name: "Hapus" })).toHaveCount(0);
    await editorPage.getByRole("button", { name: /^Menu akun/ }).click();
    await editorPage.locator("#cms-profile-actions").getByRole("link", { name: "Akun saya" }).click();
    await expect(editorPage).toHaveURL(origin + "/cms/account");
    const credential = "new temporary account password";
    await editorPage.locator('[name="currentPassword"]').fill("temporary editor passphrase");
    await editorPage.locator('[name="newPassword"]').fill(credential);
    await editorPage.locator('[name="confirm"]').fill(credential);
    await editorPage.getByRole("button", { name: "Simpan kata sandi" }).click();
    await expect(editorPage.getByRole("status")).toContainText("Kata sandi diperbarui");
    await editorPage.getByRole("button", { name: /^Menu akun/ }).click();
    await editorPage.locator("#cms-profile-actions").getByRole("button", { name: "Keluar", exact: true }).click();
    await editorPage.getByRole("link", { name: "Lupa kata sandi?" }).click();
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
    await editorPage.getByLabel("Kata sandi", { exact: true }).fill(replacement);
    await editorPage.getByLabel("Konfirmasi kata sandi").fill(replacement);
    await editorPage.getByRole("button", { name: "Simpan kata sandi" }).click();
    await editorPage.waitForURL("**/cms/login");
    await editorPage.getByLabel("Email").fill(email);
    await editorPage.getByLabel("Kata sandi", { exact: true }).fill(replacement);
    await editorPage.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(editorPage.getByRole("heading", { name: "Ringkasan" })).toBeVisible();
    const editorUser = await db.user.findUniqueOrThrow({ where: { email } });
    await db.session.updateMany({ where: { userId: editorUser.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await editorPage.goto(origin + "/cms/account");
    await editorPage.waitForURL("**/cms/login");
    await editor.close();
    console.log("PASS account password change, logout, forgot/reset via delivered email, login and session expiry");
    console.log("PASS invitation acceptance, editor navigation, direct route guard and action visibility");

    await page.goto(origin + "/cms/account");
    await page.getByRole("button", { name: "Sign out of all sessions" }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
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
