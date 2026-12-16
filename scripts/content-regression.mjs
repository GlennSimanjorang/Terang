import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { cp, mkdtemp, realpath, rm, symlink, unlink } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import nextEnv from "@next/env";
import { PrismaClient } from "@prisma/client";

const require = createRequire(import.meta.url);
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { loadEnvConfig } = nextEnv;

const iterations = 10;
const locales = ["id", "en"];
const contentPath = (locale) => `/api/v1/admin/content/${locale}`;
const rowOf = (db, locale) => db.staticContent.findUniqueOrThrow({ where: { locale } });
const historyOf = (db, locale) => db.contentVersion.findMany({ where: { locale }, orderBy: { version: "asc" } });

function startProcess(args, cwd, env) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => { output = (output + chunk).slice(-24_000); });
  }
  const done = new Promise((resolve) => {
    child.once("error", (error) => resolve(error.code ?? "spawn error"));
    child.once("close", (code) => resolve(code));
  });
  return { child, done, output: () => output };
}

async function checkedProcess(label, args, cwd, env) {
  const subprocess = startProcess(args, cwd, env);
  const code = await subprocess.done;
  if (code !== 0) {
    // Child output can contain a connection string or test credentials.
    const reason = subprocess.output().match(/\b(?:E[A-Z]+|P\d{4}|ERR_[A-Z_]+)\b/g)?.slice(-6).join(", ");
    assert.fail(`${label} exited ${code}${reason ? ` (${reason})` : ""}`);
  }
}

async function stopProcess(subprocess) {
  if (!subprocess || subprocess.child.exitCode !== null || !subprocess.child.pid) return;
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill.exe", ["/PID", String(subprocess.child.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      subprocess.child.kill();
    }
  } else {
    subprocess.child.kill();
  }
  await subprocess.done;
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server.address().port;
}

const close = (server) => new Promise((resolve) => server.close(resolve));

async function waitFor(check, description, attempts = 150) {
  for (let index = 0; index < attempts; index++) {
    if (await check()) return;
    await delay(200);
  }
  assert.fail(description);
}

function requestAt(origin) {
  return async (path, { method = "GET", body, token, headers: additionalHeaders } = {}) => {
    const headers = { ...additionalHeaders };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(origin + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    return { status: response.status, body: await response.json(), headers: response.headers };
  };
}

function expected(response, status, code) {
  assert.equal(response.status, status, `HTTP ${response.status} ${response.body?.error?.code ?? ""}, expected ${status}`);
  assert.equal(response.body.success, status < 400);
  if (code) assert.equal(response.body.error.code, code);
  return response.body.data;
}

function conflict(response, currentVersion) {
  expected(response, 409, "VERSION_CONFLICT");
  assert.equal(response.body.error.details[0].currentVersion, currentVersion);
}

async function regression({ db, request, token, webhookState }) {
  const read = async (locale) => expected(await request(contentPath(locale), { token }), 200);
  const patch = (locale, baseVersion, content) => request(contentPath(locale), {
    token, method: "PATCH", body: { baseVersion, content },
  });
  const publish = (locale, baseVersion) => request(contentPath(locale) + "/publish", {
    token, method: "POST", body: { baseVersion },
  });
  const discard = (locale, baseVersion) => request(
    contentPath(locale) + "/draft" + (baseVersion === undefined ? "" : `?baseVersion=${baseVersion}`),
    { token, method: "DELETE" },
  );
  const restore = (locale, version, baseVersion) => request(contentPath(locale) + `/versions/${version}/restore`, {
    token, method: "POST", body: { baseVersion },
  });
  const original = Object.fromEntries(await Promise.all(locales.map(async (locale) => [locale, await read(locale)])));
  const initialEnglish = await rowOf(db, "en");
  const initialHistory = Object.fromEntries(await Promise.all(
    locales.map(async (locale) => [locale, await historyOf(db, locale)]),
  ));
  const { events, rejected } = webhookState;
  assert.equal(await db.media.count(), 24);
  const publicContent = async (locale) => expected(await request(`/api/v1/content?locale=${locale}`), 200);
  const changeLabel = async (locale, homeLabel) => {
    const row = await rowOf(db, locale);
    return expected(await patch(locale, row.draftVersion, { homeLabel }), 200).draftVersion;
  };

  let expectedEvents = 0;
  // Check the signed event and the database snapshot seen by the receiver.
  async function verifyPublication(locale, version, response) {
    const data = expected(response, 200);
    assert.equal(data.publishedVersion, version);
    const row = await rowOf(db, locale);
    const history = await historyOf(db, locale);
    const matching = history.filter((snapshot) => snapshot.version === version);
    assert.equal(row.publishedVersion, version);
    assert.equal(matching.length, 1);
    const [snapshot] = matching;
    assert.deepEqual(snapshot.content, row.published);
    assert.equal(snapshot.publishedAt.toISOString(), data.publishedAt);
    assert.equal(row.publishedAt.toISOString(), data.publishedAt);
    assert.equal(snapshot.publishedById, row.publishedById);
    assert.ok(row.publishedById);
    assert.equal((await publicContent(locale)).homeLabel, row.published.homeLabel);
    const eventIndex = expectedEvents++;
    await waitFor(() => events.length > eventIndex, "Missing post-commit webhook");
    assert.equal(events.length, expectedEvents);
    assert.deepEqual(events[eventIndex], { locale, version, valid: true, history: true });
  }

  console.log("PASS migrated and seeded both locales with 24 media records");
  const invalid = [
    [{ services: { items: [] } }, "services.items"],
    [{ selectedProjects: { items: [] } }, "selectedProjects.items"],
    [{ projectGallery: { items: [] } }, "projectGallery.items"],
    [{ clientsTrust: { logos: [] } }, "clientsTrust.logos"],
    [{ clientsTrust: { testimonials: [] } }, "clientsTrust.testimonials"],
    [{ footer: { contact: {} } }, "footer.contact"],
    [{ footer: { socialLinks: [] } }, "footer.socialLinks"],
    [{ contactCtaSection: { ctaUrl: "/invalid" } }, "contactCtaSection.ctaUrl"],
    [{ services: { detail: { unknown: true } } }, "services.detail.unknown"],
    [{ capabilities: { stages: [{ title: 123 }] } }, "capabilities.stages.0.title"],
    [{ capabilities: { stages: {} } }, "capabilities.stages"],
    [{ seo: { title: "x".repeat(61) } }, "seo.title"],
    [{ seo: { description: "x".repeat(161) } }, "seo.description"],
    [{ seo: { ogDescription: "x".repeat(161) } }, "seo.ogDescription"],
    [{ hero: { imageMediaId: "missing" } }, "hero.imageMediaId"],
    [{ introduction: { imageMediaId: "missing" } }, "introduction.imageMediaId"],
    [{ capabilities: { imageMediaId: "missing" } }, "capabilities.imageMediaId"],
    [{ contactCtaSection: { imageMediaId: "missing" } }, "contactCtaSection.imageMediaId"],
    [{ seo: { ogImageMediaId: "missing" } }, "seo.ogImageMediaId"],
  ];
  const initial = await rowOf(db, "id");
  const missingMedia = await db.media.create({
    data: { folder: "hero", url: "/fixture.png", mimeType: "image/png", width: 100, height: 100 },
  });
  invalid.push([{ seo: { ogImageMediaId: missingMedia.id } }, "seo.ogImageMediaId"]);
  for (const [body, errorPath] of invalid) {
    const result = await patch("id", initial.draftVersion, body);
    expected(result, 422, "VALIDATION_ERROR");
    assert.equal(result.body.error.details[0].path, errorPath);
  }
  assert.deepEqual(await rowOf(db, "id"), initial);
  console.log(`PASS strict validation and media errors (${invalid.length} requests)`);

  let version = expected(await patch("id", initial.draftVersion, { hero: {} }), 200).draftVersion;
  assert.deepEqual((await rowOf(db, "id")).draft.hero, {});
  expected(await publish("id", version), 422, "INCOMPLETE_CONTENT");
  version = expected(await patch("id", version, {
    hero: { ...original.id.draft.hero, imageMediaId: null, imageUrl: "/legacy.png" },
    seo: { ...original.id.draft.seo, ogImageMediaId: null, ogImageUrl: "/legacy-og.png" },
    capabilities: { ...original.id.draft.capabilities, imageMediaId: undefined },
  }), 200).draftVersion;
  conflict(await patch("id", version - 1, { homeLabel: "stale" }), version);
  await verifyPublication("id", version, await publish("id", version));
  assert.equal((await publicContent("id")).hero.imageUrl, "/legacy.png");
  assert.equal((await publicContent("id")).seo.ogImageUrl, "/legacy-og.png");
  assert.equal((await publicContent("id")).capabilities.imageUrl, null);
  assert.deepEqual(await rowOf(db, "en"), initialEnglish);
  expected(await publish("id", version), 409, "NOTHING_TO_PUBLISH");
  console.log("PASS replacement semantics, incomplete draft, null and legacy images, stale and repeated publish");

  // Simulate previously stored data that bypassed the old draft validation.
  for (const [draft, errorPath] of [
    [{ ...original.id.draft, hero: { ...original.id.draft.hero, imageMediaId: "missing" } }, "hero.imageMediaId"],
    [{ ...original.id.draft, footer: { ...original.id.draft.footer, contact: {} } }, "footer.contact"],
  ]) {
    const current = await rowOf(db, "id");
    const row = await db.staticContent.update({
      where: { locale: "id" }, data: { draft, draftVersion: { increment: 1 } },
    });
    const response = await publish("id", row.draftVersion);
    expected(response, 422, "VALIDATION_ERROR");
    assert.equal(response.body.error.details[0].path, errorPath);
    assert.deepEqual((await rowOf(db, "id")).published, current.published);
    expected(await discard("id"), 200);
  }
  console.log("PASS publication rechecks legacy protected fields and invalid references");

  version = await changeLabel("id", "history collision");
  const current = await rowOf(db, "id");
  const occupied = await db.contentVersion.create({
    data: { locale: "id", version, content: original.id.published },
  });
  conflict(await publish("id", version), version);
  assert.deepEqual(await rowOf(db, "id"), current);
  assert.deepEqual(await db.contentVersion.findUniqueOrThrow({ where: { id: occupied.id } }), occupied);
  await db.contentVersion.delete({ where: { id: occupied.id } });
  expected(await discard("id"), 200);
  console.log("PASS history collision rolls back publication and preserves the existing snapshot");

  version = await changeLabel("id", "discard fixture");
  conflict(await discard("id", version - 1), version);
  const invalidDiscard = await discard("id", "1.5");
  expected(invalidDiscard, 422, "VALIDATION_ERROR");
  assert.equal(invalidDiscard.body.error.details[0].path, "baseVersion");
  expected(await discard("id"), 200);
  const discarded = await rowOf(db, "id");
  assert.equal(discarded.draftVersion, version + 1);
  assert.deepEqual(discarded.draft, discarded.published);
  version = expected(await restore("id", initialHistory.id[0].version, discarded.draftVersion), 200).draftVersion;
  const restored = await rowOf(db, "id");
  assert.deepEqual(restored.draft, initialHistory.id[0].content);
  assert.deepEqual(restored.published, discarded.published);
  await verifyPublication("id", version, await publish("id", version));
  assert.equal((await publicContent("id")).hero.imageUrl.startsWith("/assets/"), true);
  console.log("PASS bodyless discard, stale discard, historical restore and restored publication");

  let savedBeforePublication = 0;
  for (let index = 0; index < iterations; index++) {
    const before = await rowOf(db, "id");
    const labels = [`Concurrent A ${index}`, `Concurrent B ${index}`];
    const replies = await Promise.all(labels.map((homeLabel) => patch("id", before.draftVersion, { homeLabel })));
    assert.deepEqual(replies.map(({ status }) => status).sort(), [200, 409]);
    const after = await rowOf(db, "id");
    const winner = replies.findIndex(({ status }) => status === 200);
    assert.equal(after.draft.homeLabel, labels[winner]);
    assert.equal(after.draftVersion, before.draftVersion + 1);
    conflict(replies[1 - winner], after.draftVersion);

    const rows = await Promise.all(locales.map((locale) => rowOf(db, locale)));
    const across = await Promise.all(rows.map((row) =>
      patch(row.locale, row.draftVersion, { homeLabel: `Locale ${row.locale} ${index}` })));
    for (const [position, row] of rows.entries()) {
      expected(across[position], 200);
      const persisted = await rowOf(db, row.locale);
      assert.equal(persisted.draftVersion, row.draftVersion + 1);
      assert.equal(persisted.draft.homeLabel, `Locale ${row.locale} ${index}`);
    }
  }
  console.log(`PASS same-base and cross-locale draft concurrency (${iterations} each)`);

  for (let index = 0; index < iterations; index++) {
    version = await changeLabel("id", `Publish ${index}`);
    const english = await rowOf(db, "en");
    const replies = await Promise.all([publish("id", version), publish("id", version)]);
    assert.deepEqual(replies.map(({ status }) => status).sort(), [200, 409]);
    expected(replies.find(({ status }) => status === 409), 409, "NOTHING_TO_PUBLISH");
    await verifyPublication("id", version, replies.find(({ status }) => status === 200));
    assert.deepEqual(await rowOf(db, "en"), english);

    version = await changeLabel("en", `Before publish ${index}`);
    const newer = `Newer draft ${index}`;
    const save = () => patch("en", version, { homeLabel: newer });
    const publishCurrent = () => publish("en", version);
    const [saved, publication] = index % 2 === 0
      ? await Promise.all([save(), publishCurrent()])
      : (await Promise.all([publishCurrent(), save()])).reverse();
    expected(saved, 200);
    const after = await rowOf(db, "en");
    assert.equal(after.draftVersion, version + 1);
    assert.equal(after.draft.homeLabel, newer);
    if (publication.status === 200) {
      assert.equal(after.published.homeLabel, `Before publish ${index}`);
      await verifyPublication("en", version, publication);
    } else {
      savedBeforePublication += 1;
      conflict(publication, version + 1);
      assert.equal((await historyOf(db, "en")).some((snapshot) => snapshot.version === version), false);
    }
  }
  console.log(`PASS duplicate publication and save versus publish (${iterations} each, ${savedBeforePublication} saves won before publish)`);

  const lifecycleRaces = [
    ["discard", (version) => discard("id", version)],
    ["restore", (version) => restore("id", initialHistory.id[0].version, version)],
  ];
  for (const [operation, perform] of lifecycleRaces) {
    for (let index = 0; index < iterations; index++) {
      version = await changeLabel("id", `Before ${operation} ${index}`);
      const before = await rowOf(db, "id");
      const [save, lifecycle] = await Promise.all([
        patch("id", version, { homeLabel: `Saved ${index}` }), perform(version),
      ]);
      assert.deepEqual([save.status, lifecycle.status].sort(), [200, 409]);
      const after = await rowOf(db, "id");
      assert.equal(after.draftVersion, version + 1);
      assert.deepEqual(after.published, before.published);
      if (save.status === 200) {
        conflict(lifecycle, version + 1);
        assert.equal(after.draft.homeLabel, `Saved ${index}`);
      } else {
        conflict(save, version + 1);
        assert.deepEqual(after.draft, operation === "discard" ? before.published : initialHistory.id[0].content);
      }
    }
  }
  console.log(`PASS discard and restore versus save (${iterations} each)`);

  for (let index = 0; index < iterations; index++) {
    version = await changeLabel("id", `Discard publish race ${index}`);
    const before = await rowOf(db, "id");
    const [publication, dropped] = await Promise.all([publish("id", version), discard("id", version)]);
    const after = await rowOf(db, "id");
    if (publication.status === 200) {
      await verifyPublication("id", version, publication);
      if (dropped.status === 409) {
        conflict(dropped, version);
        assert.equal(after.draftVersion, version);
      } else {
        expected(dropped, 200);
        assert.equal(after.draftVersion, version + 1);
      }
      assert.deepEqual(after.draft, before.draft);
      assert.deepEqual(after.published, before.draft);
    } else {
      expected(dropped, 200);
      conflict(publication, version + 1);
      assert.equal(after.draftVersion, version + 1);
      assert.deepEqual(after.draft, before.published);
      assert.deepEqual(after.published, before.published);
    }
  }
  console.log(`PASS discard versus publish snapshot coherence (${iterations})`);

  webhookState.rejectNext = true;
  version = await changeLabel("en", "Commit survives webhook failure");
  await verifyPublication("en", version, await publish("en", version));
  assert.deepEqual(rejected, [{ locale: "en", version, valid: true, history: true }]);
  console.log("PASS webhook 503 does not roll back publication and is retried");

  await delay(400);
  assert.equal(events.length, expectedEvents);
  for (const locale of locales) {
    const history = await historyOf(db, locale);
    assert.deepEqual(history.slice(0, initialHistory[locale].length), initialHistory[locale]);
    const row = await rowOf(db, locale);
    assert.equal(row.publishedVersion, history.at(-1).version);
    assert.deepEqual(row.published, history.at(-1).content);
    const metadata = expected(await request(contentPath(locale) + "/versions?limit=50", { token }), 200);
    assert.equal(metadata.length, history.length);
    console.log(`PASS ${locale} final draft=${row.draftVersion} published=${row.publishedVersion} snapshots=${history.length}`);
  }
  console.log(`PASS ${expectedEvents} signed post-commit webhooks and no webhook for rejected publications`);
}

export async function runIsolatedRegression(run = regression, {
  defaultMediaDirectory = false,
  useAppSiteUrl = false,
  beforeSeed,
  afterSeed,
} = {}) {
  loadEnvConfig(root, true);
  const maintenance = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(maintenance.protocol, "postgresql:");
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(maintenance.hostname), "Use a loopback PostgreSQL server");
  assert.equal(maintenance.pathname, "/terang_dev", "Use the configured local TERANG development connection");
  const suffix = randomBytes(6).toString("hex");
  const database = `terang_content_test_${suffix}`;
  const isolated = new URL(maintenance);
  isolated.pathname = `/${database}`;
  const db = new PrismaClient({ datasourceUrl: isolated.href });
  const admin = new PrismaClient({ datasourceUrl: maintenance.href });
  const temp = await mkdtemp(join(await realpath(tmpdir()), "terang-content-test-"));
  const project = join(temp, "project");
  const uploadRoot = defaultMediaDirectory ? join(project, "public", "uploads") : join(temp, "uploads");
  const modules = join(project, "node_modules");
  let created = false;
  let linked = false;
  let app;
  let webhook;
  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`);
    created = true;
    const [target] = await db.$queryRaw`SELECT current_database() AS name`;
    assert.equal(target.name, database);

    const webhookState = { events: [], rejected: [], rejectNext: false, mailFailure: null };
    const mail = [];
    const revalidateSecret = randomBytes(48).toString("hex");
    webhook = createServer(async (request, response) => {
      try {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const raw = Buffer.concat(chunks);
        if (request.url === "/emails" && request.method === "POST") {
          if (request.headers.authorization !== "Bearer re_isolated_test_key") {
            response.writeHead(401, { "Content-Type": "application/json" }).end(JSON.stringify({ name: "invalid_api_key", statusCode: 401, message: "Invalid fixture key" }));
            return;
          }
          const failure = webhookState.mailFailure;
          webhookState.mailFailure = null;
          if (failure === "disconnect") { request.socket.destroy(); return; }
          if (failure === "missing-id") {
            response.writeHead(200, { "Content-Type": "application/json" }).end("{}");
            return;
          }
          if (failure) {
            const { statusCode, name, message } = failure;
            response.writeHead(statusCode, { "Content-Type": "application/json" }).end(JSON.stringify({ statusCode, name, message }));
            return;
          }
          const message = JSON.parse(raw);
          // Capture existing fixtures without requiring callers to know the SDK's recipient encoding.
          mail.push({ ...message, to: Array.isArray(message.to) ? message.to[0] : message.to });
          response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: randomUUID() }));
          return;
        }
        const signature = `sha256=${createHmac("sha256", revalidateSecret).update(raw).digest("hex")}`;
        const payload = JSON.parse(raw);
        const [locale] = payload.locales;
        const row = await rowOf(db, locale);
        const history = await historyOf(db, locale);
        const event = {
          locale, version: row.publishedVersion,
          valid: request.url === "/api/revalidate" && request.headers["x-signature"] === signature &&
            payload.event === "content.published" && payload.tags.join(",") === "content",
          history: history.some((entry) => entry.version === row.publishedVersion),
        };
        if (webhookState.rejectNext) {
          webhookState.rejectNext = false;
          webhookState.rejected.push(event);
          response.writeHead(503).end();
          return;
        }
        webhookState.events.push(event);
        response.writeHead(204).end();
      } catch {
        response.writeHead(500).end();
      }
    });
    const hookPort = await listen(webhook);
    const portProbe = createServer();
    const port = await listen(portProbe);
    await close(portProbe);
    const origin = `http://127.0.0.1:${port}`;
    const env = {
      ...process.env, DATABASE_URL: isolated.href,
      AUTH_SECRET: randomBytes(48).toString("hex"),
      REVALIDATE_SECRET: revalidateSecret, SITE_URL: useAppSiteUrl ? origin : `http://127.0.0.1:${hookPort}`,
      MEDIA_DIR: defaultMediaDirectory ? "" : uploadRoot, MEDIA_BASE_URL: "",
      RESEND_API_KEY: "re_isolated_test_key", MAIL_FROM: "TERANG <fixture@example.invalid>",
      RESEND_BASE_URL: `http://127.0.0.1:${hookPort}`, RESEND_DEBUG: "false",
      SEED_ADMIN_EMAIL: "content-test@example.invalid", SEED_ADMIN_PASSWORD: randomBytes(24).toString("hex"),
      SEED_ADMIN_NAME: "Content regression admin", NEXT_TELEMETRY_DISABLED: "1",
    };
    delete env.NODE_ENV;

    // Keep development build output and configuration outside the test app.
    for (const file of ["app", "assets", "components", "data", "lib", "locales", "prisma", "sections", "types",
      "public", "package.json", "tsconfig.json", "next.config.ts"]) {
      await cp(join(root, file), join(project, file), {
        recursive: true, filter: (source) => source !== join(root, "public", "uploads"),
      });
    }
    await symlink(join(root, "node_modules"), modules, process.platform === "win32" ? "junction" : "dir");
    linked = true;

    await checkedProcess("Migration", [require.resolve("prisma/build/index.js"), "migrate", "deploy"], root, env);
    const runSeed = async (overrides = {}, expectedFailure = false) => {
      const preload = join(root, "scripts", "tsx-windows-preload.cjs");
      const childEnv = { ...env, ...overrides };
      childEnv.NODE_OPTIONS = [childEnv.NODE_OPTIONS, `--require=${JSON.stringify(preload)}`].filter(Boolean).join(" ");
      const subprocess = startProcess(["-r", preload, join(root, "scripts", "run-seed.mjs")], root, childEnv);
      const code = await subprocess.done;
      if (!expectedFailure && code !== 0) {
        const reason = subprocess.output().match(/\b(?:E[A-Z]+|P\d{4}|ERR_[A-Z_]+)\b/g)?.slice(-6).join(", ");
        const systemError = subprocess.output().match(/SystemError \[ERR_SYSTEM_ERROR\]:[^\r\n]*/)?.[0];
        assert.fail(`Seed exited ${code}${reason ? ` (${reason})` : ""}${systemError ? `: ${systemError}` : ""}`);
      }
      if (expectedFailure && code === 0) assert.fail("Seed unexpectedly succeeded without required admin variables.");
      return { code, output: subprocess.output() };
    };
    await beforeSeed?.({ db, env, runSeed });
    await runSeed();
    await afterSeed?.({ db, env, runSeed });
    app = startProcess([require.resolve("next/dist/bin/next"), "dev", "--webpack", "--hostname", "127.0.0.1",
      "--port", String(port)], project, env);

    const request = requestAt(origin);
    await waitFor(async () => {
      try {
        const response = await fetch(origin + "/api/v1/settings?locale=id", { signal: AbortSignal.timeout(3000) });
        return response.ok;
      } catch {
        return false;
      }
    }, "Isolated Next.js app did not become ready");

    const login = await request("/api/v1/auth/login", {
      method: "POST", body: { email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD },
    });
    assert.equal(login.status, 200, "Isolated admin login failed");
    await run({
      db, request, origin, uploadRoot, token: login.body.data.accessToken, webhookState, mail,
      authSecret: env.AUTH_SECRET, adminEmail: env.SEED_ADMIN_EMAIL, adminPassword: env.SEED_ADMIN_PASSWORD,
    });
  } finally {
    await stopProcess(app);
    if (webhook) await close(webhook);
    await db.$disconnect();
    try {
      if (created) {
        await admin.$executeRawUnsafe(`DROP DATABASE "${database}" WITH (FORCE)`);
        const rows = await admin.$queryRaw`SELECT datname FROM pg_database WHERE datname = ${database}`;
        assert.equal(rows.length, 0);
        console.log("PASS disposable PostgreSQL database removed");
      }
    } finally {
      await admin.$disconnect();
      const resolved = await realpath(temp);
      assert.equal(dirname(resolved), await realpath(tmpdir()));
      assert.ok(basename(resolved).startsWith("terang-content-test-"));
      if (linked) await unlink(modules);
      await rm(resolved, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
      console.log("PASS temporary app, upload directory and dependency link removed");
    }
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    await runIsolatedRegression();
  } catch (error) {
    console.error(error instanceof assert.AssertionError ? error.message : `Content regression failed (${error.code ?? error.name})`);
    process.exitCode = 1;
  }
}
