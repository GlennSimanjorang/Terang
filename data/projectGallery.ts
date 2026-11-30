import type { Locale } from "@/types/i18n";

export type GalleryItem = Readonly<{
  id: string;
  image: string;
  alt: string;
  title: string;
  description?: string;
  objectPosition?: string;
  order: number;
  placeholder?: boolean;
}>;

type LocalizedGalleryItem = Omit<GalleryItem, "alt" | "title" | "description"> & {
  copy: Readonly<Record<Locale, Pick<GalleryItem, "alt" | "title" | "description">>>;
};

// Replace these illustrative entries with approved project photography when available.
function placeholder(id: string, order: number, copy: LocalizedGalleryItem["copy"]): LocalizedGalleryItem {
  return { id, order, image: `/assets/project-gallery/placeholders/${id}.webp`, placeholder: true, copy };
}

const photos: readonly LocalizedGalleryItem[] = [
  placeholder("arena-lights", 10, {
    id: { title: "Konser arena", alt: "Sorot cahaya keemasan menyapu panggung merah di hadapan penonton konser" },
    en: { title: "Arena concert", alt: "Golden beams sweep a red stage over an arena concert crowd" },
  }),
  placeholder("festival-beams", 20, {
    id: { title: "Cahaya festival", alt: "Sorot lampu biru bersilangan di atas panggung festival terbuka" },
    en: { title: "Festival beams", alt: "Blue light beams cross above an outdoor festival stage" },
  }),
  placeholder("lighting-console", 30, {
    id: { title: "Konsol pencahayaan", alt: "Teknisi pencahayaan di depan konsol dengan panggung bernuansa ungu" },
    en: { title: "Lighting console", alt: "A lighting technician at a console overlooking a violet-lit stage" },
  }),
  placeholder("festival-crowd", 40, {
    id: { title: "Penonton festival", alt: "Penonton di depan panggung festival yang diterangi cahaya magenta" },
    en: { title: "Festival crowd", alt: "Festivalgoers at the front barrier under magenta stage lights" },
  }),
  placeholder("amber-stage", 50, {
    id: { title: "Panggung amber", alt: "Siluet penampil di dalam lengkungan panggung berwarna jingga keemasan" },
    en: { title: "Amber stage", alt: "A performer stands in silhouette inside a large amber stage arch" },
  }),
  placeholder("rigging", 60, {
    id: { title: "Pemasangan lampu", alt: "Kru memasang lampu di rangka panggung saat senja" },
    en: { title: "Lighting rig", alt: "Crew mount lights to an outdoor stage truss at dusk" },
  }),
  placeholder("stage-wings", 70, {
    id: { title: "Dari balik panggung", alt: "Penampil di bawah sorot hijau dilihat dari balik tirai panggung" },
    en: { title: "From the wings", alt: "A performer in green spotlights seen through the stage curtains" },
  }),
  placeholder("drummer", 80, {
    id: { title: "Drumer di panggung", alt: "Drumer tampil di bawah pencahayaan merah dan biru" },
    en: { title: "On the drums", alt: "A drummer performs under red and blue stage lighting" },
  }),
  placeholder("sunset-festival", 90, {
    id: { title: "Festival saat senja", alt: "Siluet penonton dan menara panggung di bawah langit jingga" },
    en: { title: "Festival at dusk", alt: "A festival crowd and lighting tower silhouetted against an orange sunset" },
  }),
  placeholder("stage-assembly", 100, {
    id: { title: "Persiapan arena", alt: "Tim produksi merakit rangka panggung di arena yang masih kosong" },
    en: { title: "Arena build", alt: "A production crew assembles the stage truss in an empty arena" },
  }),
  placeholder("laser-canopy", 110, {
    id: { title: "Laser di atas penonton", alt: "Laser ungu dan merah muda membentang di atas penonton konser" },
    en: { title: "Laser canopy", alt: "Pink and violet laser beams spread overhead across a concert crowd" },
  }),
  placeholder("sound-desk", 120, {
    id: { title: "Konsol audio", alt: "Tangan teknisi audio mengatur fader pada konsol pertunjukan" },
    en: { title: "Sound desk", alt: "A sound engineer adjusts the faders on a live mixing console" },
  }),
];

export function getProjectGalleryItems(locale: Locale): GalleryItem[] {
  return photos
    .map(({ copy, ...photo }) => ({ ...photo, ...copy[locale] }))
    .sort((first, second) => first.order - second.order);
}
