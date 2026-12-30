import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { runIsolatedRegression } from "./content-regression.mjs";

const api = "/api/v1/admin";

function expected(response, status, code) {
  assert.equal(response.status, status, `HTTP ${response.status} ${response.body?.error?.code ?? ""}, expected ${status} ${code ?? ""}`);
  assert.equal(response.body.success, status < 400);
  if (code) assert.equal(response.body.error.code, code);
  return response.body.data;
}

// Task 1: schema defaults, number uniqueness, media usage and the invoices media folder.
async function schemaChecks({ db, request, origin, token }) {
  const issuer = await db.issuer.create({ data: { name: "Fixture Issuer A", docCode: "FXA" } });
  assert.equal(issuer.numberPrefix, "INV");
  assert.equal(issuer.defaultTermsDays, 7);
  assert.equal(issuer.accentColor, "#C8FF2E");
  assert.equal(issuer.paperColor, "#F3F0E8");
  const customer = await db.customer.create({ data: { name: "Fixture Customer" } });
  const bank = await db.bankAccount.create({
    data: { issuerId: issuer.id, bankName: "Fixture Bank", accountNumber: "0000000001", accountName: "Fixture Holder" },
  });
  const draft = () => db.invoice.create({
    data: {
      issuerId: issuer.id, customerId: customer.id, bankAccountId: bank.id, projectName: "Fixture",
      issueDate: new Date("2026-12-11T00:00:00Z"), dueDate: new Date("2026-12-17T00:00:00Z"),
    },
  });
  const first = await draft();
  const second = await draft(); // two drafts with a null number are allowed
  assert.equal(first.status, "draft");
  await db.invoice.update({ where: { id: first.id }, data: { number: "INV/2026/0001" } });
  await assert.rejects(
    db.invoice.update({ where: { id: second.id }, data: { number: "INV/2026/0001" } }),
    { code: "P2002" },
  );

  const media = await db.media.findFirstOrThrow();
  await db.issuer.update({ where: { id: issuer.id }, data: { logoMediaId: media.id } });
  const blocked = await request(`${api}/media/${media.id}`, { method: "DELETE", token });
  expected(blocked, 409, "MEDIA_IN_USE");
  assert.ok(blocked.body.error.details.some((detail) => detail.path === "issuers (1)"));
  await db.issuer.update({ where: { id: issuer.id }, data: { logoMediaId: null, footerMediaId: media.id } });
  const footerBlocked = await request(`${api}/media/${media.id}`, { method: "DELETE", token });
  expected(footerBlocked, 409, "MEDIA_IN_USE");
  assert.ok(footerBlocked.body.error.details.some((detail) => detail.path === "issuers (1)"));
  await db.issuer.update({ where: { id: issuer.id }, data: { footerMediaId: null } });

  // The invoices folder is recognised: an upload without a file fails on the file, not the folder.
  const form = new FormData();
  form.append("folder", "invoices");
  const response = await fetch(origin + api + "/media", {
    method: "POST", headers: { Authorization: "Bearer " + token }, body: form, signal: AbortSignal.timeout(60_000),
  });
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.ok(!body.error.details.some((detail) => detail.path === "folder"));
  console.log("PASS invoice schema defaults, number uniqueness, media usage and invoices media folder");
}

// Task 3: issuer endpoints and the per-year number counter.
async function issuerChecks({ db, request, token, editor }) {
  const call = (path, method = "GET", body, bearer = token) => request(`${api}${path}`, { method, body, token: bearer });
  expected(await call("/issuers", "GET", undefined, editor), 403, "FORBIDDEN");
  expected(await request(`${api}/issuers`), 401, "UNAUTHORIZED");

  const issuers = expected(await call("/issuers"), 200);
  assert.deepEqual(issuers.map(row => row.templateKey), ["terang", "parataxis"]);
  const third = { name: "Fixture Issuer API", docCode: "FXA" };
  const count = await db.issuer.count();
  expected(await call("/issuers", "POST", third), 403, "FIXED_ISSUERS");
  assert.equal(await db.issuer.count(), count);
  for (const issuer of issuers) {
    const path = "/issuers/" + issuer.id;
    const settings = {
      contactName: "Fixture " + issuer.templateKey,
      bankAccount: { bankName: "Fixture Bank", accountName: "Fixture Holder", accountNumber: "123456" },
    };
    expected(await call(path, "PUT", settings, editor), 403, "FORBIDDEN");
    expected(await call(path, "PUT", settings), 200);
    const saved = expected(await call(path), 200);
    assert.equal(saved.contactName, settings.contactName);
    assert.equal(saved.templateKey, issuer.templateKey);
  }
  console.log("PASS fixed issuers and admin settings");
  return issuers;
}
// Task 4: bank account and customer APIs.
async function bankAccountAndCustomerChecks({ request, token, editor }, issuerA) {
  const call = (path, method = "GET", body, bearer = token) => request(`${api}${path}`, { method, body, token: bearer });
  expected(await call("/bank-accounts", "GET", undefined, editor), 403, "FORBIDDEN");
  expected(await call("/customers", "GET", undefined, editor), 403, "FORBIDDEN");
  expected(await request(`${api}/bank-accounts`), 401, "UNAUTHORIZED");
  expected(await request(`${api}/customers`), 401, "UNAUTHORIZED");

  expected(await call("/bank-accounts", "POST", { issuerId: issuerA.id }), 403, "SINGLE_BANK_ACCOUNT");
  const accounts = expected(await call(`/bank-accounts?issuerId=${issuerA.id}`), 200);
  assert.equal(accounts.filter(account => account.isDefault).length, 1);
  expected(await call("/customers"), 410, "CUSTOMER_DB_REMOVED");
  expected(await call("/customers", "POST", { name: "Fixture" }), 410, "CUSTOMER_DB_REMOVED");
  console.log("PASS fixed account and manual customer contract");

}

// Task 5: invoice draft CRUD, server-side totals, RF2/RF3/RF4.
async function lifecycleChecks({ db, request, origin, token, editor }, issuers) {
  const path = api + "/invoices";
  const call = (suffix, method, body) => request(path + suffix, { method, body, token });
  for (const issuer of issuers) {
    const input = {
      issuerId: issuer.id, customer: { name: "Fixture Customer" },
      projectName: "Fixture", issueDate: "2026-12-27", pricingMode: "ITEM",
      sections: [{ title: "Rental", items: [{ description: "Light", quantity: 1.5, freq: 1, unitPrice: 10000 }] }],
    };
    const incomplete = { ...input, customer: { name: "" }, projectName: "",
      sections: [{ title: "", items: [{ description: "", unitPrice: 0 }] }] };
    const records = await db.invoice.count();
    const receipts = await db.invoiceSubmission.count();
    const sequences = await db.invoiceSequence.findMany({ orderBy: [{ issuerId: "asc" }, { year: "asc" }] });
    const preview = await fetch(origin + path + "/preview", {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(incomplete),
    });
    assert.equal(preview.status, 200);
    assert.equal(Buffer.from(await preview.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
    expected(await call("/preview", "POST", { ...incomplete, vatBps: -1 }), 422, "VALIDATION_ERROR");
    expected(await call("", "POST", { ...incomplete, submissionId: randomUUID() }), 422, "VALIDATION_ERROR");
    assert.equal(await db.invoice.count(), records);
    assert.equal(await db.invoiceSubmission.count(), receipts);
    assert.deepEqual(await db.invoiceSequence.findMany({ orderBy: [{ issuerId: "asc" }, { year: "asc" }] }), sequences);
    const body = { ...input, submissionId: randomUUID() };
    expected(await request(path, { method: "POST", token: editor, body }), 403, "FORBIDDEN");
    const saved = expected(await call("", "POST", body), 201);
    assert.ok(saved.number);
    assert.equal(Number(saved.total), 15000);
    assert.equal(expected(await call("", "POST", body), 201).id, saved.id);
    const url = "/" + saved.id;
    assert.equal(expected(await call(url, "GET"), 200).number, saved.number);
    const pdf = async (bearer) => fetch(origin + path + url + "/pdf", {
      headers: bearer ? { Authorization: "Bearer " + bearer } : {},
    });
    assert.equal((await pdf()).status, 401);
    assert.equal((await pdf(editor)).status, 403);
    const download = async () => {
      const response = await pdf(token);
      assert.equal(response.status, 200);
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
      return bytes;
    };
    const original = await download();
    assert.deepEqual(await download(), original);
    const edit = { ...input, revision: saved.revision, projectName: "Revised" };
    const updated = expected(await call(url, "PUT", edit), 200);
    assert.equal(updated.number, saved.number);
    assert.equal(updated.revision, saved.revision + 1);
    expected(await call(url, "PUT", edit), 409);
    assert.ok(!original.equals(await download()));
    expected(await call(url, "DELETE"), 200);
    assert.equal(await db.invoice.findUnique({ where: { id: saved.id } }), null);
  }
  console.log("PASS both templates, create replay, edit conflict, private downloads and deletion");
}
async function invoiceRegression(context) {
  const { request } = context;
  const editorEmail = "invoice-editor@example.invalid";
  const editorPassword = randomUUID();
  expected(await request(`${api}/users`, {
    method: "POST", token: context.token,
    body: { name: "Invoice regression editor", email: editorEmail, role: "editor", password: editorPassword },
  }), 201);
  const editor = expected(await request("/api/v1/auth/login", {
    method: "POST", body: { email: editorEmail, password: editorPassword },
  }), 200).accessToken;
  const withEditor = { ...context, editor };

  await schemaChecks(withEditor);
  const issuers = await issuerChecks(withEditor);
  await bankAccountAndCustomerChecks(withEditor, issuers[0]);
  await lifecycleChecks(withEditor, issuers);
}

try {
  await runIsolatedRegression(invoiceRegression);
} catch (error) {
  console.error(error instanceof assert.AssertionError ? error.message : `Invoice regression failed (${error.code ?? error.name})`);
  process.exitCode = 1;
}
