import { prisma } from "@/lib/server/db";

function containsMedia(value: unknown, mediaId: string, mediaUrl: string, key = ""): boolean {
  if (typeof value === "string") {
    const lowerKey = key.toLowerCase();
    if (lowerKey.endsWith("mediaid")) return value === mediaId;
    // Legacy rows may reference media by URL instead of media id.
    if (lowerKey.endsWith("url")) return value === mediaUrl;
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsMedia(item, mediaId, mediaUrl, key));
  }
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).some(([childKey, childValue]) =>
      containsMedia(childValue, mediaId, mediaUrl, childKey),
    );
  }
  return false;
}

export async function findMediaUsage(mediaId: string, mediaUrl: string): Promise<string[]> {
  const [projects, gallery, clients, staticRows, versions] = await Promise.all([
    prisma.project.count({ where: { mediaId } }),
    prisma.galleryItem.count({ where: { mediaId } }),
    prisma.client.count({ where: { mediaId } }),
    prisma.staticContent.findMany({
      select: { locale: true, draft: true, published: true },
    }),
    prisma.contentVersion.findMany({
      select: { locale: true, version: true, content: true },
    }),
  ]);

  const references: string[] = [];
  if (projects > 0) references.push(`projects (${projects})`);
  if (gallery > 0) references.push(`gallery (${gallery})`);
  if (clients > 0) references.push(`clients (${clients})`);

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
