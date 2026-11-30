import { DiagonalGallery } from "@/components/ui/DiagonalGallery";
import { getProjectGalleryItems } from "@/data/projectGallery";
import type { getDictionary } from "@/lib/i18n";
import type { Locale } from "@/types/i18n";
import "./project-gallery.css";

type ProjectGalleryProps = Readonly<{
  locale: Locale;
  content: ReturnType<typeof getDictionary>["projectGallery"];
}>;

export function ProjectGallery({ locale, content }: ProjectGalleryProps) {
  const items = getProjectGalleryItems(locale);
  if (!items.length) return null;

  return (
    <section className="project-gallery" id="project-gallery" aria-labelledby="project-gallery-heading">
      <div className="project-gallery__inner project-gallery__intro">
        <p className="project-gallery__eyebrow">{content.eyebrow}</p>
      </div>
      <div className="project-gallery__inner project-gallery__title">
        <h2 className="project-gallery__heading" id="project-gallery-heading">{content.heading}</h2>
      </div>
      <DiagonalGallery items={items} labels={content} />
    </section>
  );
}
