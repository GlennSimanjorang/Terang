import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, expect as playwrightExpect } from "@playwright/test";
import { runIsolatedRegression } from "./content-regression.mjs";

const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const expect = playwrightExpect.configure({ timeout: 45_000 });
const captureStyle = "nextjs-portal{display:none!important}";
const routes = {
  login: "/cms/login",
  forgot: "/cms/forgot-password",
  reset: "/cms/reset-password",
};

async function recordArtwork(browser, panel, destination) {
  const recorder = await browser.newPage();
  try {
    await recorder.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 576;
      canvas.height = 720;
      document.body.append(canvas);
      const ctx = canvas.getContext("2d");
      const stream = canvas.captureStream(12);
      const media = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8", videoBitsPerSecond: 1_800_000 });
      const chunks = [];
      media.ondataavailable = event => chunks.push(event.data);
      media.start();
      window.recording = {
        async paint(jpeg) {
          const image = new Image();
          image.src = "data:image/jpeg;base64," + jpeg;
          await image.decode();
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        },
        finish() {
          return new Promise(resolve => {
            media.onstop = () => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result.split(",")[1]);
              reader.readAsDataURL(new Blob(chunks, { type: "video/webm" }));
            };
            media.stop();
            for (const track of stream.getTracks()) track.stop();
          });
        },
      };
    });
    const end = performance.now() + 32_000;
    do {
      const frameStart = performance.now();
      const jpeg = await panel.screenshot({ type: "jpeg", quality: 72 });
      await recorder.evaluate(frame => window.recording.paint(frame), jpeg.toString("base64"));
      await delay(Math.max(0, 85 - (performance.now() - frameStart)));
    } while (performance.now() < end);
    const video = await recorder.evaluate(() => window.recording.finish());
    await writeFile(destination, Buffer.from(video, "base64"));
  } finally {
    await recorder.close();
  }
}

await runIsolatedRegression(async ({ request, origin, adminEmail, adminPassword, token, mail, db }) => {
  const browser = await chromium.launch({ executablePath: process.env.CMS_TEST_BROWSER || undefined, headless: true });
  try {
    const context = await browser.newContext({ viewport: desktop });
    context.setDefaultTimeout(60_000);
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      const fonts = process.env.CMS_TEST_FONT_DIR;
      if (fonts && url.origin === "https://fonts.googleapis.com") {
        return route.fulfill({ path: join(fonts, "google-fonts.css"), contentType: "text/css" });
      }
      if (fonts && url.origin === "https://fonts.gstatic.com") {
        return route.fulfill({ path: join(fonts, basename(url.pathname)), headers: { "access-control-allow-origin": "*", "content-type": "font/woff2" } });
      }
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const directory = process.env.CMS_AUTH_SCREENSHOTS;
    if (directory) await mkdir(directory, { recursive: true });
    const capture = name => directory && page.screenshot({
      path: join(directory, name + ".png"), animations: "disabled", style: captureStyle,
    });
    const go = path => page.goto(origin + path, { waitUntil: "domcontentloaded", timeout: 90_000 });
    const setLanguage = language => page.locator(".cms-interface-language").getByRole("button", { name: language, exact: true }).click();
    const heading = name => page.getByRole("heading", { name, exact: true });
    const editorial = page.locator(".cms-auth-editorial");
    const stage = page.locator(".cms-auth-stage");
    const form = page.locator(".cms-auth-content form");
    const button = name => page.getByRole("button", { name, exact: true });
    const emailField = () => page.getByLabel("Email", { exact: true });
    const primary = form.locator('[type="submit"]');

    await go(routes.login);
    await expect(heading("Selamat datang.")).toBeVisible();
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
    await setLanguage("EN");
    for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 720], [820, 900], [390, 844], [390, 420]]) {
      await page.setViewportSize({ width, height });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await primary.scrollIntoViewIfNeeded();
      await expect(primary).toBeInViewport();
      if (width > 860) {
        await expect(editorial).toBeVisible();
        const panel = await editorial.boundingBox();
        const right = await page.locator(".cms-auth-panel").boundingBox();
        assert.ok(Math.abs(panel.width - right.width) < 3);
        assert.ok((await form.boundingBox()).width <= 400);
        await expect(editorial.getByAltText("TERANG")).toHaveAttribute("src", /logo-wordmark/);
        assert.ok(await stage.evaluate(element => [...element.querySelectorAll(".cms-auth-kinetic span")]
          .every(line => line.getBoundingClientRect().right <= element.closest(".cms-auth-editorial").getBoundingClientRect().right)));
      } else {
        await expect(editorial).toBeHidden();
        await expect(page.locator(".cms-auth-mobile-brand")).toBeVisible();
        assert.equal(await stage.evaluate(node => node.getAnimations({ subtree: true }).length), 0);
      }
      if (width === desktop.width) await capture("desktop-login-en");
      if (width === mobile.width && height === mobile.height) {
        await setLanguage("ID");
        await capture("mobile-login-id");
      }
    }

    await page.setViewportSize(desktop);
    await setLanguage("EN");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(editorial).toBeVisible();
    await expect(button("Pause artwork motion")).toBeHidden();
    assert.equal(await stage.evaluate(node => node.getAnimations({ subtree: true }).length), 0);
    assert.equal(await page.locator(".cms-auth-content").evaluate(node => node.getAnimations().length), 0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await button("Pause artwork motion").click();
    const pausedTime = () => stage.evaluate(node => node.querySelector(".cms-auth-orbit-primary").getAnimations()[0].currentTime);
    await expect.poll(() => stage.evaluate(node => node.getAnimations({ subtree: true }).every(animation => animation.playState === "paused"))).toBe(true);
    const firstTime = await pausedTime();
    await delay(180);
    assert.equal(await pausedTime(), firstTime);
    const stageHandle = await stage.elementHandle();
    await page.getByRole("link", { name: "Forgot password?", exact: true }).click();
    await expect(heading("Forgot your password?")).toBeVisible();
    assert.ok(await stageHandle.evaluate(element => document.getElementById("cms-auth-artwork") === element));
    assert.equal(await pausedTime(), firstTime);
    await button("Resume artwork motion").click();
    await expect.poll(pausedTime).toBeGreaterThan(firstTime);
    await capture("desktop-forgot-en");
    await page.setViewportSize(mobile);
    await setLanguage("ID");
    await expect(heading("Lupa kata sandi?")).toBeVisible();
    assert.equal(new URL(page.url()).pathname, routes.forgot);
    await capture("mobile-forgot-id");
    await page.getByRole("link", { name: "Kembali ke halaman masuk" }).click();
    await expect(heading("Selamat datang.")).toBeVisible();
    await page.setViewportSize(desktop);
    await setLanguage("EN");
    await stage.evaluate(node => {
      for (const animation of node.getAnimations({ subtree: true })) animation.currentTime = 0;
    });
    const recording = directory && process.env.CMS_AUTH_RECORD === "1";
    if (recording) {
      const style = await page.addStyleTag({ content: captureStyle });
      try {
        await recordArtwork(browser, editorial, join(directory, "editorial-motion.webm"));
      } finally {
        await style.evaluate(node => node.remove());
      }
    }
    await page.waitForFunction(() => document.querySelector(".cms-auth-orbit-primary").getAnimations()[0].currentTime > 30_000,
      undefined, { timeout: 40_000 });
    const seams = await stage.evaluate(node => [...node.querySelectorAll(".cms-auth-orbit, .cms-auth-orbit-marker, .cms-auth-kinetic span")].map(element => {
      const animation = element.getAnimations()[0];
      const { delay, duration } = animation.effect.getTiming();
      const time = animation.currentTime;
      const matrix = () => new DOMMatrixReadOnly(getComputedStyle(element).transform).toFloat64Array();
      animation.currentTime = duration + delay - 20;
      const before = matrix();
      animation.currentTime = duration + delay + 20;
      const after = matrix();
      animation.currentTime = time;
      return Math.max(...before.map((value, i) => Math.abs(value - after[i])));
    }));
    assert.ok(seams.length === 7 && seams.every(delta => delta < .05));
    console.log("PASS six auth viewport sizes, desktop/mobile logos and layouts, shared artwork, reduced motion, pause/resume and full orbital loop");
    if (process.argv.includes("--artwork-only")) return;

    const editorEmail = "auth-ui-editor@example.invalid";
    const disabledEmail = "auth-ui-disabled@example.invalid";
    const oldPassword = "team6!";
    const editor = await request("/api/v1/admin/users", { token, method: "POST", body: {
      email: editorEmail, password: oldPassword, role: "editor", name: "Auth UI editor",
    } });
    assert.equal(editor.status, 201);
    const inactive = await request("/api/v1/admin/users", { token, method: "POST", body: {
      email: disabledEmail, password: oldPassword, role: "editor", name: "Auth UI disabled",
    } });
    assert.equal(inactive.status, 201);
    assert.equal((await request("/api/v1/admin/users/" + inactive.body.data.id, { token, method: "PATCH", body: { status: "disabled" } })).status, 200);
    const otherSession = await browser.newContext();
    assert.equal((await otherSession.request.post(origin + "/api/cms/auth/login", {
      headers: { Origin: origin }, data: { email: editorEmail, password: oldPassword },
    })).status(), 200);

    await emailField().fill("not-an-email");
    await button("Sign in").click();
    await expect(page.getByRole("alert").filter({ hasText: "Enter a valid email address." })).toBeVisible();
    const loginPassword = () => page.getByLabel("Password", { exact: true });
    await emailField().fill(editorEmail);
    await loginPassword().fill("incorrect credential");
    await button("Show password").click();
    await expect(loginPassword()).toHaveAttribute("type", "text");
    await button("Hide password").click();
    await expect(loginPassword()).toHaveAttribute("type", "password");
    await loginPassword().press("Enter");
    await expect(page.getByText("The email or password is incorrect.", { exact: true })).toBeVisible();
    await emailField().fill(disabledEmail);
    await loginPassword().fill(oldPassword);
    await button("Sign in").click();
    await expect(page.getByText("This account is disabled.", { exact: true })).toBeVisible();

    const forgot = () => page.getByRole("link", { name: "Forgot password?", exact: true }).click();
    const back = () => page.getByRole("link", { name: "Back to sign in" }).click();
    async function recover(email) {
      await forgot();
      await expect(heading("Forgot your password?")).toBeVisible();
      await emailField().fill(email);
      await button("Send reset link").click();
      const notice = page.locator(".cms-auth-notice[data-state=success]");
      await expect(notice).toBeVisible();
      return notice.innerText();
    }
    const known = await recover(editorEmail);
    const emittedUrl = () => new URL(mail.findLast(message => message.to === editorEmail).text.match(/https?:\/\/\S+/)[0]);
    const expired = emittedUrl();
    assert.equal(expired.origin, origin);
    await back();
    assert.equal(await recover("auth-ui-unknown@example.invalid"), known);
    assert.equal(mail.filter(message => message.to === "auth-ui-unknown@example.invalid").length, 0);
    await db.passwordResetToken.updateMany({ where: { userId: editor.body.data.id }, data: { expiresAt: new Date(0) } });

    const invalidCopy = "This link is invalid, expired, or has already been used.";
    await go(routes.reset);
    await expect(page.getByRole("alert").filter({ hasText: invalidCopy })).toBeVisible();
    await expect(page.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", routes.forgot);
    await expect(form).toHaveCount(0);
    async function submitReset(value) {
      await page.getByLabel("New password", { exact: true }).fill(value);
      await page.getByLabel("Confirm new password").fill(value);
      await button("Save password").click();
    }
    await go(routes.reset + "?token=" + randomUUID());
    await submitReset(oldPassword);
    await expect(page.getByRole("alert").filter({ hasText: invalidCopy })).toBeVisible();
    await go(expired.pathname + expired.search);
    await submitReset(oldPassword);
    await expect(page.getByRole("alert").filter({ hasText: invalidCopy })).toBeVisible();

    await page.getByRole("link", { name: "Request a new link" }).click();
    await emailField().fill(editorEmail);
    await button("Send reset link").click();
    await expect(page.locator(".cms-auth-notice[data-state=success]")).toBeVisible();
    const valid = emittedUrl();
    await go(valid.pathname + valid.search);
    await expect(heading("Reset your password")).toBeVisible();
    await expect(primary).toBeEnabled();
    await capture("desktop-reset-en");
    await page.setViewportSize(mobile);
    await setLanguage("ID");
    assert.ok(new URL(page.url()).search === valid.search, "The reset query must survive locale changes");
    await expect(heading("Atur ulang kata sandi")).toBeVisible();
    await expect(button("Simpan kata sandi")).toBeInViewport();
    await capture("mobile-reset-id");
    await setLanguage("EN");
    const replacement = "😀".repeat(64);
    await submitReset("12345");
    await expect(page.getByText("Use 6–64 characters.", { exact: true })).toBeVisible();
    await page.getByLabel("New password", { exact: true }).fill(replacement);
    await page.getByLabel("Confirm new password").fill(oldPassword);
    await button("Save password").click();
    await expect(page.getByText("Passwords do not match.", { exact: true })).toBeVisible();
    await page.route("**/api/cms/auth/reset-password", route => route.fulfill({
      status: 503, json: { success: false, error: { code: "INTERNAL_ERROR" } },
    }), { times: 1 });
    await submitReset(replacement);
    await expect(page.getByRole("alert").filter({ hasText: "Something went wrong. Try again." })).toBeVisible();
    await submitReset(replacement);
    await expect(page.getByText("Password updated. Sign in with your new password.", { exact: true })).toBeVisible();
    assert.equal(new URL(page.url()).searchParams.has("token"), false);
    assert.equal((await otherSession.request.get(origin + "/api/cms/auth/me")).status(), 401);
    await otherSession.close();
    await go(valid.pathname + valid.search);
    await submitReset(oldPassword);
    await expect(page.getByRole("alert").filter({ hasText: invalidCopy })).toBeVisible();
    await back();
    await emailField().fill(editorEmail);
    await loginPassword().fill(replacement);
    await loginPassword().press("Enter");
    await expect(heading("Overview")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('nav a[href="/cms/users"]')).toHaveCount(0);
    console.log("PASS generic recovery over mocked Resend, missing/invalid/expired/reused links, Unicode policy, reset success, login and session revocation");

    const admin = await browser.newContext({ viewport: desktop });
    await admin.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const adminPage = await admin.newPage();
    let submissions = 0;
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await adminPage.route("**/api/cms/auth/login", async route => {
      submissions++;
      await gate;
      await route.continue();
    });
    try {
      await adminPage.goto(origin + routes.login);
      await adminPage.getByLabel("Email", { exact: true }).fill(adminEmail);
      await adminPage.getByLabel("Kata sandi", { exact: true }).fill(adminPassword);
      await adminPage.getByRole("button", { name: "Masuk", exact: true }).click();
      await expect(adminPage.getByRole("button", { name: "Memproses…" })).toBeDisabled();
      await adminPage.locator("form").evaluate(current => current.requestSubmit());
      await expect.poll(() => submissions).toBe(1);
    } finally {
      release();
    }
    await expect(adminPage.getByRole("heading", { name: "Ringkasan" })).toBeVisible({ timeout: 30_000 });
    assert.equal(submissions, 1);
    await adminPage.goto(origin + "/cms/users");
    await expect(adminPage.getByRole("heading", { name: "Pengguna", exact: true })).toBeVisible();
    await expect(adminPage.getByRole("button", { name: "Tambah pengguna" })).toBeVisible();
    await admin.close();
    assert.deepEqual(errors, []);
    console.log("PASS keyboard login, invalid credentials, disabled accounts, pending and duplicate-submit protection, and User Management V2 access");
  } finally {
    await browser.close();
  }
}, { useAppSiteUrl: true });
