import type { Prisma } from "@prisma/client";
import { contentMediaReferences, matchesMediaUrl } from "@/lib/server/media-references";

function containsMedia(value: unknown, mediaId: string, mediaUrl: string) {
  return contentMediaReferences(value).some((reference) =>
    "id" in reference ? reference.id === mediaId : matchesMediaUrl(reference.url, mediaUrl),
  );
}

export async function findMediaUsage(db: Prisma.TransactionClient, mediaId: string, mediaUrl: string): Promise<string[]> {
  const [services, projects, gallery, clients, issuers, staticRows, versions] = await Promise.all([
    db.service.count({ where: { mediaId } }),
    db.project.count({ where: { mediaId } }),
    db.galleryItem.count({ where: { mediaId } }),
    db.client.count({ where: { mediaId } }),
    db.issuer.count({
      where: { OR: [{ logoMediaId: mediaId }, { signatureMediaId: mediaId }, { footerMediaId: mediaId }] },
    }),
    db.staticContent.findMany({
      select: { locale: true, draft: true, published: true },
    }),
    db.contentVersion.findMany({
      select: { locale: true, version: true, content: true },
    }),
  ]);

  const references: string[] = [];
  if (services > 0) references.push(`services (${services})`);
  if (projects > 0) references.push(`projects (${projects})`);
  if (gallery > 0) references.push(`gallery (${gallery})`);
  if (clients > 0) references.push(`clients (${clients})`);
  if (issuers > 0) references.push(`issuers (${issuers})`);

  for (const row of staticRows) {
    if (
      containsMedia(row.draft, mediaId, mediaUrl) ||
      containsMedia(row.published, mediaId, mediaUrl)
    ) {
      references.push(`content:${row.locale}`);
    }
  }

  for (const version of versions) {
    if (containsMedia(version.content, mediaId, mediaUrl)) {
      references.push(`content:${version.locale}:v${version.version}`);
    }
  }

  return references;
}
