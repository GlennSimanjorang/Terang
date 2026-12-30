import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { invoiceInputSchema } from "@/lib/server/invoice-schemas";
import { previewInvoice } from "@/lib/server/invoices";

export const runtime = "nodejs";

// Only blank display text has a draft substitute. Prices, rates, dates,
// limits, template constraints and legacy checks still pass the original gates.
const strict = invoiceInputSchema.extend({ invoiceId: z.string().min(1).optional() });
const blank = (label: string) => (value: unknown) =>
  typeof value === "string" && !value.trim() ? "[DRAFT: " + label + "]" : value;
const section = strict.shape.sections.element;
const line = section.shape.items.element;

const previewSchema = strict.extend({
  customer: strict.shape.customer.extend({
    name: z.preprocess(blank("customer"), strict.shape.customer.shape.name),
  }),
  projectName: z.preprocess(blank("event"), strict.shape.projectName),
  sections: strict.shape.sections.element.extend({
    title: z.preprocess(blank("section"), section.shape.title),
    items: z.array(line.extend({
      description: z.preprocess(blank("item"), line.shape.description),
    })).min(1).max(200),
  }).array().min(1).max(20),
});

export const POST = withApi(async (request: Request) => {
  await requireRole(request, ["admin"]);
  const body = await parseJson(request);
  const complete = strict.safeParse(body);
  const { invoiceId, ...input } = complete.success ? complete.data : validate(strict, validate(previewSchema, body));
  const bytes = await previewInvoice(input, invoiceId, !complete.success);
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" },
  });
});
