import { labels } from "./core";
import { moduleIcons } from "./icons";

export type Field = string | { key: string; fields: Field[]; array?: boolean };
export const sectionSpecs: { key: string; label: [string, string]; fields: Field[]; media?: string }[] = [
  { key: "navigation", label: ["Navigasi", "Navigation"], fields: ["label", "menuHeading", "openMenu", "closeMenu", "tagline", { key: "items", fields: ["id", "label"], array: true }] },
  { key: "hero", label: ["Hero", "Hero"], fields: ["headingLine1", "headingLine2", "eyebrow", "bodyDesktop", "bodyResponsive", "workCta", "contactCta", "scrollCue", "imageAlt", "mediaLabel", "annotationDesktop", "annotationTablet", "annotationMobile", "captionDesktop", "captionResponsive"], media: "hero" },
  { key: "introduction", label: ["Pengantar", "Introduction"], fields: ["label", "headingFirst", "headingSecond", "bodyDesktop", "bodyTablet", "bodyMobile", "capabilities", "cta", "annotation", "captionResponsive"], media: "introduction" },
  { key: "services", label: ["Bagian layanan", "Services section"], fields: ["label", "heading", "bodyDesktop", "bodyCompact", "explore", { key: "detail", fields: ["openDetails", "whatWeDo", "close"] }] },
  { key: "selectedProjects", label: [`Bagian ${labels.projects[0]}`, `${labels.projects[1]} section`], fields: ["eyebrow", "heading", "viewAll"] },
  { key: "capabilities", label: ["Kapabilitas", "Capabilities"], fields: ["eyebrow", "headingFirstLine", "headingSecondLine", "support", "annotation", "imageAlt", "closing", { key: "stages", fields: ["title", "description"], array: true }], media: "capabilities" },
  { key: "whyTerang", label: ["Mengapa TERANG", "Why TERANG"], fields: ["eyebrow", "heading", { key: "columns", fields: ["category", "title", "description", "metadata"], array: true }] },
  { key: "clientsTrust", label: ["Bagian klien", "Clients & Trust section"], fields: ["eyebrow", "heading", "introduction", "logosLabel", "note"] },
  { key: "projectGallery", label: ["Bagian galeri", "Project Gallery section"], fields: ["eyebrow", "heading", "previous", "next", "close", "placeholder"] },
  { key: "contactCtaSection", label: ["Ajakan kontak", "Contact CTA"], fields: ["imageCaption", "eyebrow", "headingLine1", "headingLine2", "description", "annotation"], media: "contact" },
  { key: "footer", label: ["Footer", "Footer"], fields: ["navigationLabel", { key: "navigation", fields: ["id", "label"], array: true }, "contactTitle", "socialLabel", "copyright", "tagline"] },
  { key: "seo", label: ["SEO", "SEO"], fields: ["title", "description", "ogTitle", "ogDescription", "ogImageAlt"], media: "" },
];



type Copy = [string, string];
export type FieldGroup = { title: Copy; keys: string[]; icon: string; source?: "language" | "root"; media?: boolean };

const textIcon = moduleIcons.content;
const listIcon = "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01";
const linkIcon = "M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m2 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2";
const main = (...keys: string[]): FieldGroup => ({ title: ["Teks utama", "Main copy"], keys, icon: textIcon });
const links = (title: Copy, ...keys: string[]): FieldGroup => ({ title, keys, icon: linkIcon });
const list = (title: Copy, ...keys: string[]): FieldGroup => ({ title, keys, icon: listIcon });
const media = (...keys: string[]): FieldGroup => ({ title: ["Media dan anotasi", "Media and annotations"], keys, icon: moduleIcons.media, media: true });
type SectionDetails = { description: Copy; selector: string; icon: string; groups: FieldGroup[] };

export const sectionDetails: Record<string, SectionDetails> = {
  navigation: {
    description: ["Atur menu, tautan, dan label navigasi website.", "Manage the website menu, links, and navigation labels."], selector: ".site-header", icon: listIcon,
    groups: [
      main("label", "menuHeading", "openMenu", "closeMenu", "tagline"),
      links(["Tautan menu", "Menu links"], "items"),
      { ...links(["Beranda dan tombol header", "Home and header button"], "homeLabel", "headerCta"), source: "root" },
      { ...links(["Pilihan bahasa website", "Website language options"], "label", "switchTo"), source: "language" },
    ],
  },
  hero: {
    description: ["Edit judul, gambar, dan ajakan di tampilan utama.", "Edit the main heading, image, and calls to action."], selector: ".hero", icon: moduleIcons.overview,
    groups: [
      main("headingLine1", "headingLine2", "eyebrow", "bodyDesktop", "bodyResponsive"),
      links(["Tombol dan ajakan", "Buttons and prompts"], "workCta", "contactCta", "scrollCue"),
      media("imageAlt", "mediaLabel", "annotationDesktop", "annotationTablet", "annotationMobile", "captionDesktop", "captionResponsive"),
    ],
  },
  introduction: {
    description: ["Perbarui pengenalan TERANG dan teks untuk setiap ukuran layar.", "Update TERANG’s introduction and copy for each screen size."], selector: "section[id=introduction]", icon: textIcon,
    groups: [
      main("label", "headingFirst", "headingSecond", "bodyDesktop", "bodyTablet", "bodyMobile"),
      links(["Kapabilitas dan tombol", "Capabilities and button"], "capabilities", "cta"), media("annotation", "captionResponsive"),
    ],
  },
  services: {
    description: ["Edit pengantar layanan dan label pada panel detail.", "Edit the services introduction and detail panel labels."], selector: "#services", icon: moduleIcons.services,
    groups: [main("label", "heading", "bodyDesktop", "bodyCompact", "explore"), list(["Label detail layanan", "Service detail labels"], "detail")],
  },
  selectedProjects: {
    description: ["Perbarui pengantar proyek unggulan dan tautan koleksi.", "Update the featured project introduction and collection link."], selector: "#work", icon: moduleIcons.projects,
    groups: [main("eyebrow", "heading"), links(["Tautan koleksi", "Collection link"], "viewAll")],
  },
  capabilities: {
    description: ["Edit konten dan proses kerja studio.", "Edit the studio’s capabilities and working process."], selector: "#capabilities", icon: listIcon,
    groups: [
      main("eyebrow", "headingFirstLine", "headingSecondLine", "support"),
      media("annotation", "imageAlt"), list(["Tahapan kerja", "Work stages"], "stages"),
      { title: ["Penutup", "Closing copy"], keys: ["closing"], icon: textIcon },
    ],
  },
  whyTerang: {
    description: ["Jelaskan nilai dan keunggulan studio TERANG.", "Describe the values and strengths of the TERANG studio."], selector: "#about", icon: moduleIcons.seo,
    groups: [main("eyebrow", "heading"), list(["Kolom keunggulan", "Strengths"], "columns")],
  },
  clientsTrust: {
    description: ["Edit pengantar klien, label logo, dan catatan kepercayaan.", "Edit the client introduction, logo label, and trust note."], selector: "#clients-trust", icon: moduleIcons.clients,
    groups: [main("eyebrow", "heading", "introduction"), list(["Logo dan catatan", "Logos and notes"], "logosLabel", "note")],
  },
  projectGallery: {
    description: ["Edit judul galeri dan label kontrol foto proyek.", "Edit the gallery title and project photo controls."], selector: "#project-gallery", icon: moduleIcons.gallery,
    groups: [main("eyebrow", "heading"), links(["Kontrol galeri", "Gallery controls"], "previous", "next", "close", "placeholder")],
  },
  contactCtaSection: {
    description: ["Perbarui ajakan kontak, gambar, dan keterangannya.", "Update the contact call to action, image, and caption."], selector: "#contact", icon: linkIcon,
    groups: [main("eyebrow", "headingLine1", "headingLine2", "description"), media("imageCaption", "annotation")],
  },
  footer: {
    description: ["Atur tautan penutup, label kontak, dan hak cipta.", "Manage closing links, contact labels, and copyright."], selector: ".site-footer", icon: "M3 5h18v14H3zm0 9h18",
    groups: [
      main("tagline", "copyright"),
      links(["Navigasi footer", "Footer navigation"], "navigationLabel", "navigation"),
      links(["Kontak dan media sosial", "Contact and social links"], "contactTitle", "socialLabel"),
    ],
  },
};
