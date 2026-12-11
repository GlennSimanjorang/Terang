import { getProjectGalleryItems, type GalleryItem } from "@/data/projectGallery";
import type { getDictionary } from "@/lib/i18n";
import type { Locale } from "@/types/i18n";
import { ProjectCarousel } from "./ProjectCarousel";
import "./project-gallery.css";

type ProjectGalleryProps = Readonly<{
  locale: Locale;
  content: ReturnType<typeof getDictionary>["projectGallery"];
  items?: GalleryItem[];
}>;

export function ProjectGallery({ locale, content, items = getProjectGalleryItems(locale) }: ProjectGalleryProps) {
  if (!items.length) return null;

  return (
    <section className="project-gallery" id="project-gallery" aria-labelledby="project-gallery-heading">
      <div className="project-gallery__inner">
        <p className="project-gallery__eyebrow">{content.eyebrow}</p>
        <h2 className="project-gallery__heading" id="project-gallery-heading">{content.heading}</h2>
      </div>
      <ProjectCarousel items={items} labels={content} />
    </section>
  );
}
