import assert from "node:assert/strict";
import { seedAdminConfiguration } from "../lib/server/seed-config.ts";
import { runIsolatedRegression } from "./content-regression.mjs";

function modelCounts(db) {
  return Promise.all([
    db.media.count(), db.staticContent.count(), db.contentVersion.count(), db.service.count(),
    db.project.count(), db.galleryItem.count(), db.client.count(), db.testimonial.count(),
    db.setting.count(), db.user.count(),
  ]);
}

async function seedChecks({ db, runSeed }) {
  const missing = await runSeed({ SEED_ADMIN_EMAIL: "", SEED_ADMIN_PASSWORD: "" }, true);
  assert.match(missing.output, /SEED_ADMIN_EMAIL/);
  assert.doesNotMatch(missing.output, /postgres(?:ql)?:\/\/|password=/i);
  assert.throws(() => seedAdminConfiguration({ SEED_ADMIN_EMAIL: "invalid", SEED_ADMIN_PASSWORD: "A".repeat(32) }, false), /SEED_ADMIN_EMAIL/);
  assert.throws(() => seedAdminConfiguration({ SEED_ADMIN_EMAIL: "seed-test@example.invalid", SEED_ADMIN_PASSWORD: "short" }, false), /SEED_ADMIN_PASSWORD/);
  assert.throws(() => seedAdminConfiguration({ SEED_ADMIN_EMAIL: "seed-test@example.invalid", SEED_ADMIN_PASSWORD: "Change-me-Strong-Password-129" }, false), /placeholder/);
  assert.equal(seedAdminConfiguration({}, true), null);
  assert.deepEqual(seedAdminConfiguration({
    SEED_ADMIN_EMAIL: "  SEED-TEST@example.invalid ", SEED_ADMIN_PASSWORD: "Strong-Seed-Password-987", SEED_ADMIN_NAME: " Admin " }, false),
  { email: "seed-test@example.invalid", password: "Strong-Seed-Password-987", name: "Admin" });
  assert.deepEqual(await modelCounts(db), Array(10).fill(0));
  console.log("PASS missing and invalid seed administrator configuration fails with sanitized actionable errors");
}

async function verifyIdempotency({ db, runSeed }) {
  const initialCounts = await modelCounts(db);
  const admin = await db.user.findUniqueOrThrow({ where: { email: "content-test@example.invalid" } });
  const service = await db.service.findFirstOrThrow({ orderBy: [{ order: "asc" }, { id: "asc" }] });
  const setting = await db.setting.findUniqueOrThrow({ where: { id: "singleton" } });
  const locale = await db.staticContent.findUniqueOrThrow({ where: { locale: "id" } });
  const history = await db.contentVersion.findMany({ where: { locale: "id" }, orderBy: { version: "asc" } });
  const mediaIds = new Set((await db.media.findMany({ select: { id: true } })).map(({ id }) => id));
  const allContent = [locale.draft, locale.published, ...history.map(({ content }) => content)];
  const checkMedia = (value, key = "") => {
    if (Array.isArray(value)) return value.forEach((entry) => checkMedia(entry, key));
    if (value && typeof value === "object") {
      for (const [childKey, child] of Object.entries(value)) checkMedia(child, childKey);
    } else if (typeof value === "string" && key.toLowerCase().endsWith("mediaid")) {
      assert.ok(mediaIds.has(value), `Missing media referenced by ${key}`);
    }
  };
  allContent.forEach((content) => checkMedia(content));

  const marker = "Seed regression controlled CMS edit";
  const draft = { ...locale.draft, homeLabel: `${marker} draft` };
  const published = { ...locale.published, homeLabel: `${marker} published` };
  const firstHistory = { ...history[0].content, homeLabel: `${marker} history` };
  await db.staticContent.update({ where: { locale: "id" }, data: { draft, published } });
  await db.contentVersion.update({
    where: { locale_version: { locale: "id", version: history[0].version } },
    data: { content: firstHistory },
  });
  await db.service.update({ where: { id: service.id }, data: { order: 777, isPublished: false } });
  await db.setting.update({ where: { id: "singleton" }, data: { contact: { ...setting.contact, email: "controlled@example.invalid" } } });

  const beforeReplay = await db.user.findUniqueOrThrow({ where: { id: admin.id } });
  await runSeed();

  assert.deepEqual(await modelCounts(db), initialCounts);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: admin.id } })).passwordHash, beforeReplay.passwordHash);
  assert.equal((await db.staticContent.findUniqueOrThrow({ where: { locale: "id" } })).draft.homeLabel, `${marker} draft`);
  assert.equal((await db.staticContent.findUniqueOrThrow({ where: { locale: "id" } })).published.homeLabel, `${marker} published`);
  assert.equal((await db.contentVersion.findUniqueOrThrow({
    where: { locale_version: { locale: "id", version: history[0].version } },
  })).content.homeLabel, `${marker} history`);
  assert.equal((await db.service.findUniqueOrThrow({ where: { id: service.id } })).order, 777);
  assert.equal((await db.service.findUniqueOrThrow({ where: { id: service.id } })).isPublished, false);
  assert.equal((await db.setting.findUniqueOrThrow({ where: { id: "singleton" } })).contact.email, "controlled@example.invalid");
  const staticAfterReplay = await db.staticContent.findMany({ select: { draft: true, published: true } });
  const historyAfterReplay = await db.contentVersion.findMany({ select: { content: true } });
  [...staticAfterReplay.flatMap(({ draft, published }) => [draft, published]), ...historyAfterReplay.map(({ content }) => content)]
    .forEach((content) => checkMedia(content));
  const afterMediaIds = new Set((await db.media.findMany({ select: { id: true } })).map(({ id }) => id));
  assert.deepEqual(afterMediaIds, mediaIds);
  for (const collection of [db.project, db.galleryItem, db.client]) {
    const rows = await collection.findMany({ where: { mediaId: { not: null } }, select: { mediaId: true } });
    assert.ok(rows.every(({ mediaId }) => mediaIds.has(mediaId)));
  }
  console.log("PASS seed replay preserves record counts, admin credentials, CMS edits, history, settings and media IDs");
}

await runIsolatedRegression(async () => {}, {
  beforeSeed: seedChecks,
  afterSeed: verifyIdempotency,
});
