import { ApiError, notFound, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { testimonialUpdateSchema } from "@/lib/server/collections";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export const GET = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const testimonial = await prisma.testimonial.findUnique({ where: { id } });
  if (!testimonial) notFound("Testimoni tidak ditemukan.");
  return ok(testimonial);
});

export const PUT = withApi<Context>(async (request, context) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const { id } = await context.params;
  const body = validate(testimonialUpdateSchema, await parseJson(request));
  if (body.isApproved === true && user.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "Hanya admin yang dapat menyetujui testimoni.");
  }

  const existing = await prisma.testimonial.findUnique({ where: { id }, select: { id: true } });
  if (!existing) notFound("Testimoni tidak ditemukan.");

  const isApproved = user.role === "admin" ? body.isApproved : undefined;

  const testimonial = await prisma.testimonial.update({
    where: { id },
    data: {
      ...(body.quote === undefined ? {} : { quote: body.quote }),
      ...(body.clientName === undefined ? {} : { clientName: body.clientName }),
      ...(body.role === undefined ? {} : { role: body.role }),
      ...(body.projectName === undefined ? {} : { projectName: body.projectName }),
      ...(body.order === undefined ? {} : { order: body.order }),
      ...(isApproved === undefined ? {} : { isApproved }),
      ...(body.isPublished === undefined ? {} : { isPublished: body.isPublished }),
    },
  });
  triggerRevalidate("collection.changed", ["content", "clients-trust"], ["id", "en"]);
  return ok(testimonial);
});

export const DELETE = withApi<Context>(async (request, context) => {
  await requireRole(request, ["admin"]);
  const { id } = await context.params;
  await prisma.testimonial.delete({ where: { id } });
  triggerRevalidate("collection.changed", ["content", "clients-trust"], ["id", "en"]);
  return ok({ deleted: true });
});
