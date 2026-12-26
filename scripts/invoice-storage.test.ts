import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { mock } from "node:test";
import PDFDocument from "pdfkit";
import { GET } from "../app/api/v1/admin/invoices/[id]/pdf/route";
import { createSession } from "../lib/server/auth";
import { prisma } from "../lib/server/db";
import { createInvoice, updateInvoice, deleteInvoice, getInvoiceRecord } from "../lib/server/invoices";
import { InvoicePdfWrite, readInvoicePdf } from "../lib/server/invoice-pdf-storage";
import { invoiceInputSchema } from "../lib/server/invoice-schemas";

async function run() {
  const url = new URL(process.env.DATABASE_URL!);
  assert.equal(url.hostname, "localhost");
  assert.equal(url.port, "5432");
  assert.equal(url.pathname, "/terang_invoice_r031_test");
  const [target] = await prisma.$queryRaw<{ name: string; schema: string; port: number; ready: boolean }[]>
    `SELECT current_database() AS name, current_schema() AS schema, inet_server_port() AS port,
      EXISTS(SELECT 1 FROM _prisma_migrations WHERE migration_name = '20261226020000_invoice_pdf'
        AND finished_at IS NOT NULL AND rolled_back_at IS NULL) AS ready`;
  assert.deepEqual(target, { name: "terang_invoice_r031_test", schema: "public", port: 5432, ready: true });
  if (process.env.QC_PDF_RESTART_ID) {
    const record = await getInvoiceRecord(process.env.QC_PDF_RESTART_ID);
    assert.equal(record.pdfKey, process.env.QC_PDF_EXPECTED);
    await readInvoicePdf(record.pdfKey);
    return;
  }
  const issuer = await prisma.issuer.findFirstOrThrow({ where: { name: { contains: "TERANG", mode: "insensitive" } } });
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "admin", status: "active" } });
  const editor = await prisma.user.findFirstOrThrow({ where: { role: "editor", status: "active" } });
  const root = await mkdtemp(path.join(tmpdir(), "terang-pdf-"));
  const dir = path.join(root, "private");
  process.env.INVOICE_PDF_DIR = dir;
  process.env.MEDIA_DIR = path.join(root, "uploads");
  const body = (name: string, unitPrice = 100) => invoiceInputSchema.parse({
    issuerId: issuer.id, customer: { name }, projectName: name, issueDate: "2026-12-26",
    sections: [{ title: name, items: [{ description: name, quantity: 1, freq: 1, unitPrice }] }],
    specs: [{ category: name, name }],
  });
  const key = crypto.randomUUID();
  const submit = () => createInvoice(body("PDF QC"), admin.id, key);
  const sequence = async () => (await prisma.invoiceSequence.aggregate({
    where: { issuerId: issuer.id }, _sum: { lastNumber: true },
  }))._sum.lastNumber ?? 0;
  const before = await sequence();
  const session = await prisma.$transaction(tx => createSession(admin, tx));
  const other = await prisma.$transaction(tx => createSession(editor, tx));
  let owned: string | undefined;
  try {
    const renderFailure = mock.method(PDFDocument.prototype, "end", () => { throw Error("QC render"); });
    await assert.rejects(submit(), /QC render/);
    renderFailure.mock.restore();
    const publish = InvoicePdfWrite.prototype.publish;
    function failAfterWrite() {
      return mock.method(InvoicePdfWrite.prototype, "publish", async function (
        this: InvoicePdfWrite, ...args: Parameters<typeof publish>
      ) {
        await publish.apply(this, args);
        throw Error("QC rollback");
      });
    }
    const rollback = failAfterWrite();
    await assert.rejects(submit(), /QC rollback/);
    rollback.mock.restore();
    assert.deepEqual(await readdir(dir), []);
    const blocked = path.join(root, "blocked");
    await writeFile(blocked, "");
    process.env.INVOICE_PDF_DIR = blocked;
    await assert.rejects(submit());
    assert.equal(await sequence(), before);
    assert.equal(await prisma.invoiceSubmission.findUnique({ where: { key } }), null);
    process.env.INVOICE_PDF_DIR = dir;
    const first = await submit();
    owned = first.id;
    const current = () => getInvoiceRecord(first.id);
    const download = (token = session.accessToken) => GET(new Request("http://localhost/pdf?download=1", {
      headers: { authorization: token ? "Bearer " + token : "" },
    }), { params: Promise.resolve({ id: first.id }) });
    const bytes = async () => {
      const response = await download();
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.match(response.headers.get("Content-Disposition")!, /^attachment/);
      return Buffer.from(await response.arrayBuffer());
    };
    const original = await current();
    assert.ok(original.pdfKey);
    const filename = path.join(dir, original.pdfKey + ".pdf");
    const stored = await readFile(filename);
    assert.equal(stored.subarray(0, 5).toString(), "%PDF-");
    assert.equal(Number(original.total), 100);
    assert.equal((await submit()).id, first.id);
    assert.equal((await current()).pdfKey, original.pdfKey);
    assert.equal(await sequence(), before + 1);
    assert.equal((await download("")).status, 401);
    assert.equal((await download(other.accessToken)).status, 403);
    assert.deepEqual(await bytes(), stored);
    execFileSync(process.execPath, [...process.execArgv, process.argv[1]], {
      env: { ...process.env, QC_PDF_RESTART_ID: first.id, QC_PDF_EXPECTED: original.pdfKey },
    });
    await prisma.issuer.update({ where: { id: issuer.id }, data: { tagline: key } });
    try {
      assert.deepEqual(await bytes(), stored);
    } finally {
      await prisma.issuer.update({ where: { id: issuer.id }, data: { tagline: issuer.tagline, updatedAt: issuer.updatedAt } });
    }
    await assert.rejects(readInvoicePdf("../blocked"), { code: "PDF_UNAVAILABLE" });
    const edit = (name: string, price: number) => updateInvoice(first.id, body(name, price), first.revision);
    process.env.INVOICE_PDF_DIR = blocked;
    await assert.rejects(edit("blocked", 110));
    process.env.INVOICE_PDF_DIR = dir;
    const failedEdit = failAfterWrite();
    await assert.rejects(edit("rollback", 109), /QC rollback/);
    failedEdit.mock.restore();
    assert.equal((await current()).revision, first.revision);
    assert.deepEqual(await bytes(), stored);
    const results = await Promise.allSettled([edit("left", 101), edit("right", 102)]);
    assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
    assert.ok(results.some(r => r.status === "rejected" && r.reason.code === "STALE_INVOICE"));
    const winner = await current();
    assert.equal(winner.number, first.number);
    assert.equal(winner.revision, first.revision + 1);
    assert.equal(Number(winner.total), winner.projectName === "left" ? 101 : 102);
    assert.ok(winner.pdfKey && winner.pdfKey !== original.pdfKey);
    assert.deepEqual(await readdir(dir), [winner.pdfKey + ".pdf"]);
    const replacement = await bytes();
    assert.notDeepEqual(replacement, stored);
    await assert.rejects(edit("stale", 103), { code: "STALE_INVOICE" });
    assert.deepEqual(await bytes(), replacement);
    const file = path.join(dir, winner.pdfKey + ".pdf");
    await writeFile(file, "corrupt");
    assert.equal((await download()).status, 503);
    await unlink(file);
    assert.equal((await download()).status, 503);
    await writeFile(file, replacement);
    await prisma.invoice.update({ where: { id: first.id }, data: { pdfKey: null } });
    assert.equal((await download()).status, 409);
    await prisma.invoice.update({ where: { id: first.id }, data: { pdfKey: winner.pdfKey } });
    await assert.rejects(prisma.$transaction(async db => {
      await db.invoice.delete({ where: { id: first.id } });
      throw Error("QC delete");
    }), /QC delete/);
    assert.deepEqual(await bytes(), replacement);
    await deleteInvoice(first.id);
    owned = undefined;
    assert.equal((await download()).status, 404);
    assert.deepEqual(await readdir(dir), []);
    await assert.rejects(submit(), { code: "SUBMISSION_DELETED" });
    const secondIssuer = await prisma.issuer.findFirstOrThrow({
      where: { name: { contains: "PARATAXIS", mode: "insensitive" } },
    });
    const input = { ...body("PDF year"), issuerId: secondIssuer.id, discountAmount: 75 };
    Object.assign(input.sections[0].items[0], { quantity: 2, freq: 3, freqUnit: "Day" });
    const second = await createInvoice(input, admin.id, crypto.randomUUID());
    owned = second.id;
    const yearRecord = await getInvoiceRecord(second.id);
    assert.match(yearRecord.number!, /2026/);
    assert.equal(Number(yearRecord.total), 200);
    assert.equal(yearRecord.sections[0].items[0].freq, null);
    assert.equal(yearRecord.sections[0].items[0].freqUnit, null);
    assert.ok(yearRecord.pdfKey);
    await readInvoicePdf(yearRecord.pdfKey);
    process.env.INVOICE_PDF_DIR = blocked;
    await deleteInvoice(second.id);
    owned = undefined;
    process.env.INVOICE_PDF_DIR = dir;
    assert.deepEqual(await readdir(dir), [yearRecord.pdfKey + ".pdf"]);
    assert.equal(await prisma.invoice.findUnique({ where: { id: second.id } }), null);
    console.log("Invoice PDF storage checks passed");
  } finally {
    mock.restoreAll();
    process.env.INVOICE_PDF_DIR = dir;
    if (owned) await deleteInvoice(owned);
    await prisma.session.deleteMany({ where: { id: { in: [session.sessionId, other.sessionId] } } });
    await rm(root, { recursive: true, force: true });
  }
}

run().finally(() => prisma.$disconnect());
