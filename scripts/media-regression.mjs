import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, readdir, rename, rmdir, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { runIsolatedRegression } from "./content-regression.mjs";

const api = "/api/v1/admin";
const content = api + "/content/id";
const iterations = 10;
const fields = ["createdAt", "folder", "height", "id", "mimeType", "originalFilename", "size", "url", "width"];
const safeDto = (value) => assert.deepEqual(Object.keys(value).sort(), fields);

function expected(response, status, code) {
  assert.equal(response.status, status, `HTTP ${response.status} ${response.body?.error?.code ?? ""}, expected ${status} ${code ?? ""}`);
  assert.equal(response.body.success, status < 400);
  if (code) assert.equal(response.body.error.code, code);
  return response.body.data;
}

async function exists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function waitForLocks(db, count, completed) {
  for (let attempt = 0; attempt < 110; attempt++) {
    const [result] = await db.$queryRaw`
      SELECT count(*)::int AS count FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'
        AND pid <> pg_backend_pid() AND query LIKE '%"Media"%'
        AND (query LIKE '%FOR SHARE%' OR query LIKE '%FOR UPDATE%')
    `;
    if (result.count >= count) return;
    if (completed.length) {
      assert.fail(`Media race request completed before locking: ${completed.join(",")}`);
    }
    await delay(20);
  }
  assert.fail(`Expected ${count} media lock waiters`);
}

// Queue the first request before the second against the same PostgreSQL row.
// Closing the gate lets PostgreSQL choose the queued transaction in arrival order.
async function orderedRace(db, mediaId, first, second) {
  let release;
  let locked;
  const hold = new Promise((resolve) => { release = resolve; });
  const ready = new Promise((resolve) => { locked = resolve; });
  const gate = db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Media" WHERE "id" = ${mediaId} FOR UPDATE`;
    locked();
    await hold;
  }, { timeout: 12_000 });
  const pending = [];
  const completed = [];
  const start = (operation) => operation().then((result) => {
    completed.push(result.status + (result.body?.error?.code ? "/" + result.body.error.code : ""));
    return result;
  }, (error) => error);
  try {
    await Promise.race([ready, gate]);
    pending.push(start(first));
    await waitForLocks(db, 1, completed);
    pending.push(start(second));
    await waitForLocks(db, 2, completed);
  } finally {
    release();
    await gate;
    await Promise.all(pending);
  }
  const results = await Promise.all(pending);
  for (const result of results) if (result instanceof Error) throw result;
  return results;
}

async function mediaRegression({ db, request, origin, uploadRoot, token, mail }, customOnly) {
  const call = (path, method = "GET", body, bearer = token) =>
    request(path, { method, token: bearer, body });
  const fileResponse = (url) => fetch(origin + url, {
    headers: { "Accept-Encoding": "identity" }, signal: AbortSignal.timeout(30_000),
  });
  const row = (id) => db.media.findUnique({ where: { id } });
  const contentRow = () => db.staticContent.findUniqueOrThrow({ where: { locale: "id" } });
  const assetFile = (media) => join(uploadRoot, media.url.split("/").at(-2), basename(media.url));
  const assetApi = (id) => api + "/media/" + id;
  const drop = (id) => call(assetApi(id), "DELETE");
  const patchContent = async (body) => {
    const { draftVersion } = await contentRow();
    return call(content, "PATCH", { baseVersion: draftVersion, content: body });
  };
  const publish = async () => call(content + "/publish", "POST", { baseVersion: (await contentRow()).draftVersion });
  const discard = async () => call(content + "/draft?baseVersion=" + (await contentRow()).draftVersion, "DELETE");
  const restore = async (version) => call(content + "/versions/" + version + "/restore", "POST", {
    baseVersion: (await contentRow()).draftVersion,
  });

  const editorEmail = "media-editor@example.invalid";
  expected(await call(api + "/users", "POST", { name: "Media regression editor", email: editorEmail, role: "editor" }), 201);
  const invitation = mail.find((message) => message.to === editorEmail);
  assert.ok(invitation);
  const inviteToken = new URL(invitation.text.match(/http[^\s]+/)[0]).searchParams.get("token");
  const editor = expected(await request("/api/v1/auth/accept-invite", {
    method: "POST", body: { token: inviteToken, password: randomUUID() },
  }), 200).accessToken;

  const image = (format, width = 24, height = 16) =>
    sharp({ create: { width, height, channels: 3, background: "#e7ce91" } }).toFormat(format).toBuffer();
  const png = await image("png");

  async function upload(buffer = png, mime = "image/png", folder = "gallery", name = "../../fixture.svg") {
    const form = new FormData();
    form.append("folder", folder);
    form.append("file", new Blob([buffer], { type: mime }), name);
    const response = await fetch(origin + api + "/media", {
      method: "POST", headers: { Authorization: "Bearer " + editor }, body: form, signal: AbortSignal.timeout(60_000),
    });
    return { status: response.status, body: await response.json() };
  }
  const makeMedia = async () => expected(await upload(), 201);
  const checkHeld = async (media) => {
    assert.ok(await row(media.id));
    assert.ok(await exists(assetFile(media)));
    assert.equal((await fileResponse(media.url)).status, 200);
  };
  const checkDeleted = async (media) => {
    assert.equal(await row(media.id), null);
    assert.equal(await exists(assetFile(media)), false);
    assert.equal((await fileResponse(media.url)).status, 404);
  };
  const validation = (response, path) => {
    expected(response, 422, "VALIDATION_ERROR");
    assert.ok(response.body.error.details.some((detail) => detail.path === path), "Expected field-level validation");
  };

  if (customOnly) {
    const media = await makeMedia();
    await checkHeld(media);
    const translation = { title: "Custom storage fixture", category: "Custom storage fixture", imageAlt: "Fixture" };
    const project = expected(await call(api + "/projects", "POST", {
      mediaId: media.id, translations: { id: translation, en: translation },
    }), 201);
    const projects = expected(await request("/api/v1/projects?locale=id"), 200);
    assert.equal(projects.items.find(({ id }) => id === project.id)?.imageUrl, media.url);
    expected(await call(api + "/projects/" + project.id, "DELETE"), 200);
    const outside = join(dirname(uploadRoot), "outside-upload-root.png");
    await writeFile(outside, png);
    await db.media.update({ where: { id: media.id }, data: { storagePath: outside } });
    expected(await drop(media.id), 200);
    await checkDeleted(media);
    assert.deepEqual(await readFile(outside), png);
    await unlink(outside);
    console.log("PASS configured MEDIA_DIR, public project media resolution and out-of-root file preservation");
    return;
  }

  const samples = [];
  for (const format of ["jpeg", "png", "webp", "avif", "gif"]) {
    const bytes = await image(format);
    const mime = format === "jpeg" ? "image/jpeg" : "image/" + format;
    const submitted = format === "webp" ? "cahaya-\u202e光.webp" : "../../fixture.svg";
    const asset = expected(await upload(bytes, mime, "gallery", submitted), 201);
    const stored = await row(asset.id);
    assert.equal(asset.originalFilename, format === "webp" ? "cahaya-光.webp" : "fixture.svg");
    assert.equal(stored.originalFilename, asset.originalFilename);
    assert.equal(stored.mimeType, mime);
    assert.equal(stored.width, 24);
    assert.equal(stored.height, 16);
    assert.equal(stored.size, bytes.length, "Stored byte count");
    const ext = format === "jpeg" ? "jpg" : format;
    assert.match(asset.url, new RegExp("^/uploads/gallery/[a-f0-9-]{36}\\." + ext + "$"));
    assert.deepEqual(await readFile(assetFile(asset)), bytes);
    const served = await fileResponse(asset.url);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get("content-type"), mime);
    assert.equal(served.headers.get("x-content-type-options"), "nosniff");
    if (served.headers.has("content-length")) {
      assert.equal(Number(served.headers.get("content-length")), bytes.length, "Uncompressed response byte count");
    }
    assert.deepEqual(Buffer.from(await served.arrayBuffer()), bytes);
    safeDto(expected(await call(assetApi(asset.id), "GET", undefined, editor), 200));
    samples.push(asset);
  }
  validation(await upload(png, "image/jpeg"), "file");
  const jpeg = await image("jpeg");
  validation(await upload(jpeg, "image/png"), "file");
  validation(await upload(Buffer.from("not an image")), "file");
  validation(await upload(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), "image/svg+xml"), "file");
  validation(await upload(jpeg.subarray(0, jpeg.length - 8), "image/jpeg"), "file");
  validation(await upload(Buffer.alloc(10 * 1024 * 1024 + 1)), "file");
  validation(await upload(await image("png", 8193, 1)), "file");
  validation(await upload(png, "image/png", "../gallery"), "folder");
  console.log("PASS five image formats, malformed, MIME mismatch, byte/dimension limits and generated filenames");

  expected(await request(api + "/media"), 401, "UNAUTHORIZED");
  expected(await request(assetApi(samples[0].id)), 401, "UNAUTHORIZED");
  expected(await call(assetApi(samples[0].id), "DELETE", undefined, editor), 403, "FORBIDDEN");
  expected(await call(assetApi("missing-media")), 404, "NOT_FOUND");
  const first = await call(api + "/media?limit=3");
  const firstPage = expected(first, 200);
  firstPage.forEach(safeDto);
  assert.deepEqual(first.body.meta.pagination, { total: 25, page: 1, limit: 3, totalPages: 9 });
  const secondPage = expected(await call(api + "/media?page=2&limit=3", "GET", undefined, editor), 200);
  assert.ok(secondPage.every(({ id }) => !firstPage.some((item) => item.id === id)));

  // Equal timestamps exercise the secondary sort rather than depending on insertion speed.
  await db.media.updateMany({ where: { id: { in: samples.map(({ id }) => id) } }, data: { createdAt: new Date("2030-01-01") } });
  const tied = expected(await call(api + "/media?limit=100&folder=gallery", "GET", undefined, editor), 200);
  assert.deepEqual(tied.slice(0, 5).map(({ id }) => id), samples.map(({ id }) => id).sort().reverse());
  const found = expected(await call(api + "/media?folder=gallery&search=" + samples[0].id.toUpperCase()), 200);
  assert.deepEqual(found.map(({ id }) => id), [samples[0].id]);
  const empty = await call(api + "/media?search=nonexistent-media");
  assert.deepEqual(expected(empty, 200), []);
  assert.equal(empty.body.meta.pagination.totalPages, 0);
  for (const [parameter, path] of [
    ["page=-1", "page"], ["page=1.5", "page"], ["page=bad", "page"], ["page=2147483647", "page"],
    ["limit=0", "limit"], ["limit=101", "limit"], ["limit=2.4", "limit"], ["folder=invalid", "folder"],
  ]) validation(await call(api + "/media?" + parameter), path);
  for (const asset of samples) {
    expected(await drop(asset.id), 200);
    await checkDeleted(asset);
  }
  console.log("PASS media list/detail, roles, search, filtering, deterministic pagination and safe DTO");

  const orphanUrl = "/uploads/gallery/" + randomUUID() + ".png";
  await writeFile(assetFile({ url: orphanUrl }), png);
  assert.equal((await fileResponse(orphanUrl)).status, 404);
  await unlink(assetFile({ url: orphanUrl }));
  const missing = await makeMedia();
  await unlink(assetFile(missing));
  assert.equal((await fileResponse(missing.url)).status, 404);
  expected(await drop(missing.id), 200);
  console.log("PASS default public directory cannot serve orphan files, missing registered file returns 404");

  const translations = (values) => ({ id: values, en: values });
  const collections = {
    gallery: { translations: translations({ title: "Media fixture", alt: "Media fixture" }) },
    projects: { translations: translations({ title: "Media fixture", category: "Media fixture", imageAlt: "Media fixture" }) },
    clients: { name: "Media fixture", alt: "Media fixture" },
  };
  const table = { gallery: db.galleryItem, projects: db.project, clients: db.client };
  const create = (kind, mediaId) => call(api + "/" + kind, "POST", { ...collections[kind], mediaId });
  const update = (kind, id, mediaId) => call(api + "/" + kind + "/" + id, "PUT", { mediaId });
  const removeRecord = (kind, id) => call(api + "/" + kind + "/" + id, "DELETE");

  validation(await create("projects", "nonexistent-media"), "mediaId");
  const project = expected(await create("projects", null), 201);
  validation(await update("projects", project.id, "nonexistent-media"), "mediaId");
  const sample = await makeMedia();
  expected(await update("projects", project.id, sample.id), 200);
  expected(await drop(sample.id), 409, "MEDIA_IN_USE");
  await checkHeld(sample);
  expected(await update("projects", project.id, null), 200);
  expected(await drop(sample.id), 200);
  expected(await removeRecord("projects", project.id), 200);
  console.log("PASS project media validation, field errors, null clearing and file preservation");

  const baseline = await contentRow();
  const baselineIds = new Set((await db.media.findMany({ select: { id: true } })).map(({ id }) => id));
  const ogSmall = await makeMedia();
  validation(await patchContent({ seo: { ...baseline.draft.seo, ogImageMediaId: ogSmall.id } }), "seo.ogImageMediaId");
  expected(await drop(ogSmall.id), 200);
  const hero = (reference) => ({ hero: { ...baseline.draft.hero, ...reference } });

  const variants = [
    ["gallery create", "gallery", false], ["gallery update", "gallery", true],
    ["project create", "projects", false], ["project update", "projects", true],
    ["client create", "clients", false], ["client update", "clients", true],
  ];
  for (const kind of ["gallery", "clients"]) {
    expected(await call(api + "/" + kind, "POST", {}), 422, "VALIDATION_ERROR");
    expected(await update(kind, "missing", "missing-media"), 404, "NOT_FOUND");
  }
  expected(await call(content + "/versions/1/restore", "POST", { baseVersion: 0 }), 422, "VALIDATION_ERROR");
  for (const [label, kind, updating] of variants) {
    let referenceWins = 0;
    for (let index = 0; index < iterations; index++) {
      const media = await makeMedia();
      const anchor = updating ? await makeMedia() : null;
      const entry = anchor ? expected(await create(kind, anchor.id), 201) : null;
      const write = () => entry ? update(kind, entry.id, media.id) : create(kind, media.id);
      const erase = () => drop(media.id);
      const [mutation, deletion] = index % 2 === 0
        ? await orderedRace(db, media.id, write, erase)
        : (await orderedRace(db, media.id, erase, write)).reverse();
      if (mutation.status < 300) {
        referenceWins++;
        const item = expected(mutation, updating ? 200 : 201);
        expected(deletion, 409, "MEDIA_IN_USE");
        const saved = await table[kind].findUniqueOrThrow({ where: { id: item.id } });
        assert.equal(saved.mediaId, media.id);
        await checkHeld(media);
        expected(await removeRecord(kind, item.id), 200);
        expected(await drop(media.id), 200);
      } else {
        validation(mutation, "mediaId");
        expected(deletion, 200);
        if (entry) {
          assert.equal((await table[kind].findUniqueOrThrow({ where: { id: entry.id } })).mediaId, anchor.id);
          expected(await removeRecord(kind, entry.id), 200);
        }
      }
      await checkDeleted(media);
      if (anchor) expected(await drop(anchor.id), 200);
    }
    assert.equal(referenceWins, 5);
    console.log(`PASS ${label} versus delete (10, 5 reference wins and 5 deletion wins)`);
  }

  let draftWins = 0;
  for (let index = 0; index < iterations; index++) {
    const media = await makeMedia();
    const reference = index % 2 === 0
      ? { imageMediaId: media.id }
      : { imageMediaId: null, imageUrl: origin + media.url };
    // Both ID and legacy URL references exercise both orderings across the ten trials.
    const write = () => patchContent(hero(reference));
    const erase = () => drop(media.id);
    const [saved, deleted] = index % 4 < 2
      ? await orderedRace(db, media.id, write, erase)
      : (await orderedRace(db, media.id, erase, write)).reverse();
    if (saved.status === 200) {
      draftWins++;
      expected(saved, 200);
      expected(deleted, 409, "MEDIA_IN_USE");
      for (const [key, value] of Object.entries(reference)) assert.equal((await contentRow()).draft.hero[key], value);
      await checkHeld(media);
      expected(await discard(), 200);
      expected(await drop(media.id), 200);
    } else {
      validation(saved, index % 2 === 0 ? "hero.imageMediaId" : "hero.imageUrl");
      expected(deleted, 200);
      assert.deepEqual((await contentRow()).draft.hero, baseline.draft.hero);
    }
    await checkDeleted(media);
  }
  assert.ok(draftWins > 0 && draftWins < iterations);
  console.log(`PASS draft save versus delete (10, ${draftWins} reference wins, ID and legacy URL aliases tested)`);

  expected(await publish(), 409, "NOTHING_TO_PUBLISH");
  const clean = await contentRow();
  const orphanedSnapshot = { ...clean.published, ...hero({ imageMediaId: "missing-legacy-media" }) };
  await db.staticContent.update({ where: { locale: "id" }, data: { published: orphanedSnapshot } });
  try {
    validation(await discard(), "hero.imageMediaId");
    assert.equal((await contentRow()).draftVersion, clean.draftVersion);
  } finally {
    await db.staticContent.update({ where: { locale: "id" }, data: { published: clean.published } });
  }
  const orphanedVersion = await db.contentVersion.create({
    data: { locale: "id", version: 2_000_000_000, content: orphanedSnapshot },
  });
  try {
    validation(await restore(orphanedVersion.version), "hero.imageMediaId");
    assert.equal((await contentRow()).draftVersion, clean.draftVersion);
  } finally {
    await db.contentVersion.delete({ where: { id: orphanedVersion.id } });
  }
  console.log("PASS discard and restore reject dangling references in legacy snapshots");

  const historicalMedia = [];
  for (let index = 0; index < iterations; index++) {
    const media = index === 0
      ? expected(await upload(await image("png", 1200, 630), "image/png", "hero"), 201)
      : await makeMedia();
    historicalMedia.push(media);
    const reference = index === 0
      ? { seo: { ...baseline.draft.seo, ogImageMediaId: media.id } }
      : hero({ imageMediaId: media.id });
    expected(await patchContent(reference), 200);
    const erase = () => drop(media.id);
    const [published, deletion] = index % 2 === 0
      ? await orderedRace(db, media.id, publish, erase)
      : (await orderedRace(db, media.id, erase, publish)).reverse();
    const version = expected(published, 200).publishedVersion;
    expected(deletion, 409, "MEDIA_IN_USE");
    const current = await contentRow();
    const historical = await db.contentVersion.findUniqueOrThrow({ where: { locale_version: { locale: "id", version } } });
    assert.deepEqual(historical.content, current.published);
    const publicContent = expected(await request("/api/v1/content?locale=id"), 200);
    assert.equal(index === 0 ? publicContent.seo.ogImageUrl : publicContent.hero.imageUrl, media.url);
    await checkHeld(media);

    expected(await patchContent({ hero: baseline.draft.hero, seo: baseline.draft.seo, homeLabel: "Media baseline " + index }), 200);
    expected(await publish(), 200);
    const change = () => restore(version);
    const [restored, blocked] = index % 2 === 0
      ? await orderedRace(db, media.id, change, erase)
      : (await orderedRace(db, media.id, erase, change)).reverse();
    expected(restored, 200);
    expected(blocked, 409, "MEDIA_IN_USE");
    assert.deepEqual((await contentRow()).draft, historical.content);
    expected(await discard(), 200);
    const historyOnly = await drop(media.id);
    expected(historyOnly, 409, "MEDIA_IN_USE");
    assert.ok(historyOnly.body.error.details.some(({ path }) => path === `content:id:v${version}`));
    await checkHeld(media);
  }
  console.log("PASS publish and restore versus deletion (10 each, both lock orders), published, historical and OG assets preserved");

  const protectedAsset = await makeMedia();
  expected(await patchContent(hero({ imageMediaId: protectedAsset.id })), 200);
  expected(await publish(), 200);
  for (let index = 0; index < iterations; index++) {
    const erase = () => drop(protectedAsset.id);
    const [discarded, deletion] = index % 2 === 0
      ? await orderedRace(db, protectedAsset.id, discard, erase)
      : (await orderedRace(db, protectedAsset.id, erase, discard)).reverse();
    expected(discarded, 200);
    expected(deletion, 409, "MEDIA_IN_USE");
    assert.equal((await contentRow()).draft.hero.imageMediaId, protectedAsset.id);
  }
  historicalMedia.push(protectedAsset);
  for (let index = 0; index < iterations; index++) {
    const media = await makeMedia();
    const [first, second] = await orderedRace(db, media.id, () => drop(media.id), () => drop(media.id));
    expected(first, 200);
    expected(second, 404, "NOT_FOUND");
    await checkDeleted(media);
  }
  console.log("PASS discard versus delete and concurrent double deletion (10 each)");

  const failureFolder = join(uploadRoot, "capabilities");
  await writeFile(failureFolder, "fixture blocker");
  const initialCount = await db.media.count();
  expected(await upload(png, "image/png", "capabilities"), 500, "INTERNAL_ERROR");
  assert.equal(await db.media.count(), initialCount);
  await unlink(failureFolder);
  const galleryPath = join(uploadRoot, "gallery");
  const filesBeforeInsert = await readdir(galleryPath);
  await db.$executeRawUnsafe(`CREATE FUNCTION media_test_fail() RETURNS trigger LANGUAGE plpgsql
    AS $$ BEGIN RAISE unique_violation USING MESSAGE = 'isolated media write fault'; END; $$`);
  try {
    await db.$executeRawUnsafe('CREATE TRIGGER media_test_insert BEFORE INSERT ON "Media" FOR EACH ROW EXECUTE FUNCTION media_test_fail()');
    try {
      expected(await upload(), 409, "CONFLICT");
      assert.equal(await db.media.count(), initialCount);
      assert.deepEqual(await readdir(galleryPath), filesBeforeInsert);
    } finally {
      await db.$executeRawUnsafe('DROP TRIGGER media_test_insert ON "Media"');
    }

    const media = await makeMedia();
    await db.$executeRawUnsafe('CREATE TRIGGER media_test_delete BEFORE DELETE ON "Media" FOR EACH ROW EXECUTE FUNCTION media_test_fail()');
    try {
      expected(await drop(media.id), 409, "CONFLICT");
      await checkHeld(media);
    } finally {
      await db.$executeRawUnsafe('DROP TRIGGER media_test_delete ON "Media"');
    }

    const target = assetFile(media);
    const backup = target + ".fixture-backup";
    await rename(target, backup);
    await mkdir(target);
    expected(await drop(media.id), 200);
    assert.equal(await row(media.id), null);
    assert.ok(await exists(backup));
    assert.equal((await fileResponse(media.url)).status, 404);
    await rmdir(target);
    await rename(backup, target);
    assert.equal((await fileResponse(media.url)).status, 404);
    await unlink(target);
  } finally {
    await db.$executeRawUnsafe("DROP FUNCTION media_test_fail()");
  }
  console.log("PASS upload write failure, insert compensation, deletion rollback and recoverable cleanup failure");

  const final = await db.media.findMany({ select: { id: true, url: true, storagePath: true } });
  assert.deepEqual(new Set(final.filter(({ storagePath }) => !storagePath).map(({ id }) => id)), baselineIds);
  assert.deepEqual(new Set(final.filter(({ storagePath }) => storagePath).map(({ id }) => id)),
    new Set(historicalMedia.map(({ id }) => id)));
  for (const media of historicalMedia) await checkHeld(media);
  const files = (await Promise.all(["gallery", "hero"].map(async (folder) =>
    (await readdir(join(uploadRoot, folder))).map((name) => "/uploads/" + folder + "/" + name)))).flat();
  assert.deepEqual(files.sort(), historicalMedia.map(({ url }) => url).sort());
  console.log(`PASS isolated final state: ${baselineIds.size} bundled records and ${historicalMedia.length} protected uploads with matching files`);
}

try {
  const customOnly = process.argv.includes("--custom-directory");
  await runIsolatedRegression((context) => mediaRegression(context, customOnly), { defaultMediaDirectory: !customOnly });
} catch (error) {
  console.error(error instanceof assert.AssertionError ? error.message : `Media regression failed (${error.code ?? error.name})`);
  process.exitCode = 1;
}
