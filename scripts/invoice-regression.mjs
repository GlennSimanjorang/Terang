import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { runIsolatedRegression } from "./content-regression.mjs";

const api = "/api/v1/admin";

function expected(response, status, code) {
  assert.equal(response.status, status, `HTTP ${response.status} ${response.body?.error?.code ?? ""}, expected ${status} ${code ?? ""}`);
  assert.equal(response.body.success, status < 400);
  if (code) assert.equal(response.body.error.code, code);
  return response.body.data;
}

const validation = (response, path) => {
  expected(response, 422, "VALIDATION_ERROR");
  assert.ok(response.body.error.details.some((detail) => detail.path === path), `Expected a validation error on "${path}"`);
};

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

  const a = expected(await call("/issuers", "POST", { name: "Fixture Issuer API", docCode: "FXA", defaultTermsDays: 6 }), 201);
  assert.equal(a.numberPrefix, "INV");
  assert.equal(a.defaultTermsDays, 6);
  assert.equal(a.accentColor, "#C8FF2E");
  assert.equal(a.paperColor, "#F3F0E8");
  assert.equal(a.footerMediaId, null);
  assert.equal(a.isArchived, false);

  for (const body of [
    { name: "X", docCode: "fx a" },
    { name: "X", docCode: "FX", accentColor: "red" },
    { name: "X", docCode: "FX", paperColor: "cream" },
    { name: "X", docCode: "FX", defaultTermsDays: 366 },
    { name: "", docCode: "FX" },
    { name: "X", docCode: "FX", isArchived: true },
    { name: "X", docCode: "FX", logoMediaId: "missing" },
  ]) expected(await call("/issuers", "POST", body), 422, "VALIDATION_ERROR");
  validation(await call("/issuers", "POST", { name: "X", docCode: "FX", footerMediaId: "missing" }), "footerMediaId");

  const updated = expected(await call(`/issuers/${a.id}`, "PUT", { name: "Fixture Issuer API 2", tagline: "", website: "example.invalid" }), 200);
  assert.equal(updated.name, "Fixture Issuer API 2");
  assert.equal(updated.tagline, null);
  assert.equal(updated.website, "example.invalid");
  assert.equal(updated.docCode, "FXA");
  expected(await call(`/issuers/${a.id}`, "PUT", { id: "other" }), 422, "VALIDATION_ERROR");
  expected(await call("/issuers/missing", "PUT", { name: "X" }), 404, "NOT_FOUND");
  expected(await call("/issuers/missing"), 404, "NOT_FOUND");
  assert.equal(expected(await call(`/issuers/${a.id}`), 200).id, a.id);

  const media = await db.media.findFirstOrThrow();
  const withFooter = expected(await call(`/issuers/${a.id}`, "PUT", { footerMediaId: media.id }), 200);
  assert.equal(withFooter.footerMediaId, media.id);
  expected(await call(`/issuers/${a.id}`, "PUT", { footerMediaId: null }), 200);

  const seq = expected(await call(`/issuers/${a.id}/sequence`, "PUT", { year: 2026, nextNumber: 3 }), 200);
  assert.deepEqual(seq, { year: 2026, lastNumber: 2, nextNumber: 3 });
  assert.deepEqual(expected(await call(`/issuers/${a.id}/sequence`), 200), [seq]);
  const reset = expected(await call(`/issuers/${a.id}/sequence`, "PUT", { year: 2026, nextNumber: 10 }), 200);
  assert.deepEqual(reset, { year: 2026, lastNumber: 9, nextNumber: 10 });
  expected(await call(`/issuers/${a.id}/sequence`, "PUT", { year: 2026, nextNumber: 3 }), 200);
  expected(await call(`/issuers/${a.id}/sequence`, "PUT", { year: 2026, nextNumber: 0 }), 422, "VALIDATION_ERROR");
  expected(await call(`/issuers/${a.id}/sequence`, "PUT", { year: 1999, nextNumber: 1 }), 422, "VALIDATION_ERROR");
  expected(await call("/issuers/missing/sequence", "PUT", { year: 2026, nextNumber: 1 }), 404, "NOT_FOUND");
  expected(await call(`/issuers/${a.id}/sequence`, "GET", undefined, editor), 403, "FORBIDDEN");

  // Archive on a separate issuer so the issuer above stays usable for later tasks.
  const archivable = expected(await call("/issuers", "POST", { name: "Fixture Issuer Archive", docCode: "FXZ" }), 201);
  expected(await call(`/issuers/${archivable.id}`, "PUT", { isArchived: true }), 200);
  assert.ok(!expected(await call("/issuers"), 200).some((item) => item.id === archivable.id));
  assert.ok(expected(await call("/issuers?includeArchived=true"), 200).some((item) => item.id === archivable.id));
  assert.ok(expected(await call("/issuers?includeArchived=false"), 200).some((item) => item.id === a.id));
  validation(await call("/issuers?includeArchived=maybe"), "includeArchived");
  console.log("PASS issuer api, validation, media references, archive filter and number counter");
  return a;
}

// Task 4: bank account and customer APIs.
async function bankAccountAndCustomerChecks({ request, token, editor }, issuerA) {
  const call = (path, method = "GET", body, bearer = token) => request(`${api}${path}`, { method, body, token: bearer });
  expected(await call("/bank-accounts", "GET", undefined, editor), 403, "FORBIDDEN");
  expected(await call("/customers", "GET", undefined, editor), 403, "FORBIDDEN");
  expected(await request(`${api}/bank-accounts`), 401, "UNAUTHORIZED");
  expected(await request(`${api}/customers`), 401, "UNAUTHORIZED");

  const b1 = expected(await call("/bank-accounts", "POST", {
    issuerId: issuerA.id, bankName: "Fixture Bank", accountNumber: "0000000001", accountName: "Fixture Holder", isDefault: true,
  }), 201);
  const b2 = expected(await call("/bank-accounts", "POST", {
    issuerId: issuerA.id, bankName: "Fixture Bank", accountNumber: "0000000002", accountName: "Fixture Holder", isDefault: true,
  }), 201);
  const list = expected(await call(`/bank-accounts?issuerId=${issuerA.id}`), 200);
  assert.deepEqual(list.filter((b) => b.isDefault).map((b) => b.id), [b2.id]);
  assert.ok(list.every((b) => b.issuerId === issuerA.id));
  validation(await call("/bank-accounts", "POST", { issuerId: "missing", bankName: "B", accountNumber: "1", accountName: "H" }), "issuerId");

  const c1 = expected(await call("/customers", "POST", { name: "Fixture Customer Alpha", email: "alpha@example.invalid" }), 201);
  const found = await call("/customers?q=ALPHA");
  assert.equal(expected(found, 200).length, 1);
  assert.equal(found.body.meta.pagination.total, 1);
  validation(await call("/customers", "POST", { name: "X", email: "not-an-email" }), "email");

  const cArchived = expected(await call("/customers", "POST", { name: "Fixture Customer Archived" }), 201);
  await call(`/customers/${cArchived.id}`, "PUT", { isArchived: true });
  assert.equal(expected(await call("/customers?q=Fixture Customer Archived"), 200).length, 0);
  assert.equal(expected(await call("/customers?q=Fixture Customer Archived&includeArchived=true"), 200).length, 1);
  console.log("PASS bank accounts and customers");
  return { bankAccount: b1, customer: c1, archivedCustomer: cArchived };
}

// Task 5: invoice draft CRUD, server-side totals, RF2/RF3/RF4.
async function draftChecks({ db, request, token, editor }, issuerA, { bankAccount, customer, archivedCustomer }) {
  const call = (path, method = "GET", body, bearer = token) => request(`${api}${path}`, { method, body, token: bearer });
  const otherIssuer = expected(await call("/issuers", "POST", { name: "Fixture Issuer B", docCode: "FXB" }), 201);
  const otherBank = expected(await call("/bank-accounts", "POST", {
    issuerId: otherIssuer.id, bankName: "Other Bank", accountNumber: "9999999999", accountName: "Other Holder",
  }), 201);

  const body = {
    issuerId: issuerA.id,
    customerId: customer.id,
    bankAccountId: bankAccount.id,
    issueDate: "2026-12-11",
    projectName: "Fixture Launch",
    projectVenue: "Fixture Hall",
    projectDate: "2026-12-02",
    sections: [{
      title: "EQUIPMENT",
      items: [
        { description: "LED 3 x 5", unitPrice: 6000000 },
        { description: "Base LED T 2m", unitPrice: 1500000 },
        { description: "TV LED", quantity: 2, unit: "Unit", unitPrice: 375000 },
        { description: "Genset 40 kVA", quantity: 1, unit: "Set", unitPrice: 4500000 },
        { description: "Sound system 4000 W", quantity: 1, unit: "Set", unitPrice: 4500000 },
        { description: "Crew harian", quantity: 1.5, unit: "Hari", unitPrice: 100000 },
      ],
    }],
  };

  const inv = expected(await call("/invoices", "POST", body), 201);
  assert.equal(inv.status, "draft");
  assert.equal(inv.number, null);
  assert.equal(inv.issueDate, "2026-12-11");
  assert.equal(inv.dueDate, "2026-12-17");
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: inv.id } })).issueDate.toISOString().slice(0, 10), "2026-12-11");
  assert.deepEqual(inv.sections[0].items.map((i) => i.amount), [6000000, 1500000, 750000, 4500000, 4500000, 150000]);
  assert.deepEqual(inv.sections[0].items.map((i) => i.quantity), [null, null, 2, 1, 1, 1.5]);
  assert.equal(inv.subtotal, 17400000);
  assert.equal(inv.total, 17400000);
  assert.equal(inv.overdue, false);
  assert.ok(inv.preview.sections[0].rows[5].quantity.includes("1,5"));
  const crew = await db.invoiceItem.findFirstOrThrow({ where: { section: { invoiceId: inv.id }, description: "Crew harian" } });
  assert.equal(Number(crew.quantity), 1.5);

  const bad = async (patch, path) => {
    const r = await call("/invoices", "POST", { ...body, ...patch });
    expected(r, 422, "VALIDATION_ERROR");
    assert.ok(r.body.error.details.some((d) => d.path === path), `Expected validation error on "${path}"`);
  };
  await bad({ discountAmount: 18000000 }, "discountAmount");
  await bad({ sections: [{ title: "S", items: [{ description: "x", quantity: 1, unitPrice: 1000.5 }] }] }, "sections.0.items.0.unitPrice");
  await bad({ sections: [{ title: "S", items: [{ description: "x", quantity: 1.005, unitPrice: 1000 }] }] }, "sections.0.items.0.quantity");
  await bad({ total: 1 }, "");
  await bad({ dueDate: "2026-12-10" }, "dueDate");
  await bad({ bankAccountId: otherBank.id }, "bankAccountId");
  await bad({ customerId: archivedCustomer.id }, "customerId");

  const put = expected(await call(`/invoices/${inv.id}`, "PUT", {
    ...body,
    sections: [{ title: "ONLY", items: [{ description: "One", quantity: 3, unitPrice: 1000 }] }],
  }), 200);
  assert.equal(put.total, 3000);
  assert.equal(await db.invoiceSection.count({ where: { invoiceId: inv.id } }), 1);
  assert.equal(await db.invoiceItem.count({ where: { section: { invoiceId: inv.id } } }), 1);

  assert.ok(expected(await call("/invoices?status=draft&q=fixture launch"), 200).length >= 1);
  expected(await call(`/invoices/${inv.id}`, "DELETE"), 200);
  expected(await call(`/invoices/${inv.id}`), 404, "NOT_FOUND");
  expected(await call("/invoices", "GET", undefined, editor), 403, "FORBIDDEN");
  console.log("PASS invoice drafts");
  return { otherIssuer, otherBank, baseBody: body };
}

// Task 6: issue, pay, void, concurrency numbering (RF1), snapshot immutability (RF5).
async function lifecycleChecks({ db, request, token, editor }, issuerA, masters, draftContext) {
  const call = (path, method = "GET", body, bearer = token) => request(`${api}${path}`, { method, body, token: bearer });
  const issue = (id, body, bearer = token) => call(`/invoices/${id}/issue`, "POST", body, bearer);
  const pay = (id, body = {}, bearer = token) => call(`/invoices/${id}/pay`, "POST", body, bearer);
  const voidInv = (id, body, bearer = token) => call(`/invoices/${id}/void`, "POST", body, bearer);
  const makeDraft = (issuerId, overrides = {}) => call("/invoices", "POST", {
    ...draftContext.baseBody,
    issuerId,
    bankAccountId: issuerId === issuerA.id ? masters.bankAccount.id : draftContext.otherBank.id,
    ...overrides,
  }).then((r) => expected(r, 201));

  // Counter for issuerA 2026 was set to nextNumber: 3 in issuerChecks.
  const d1 = await makeDraft(issuerA.id);
  const one = expected(await issue(d1.id, { numberMode: "auto" }), 200);
  assert.equal(one.number, "INV/2026/0003");
  assert.equal(one.status, "issued");
  assert.equal(one.numberIsCustom, false);

  // RF5: snapshot preserves original names even after master updates.
  await call(`/customers/${masters.customer.id}`, "PUT", { name: "Renamed Customer" });
  await call(`/issuers/${issuerA.id}`, "PUT", { name: "Renamed Issuer" });
  const snap = (await db.invoice.findUniqueOrThrow({ where: { id: d1.id } })).issuedSnapshot;
  assert.equal(snap.billTo.name, "Fixture Customer Alpha");
  assert.equal(snap.issuer.name, "Fixture Issuer API 2");
  assert.equal(snap.payment.accountNumber, "0000000001");
  await call(`/customers/${masters.customer.id}`, "PUT", { name: "Fixture Customer Alpha" });
  await call(`/issuers/${issuerA.id}`, "PUT", { name: "Fixture Issuer API 2" });

  // Immutability after issue
  expected(await call(`/invoices/${d1.id}`, "PUT", draftContext.baseBody), 409, "INVOICE_NOT_DRAFT");
  expected(await call(`/invoices/${d1.id}`, "DELETE"), 409, "INVOICE_NOT_DRAFT");
  expected(await issue(d1.id, { numberMode: "auto" }), 409, "INVALID_STATUS_TRANSITION");

  // RF1: concurrent auto issue produces unique sequential numbers
  const drafts = await Promise.all([1, 2, 3, 4, 5].map(() => makeDraft(issuerA.id)));
  const results = await Promise.all(drafts.map((d) => issue(d.id, { numberMode: "auto" })));
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200, 200]);
  assert.deepEqual(
    results.map((r) => r.body.data.number).sort(),
    ["INV/2026/0004", "INV/2026/0005", "INV/2026/0006", "INV/2026/0007", "INV/2026/0008"],
  );

  // Custom number & sequence advancement
  const c1 = expected(await issue((await makeDraft(issuerA.id)).id, { numberMode: "custom", number: "INV/2026/0020" }), 200);
  assert.equal(c1.numberIsCustom, true);
  expected(await issue((await makeDraft(issuerA.id)).id, { numberMode: "custom", number: "INV/2026/0020" }), 409, "NUMBER_EXISTS");
  expected(await issue((await makeDraft(issuerA.id)).id, { numberMode: "custom", number: "" }), 422, "VALIDATION_ERROR");
  assert.equal(expected(await issue((await makeDraft(issuerA.id)).id, { numberMode: "auto" }), 200).number, "INV/2026/0021");
  expected(await issue((await makeDraft(issuerA.id)).id, { numberMode: "custom", number: "FX/FREE/1" }), 200);

  // Separate counters per issuer and per year
  assert.equal(expected(await issue((await makeDraft(draftContext.otherIssuer.id)).id, { numberMode: "auto" }), 200).number, "INV/2026/0001");
  assert.equal(expected(await issue((await makeDraft(issuerA.id, { issueDate: "2027-01-05", dueDate: "2027-01-12" })).id, { numberMode: "auto" }), 200).number, "INV/2027/0001");

  // RF4: issue rejects archived customer
  const tempCust = expected(await call("/customers", "POST", { name: "Temp Archived" }), 201);
  const dArchived = await makeDraft(issuerA.id, { customerId: tempCust.id });
  await call(`/customers/${tempCust.id}`, "PUT", { isArchived: true });
  validation(await issue(dArchived.id, { numberMode: "auto" }), "customerId");

  // Pay / void / overdue
  const draftOnly = await makeDraft(issuerA.id);
  expected(await pay(draftOnly.id), 409, "INVALID_STATUS_TRANSITION");
  const paid = expected(await pay(one.id, { paidAt: "2026-12-16" }), 200);
  assert.equal(paid.status, "paid");
  assert.equal(paid.paidAt, "2026-12-16");
  assert.equal(paid.overdue, false);
  validation(await voidInv(one.id, { reason: "ab" }), "reason");
  const voided = expected(await voidInv(one.id, { reason: "Salah pelanggan" }), 200);
  assert.equal(voided.status, "void");
  assert.equal(voided.number, "INV/2026/0003");
  expected(await voidInv(one.id, { reason: "Salah pelanggan" }), 409, "INVALID_STATUS_TRANSITION");

  const overdueDraft = await makeDraft(issuerA.id, { issueDate: "2020-01-01", dueDate: "2020-01-05" });
  const overdueIssued = expected(await issue(overdueDraft.id, { numberMode: "auto" }), 200);
  assert.equal(expected(await call(`/invoices/${overdueIssued.id}`), 200).overdue, true);

  expected(await issue(draftOnly.id, { numberMode: "auto" }, editor), 403, "FORBIDDEN");
  expected(await pay(overdueIssued.id, {}, editor), 403, "FORBIDDEN");
  expected(await voidInv(overdueIssued.id, { reason: "Editor test" }, editor), 403, "FORBIDDEN");
  console.log("PASS invoice lifecycle and numbering");
  return { issued: one, draft: draftOnly };
}

// Task 7: server-side PDF export.
async function pdfChecks({ db, request, origin, token, editor }, issuerA, { issued, draft }) {
  const res = await fetch(origin + `${api}/invoices/${issued.id}/pdf`, {
    headers: { Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(60_000),
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/pdf");
  assert.ok(res.headers.get("content-disposition")?.includes("INV-2026-0003.pdf"));
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString("latin1"), "%PDF-");
  assert.ok(bytes.length > 1500);
  assert.ok(bytes.toString("latin1").includes("/FontFile2"));
  for (const font of ["display", "body", "body-bold", "mono"]) {
    await fs.access(`assets/fonts/invoice/${font}.ttf`);
  }

  // RF4: PDF still renders after issuer/customer/bank are archived, and draft PDF also renders.
  const draftPdf = await fetch(origin + `${api}/invoices/${draft.id}/pdf`, {
    headers: { Authorization: "Bearer " + token },
  });
  assert.equal(draftPdf.status, 200);
  assert.ok(draftPdf.headers.get("content-disposition")?.includes(`draft-${draft.id}.pdf`));

  const media = await db.media.findFirstOrThrow();
  await request(`${api}/issuers/${issuerA.id}`, { method: "PUT", token, body: { logoMediaId: media.id } });
  const withMediaPdf = await fetch(origin + `${api}/invoices/${issued.id}/pdf`, {
    headers: { Authorization: "Bearer " + token },
  });
  assert.equal(withMediaPdf.status, 200);
  await request(`${api}/issuers/${issuerA.id}`, { method: "PUT", token, body: { logoMediaId: null } });

  const editorRes = await fetch(origin + `${api}/invoices/${issued.id}/pdf`, {
    headers: { Authorization: "Bearer " + editor },
  });
  assert.equal(editorRes.status, 403);
  const unauthRes = await fetch(origin + `${api}/invoices/${issued.id}/pdf`);
  assert.equal(unauthRes.status, 401);
  console.log("PASS invoice pdf");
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
  const issuerA = await issuerChecks(withEditor);
  const masters = await bankAccountAndCustomerChecks(withEditor, issuerA);
  const draftContext = await draftChecks(withEditor, issuerA, masters);
  const lifecycle = await lifecycleChecks(withEditor, issuerA, masters, draftContext);
  await pdfChecks(withEditor, issuerA, lifecycle);
}

try {
  await runIsolatedRegression(invoiceRegression);
} catch (error) {
  console.error(error instanceof assert.AssertionError ? error.message : `Invoice regression failed (${error.code ?? error.name})`);
  process.exitCode = 1;
}
