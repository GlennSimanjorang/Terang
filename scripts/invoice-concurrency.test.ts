import { POST } from "../app/api/v1/admin/invoices/route";
import { PUT } from "../app/api/v1/admin/invoices/[id]/route";
import { createSession } from "../lib/server/auth";
import assert from "node:assert/strict";
import { prisma } from "../lib/server/db";
import { createInvoice, updateInvoice, deleteInvoice } from "../lib/server/invoices";
import { invoiceInputSchema } from "../lib/server/invoice-schemas";

async function run() {
  const [target] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  assert.equal(target.name, "terang_invoice_r031_test");
  const { id: issuerId } = await prisma.issuer.findFirstOrThrow({ where: { name: { contains: "TERANG", mode: "insensitive" } } });
  const { id: admin } = await prisma.user.findFirstOrThrow({ where: { role: "admin", status: "active" } });
  const sequence = async () => (await prisma.invoiceSequence.aggregate({ where: { issuerId }, _sum: { lastNumber: true } }))._sum.lastNumber ?? 0;
  const before = await sequence();
  const body = (name: string, unitPrice = 100) => invoiceInputSchema.parse({
    issuerId, customer: { name }, projectName: name, issueDate: "2026-12-26",
    sections: [{ title: name, items: [{ description: name, quantity: 1, freq: 1, unitPrice }] }],
    specs: [{ category: name, name }],
  });
  const key = crypto.randomUUID();
  const input = body("QC retry");
  await assert.rejects(createInvoice(input, crypto.randomUUID(), key), { code: "P2003" });
  assert.equal(await sequence(), before);
  const submit = () => createInvoice(input, admin, key);
  const [first, retry] = await Promise.all([submit(), submit()]);
  assert.equal(first.id, retry.id);
  assert.equal((await submit()).id, first.id);
  await assert.rejects(createInvoice(body("changed"), admin, key), { code: "SUBMISSION_CONFLICT" });
  assert.equal(await sequence(), before + 1);
  const context = { params: Promise.resolve({ id: first.id }) };
  for (const role of ["editor", "admin"] as const) {
    const user = await prisma.user.findFirstOrThrow({ where: { role, status: "active" } });
    const session = await prisma.$transaction(tx => createSession(user, tx));
    try {
      const request = (method: string, data: unknown, token = "") => new Request("http://localhost/api/v1/admin/invoices", {
        method, body: JSON.stringify(data), headers: { authorization: token ? "Bearer " + token : "" },
      });
      const post = { ...input, submissionId: key };
      const put = { ...input, revision: first.revision + 1 };
      assert.equal((await POST(request("POST", post), context)).status, 401);
      assert.equal((await PUT(request("PUT", put), context)).status, 401);
      assert.equal((await POST(request("POST", post, session.accessToken), context)).status, role === "admin" ? 201 : 403);
      assert.equal((await PUT(request("PUT", put, session.accessToken), context)).status, role === "admin" ? 409 : 403);
    } finally {
      await prisma.session.delete({ where: { id: session.sessionId } });
    }
  }
  const second = await createInvoice(input, admin, crypto.randomUUID());
  assert.notEqual(first.id, second.id);
  assert.equal(await sequence(), before + 2);
  const edit = (name: string, price: number) => updateInvoice(first.id, body(name, price), first.revision);
  const results = await Promise.allSettled([edit("left", 101), edit("right", 102)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.ok(results.some(r => r.status === "rejected" && r.reason.code === "STALE_INVOICE"));
  await assert.rejects(edit("late", 103), { code: "STALE_INVOICE" });
  const read = () => prisma.invoice.findUniqueOrThrow({
    where: { id: first.id }, include: { sections: { include: { items: true } }, specs: true },
  });
  const saved = await read();
  assert.equal(saved.number, first.number);
  assert.equal(saved.revision, first.revision + 1);
  assert.equal(saved.sections[0].title, saved.projectName);
  assert.equal(saved.sections[0].items[0].description, saved.projectName);
  assert.equal(saved.specs[0].name, saved.projectName);
  assert.equal(Number(saved.total), saved.projectName === "left" ? 101 : 102);
  const broken = body("broken");
  broken.sections[0].items[0].description = "invalid\0text";
  await assert.rejects(updateInvoice(first.id, broken, saved.revision));
  assert.deepEqual(await read(), saved);
  await deleteInvoice(first.id);
  await assert.rejects(submit(), { code: "SUBMISSION_DELETED" });
  await deleteInvoice(second.id);
  console.log("R03.2 PostgreSQL checks passed");
}

run().finally(() => prisma.$disconnect());
