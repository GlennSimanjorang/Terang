import { ApiError, ok, parseJson, validate, withApi } from "@/lib/server/api";
import { requireRole } from "@/lib/server/auth";
import { testimonialCreateSchema } from "@/lib/server/collections";
import { prisma } from "@/lib/server/db";
import { triggerRevalidate } from "@/lib/server/revalidate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApi(async (request: Request) => {
  await requireRole(request, ["admin", "editor"]);
  const items = await prisma.testimonial.findMany({ orderBy: [{ order: "asc" }, { id: "asc" }] });
  return ok(items);
});

export const POST = withApi(async (request: Request) => {
  const { user } = await requireRole(request, ["admin", "editor"]);
  const body = validate(testimonialCreateSchema, await parseJson(request));
  if (body.isApproved === true && user.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "Hanya admin yang dapat menyetujui testimoni.");
  }
  const max = await prisma.testimonial.aggregate({ _max: { order: true } });

  const testimonial = await prisma.testimonial.create({
    data: {
      quote: body.quote,
      clientName: body.clientName,
      role: body.role,
      projectName: body.projectName,
      order: body.order ?? (max._max.order ?? 0) + 10,
      isApproved: user.role === "admin" ? body.isApproved ?? false : false,
      isPublished: body.isPublished ?? true,
    },
  });
  triggerRevalidate("collection.changed", ["content", "clients-trust"], ["id", "en"]);
  return ok(testimonial, {}, 201);
});
