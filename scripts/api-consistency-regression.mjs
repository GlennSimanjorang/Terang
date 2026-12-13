import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import { runIsolatedRegression } from "./content-regression.mjs";

function expect(response, status, code) {
  assert.equal(response.status, status, `HTTP ${response.status}; expected ${status}`);
  assert.equal(response.body.success, status < 400);
  if (code) assert.equal(response.body.error.code, code);
  return response.body;
}

function expectField(response, field) {
  expect(response, 422, "VALIDATION_ERROR");
  assert.ok(response.body.error.details.some(({ path }) => path === field), `Missing ${field} validation detail`);
}

async function checkReorder({ request, adminToken, editorToken, kind, path, model }) {
  const ids = (await model.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }], select: { id: true } })).map(({ id }) => id);
  assert.ok(ids.length >= 2, `${kind} seed fixture needs at least two entries`);
  expect(await request(`/api/v1/admin/${path}/reorder`, {
    method: "PATCH", token: editorToken, body: { orderedIds: [ids.at(-1)] },
  }), 200);
  let records = await model.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }] });
  assert.equal(records[0].id, ids.at(-1));
  assert.deepEqual(records.map(({ order }) => order), records.map((_, index) => (index + 1) * 10));

  expectField(await request(`/api/v1/admin/${path}/reorder`, {
    method: "PATCH", token: editorToken, body: { orderedIds: [ids[0], ids[0]] },
  }), "orderedIds");
  expect(await request(`/api/v1/admin/${path}/reorder`, {
    method: "PATCH", token: editorToken, body: { orderedIds: ["unknown-record"] },
  }), 404, "NOT_FOUND");
  expect(await request(`/api/v1/admin/${path}/reorder`, {
    method: "PATCH", token: adminToken, body: { orderedIds: [ids[0]] },
  }), 200);
}

async function regression({ db, request, token, authSecret }) {
  const prefix = "/api/v1/admin/users";
  const normal = expect(await request(prefix, { token }), 200);
  assert.deepEqual(Object.keys(normal.data[0]).sort(), ["createdAt", "email", "id", "lastLoginAt", "name", "role", "status"].sort());
  assert.deepEqual(normal.meta.pagination, { page: 1, limit: 20, total: await db.user.count(), totalPages: Math.ceil((await db.user.count()) / 20) });
  const listed = expect(await request(`${prefix}?page=1&limit=100`, { token }), 200);
  const stored = await db.user.findMany({ orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: 0, take: 100 });
  assert.deepEqual(listed.data.map(({ id }) => id), stored.map(({ id }) => id));
  assert.equal(expect(await request(`${prefix}?limit=101`, { token }), 200).meta.pagination.limit, 100);
  const empty = expect(await request(`${prefix}?role=editor&status=disabled`, { token }), 200);
  assert.deepEqual(empty.data, []);
  assert.deepEqual(empty.meta.pagination, { page: 1, limit: 20, total: 0, totalPages: 0 });

  for (const query of [
    "page=1.5", "page=0", "page=-1", "page=NaN", "page=Infinity", "page=abc",
    "page=9007199254740992", "page=21474838&limit=100", "limit=0", "limit=-1", "limit=1.5", "page=1&page=2",
  ]) expectField(await request(`${prefix}?${query}`, { token }), query.startsWith("limit") ? "limit" : "page");
  expectField(await request(`${prefix}?role=admin&role=editor`, { token }), "role");
  expectField(await request(`${prefix}?status=unknown`, { token }), "status");
  console.log("PASS users pagination defaults, filters, bounds, stable ordering, repeated and malformed values");

  for (const query of ["page=1.5", "page=0", "limit=1.5", "limit=101", "page=1&page=2"]) {
    expectField(await request(`/api/v1/admin/media?${query}`, { token }), query.includes("limit") ? "limit" : "page");
  }
  expectField(await request("/api/v1/admin/gallery?isPublished=maybe", { token }), "isPublished");
  expectField(await request("/api/v1/admin/gallery?isPublished=true&isPublished=false", { token }), "isPublished");
  expectField(await request("/api/v1/admin/content/id/versions?limit=1.5", { token }), "limit");
  assert.equal(expect(await request("/api/v1/admin/content/id/versions?limit=51", { token }), 200).data.length <= 50, true);
  expectField(await request("/api/v1/admin/content/id/draft?baseVersion=1&baseVersion=1", {
    method: "DELETE", token,
  }), "baseVersion");
  console.log("PASS media and version history pagination, gallery filters and draft query validation");

  const editorPassword = "api-consistency-regression-password";
  const editor = await db.user.create({ data: {
    name: "API consistency editor", email: "api-editor@example.invalid", role: "editor", status: "active",
    passwordHash: await bcrypt.hash(editorPassword, 4),
  } });
  const inactive = await db.user.create({ data: {
    name: "Studio 100% editor", email: "studio-inactive@example.invalid", role: "editor", status: "disabled",
  } });
  const activeCount = await db.user.count({ where: { status: "active" } });
  const totalCount = await db.user.count();
  const nameMatch = expect(await request(prefix + "?q=CONSISTENCY&role=editor&status=active&summary=1&limit=1", { token }), 200);
  assert.deepEqual(nameMatch.data.map(({ id }) => id), [editor.id]);
  assert.deepEqual(nameMatch.meta.summary, { total: totalCount, active: activeCount, inactive: totalCount - activeCount });
  const emailMatch = expect(await request(prefix + "?q=STUDIO-INACTIVE&role=editor&status=inactive", { token }), 200);
  assert.deepEqual(emailMatch.data.map(({ id }) => id), [inactive.id]);
  const literalMatch = expect(await request(prefix + "?q=%25", { token }), 200);
  assert.deepEqual(literalMatch.data.map(({ id }) => id), [inactive.id]);
  expectField(await request(prefix + "?q=a&q=b", { token }), "q");
  console.log("PASS case-insensitive user search, literal wildcard handling, combined filters and unfiltered summary");
  const editorLogin = expect(await request("/api/v1/auth/login", {
    method: "POST", body: { email: editor.email, password: editorPassword },
  }), 200);
  const editorToken = editorLogin.data.accessToken;

  for (let attempt = 0; attempt < 5; attempt++) {
    const email = attempt % 2 ? "LOGIN-RATE-TEST@EXAMPLE.INVALID" : "login-rate-test@example.invalid";
    expect(await request("/api/v1/auth/login", {
      method: "POST", body: { email, password: "incorrect-rate-limit-test-password" },
    }), 401, "INVALID_CREDENTIALS");
  }
  const limitedLogin = await request("/api/v1/auth/login", {
    method: "POST", body: { email: "login-rate-test@example.invalid", password: "incorrect-rate-limit-test-password" },
  });
  expect(limitedLogin, 429, "TOO_MANY_ATTEMPTS");
  assert.ok(Number(limitedLogin.headers.get("retry-after")) > 0);
  console.log("PASS login rate limit remains active and normalizes email casing");

  const plainSettings = await request("/api/v1/settings?locale=id");
  expect(plainSettings, 200);
  assert.equal(plainSettings.body.meta.preview, false);
  const tokenResponse = expect(await request("/api/v1/admin/preview-token", {
    method: "POST", token, body: { locale: "id" },
  }), 200);
  const previewToken = tokenResponse.data.token;
  const previewSettings = await request("/api/v1/settings?locale=id", { headers: { "X-Preview-Token": previewToken } });
  expect(previewSettings, 200);
  assert.equal(previewSettings.body.meta.preview, true);
  assert.equal(previewSettings.headers.get("cache-control"), "no-store");
  assert.deepEqual(previewSettings.body.data, plainSettings.body.data);

  const expiredToken = await new SignJWT({ type: "preview", locale: "id" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) - 1)
    .sign(new TextEncoder().encode(authSecret));
  const previewRoutes = ["/api/v1/settings", "/api/v1/content", "/api/v1/services", "/api/v1/projects", "/api/v1/gallery", "/api/v1/clients-trust"];
  for (const route of previewRoutes) {
    for (const badToken of ["malformed", expiredToken]) {
      const rejected = await request(`${route}?locale=id`, { headers: { "X-Preview-Token": badToken } });
      assert.equal(rejected.status, 401, `${route} rejected ${badToken === "malformed" ? "malformed" : "expired"} preview credential with ${rejected.body?.error?.code}`);
      expect(rejected, 401, "INVALID_PREVIEW_TOKEN");
    }
    const valid = await request(`${route}?locale=id`, { headers: { "X-Preview-Token": previewToken } });
    expect(valid, 200);
    assert.equal(valid.body.meta.preview, true);
    assert.equal(valid.headers.get("cache-control"), "no-store");
  }
  const wrongLocale = await request("/api/v1/settings?locale=en", { headers: { "X-Preview-Token": previewToken } });
  expect(wrongLocale, 401, "INVALID_PREVIEW_TOKEN");
  expect(await request("/api/v1/settings?locale=id&locale=en"), 422, "VALIDATION_ERROR");
  expect(await request("/api/v1/admin/services", { headers: { Authorization: `Bearer ${previewToken}` } }), 401, "UNAUTHORIZED");
  console.log("PASS preview tokens on every public API, expiry, malformed token, locale isolation, cache headers and read-only scope");

  await checkReorder({ db, request, adminToken: token, editorToken, kind: "services", path: "services", model: db.service });
  await checkReorder({ db, request, adminToken: token, editorToken, kind: "projects", path: "projects", model: db.project });
  await checkReorder({ db, request, adminToken: token, editorToken, kind: "gallery", path: "gallery", model: db.galleryItem });
  const createdClients = await Promise.all([1, 2].map((n) => db.client.create({
    data: { name: `order-test-${n}`, alt: `order test ${n}`, order: n * 10 }, select: { id: true },
  })));
  const createdTestimonials = await Promise.all([1, 2].map((n) => db.testimonial.create({
    data: { quote: `order-test-${n}`, clientName: `client-${n}`, role: "role", projectName: `project-${n}`, order: n * 10 },
    select: { id: true },
  })));
  for (const [path, ids, model] of [
    ["clients", createdClients.map(({ id }) => id), db.client],
    ["testimonials", createdTestimonials.map(({ id }) => id), db.testimonial],
  ]) {
    expect(await request(`/api/v1/admin/${path}/reorder`, {
      method: "PATCH", token: editorToken, body: { orderedIds: [ids[1]] },
    }), 200);
    const rows = await model.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }] });
    assert.equal(rows[0].id, ids[1]);
    assert.equal(new Set(rows.map(({ order }) => order)).size, rows.length);
  }
  const orderIds = (await db.service.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }], select: { id: true } })).map(({ id }) => id);
  for (let iteration = 0; iteration < 10; iteration++) {
    const forward = iteration % 2 === 0 ? orderIds : [...orderIds].reverse();
    const reverse = [...forward].reverse();
    const racing = await Promise.all([
      request("/api/v1/admin/services/reorder", { method: "PATCH", token: editorToken, body: { orderedIds: forward } }),
      request("/api/v1/admin/services/reorder", { method: "PATCH", token: editorToken, body: { orderedIds: reverse } }),
    ]);
    assert.ok(racing.every(({ status }) => status === 200 || status === 409));
    assert.ok(racing.some(({ status }) => status === 200));
    const rows = await db.service.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }] });
    assert.deepEqual(rows.map(({ order }) => order), rows.map((_, index) => (index + 1) * 10));
    assert.ok(JSON.stringify(rows.map(({ id }) => id)) === JSON.stringify(forward) ||
      JSON.stringify(rows.map(({ id }) => id)) === JSON.stringify(reverse));
  }
  console.log("PASS editor collection reorder, client/testimonial endpoints, invalid IDs and 10 concurrent reorder races");
}

await runIsolatedRegression(regression);
