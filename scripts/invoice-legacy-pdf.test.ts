import assert from "node:assert/strict";
import { link, mkdtemp, readFile, readdir, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { mock } from "node:test";
import PDFDocument from "pdfkit";
import { GET, POST } from "../app/api/v1/admin/invoices/[id]/pdf/route";
import { createSession } from "../lib/server/auth";
import { prisma } from "../lib/server/db";
import { InvoicePdfWrite, readInvoicePdf } from "../lib/server/invoice-pdf-storage";
import { createInvoice, deleteInvoice, getInvoice, getInvoiceRecord, updateInvoice } from "../lib/server/invoices";
import { invoiceInputSchema } from "../lib/server/invoice-schemas";

async function run() {
  const url = new URL(process.env.DATABASE_URL!);
  assert.equal(url.hostname, "localhost");
  assert.equal(url.port, "5432");
  assert.equal(url.pathname, "/terang_invoice_r031_test");
  const [target] = await prisma.$queryRaw<{ name: string; schema: string; port: number; ready: boolean }[]>
    `SELECT current_database() AS name, current_schema() AS schema, inet_server_port() AS port,
      EXISTS(SELECT 1 FROM _prisma_migrations WHERE migration_name = '20261226030000_invoice_pdf_provenance'
        AND finished_at IS NOT NULL AND rolled_back_at IS NULL) AS ready`;
  assert.deepEqual(target, { name: "terang_invoice_r031_test", schema: "public", port: 5432, ready: true });
  const issuer = await prisma.issuer.findFirstOrThrow({ where: { name: { contains: "TERANG", mode: "insensitive" } } });
  const root = await mkdtemp(path.join(tmpdir(), "legacy-pdf-"));
  const dir = path.join(root, "private");
  process.env.INVOICE_PDF_DIR = dir;
  process.env.MEDIA_DIR = path.join(root, "uploads");
  const login = async (role: "admin" | "editor") => {
    const user = await prisma.user.findFirstOrThrow({ where: { role, status: "active" } });
    const session = await prisma.$transaction(tx => createSession(user, tx));
    return { ...session, userId: user.id };
  };
  const admin = await login("admin");
  const editor = await login("editor");
  const body = (name: string) => invoiceInputSchema.parse({
    issuerId: issuer.id, customer: { name }, projectName: name, issueDate: "2026-12-26",
    sections: [{ title: name, items: [{ description: name, quantity: 1, freq: 1, unitPrice: 100 }] }],
    specs: [{ category: name, name }],
  });
  const owned = new Set<string>();
  async function fixture() {
    const saved = await createInvoice(body("Legacy QC"), admin.userId, crypto.randomUUID());
    owned.add(saved.id);
    assert.equal(saved.pdfSource, "original");
    const { pdfKey } = await getInvoiceRecord(saved.id);
    assert.ok(pdfKey);
    await prisma.invoice.update({ where: { id: saved.id }, data: { pdfKey: null } });
    await unlink(path.join(dir, pdfKey + ".pdf"));
    return saved;
  }
  const context = (id: string) => ({ params: Promise.resolve({ id }) });
  const post = (id: string, revision: number, token = admin.accessToken, confirmed = true) =>
    POST(new Request("http://localhost/pdf", {
      method: "POST", headers: { authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ revision, confirmed }),
    }), context(id));
  const download = (id: string) => GET(new Request("http://localhost/pdf?download=1", {
    headers: { authorization: "Bearer " + admin.accessToken },
  }), context(id));
  try {
    const { id, revision } = await fixture();
    const before = await getInvoiceRecord(id);
    const sequences = () => prisma.invoiceSequence.findMany({ where: { issuerId: issuer.id }, orderBy: { year: "asc" } });
    const counters = await sequences();
    assert.equal((await getInvoice(id)).pdfSource, "legacy");
    assert.equal((await post(id, revision, "")).status, 401);
    assert.equal((await post(id, revision, editor.accessToken)).status, 403);
    assert.equal((await post(id, revision, admin.accessToken, false)).status, 422);
    assert.equal((await post(id, revision + 1)).status, 409);
    const render = mock.method(PDFDocument.prototype, "end", () => { throw Error("QC render"); });
    assert.equal((await post(id, revision)).status, 500);
    render.mock.restore();
    process.env.INVOICE_PDF_DIR = path.join(root, "blocked");
    await writeFile(process.env.INVOICE_PDF_DIR, "");
    assert.equal((await post(id, revision)).status, 500);
    process.env.INVOICE_PDF_DIR = dir;
    const publish = InvoicePdfWrite.prototype.publish;
    const rollback = mock.method(InvoicePdfWrite.prototype, "publish", async function (
      this: InvoicePdfWrite, ...args: Parameters<typeof publish>
    ) {
      await publish.apply(this, args);
      throw Error("QC rollback");
    });
    assert.equal((await post(id, revision)).status, 500);
    rollback.mock.restore();
    assert.deepEqual(await readdir(dir), []);
    assert.deepEqual(await getInvoiceRecord(id), before);
    const attempts = await Promise.all([post(id, revision), post(id, revision)]);
    assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409]);
    const success = await attempts.find(r => r.ok)!.json();
    assert.equal(success.data.pdfSource, "reconstructed");
    assert.equal(success.data.pdfKey, undefined);
    const stored = await getInvoiceRecord(id);
    assert.ok(stored.pdfKey);
    assert.deepEqual(stored, { ...before, pdfKey: stored.pdfKey, pdfReconstructed: true });
    assert.deepEqual(await sequences(), counters);
    assert.equal((await getInvoice(id)).pdfSource, "reconstructed");
    const file = path.join(dir, stored.pdfKey + ".pdf");
    const bytes = await readFile(file);
    await assert.rejects(readInvoicePdf("../" + stored.pdfKey), { status: 503 });
    const alias = path.join(root, "link.pdf");
    await link(file, alias);
    assert.equal((await download(id)).status, 503);
    await unlink(alias);
    const linked = path.join(root, "linked-directory");
    await symlink(dir, linked, "junction");
    process.env.INVOICE_PDF_DIR = linked;
    assert.equal((await download(id)).status, 503);
    process.env.INVOICE_PDF_DIR = dir;
    assert.deepEqual(Buffer.from(await (await download(id)).arrayBuffer()), bytes);
    await writeFile(file, "broken");
    assert.equal((await download(id)).status, 503);
    assert.equal((await post(id, revision)).status, 409);
    assert.equal(await readFile(file, "utf8"), "broken");
    await unlink(file);
    assert.equal((await download(id)).status, 503);
    assert.equal((await post(id, revision)).status, 409);
    assert.deepEqual(await readdir(dir), []);
    await writeFile(file, bytes);
    await updateInvoice(id, body("Edited"), revision);
    assert.equal((await getInvoice(id)).pdfSource, "original");
    assert.equal((await post(id, revision + 1)).status, 409);
    const race = await fixture();
    const [generated, edited] = await Promise.all([
      post(race.id, race.revision), updateInvoice(race.id, body("Winner"), race.revision),
    ]);
    assert.ok([200, 409].includes(generated.status));
    assert.equal(edited.revision, race.revision + 1);
    assert.equal((await getInvoice(race.id)).pdfSource, "original");
    assert.equal((await download(race.id)).status, 200);
    const doomed = await fixture();
    const [result] = await Promise.all([post(doomed.id, doomed.revision), deleteInvoice(doomed.id)]);
    owned.delete(doomed.id);
    assert.ok([200, 404].includes(result.status));
    assert.equal((await post(doomed.id, doomed.revision)).status, 404);
    const expected = await prisma.invoice.findMany({ where: { id: { in: [...owned] } } });
    assert.deepEqual((await readdir(dir)).sort(), expected.map(row => row.pdfKey + ".pdf").sort());
    console.log("Legacy PDF checks passed");
  } finally {
    mock.restoreAll();
    process.env.INVOICE_PDF_DIR = dir;
    for (const id of owned) await deleteInvoice(id);
    await prisma.session.deleteMany({ where: { id: { in: [admin.sessionId, editor.sessionId] } } });
    await rm(root, { recursive: true, force: true });
  }
}

run().finally(() => prisma.$disconnect());
