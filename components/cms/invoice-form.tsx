"use client";

import { Icon } from "./icons";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api, CmsError, Feedback, PendingButton, useConfirm, useLanguage, useToast, useUnsaved } from "./core";
import type { IssuerDto } from "./invoice-masters";
import { InvoicePreview } from "./invoice-preview";
import { RowActionMenu } from "./row-action-menu";
import { invoiceInputSchema } from "@/lib/server/invoice-schemas";
import { formatRupiah } from "@/lib/server/invoice-format";
import { hasLegacyBilling, grossUp, lineAmount, todayIso } from "@/lib/server/invoice-math";
import {
  displayInvoiceNumber,
  type InvoicePdfModel,
} from "@/lib/server/invoice-pdf-model";
import type { InvoiceTemplateKey } from "@/lib/server/invoice-templates";

export type InvoiceSummaryDto = {
  id: string;
  number: string | null;
  numberIsCustom: boolean;
  issuerId: string;
  templateKey: InvoiceTemplateKey;
  issueDate: string;
  dueDate: string | null;
  projectName: string;
  projectVenue: string | null;
  projectEndDate: string | null;
  projectDate: string | null;
  pricingMode: "ITEM" | "PACKAGE" | "SECTION";
  packagePrice: number | null;
  subtotal: number;
  discountAmount: number;
  vatBps: number | null;
  taxAmount: number;
  total: number;
  logoWidth: number | null;
  logoHeight: number | null;
  footerWidth: number | null;
  footerHeight: number | null;
  notes: string | null;
  createdAt: string;
  revision: number;
  updatedAt: string;
  issuer: { id: string; name: string; docCode: string; templateKey: InvoiceTemplateKey; numberPrefix: string };
  customer: {
    name: string;
    contactName: string | null;
    address: string | null;
    phone: string | null;
  };
};

export type InvoiceDto = InvoiceSummaryDto & {
  pdfSource: "legacy" | "reconstructed" | "original";
  issuer: InvoiceSummaryDto["issuer"] & {
    logoMediaId: string | null;
    signatureMediaId: string | null;
    footerMediaId: string | null;
  };
  preview: InvoicePdfModel;
  sections: Array<{
    sectionPrice: number | null;
    id: string;
    order: number;
    title: string;
    items: Array<{
      id: string;
      order: number;
      description: string;
      quantity: number | null;
      unit: string | null;
      freq: number | null;
      freqUnit: string | null;
      unitPrice: number;
      amount: number;
    }>;
  }>;
  specs: Array<{
    id: string;
    order: number;
    category: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    freq: number | null;
    freqUnit: string | null;
  }>;
};

type ItemDraft = {
  description: string;
  quantity: string;
  unit: string;
  freq: string;
  freqUnit: string;
  unitPrice: string;
};

type SectionDraft = {
  sectionPrice?: string;
  title: string;
  items: ItemDraft[];
};

type SpecDraft = {
  name: string;
  quantity: string;
  unit: string;
  freq: string;
  freqUnit: string;
};

type EquipmentGroup = { id: number; category: string; items: SpecDraft[] };

function reorder<T>(rows: T[], index: number, delta: number) {
  const next = [...rows];
  const [row] = next.splice(index, 1);
  next.splice(index + delta, 0, row);
  return next;
}

type UndoEntry =
  | { message: string; kind: "section"; index: number; section: SectionDraft; sectionKey: string; wasCollapsed: boolean }
  | { message: string; kind: "item"; sectionIndex: number; index: number; item: ItemDraft }
  | { message: string; kind: "spec"; groupId: number; index: number; spec: SpecDraft };

function formatRupiahInput(value: string): string {
  const digits = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "Rp 0";
  return `Rp ${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

function RupiahInput({
  id,
  value,
  onChange,
  required,
  placeholder,
  invalid,
  describedBy,
  path,
}: {
  id?: string;
  value: string;
  onChange: (nextNumeric: string) => void;
  required?: boolean;
  placeholder?: string;
  path?: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      required={required}
      value={formatRupiahInput(value)}
      placeholder={placeholder}
      data-path={path}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => {
        if (!value.trim()) onChange("0");
      }}
      onChange={(e) => {
        if (/[-+,]/.test(e.target.value)) return;
        const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
        onChange(digits);
      }}
    />
  );
}

function decimalText(value: string, previous: string) {
  const normalized = value.replace(",", ".");
  return /^\d*(?:\.\d{0,2})?$/.test(normalized) ? normalized : previous;
}

function stepDecimal(event: React.KeyboardEvent<HTMLInputElement>, update: (value: string) => void) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  event.preventDefault();
  const value = Number(event.currentTarget.value || "0");
  const next = Math.round(value * 100) + (event.key === "ArrowUp" ? 100 : -100);
  if (next >= 1 && next <= 10000000) update(String(next / 100));
}

const emptyItem = (previous?: ItemDraft): ItemDraft => ({
  description: "",
  quantity: "1",
  unit: previous?.unit ?? "Unit",
  freq: "1",
  freqUnit: previous?.freqUnit ?? "Day",
  unitPrice: "0",
});

const emptySpec = (previous?: SpecDraft): SpecDraft => ({
  name: "",
  quantity: "1",
  unit: previous?.unit ?? "Unit",
  freq: "1",
  freqUnit: previous?.freqUnit ?? "Day",
});

function fieldPathToId(formId: string, path: string): string | undefined {
  if (path === "packagePrice") return formId + "-packagePrice";
  const sectionPrice = /^sections\.(\d+)\.sectionPrice$/.exec(path);
  if (sectionPrice) return `${formId}-section-${sectionPrice[1]}-price`;
  if (path === "issuerId") return `${formId}-issuerId`;
  if (path === "number") return `${formId}-number`;
  if (path === "customer.name") return `${formId}-customer-name`;
  if (path === "issueDate") return `${formId}-issueDate`;
  if (path === "dueDate") return `${formId}-dueDate`;
  if (path === "projectName") return `${formId}-projectName`;
  const secMatch = /^sections\.(\d+)\.title$/.exec(path);
  if (secMatch) return `${formId}-section-${secMatch[1]}-title`;
  const priceMatch = /^sections\.(\d+)\.items\.(\d+)\.unitPrice$/.exec(path);
  if (priceMatch) return `${formId}-item-${priceMatch[1]}-${priceMatch[2]}-unitPrice`;
  const qtyMatch = /^sections\.(\d+)\.items\.(\d+)\.quantity$/.exec(path);
  if (qtyMatch) return `${formId}-item-${qtyMatch[1]}-${qtyMatch[2]}-quantity`;
  const freqMatch = /^sections\.(\d+)\.items\.(\d+)\.freq$/.exec(path);
  if (freqMatch) return `${formId}-item-${freqMatch[1]}-${freqMatch[2]}-freq`;
  return undefined;
}

const actionPaths = {
  up: "M12 20V4m-7 7 7-7 7 7",
  down: "M12 4v16m-7-7 7 7 7-7",
  remove: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  expand: "M5 9l7 7 7-7",
  collapse: "M5 15l7-7 7 7",
  add: "M5 12h14M12 5v14",
};

function ItemAction({ icon, label, ...props }: {
  icon: keyof typeof actionPaths;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  "aria-expanded"?: boolean;
}) {
  return <button type="button" className={icon === "add" ? "cms-button invoice-add" : "cms-icon-button invoice-action"}
    data-action={icon} aria-label={label} title={label} {...props}>
    <Icon path={actionPaths[icon]} size={17} />
    {icon === "add" && label}
  </button>;
}

export function InvoiceForm({
  invoice,
  onSaved,
  onCancel,
}: {
  invoice?: InvoiceDto;
  onSaved: (invoice: InvoiceDto) => void;
  onCancel: () => void;
}) {
  const { t } = useLanguage();
  const notify = useToast();
  const { confirmNeutral, confirmation } = useConfirm();
  const formId = useId();
  type Step = "info" | "billing" | "equipment" | "review";
  const [active, setActive] = useState<Step>("info");
  const [visited, setVisited] = useState<Step[]>([]);
  const editor = useRef<HTMLDivElement>(null);

  const [mobilePane, setMobilePane] = useState<"form" | "preview">("form");
  const [formExpanded, setFormExpanded] = useState(false);
  const formExpandButton = useRef<HTMLButtonElement>(null);
  const [issuers, setIssuers] = useState<IssuerDto[]>([]);
  const [createTemplate, setCreateTemplate] = useState<InvoiceTemplateKey>("terang");
  const templateKey = invoice?.templateKey ?? createTemplate;
  const selectedIssuer = issuers.find((issuer) =>
    invoice ? issuer.id === invoice.issuerId : issuer.templateKey === templateKey,
  );
  const issuerId = invoice?.issuerId ?? selectedIssuer?.id ?? "";
  const [lookup, setLookup] = useState<{ issuerId: string; issueDate: string; number: string | null; numberPrefix?: string }>();
  const [issueDate, setIssueDate] = useState(invoice?.issueDate ?? todayIso());
  const numberPreview = !issueDate ? null : lookup?.issuerId === issuerId && lookup.issueDate === issueDate ? lookup.number : undefined;
  const [dueDate, setDueDate] = useState(invoice?.dueDate ?? "");

  const [customerName, setCustomerName] = useState(invoice?.customer.name ?? "");
  const [customerPic, setCustomerPic] = useState(invoice?.customer.contactName ?? "");
  const [customerAddress, setCustomerAddress] = useState(invoice?.customer.address ?? "");
  const [customerPhone, setCustomerPhone] = useState(invoice?.customer.phone ?? "");

  const [projectName, setProjectName] = useState(invoice?.projectName ?? "");
  const [projectVenue, setProjectVenue] = useState(invoice?.projectVenue ?? "");
  const [vatEnabled, setVatEnabled] = useState(invoice?.vatBps != null);
  const [rate, setRate] = useState(String((invoice?.vatBps ?? 250) / 100));
  const [range, setRange] = useState(!!invoice?.projectEndDate);
  const [endDate, setEndDate] = useState(invoice?.projectEndDate ?? "");
  const [projectDate, setProjectDate] = useState(invoice?.projectDate ?? "");
  const defaults = [
    "Harga yang tertera untuk 1 acara di lokasi yang sama.",
    "Harga yang tertera belum termasuk dengan nilai PPN yang berlaku.",
    "DP 0% Pelunasan 1 Minggu.",
    "DP 50% Pelunasan 2 Minggu.",
    "Item yang tidak terdapat di list akan dikenakan biaya tambahan (add cost).",
  ];
  const [enabled, setEnabled] = useState(invoice?.notes != null);
  const [entries, setEntries] = useState(invoice?.notes?.split(/\r?\n/) ?? defaults);
  const normalizedNotes = entries.map(value => value.trim()).filter(Boolean).join("\n");
  const [notes, setNotes] = useState(invoice?.notes ?? "");

  const [mode, setMode] = useState<InvoiceDto["pricingMode"]>(invoice?.pricingMode ?? "PACKAGE");
  const [packagePrice, setPackagePrice] = useState(String(invoice?.packagePrice ?? 0));
  const [sections, setSections] = useState<SectionDraft[]>(() =>
    invoice?.sections.length
      ? invoice.sections.map((s) => ({
          sectionPrice: String(s.sectionPrice ?? 0),
          title: s.title,
          items: s.items.map((i) => ({
            description: i.description,
            quantity: i.quantity !== null ? String(i.quantity) : "",
            unit: i.unit ?? "",
            freq: i.freq !== null ? String(i.freq) : "",
            freqUnit: i.freqUnit ?? "",
            unitPrice: String(i.unitPrice),
          })),
        }))
      : [{ title: "EQUIPMENT", items: [emptyItem()] }],
  );
  const [sectionKeys, setSectionKeys] = useState<string[]>(() =>
    Array.from({ length: invoice?.sections.length || 1 }, (_, index) => `section-${index}`),
  );
  const nextSectionKey = useRef(sectionKeys.length);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(() => new Set());

  const [groups, setGroups] = useState<EquipmentGroup[]>(() => {
    const result: EquipmentGroup[] = [];
    for (const sp of invoice?.specs ?? []) {
      if (result.at(-1)?.category !== sp.category) {
        result.push({ id: result.length, category: sp.category, items: [] });
      }
      result[result.length - 1].items.push({
        name: sp.name,
        quantity: sp.quantity !== null ? String(sp.quantity) : "",
        unit: sp.unit ?? "",
        freq: sp.freq !== null ? String(sp.freq) : "",
        freqUnit: sp.freqUnit ?? "",
      });
    }
    return result;
  });
  const nextGroupId = useRef(groups.length);
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const specs = groups.flatMap(group => group.items);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  // Draft validity also feeds the PDF and step indicators. Only expose fields
  // the user left or explicitly asked us to validate.
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const [undo, setUndo] = useState<UndoEntry | null>(null);
  const snapshot = JSON.stringify({
    templateKey,
    issueDate,
    dueDate,
    customerName,
    customerPic,
    customerAddress,
    customerPhone,
    projectName,
    projectVenue,
    range, endDate, vatEnabled, rate,
    projectDate,
    notes, enabled, entries,
    mode,
    packagePrice,
    sections,
    groups,
  });
  const [baseline, setBaseline] = useState<string>(() => snapshot);
  const dirty = snapshot !== baseline;
  const router = useRouter();
  useUnsaved(dirty && !busy, href => requestLeave(() => router.push(href)));

  useEffect(() => {
    if (!formExpanded) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector(".cms dialog[open]")) return;
      setFormExpanded(false);
      requestAnimationFrame(() => formExpandButton.current?.focus({ preventScroll: true }));
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [formExpanded]);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 15000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  // Load the two fixed template issuers (TERANG & PARATAXIS).
  useEffect(() => {
    const controller = new AbortController();
    void api<IssuerDto[]>("admin/issuers", "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setIssuers(res.data);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason);
      });
    return () => controller.abort();
  }, [invoice]);

  // Preview next automatic invoice number when creating a new invoice.
  useEffect(() => {
    if (invoice || !issuerId || !issueDate) return;
    const controller = new AbortController();
    void api<{ number: string; numberPrefix: string }>(
      `admin/invoices/next-number?issuerId=${encodeURIComponent(issuerId)}&issueDate=${encodeURIComponent(issueDate)}`,
      "GET",
      undefined,
      controller.signal,
    )
      .then((res) => {
        if (!controller.signal.aborted) setLookup({ issuerId, issueDate, number: res.data.number, numberPrefix: res.data.numberPrefix });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLookup({ issuerId, issueDate, number: null });
      });
    return () => controller.abort();
  }, [invoice, issuerId, issueDate]);

  const isTerang = templateKey === "terang";

  const pricingMode = isTerang ? "ITEM" : mode;
  const preserveBilling = !isTerang && invoice && hasLegacyBilling(invoice);
  function changePricing(next: InvoiceDto["pricingMode"]) {
    if (next === mode || preserveBilling) return;
    const populated = Number(packagePrice) !== 0 || sections.length > 1 || sections.some((section) =>
      Number(section.sectionPrice ?? 0) !== 0 || section.items.length > 1 ||
      section.items.some((item) => item.description.trim() || Number(item.unitPrice) !== 0 ||
        item.quantity !== "1" || item.unit !== "Unit"),
    );
    if (!populated) {
      setMode(next);
      return;
    }
    confirmNeutral(
      {
        title: t("Ubah mode harga?", "Change pricing mode?"),
        description: t(
          "Harga dan total dapat berubah. Rincian tetap tersimpan. Harga tidak dikonversi.",
          "Prices and totals may change. Billing details are retained. Prices are not converted.",
        ),
        label: t("Ubah mode", "Change mode"),
      },
      () => setMode(next),
    );
  }
  function handleSelectTemplate(nextIssuer: IssuerDto) {
    if (invoice) return; // Template locked on edit
    setCreateTemplate(nextIssuer.templateKey);
  }

  function handleIssueDateChange(nextDate: string) {
    setIssueDate(nextDate);
  }

  // Use the same template rules as the save handler.
  const rowAmounts: number[][] = [];
  const allAmounts: number[] = [];
  for (const section of sections) {
    const secAmounts: number[] = [];
    for (const item of section.items) {
      const qty = item.quantity.trim() === "" ? null : Number(item.quantity);
      const freq = !isTerang || item.freq.trim() === "" ? null : Number(item.freq);
      const price = pricingMode === "ITEM" ? Number(item.unitPrice || "0") : 0;
      try {
        const amt = preserveBilling ? invoice.sections[rowAmounts.length]?.items[secAmounts.length]?.amount ?? Number.NaN : lineAmount(qty, price, freq ?? 1);
        secAmounts.push(amt);
        allAmounts.push(amt);
      } catch {
        secAmounts.push(Number.NaN);
      }
    }
    rowAmounts.push(secAmounts);
  }

  const amountsValid = allAmounts.length > 0 && !rowAmounts.flat().some(Number.isNaN);
  const applyVat = !isTerang && !preserveBilling && vatEnabled;
  const vatBps = applyVat ? (/^\d+([.,]\d{1,2})?$/.test(rate) ? Math.round(Number(rate.replace(",", ".")) * 100) : NaN) : null;
  let previewTotals: ReturnType<typeof grossUp> | null = null;
  if (amountsValid) {
    try {
      previewTotals = preserveBilling ? invoice : grossUp(
        pricingMode === "PACKAGE" ? [Number(packagePrice)] :
        pricingMode === "SECTION" ? sections.map((section) => Number(section.sectionPrice ?? 0)) : allAmounts, vatBps,
      );
    } catch {
      previewTotals = null;
    }
  }

  // Preserve contiguous category order, including repeated names separated by other groups.
  const includedSpecs = groups.flatMap(group =>
    group.items.filter(spec => spec.name.trim()).map(spec => ({ category: group.category, spec })),
  );
  const specIndexes = new Map(includedSpecs.map(({ spec }, index) => [spec, index] as const));

  function invoicePayload() {
    return {
      vatBps,
      pricingMode,
      packagePrice: pricingMode === "PACKAGE" ? Number(packagePrice) : null,
      issuerId,
      customer: {
        name: customerName.trim(),
        contactName: customerPic.trim() || null,
        address: customerAddress.trim() || null,
        phone: customerPhone.trim() || null,
      },
      issueDate,
      dueDate: dueDate.trim() || null,
      projectName: projectName.trim(),
      projectVenue: projectVenue.trim() || null,
      projectEndDate: range ? endDate : null,
      projectDate: projectDate.trim() || null,
      notes: (isTerang ? enabled && normalizedNotes : notes.trim()) || null,
      sections: sections.map((sec) => ({
        sectionPrice: pricingMode === "SECTION" ? Number(sec.sectionPrice ?? 0) : null,
        title: sec.title.trim() || (isTerang ? "EQUIPMENT" : ""),
        items: sec.items.map((item) => ({
          description: item.description.trim(),
          quantity: item.quantity.trim() === "" ? null : Number(item.quantity),
          unit: item.unit.trim() || null,
          freq: !isTerang || item.freq.trim() === "" ? null : Number(item.freq),
          freqUnit: (isTerang && item.freqUnit.trim()) || null,
          unitPrice: pricingMode === "ITEM" ? Number(item.unitPrice || "0") : 0,
        })),
      })),
      specs: isTerang
        ? includedSpecs.map(({ category, spec: sp }) => ({
              category: category.trim() || "Lainnya",
              name: sp.name.trim(),
              quantity: sp.quantity.trim() === "" ? null : Number(sp.quantity),
              unit: sp.unit.trim() || null,
              freq: sp.freq.trim() === "" ? null : Number(sp.freq),
              freqUnit: sp.freqUnit.trim() || null,
            }))
        : [],
    };
  }

  function moveSection(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    setSectionKeys((prev) => reorder(prev, index, delta));
    setSections((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function toggleSection(key: string) {
    setCollapsedSections((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function collapseAllSections() {
    setCollapsedSections(new Set(sectionKeys));
  }

  function expandAllSections() {
    setCollapsedSections(new Set());
  }

  function moveItem(sIdx: number, iIdx: number, delta: -1 | 1) {
    const next = iIdx + delta;
    const adjacent = next < 0 || next >= sections[sIdx].items.length;
    const group = adjacent ? sIdx + delta : sIdx;
    if (!sections[group] || (adjacent && !isTerang)) return;
    const index = adjacent ? (delta > 0 ? 0 : sections[group].items.length - 1) : next;
    setSections(previous => {
      const copy = previous.map(section => ({ ...section, items: [...section.items] }));
      const item = copy[sIdx].items[iIdx];
      copy[sIdx].items[iIdx] = copy[group].items[index];
      copy[group].items[index] = item;
      return copy;
    });
  }

  function removeSection(index: number) {
    if (preserveBilling || sections.length <= 1) return;
    const section = sections[index];
    const sectionKey = sectionKeys[index];
    const wasCollapsed = collapsedSections.has(sectionKey);
    const remove = () => {
      setUndo({ message: isTerang ? t("Item dihapus.", "Item removed.") : t("Bagian dihapus.", "Section removed."), kind: "section", index, section, sectionKey, wasCollapsed });
      setSections(previous => previous.filter((_, sectionIndex) => sectionIndex !== index));
      setSectionKeys((previous) => previous.filter((_, sectionIndex) => sectionIndex !== index));
      setCollapsedSections((previous) => {
        const next = new Set(previous);
        next.delete(sectionKey);
        return next;
      });
    };
    if (isTerang) {
      confirmNeutral({
        title: t("Hapus item?", "Remove item?"),
        description: section.items[0].description || t("Item akan dihapus.", "This item will be removed."),
        label: t("Hapus item", "Remove item"),
      }, remove);
      return;
    }
    const populated = section.title.trim() || section.items.length > 1 || Number(section.sectionPrice ?? 0) !== 0 || section.items.some(item =>
      item.description.trim() || Number(item.unitPrice) !== 0 || item.quantity !== "1" ||
      item.freq !== "1" || item.unit !== "Unit" || item.freqUnit !== "Day");
    if (!populated) return remove();
    confirmNeutral({
      title: t("Hapus bagian tagihan?", "Remove billing section?"),
      description: t("Semua item dan harga di bagian ini akan dihapus.", "All items and prices in this section will be removed."),
      label: t("Hapus bagian", "Remove section"),
    }, remove);
  }

  function removeItem(sIdx: number, iIdx: number) {
    const section = sections[sIdx];
    if (!section) return;
    if (section.items.length <= 1) {
      if (isTerang && sections.length > 1) removeSection(sIdx);
      return;
    }
    setUndo({
      message: t("Item dihapus.", "Item removed."),
      kind: "item",
      sectionIndex: sIdx,
      index: iIdx,
      item: section.items[iIdx],
    });
    setSections((prev) =>
      prev.map((sec, idx) => (idx === sIdx ? { ...sec, items: sec.items.filter((_, ii) => ii !== iIdx) } : sec)),
    );
  }

  function changeGroup(id: number, update: (group: EquipmentGroup) => EquipmentGroup) {
    setGroups(previous => previous.map(group => group.id === id ? update(group) : group));
  }

  function changeItems(id: number, update: (items: SpecDraft[]) => SpecDraft[]) {
    changeGroup(id, group => ({ ...group, items: update(group.items) }));
  }

  function addEquipment(group: EquipmentGroup) {
    changeItems(group.id, items => [...items, emptySpec(items.at(-1))]);
    requestAnimationFrame(() => document.getElementById(formId + "-equipment-" + group.id + "-" + group.items.length)?.focus());
  }

  function removeGroup(group: EquipmentGroup) {
    const remove = () => {
      setGroups(previous => previous.filter(row => row.id !== group.id));
      setUndo(null);
    };
    if (!group.items.length) return remove();
    confirmNeutral({
      title: t("Hapus kategori alat?", "Remove equipment category?"),
      description: t("Semua alat di kategori ini akan dihapus.", "All equipment in this category will be removed."),
      label: t("Hapus kategori", "Remove category"),
    }, remove);
  }

  function removeSpec(group: EquipmentGroup, index: number) {
    setUndo({ message: t("Alat dihapus.", "Equipment removed."), kind: "spec", groupId: group.id, index, spec: group.items[index] });
    changeItems(group.id, items => items.filter((_, i) => i !== index));
  }

  function undoRemoval() {
    if (!undo) return;
    const entry = undo;
    setUndo(null);
    if (entry.kind === "section") {
      setSections((prev) => {
        const next = [...prev];
        next.splice(Math.min(entry.index, next.length), 0, entry.section);
        return next;
      });
      setSectionKeys((prev) => {
        const next = [...prev];
        next.splice(Math.min(entry.index, next.length), 0, entry.sectionKey);
        return next;
      });
      setCollapsedSections((previous) => {
        const next = new Set(previous);
        if (entry.wasCollapsed) next.add(entry.sectionKey);
        else next.delete(entry.sectionKey);
        return next;
      });
      return;
    }
    if (entry.kind === "spec") {
      changeItems(entry.groupId, (prev) => {
        const next = [...prev];
        next.splice(Math.min(entry.index, next.length), 0, entry.spec);
        return next;
      });
      return;
    }
    setSections((prev) =>
      prev.map((sec, idx) => {
        if (idx !== entry.sectionIndex) return sec;
        const items = [...sec.items];
        items.splice(Math.min(entry.index, items.length), 0, entry.item);
        return { ...sec, items };
      }),
    );
  }

  function requestLeave(proceed: () => void) {
    if (!dirty || busy) {
      proceed();
      return;
    }
    confirmNeutral(
      {
        title: t("Buang perubahan yang belum disimpan?", "Discard unsaved changes?"),
        description: t("Semua perubahan pada invoice ini akan hilang.", "All changes to this invoice will be lost."),
        cancelLabel: t("Lanjutkan mengedit", "Keep Editing"),
        label: t("Buang Perubahan", "Discard Changes"),
      },
      () => {
        setBaseline(snapshot);
        proceed();
      },
    );
  }

  const [originalRevision] = useState(invoice?.revision);
  const submitting = useRef(false);
  const submission = useRef<string | null>(null);

  const labels = {
    info: t("Informasi", "Information"),
    billing: t("Rincian Tagihan", "Billing details"),
    equipment: t("Peralatan", "Equipment"),
    review: t("Tinjauan", "Review"),
  };
  const steps: Step[] = isTerang ? ["info", "billing", "equipment", "review"] : ["info", "billing", "review"];
  const dateLabel = (value: string) => value ? new Date(value + "T00:00:00Z").toLocaleDateString(t("id-ID","en-GB"), {dateStyle:"medium", timeZone:"UTC"}) : "-";
  const current = steps.indexOf(active);
  const draft = invoicePayload();
  const issues = invoiceInputSchema.safeParse(draft).error?.issues ?? [];
  const problems = new Map<string, string>();
  const prompts: Record<string, string> = {
    "customer.name": t("Isi nama pelanggan.", "Enter the customer name."),
    issueDate: t("Isi tanggal invoice.", "Enter the invoice date."),
    projectName: t("Isi nama acara.", "Enter the event name."),
    title: t("Isi judul bagian.", "Enter a section title."),
    description: t("Isi deskripsi item.", "Enter an item description."),
    dueDate: t("Periksa tanggal jatuh tempo.", "Check the due date."),
    projectDate: t("Periksa tanggal acara.", "Check the event date."),
    projectEndDate: t("Periksa tanggal akhir.", "Check the end date."),
    unitPrice: t("Periksa harga satuan.", "Check the unit price."),
    sectionPrice: t("Periksa harga bagian.", "Check the section price."),
    packagePrice: t("Periksa harga paket.", "Check the package price."),
    unit: t("Periksa satuan.", "Check the unit."),
    freqUnit: t("Periksa satuan frekuensi.", "Check the frequency unit."),
    category: t("Periksa kategori.", "Check the category."),
    notes: t("Batasi catatan hingga 1000 karakter.", "Limit notes to 1000 characters."),
    quantity: t("Periksa jumlah item.", "Check the quantity."),
    freq: t("Periksa frekuensi.", "Check the frequency."),
    name: t("Isi nama alat.", "Enter the equipment name."),
    vatBps: t("Periksa tarif PPN.", "Check the VAT rate."),
  };
  const missing = new Set(["customer.name", "projectName", "description", "title"]);
  let blocked = false;
  for (const item of issues) {
    const path = item.path.join(".");
    const key = Object.hasOwn(prompts, path) ? path : String(item.path.at(-1));
    if (item.code !== "too_small" || !missing.has(key)) blocked = true;
    problems.set(path, prompts[key] ?? t("Periksa nilai pada kolom ini.", "Check the value in this field."));
  }
  if (dueDate && dueDate < issueDate) {
    problems.set("dueDate", t("Tanggal jatuh tempo mendahului tanggal invoice.", "Due date cannot precede the invoice date."));
    blocked = true;
  }
  if (range && (!projectDate || !endDate || endDate < projectDate)) {
    blocked = true;
    problems.set(projectDate ? "projectEndDate" : "projectDate", t("Periksa rentang tanggal.", "Check date range."));
  }
  if (!previewTotals) {
    blocked = true;
    const pricePath = applyVat && !Number.isFinite(vatBps) ? "vatBps"
      : pricingMode === "PACKAGE" ? "packagePrice"
      : pricingMode === "SECTION" ? "sections.0.sectionPrice" : "sections.0.items.0.unitPrice";
    const hasPriceError = Array.from(problems.keys()).some(path =>
      /(?:^|\.)(quantity|freq|vatBps|unitPrice|sectionPrice|packagePrice)$/.test(path));
    if (!hasPriceError) problems.set(pricePath, t("Periksa harga dan VAT.", "Check prices and VAT."));
  }

  const fieldErrors = new Map<string, string>(Object.entries(serverFields));
  for (const [path, message] of problems) {
    if (checked.has(path)) fieldErrors.set(path, message);
  }

  function fieldId(path: string) {
    return formId + "-issue-" + path.replaceAll(".", "-") + "-error";
  }

  function attributes(path: string) {
    const invalid = fieldErrors.has(path);
    return {
      "data-path": path,
      "aria-invalid": invalid || undefined,
      "aria-describedby": invalid ? fieldId(path) : undefined,
    };
  }

  function fieldIssue(path: string) {
    const message = fieldErrors.get(path);
    return message && <span id={fieldId(path)} className="invoice-field-description">{message}</span>;
  }

  function contextLabel(path: string) {
    const [root, a, , b] = path.split(".");
    if (root === "sections" && a != null) {
      const item = b != null ? Number(b) + 1 : null;
      const preceding = sections.slice(0, Number(a)).reduce((total, section) => total + section.items.length, 0);
      const group = isTerang ? "" : t("Bagian ", "Section ") + (Number(a) + 1);
      const row = item && (t("Item ", "Item ") + (isTerang ? preceding + item : item));
      return [group, row].filter(Boolean).join(" / ");
    }
    if (root === "specs" && a != null) {
      return t("Alat ", "Equipment ") + (Number(a) + 1);
    }
    return labels[sectionFor(path)];
  }

  function sectionFor(path: string): Step {
    const root = path.split(".")[0];
    if (root === "specs") return isTerang ? "equipment" : "billing";
    if (["sections", "vatBps", "packagePrice", "notes", "pricingMode"].includes(root)) return "billing";
    return "info";
  }

  const incompleteSteps = new Set(Array.from(new Set([...problems.keys(), ...fieldErrors.keys()]), sectionFor));
  if (!preserveBilling && !isTerang && sections.some(section => !section.title.trim())) incompleteSteps.add("billing");

  function navigate(step: Step) {
    setVisited(previous => Array.from(new Set([...previous, active, step])));
    setActive(step);
    setMobilePane("form");
    window.requestAnimationFrame(() => {
      editor.current?.focus({ preventScroll: true });
    });
  }

  function reveal(path: string, control?: HTMLElement) {
    const step = sectionFor(path);
    const sectionPath = /^sections\.(\d+)(?:\.|$)/.exec(path);
    const sectionKey = sectionPath ? sectionKeys[Number(sectionPath[1])] : undefined;
    if (sectionKey) {
      setCollapsedSections((previous) => {
        if (!previous.has(sectionKey)) return previous;
        const next = new Set(previous);
        next.delete(sectionKey);
        return next;
      });
    }
    if (step === "equipment") setCollapsed([]);
    navigate(step);
    requestAnimationFrame(() => {
      const panel = document.getElementById(formId + "-" + step);
      const id = fieldPathToId(formId, path);
      const mapped = id ? document.getElementById(id) : null;
      const target = control ?? (mapped?.matches(":disabled") ? null : mapped) ??
        Array.from(panel?.querySelectorAll<HTMLElement>("[data-path]") ?? []).find(node => node.dataset.path === path) ??
        panel?.querySelector<HTMLElement>("input:enabled, textarea:enabled, select:enabled") ?? panel;
      if (!target) return;
      target.focus({ preventScroll: true });
    });
  }

  function validateStep(step?: Step) {
    const form = editor.current?.closest("form");
    const failures = new Map(Array.from(problems).filter(([path]) => !step || sectionFor(path) === step));
    const scope = step ? form?.querySelector<HTMLElement>(`[data-step="${step}"]`) : form;
    const invalid = scope?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      "input:invalid, textarea:invalid, select:invalid",
    );
    for (const control of invalid ?? []) {
      const path = control.dataset.path ?? (control.id.endsWith("-issueDate") ? "issueDate" : "");
      if (path && !failures.has(path)) failures.set(path, prompts[path] ?? t("Periksa kolom ini.", "Check this field."));
    }
    setChecked(previous => new Set([...previous, ...failures.keys()]));
    const first = failures.keys().next().value;
    if (first) {
      reveal(first);
      return false;
    }
    const fallback = invalid?.[0];
    if (fallback) {
      const path = fallback.closest<HTMLElement>("[data-step]")?.dataset.step === "billing" ? "sections" : "customer.name";
      setServerFields({ [path]: t("Periksa kolom wajib ini.", "Check this required field.") });
      reveal(path, fallback);
      return false;
    }
    return true;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || active !== "review") return;
    setError(undefined);
    if (!validateStep()) return;
    submitting.current = true;
    setBusy(true);
    try {
      const payload = draft;
      if (!invoice) submission.current ??= crypto.randomUUID();
      const res = invoice
        ? await api<InvoiceDto>(`admin/invoices/${encodeURIComponent(invoice.id)}`, "PUT", { ...payload, revision: originalRevision })
        : await api<InvoiceDto>("admin/invoices", "POST", { ...payload, submissionId: submission.current });
      notify(invoice ? t("Perubahan invoice disimpan.", "Invoice updated.") : t("Invoice berhasil disimpan.", "Invoice saved."));
      setBaseline(snapshot);
      onSaved(res.data);
    } catch (reason) {
      const uncertain = !invoice && submission.current &&
        (!(reason instanceof CmsError) || reason.status >= 500 || reason.status === 408 || reason.status < 400);
      const fieldFailure = reason instanceof CmsError && reason.details.some(entry => entry.path);
      if (uncertain) setError(new CmsError(0, "INVOICE_CREATE_UNCERTAIN", ""));
      else if (!fieldFailure) setError(reason);
      setMobilePane("form");
      if (reason instanceof CmsError) {
        const detail = reason.details.find(entry => entry.path);
        if (detail?.path) {
          const path = detail.path;
          setServerFields({ [path]: problems.get(path) ?? prompts[path] ?? t("Periksa nilai ini.", "Check this value.") });
          reveal(path);
        }
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="cms-invoice-builder" data-mobile-pane={mobilePane} data-form-expanded={formExpanded}>
      <div className="cms-invoice-mobile-switch" role="tablist" aria-label={t("Mode tampilan", "View mode")}>
        <button type="button" role="tab" aria-selected={mobilePane === "form"} onClick={() => setMobilePane("form")}>
          Form
        </button>
        <button type="button" role="tab" aria-selected={mobilePane === "preview"} onClick={() => setMobilePane("preview")}>
          {t("Pratinjau PDF", "PDF Preview")}
        </button>
      </div>

      <div className="cms-invoice-split" id={formId + "-split"}>
        <form noValidate onSubmit={submit} className="cms-panel cms-invoice-form"
          onBlur={event => {
            const path = event.target instanceof HTMLElement ? event.target.dataset.path : undefined;
            if (path && problems.has(path)) setChecked(previous => new Set(previous).add(path));
          }}
          onChange={event => {
            // An earlier validation attempt no longer applies once the field
            // was corrected. A fresh edit gets another blur before feedback.
            const path = event.target instanceof HTMLElement ? event.target.dataset.path : undefined;
            if (path && checked.has(path) && !problems.has(path)) {
              setChecked(previous => {
                const next = new Set(previous);
                next.delete(path);
                return next;
              });
            }
            setVisited(previous => previous.includes(active) ? previous : [...previous, active]);
            setError(undefined);
            setServerFields({});
          }}>
          <header>
            <div className="cms-invoice-form-headline">
              <strong>{invoice ? t("Ubah Invoice", "Edit Invoice") : t("Buat Invoice", "Create Invoice")} &middot; {templateKey.toUpperCase()}</strong>
              <button type="button" ref={formExpandButton} className="cms-button cms-invoice-form-expand"
                aria-expanded={formExpanded} aria-controls={formId + "-split"}
                aria-label={formExpanded ? t("Tutup form lebar", "Close expanded form") : t("Perluas form", "Expand form")}
                onClick={() => setFormExpanded((expanded) => !expanded)}>
                {formExpanded ? t("Kembalikan", "Restore") : t("Perluas", "Expand")}
              </button>
            </div>
            <nav className="invoice-steps" aria-label={t("Bagian invoice", "Invoice sections")}>
              {steps.map(step => {
                const incomplete = incompleteSteps.has(step);
                const status = step === "review" || !visited.includes(step) ? "" :
                  incomplete ? t("Belum lengkap", "Incomplete") : t("Lengkap", "Complete");
                return <button type="button" key={step} disabled={busy} aria-current={active === step ? "step" : undefined}
                  aria-label={[labels[step], status].filter(Boolean).join(", ")}
                  onClick={() => navigate(step)}>
                  {labels[step]}{status && <span aria-hidden="true">{incomplete ? " ○" : " ✓"}</span>}
                </button>;
              })}
            </nav>
          </header>
          <div className="invoice-editor" ref={editor} tabIndex={-1} aria-label={labels[active]}>
            <section data-step="info" id={formId + "-info"} hidden={active !== "info"} tabIndex={-1}>
              {/* Template Selection */}
              <fieldset className="cms-invoice-fieldset">
                <legend>{t("Template Invoice", "Invoice Template")}</legend>
                {issuers.length === 0 ? (
                  <p className="cms-field-hint">
                    {t("Memuat template penerbit…", "Loading issuer templates…")}
                  </p>
                ) : (
                  <>
                    {!invoice && (
                      <p className="cms-field-hint">
                        {t(
                          "TERANG dipilih secara otomatis. Anda dapat mengganti template sebelum menyimpan.",
                          "TERANG is selected by default. You can switch templates before saving.",
                        )}
                      </p>
                    )}
                    <div
                      id={`${formId}-issuerId`} {...attributes("issuerId")}
                      className="cms-invoice-template-picker"
                      role="radiogroup"
                      aria-label={t("Pilih template", "Choose template")}
                      aria-required="true"

                      tabIndex={-1}
                    >
                    {issuers.map((iss) => {
                      const selected = iss.id === issuerId;
                      const issTerang = iss.templateKey === "terang";
                      return (
                        <button
                          key={iss.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={Boolean(invoice)}
                          className="cms-invoice-template-card"
                          data-selected={selected || undefined}
                          onClick={() => handleSelectTemplate(iss)}
                        >
                          <span
                            className="cms-invoice-swatch"
                            style={{ background: issTerang ? "#0070C0" : "#C8FF2E" }}
                          />
                          <span className="cms-invoice-template-card-text">
                            <strong>{issTerang ? "TERANG" : "PARATAXIS"}</strong>
                            <small>
                              {iss.bankAccount
                                ? `${iss.bankAccount.bankName} — ${iss.bankAccount.accountNumber}`
                                : t("Rekening belum diatur", "Bank not configured")}
                            </small>
                          </span>
                        </button>
                      );
                    })}
                    </div>
                  </>
                )}
                {fieldIssue("issuerId")}
              </fieldset>

              {/* Invoice Number & Dates */}
              <fieldset className="cms-invoice-fieldset">
                <legend>{t("Nomor & Tanggal Invoice", "Invoice Number & Dates")}</legend>
                <div className="cms-invoice-grid-3">
                  <label className="cms-field">
                    <span>{t("Nomor Invoice", "Invoice Number")}</span>
                    <input
                      id={`${formId}-number`}
                      value={invoice || numberPreview ? displayInvoiceNumber(templateKey, invoice?.number ?? numberPreview ?? "", invoice?.issuer.numberPrefix ?? lookup?.numberPrefix) : ""}
                      readOnly
                      placeholder={!issuerId ? t("Memuat template…", "Loading templates…") : undefined}
                      aria-busy={!invoice && Boolean(issuerId) && numberPreview === undefined}
                    />
                    {!invoice && issuerId && (
                      <small role="status" className="cms-field-hint">
                        {numberPreview === null
                          ? t("Nomor gagal dimuat. Muat ulang halaman.", "Number unavailable. Reload the page.")
                          : numberPreview
                            ? t("Nomor sementara hingga disimpan.", "Provisional until saved.")
                            : t("Memuat nomor…", "Loading number…")}
                      </small>
                    )}
                    {fieldIssue("number")}
                  </label>
                  <label className="cms-field">
                    <span>{t("Tanggal Invoice *", "Invoice Date *")}</span>
                    <input
                      id={`${formId}-issueDate`} {...attributes("issueDate")}
                      type="date"
                      required
                      value={issueDate}
                      onChange={(e) => handleIssueDateChange(e.target.value)}
                    />
                    {fieldIssue("issueDate")}
                  </label>
                  <label className="cms-field">
                    <span>{t("Tgl Jatuh Tempo", "Due Date")}</span>
                    <input
                      id={`${formId}-dueDate`} {...attributes("dueDate")}
                      type="date"

                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                    {fieldIssue("dueDate")}
                  </label>
                </div>
              </fieldset>

              {/* Manual Customer Information */}
              <fieldset className="cms-invoice-fieldset">
                <legend>{t("Pelanggan (Input Manual)", "Customer (Manual Entry)")}</legend>
                <div className="cms-invoice-grid-meta">
                  <label className="cms-field">
                    <span>{t("Nama Perusahaan *", "Company Name *")}</span>
                    <input
                      id={`${formId}-customer-name`} {...attributes("customer.name")}
                      required
                      maxLength={160}
                      value={customerName}

                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={t("PT Contoh Nusantara", "Company name")}
                    />
                    {fieldIssue("customer.name")}
                  </label>
                  <label className="cms-field">
                    <span>{t("Nama PIC", "PIC Name")}</span>
                    <input maxLength={100} value={customerPic} onChange={(e) => setCustomerPic(e.target.value)} placeholder={t("Nama kontak PIC", "Contact person")} />
                  </label>
                  <label className="cms-field cms-invoice-span-2">
                    <span>{t("Alamat", "Address")}</span>
                    <textarea rows={2} maxLength={500} value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} placeholder={t("Alamat pelanggan…", "Customer address…")} />
                  </label>
                  <label className="cms-field">
                    <span>{t("Nomor Telepon", "Phone Number")}</span>
                    <input maxLength={40} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+62 …" />
                  </label>
                </div>
              </fieldset>

              {/* Event Information */}
              <fieldset className="cms-invoice-fieldset">
                <legend>{t("Informasi Acara", "Event Information")}</legend>
                <div className="cms-invoice-grid-meta">
                  <label className="cms-field cms-invoice-span-2">
                    <span>{t("Nama Acara *", "Event Name *")}</span>
                    <input
                      id={`${formId}-projectName`} {...attributes("projectName")}
                      required
                      maxLength={160}
                      value={projectName}

                      onChange={(e) => setProjectName(e.target.value)}
                      placeholder={t("Mis. Annual Gala Dinner 2026", "e.g. Annual Gala Dinner 2026")}
                    />
                    {fieldIssue("projectName")}
                  </label>
                  <label className="cms-field">
                    <span>{t("Lokasi / Venue", "Venue")}</span>
                    <input maxLength={160} value={projectVenue} onChange={(e) => setProjectVenue(e.target.value)} placeholder={t("Mis. GBK Jakarta", "e.g. Jakarta Ballroom")} />
                  </label>
                  <label className="cms-field">
                    <span>{t("Tanggal Acara", "Event Date")}</span>
                    <select value={range ? "range" : "single"} onChange={(e) => setRange(e.target.value === "range")}>
                      <option value="single">{t("Tanggal tunggal", "Single Date")}</option>
                      <option value="range">{t("Rentang tanggal", "Date Range")}</option>
                    </select>
                  </label>
                  <label className="cms-field">
                    {range ? t("Tanggal mulai", "Start date") : t("Tanggal acara", "Event date")}
                    <input type="date" required={range} {...attributes("projectDate")} value={projectDate} onChange={(e) => setProjectDate(e.target.value)} />
                    {fieldIssue("projectDate")}
                  </label>
                  {range && <label className="cms-field">
                    {t("Tanggal akhir", "End date")}
                    <input type="date" required min={projectDate} {...attributes("projectEndDate")} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                    {fieldIssue("projectEndDate")}
                  </label>}
                </div>
              </fieldset>

            </section>
            {undo && active !== "review" && (
              <div className="cms-invoice-undo-bar" role="status">
                <span>{undo.message}</span>
                <div className="cms-row-actions">
                  <button type="button" className="cms-button" onClick={undoRemoval}>{t("Urungkan", "Undo")}</button>
                  <button type="button" className="cms-button" aria-label={t("Tutup", "Dismiss")} onClick={() => setUndo(null)}>×</button>
                </div>
              </div>
            )}

            <section data-step="billing" id={formId + "-billing"} hidden={active !== "billing"} tabIndex={-1}>
              {/* Billing Line Items */}
              {preserveBilling && <p role="status">{t("Rincian dan total tagihan lama dikunci.", "Historical billing lines and totals are locked.")}</p>}
              <fieldset disabled={!!preserveBilling} className="cms-invoice-fieldset">
                {!isTerang && (
                  <label>
                    {t("Mode harga", "Pricing mode")}
                    <select value={mode} onChange={(e) => changePricing(e.target.value as InvoiceDto["pricingMode"])}>
                      <option value="ITEM">{t("Per item", "Per Item")}</option>
                      <option value="PACKAGE">{t("Paket", "Package")}</option>
                      <option value="SECTION">{t("Per bagian", "Per Section")}</option>
                    </select>
                  </label>
                )}
                {pricingMode === "PACKAGE" && (
                  <label>
                    {t("Harga paket (Rp)", "Package price (Rp)")}
                    <RupiahInput id={`${formId}-packagePrice`} path={"packagePrice"} invalid={fieldErrors.has("packagePrice")} describedBy={fieldId("packagePrice")} required value={packagePrice} onChange={setPackagePrice} />
                    {fieldIssue("packagePrice")}
                  </label>
                )}
                <div className="cms-invoice-section-head-bar">
                  <legend>{t("Item Tagihan", "Line Items")}</legend>
                  {!isTerang && <div className="cms-invoice-section-bulk-actions">
                    <button type="button" className="cms-button" disabled={sectionKeys.every((key) => collapsedSections.has(key))}
                      onClick={collapseAllSections}>{t("Tutup semua", "Collapse all")}</button>
                    <button type="button" className="cms-button" disabled={!collapsedSections.size}
                      onClick={expandAllSections}>{t("Buka semua", "Expand all")}</button>
                    <ItemAction icon="add"
                      disabled={sections.length >= 20}
                      onClick={() => {
                        const index = sections.length;
                        const key = `section-${nextSectionKey.current++}`;
                        setSectionKeys((previous) => [...previous, key]);
                        setSections(prev => [...prev, { title: "", items: [emptyItem()] }]);
                        requestAnimationFrame(() => {
                          const title = document.getElementById(formId + "-section-" + index + "-title");
                          title?.focus({ preventScroll: true });
                        });
                      }} label={t("Tambah Bagian", "Add Section")} />
                  </div>}
                </div>

                <div className="cms-invoice-sections" data-flat={isTerang}>
                  {sections.map((section, sIdx) => {
                    const sectionKey = sectionKeys[sIdx] ?? `section-${sIdx}`;
                    const sectionClosed = collapsedSections.has(sectionKey);
                    const sectionAmount = pricingMode === "SECTION"
                      ? Number(section.sectionPrice ?? "0")
                      : pricingMode === "PACKAGE"
                        ? Number(packagePrice)
                        : (rowAmounts[sIdx] ?? []).reduce((total, amount) => total + amount, 0);
                    return (
                    <div key={sectionKey} className="cms-invoice-section" data-flat={isTerang} data-collapsed={sectionClosed} data-pricing-mode={pricingMode.toLowerCase()}>
                      {!isTerang && <div className="cms-invoice-section-heading">
                        <span className="cms-invoice-section-number" aria-hidden="true">{String(sIdx + 1).padStart(2, "0")}</span>
                        {sectionClosed
                          ? <strong className="cms-invoice-section-name-text">{section.title || t("Bagian tanpa nama", "Untitled section")}</strong>
                          : <label className="cms-field invoice-section-name">
                            <span className="cms-sr-only">{t("Nama bagian", "Section name")}</span>
                            <input id={`${formId}-section-${sIdx}-title`} {...attributes(`sections.${sIdx}.title`)} required maxLength={80}
                              value={section.title}
                              onChange={(e) => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, title: e.target.value } : s))}
                              placeholder="SHOW MANAGEMENT" aria-label={t("Judul bagian", "Section title") + " " + (sIdx + 1)} className="cms-invoice-section-title" />
                            {fieldIssue(`sections.${sIdx}.title`)}
                          </label>}
                        {!sectionClosed && pricingMode === "SECTION" && <label className="cms-field cms-invoice-section-price">
                          <span className="cms-sr-only">{t("Harga bagian (Rp)", "Section price (Rp)")}</span>
                          <RupiahInput
                            id={`${formId}-section-${sIdx}-price`} path={`sections.${sIdx}.sectionPrice`} invalid={fieldErrors.has(`sections.${sIdx}.sectionPrice`)} describedBy={fieldId(`sections.${sIdx}.sectionPrice`)}
                            required
                            value={section.sectionPrice ?? "0"}
                            onChange={(sectionPrice) => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, sectionPrice } : s))}
                          />
                          {fieldIssue(`sections.${sIdx}.sectionPrice`)}
                        </label>}
                        {sectionClosed && <div className="cms-invoice-section-summary">
                          <span>{t(`${section.items.length} item`, `${section.items.length} item${section.items.length === 1 ? "" : "s"}`)}</span>
                          <strong>{Number.isFinite(sectionAmount) ? formatRupiah(sectionAmount) : "\u2014"}</strong>
                        </div>}
                        <RowActionMenu vertical label={t(`Aksi bagian ${sIdx + 1}`, `Section ${sIdx + 1} actions`)}>
                          <button type="button" role="menuitem" tabIndex={-1} disabled={sIdx === 0} onClick={() => moveSection(sIdx, -1)}><Icon path={actionPaths.up} size={15} />{t("Naikkan bagian", "Move section up")}</button>
                          <button type="button" role="menuitem" tabIndex={-1} disabled={sIdx === sections.length - 1} onClick={() => moveSection(sIdx, 1)}><Icon path={actionPaths.down} size={15} />{t("Turunkan bagian", "Move section down")}</button>
                          <button type="button" role="menuitem" tabIndex={-1} data-action="delete" disabled={sections.length <= 1} onClick={() => removeSection(sIdx)}><Icon path={actionPaths.remove} size={15} />{t("Hapus bagian", "Remove section")}</button>
                        </RowActionMenu>
                        <ItemAction icon={sectionClosed ? "expand" : "collapse"}
                          aria-expanded={!sectionClosed}
                          onClick={() => toggleSection(sectionKey)}
                          label={sectionClosed
                            ? t(`Buka bagian ${sIdx + 1}`, `Expand section ${sIdx + 1}`)
                            : t(`Tutup bagian ${sIdx + 1}`, `Collapse section ${sIdx + 1}`)} />

                      </div>}
                      <div className="cms-invoice-section-body" hidden={sectionClosed}>
                      <div className="cms-invoice-items-list" data-pricing-mode={pricingMode.toLowerCase()} data-terang={isTerang}>
                        <div className="cms-invoice-items-head" aria-hidden="true">
                          <span>{t("No", "No")}</span>
                          <span>{t("Deskripsi", "Description")}</span>
                          <span>{t("Jumlah", "Qty")}</span>
                          <span>{t("Satuan", "Unit")}</span>
                          {isTerang && <><span>{t("Frek.", "Freq")}</span><span>{t("Satuan frek.", "Freq unit")}</span></>}
                          {pricingMode === "ITEM" && <><span>{t("Harga satuan", "Unit price")}</span><span>{t("Jumlah", "Amount")}</span></>}
                          <span />
                        </div>
                        {section.items.map((item, iIdx) => {
                          const rowAmt = rowAmounts[sIdx]?.[iIdx];
                          return (
                            <div key={iIdx} className="cms-invoice-item cms-invoice-item-v2" data-pricing-mode={pricingMode.toLowerCase()}>
                              <span className="cms-invoice-item-number" aria-hidden="true">{String(iIdx + 1).padStart(2, "0")}</span>
                              <label className="cms-invoice-item-field cms-invoice-item-desc">
                                <span className="cms-invoice-item-label">{t("Deskripsi (bisa multi-baris) *", "Description (multi-line supported) *")}</span>
                                <textarea
                                  rows={2}
                                  required
                                  maxLength={1000}
                                  {...attributes(`sections.${sIdx}.items.${iIdx}.description`)} value={item.description}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, description: e.target.value } : it) } : s))}
                                  placeholder={t("Nama paket / item tagihan…", "Item description…")}
                                />
                                {fieldIssue(`sections.${sIdx}.items.${iIdx}.description`)}
                              </label>
                              <label className="cms-invoice-item-field cms-invoice-item-qty">
                                <span className="cms-invoice-item-label">{t("Jumlah", "Qty")}</span>
                                <input
                                  id={`${formId}-item-${sIdx}-${iIdx}-quantity`} {...attributes(`sections.${sIdx}.items.${iIdx}.quantity`)}
                                  type="text" inputMode="decimal"
                                  value={item.quantity}
                                  onKeyDown={event => stepDecimal(event, nextValue => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, quantity: nextValue } : it) } : s)))}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, quantity: decimalText(e.target.value, it.quantity) } : it) } : s))}
                                  placeholder="1"
                                />
                                {fieldIssue(`sections.${sIdx}.items.${iIdx}.quantity`)}
                              </label>
                              <label className="cms-invoice-item-field cms-invoice-item-unit">
                                <span className="cms-invoice-item-label">{t("Satuan", "Unit")}</span>
                                <input
                                  maxLength={20}
                                  {...attributes(`sections.${sIdx}.items.${iIdx}.unit`)} value={item.unit}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, unit: e.target.value } : it) } : s))}
                                  placeholder="Set / Unit"
                                />
                                {fieldIssue(`sections.${sIdx}.items.${iIdx}.unit`)}
                              </label>
                              {isTerang && <>
                              <label className="cms-invoice-item-field cms-invoice-item-freq">
                                <span className="cms-invoice-item-label">{t("Frek.", "Freq")}</span>
                                <input
                                  id={`${formId}-item-${sIdx}-${iIdx}-freq`} {...attributes(`sections.${sIdx}.items.${iIdx}.freq`)}
                                  type="text" inputMode="decimal"
                                  value={item.freq}
                                  onKeyDown={event => stepDecimal(event, nextValue => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, freq: nextValue } : it) } : s)))}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, freq: decimalText(e.target.value, it.freq) } : it) } : s))}
                                  placeholder="1"
                                />
                                {fieldIssue(`sections.${sIdx}.items.${iIdx}.freq`)}
                              </label>
                              <label className="cms-invoice-item-field cms-invoice-item-freq-unit">
                                <span className="cms-invoice-item-label">{t("Satuan frek.", "Freq Unit")}</span>
                                <input
                                  maxLength={20}
                                  {...attributes(`sections.${sIdx}.items.${iIdx}.freqUnit`)} value={item.freqUnit}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, freqUnit: e.target.value } : it) } : s))}
                                  placeholder="Day"
                                />
                                {fieldIssue(`sections.${sIdx}.items.${iIdx}.freqUnit`)}
                              </label>
                              </>}
                              {pricingMode === "ITEM" && (
                                <>
                              <label className="cms-invoice-item-field cms-invoice-item-price">
                                    <span className="cms-invoice-item-label">{t("Harga satuan (Rp)", "Unit Price (Rp)")}</span>
                                    <RupiahInput
                                      id={`${formId}-item-${sIdx}-${iIdx}-unitPrice`} path={`sections.${sIdx}.items.${iIdx}.unitPrice`} invalid={fieldErrors.has(`sections.${sIdx}.items.${iIdx}.unitPrice`)} describedBy={fieldId(`sections.${sIdx}.items.${iIdx}.unitPrice`)}
                                      required
                                      value={item.unitPrice}
                                      onChange={(val) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, unitPrice: val } : it) } : s))}
                                    />
                                    {fieldIssue(`sections.${sIdx}.items.${iIdx}.unitPrice`)}
                                  </label>
                                  <div className="cms-invoice-item-amount">
                                    <span className="cms-invoice-item-label">{preserveBilling ? "Total" : isTerang ? t("Total (Jumlah \u00d7 Frek. \u00d7 Harga)", "Total (Qty \u00d7 Freq \u00d7 Price)") : t("Total (Jumlah \u00d7 Harga)", "Total (Qty \u00d7 Price)")}</span>
                                    <strong>{Number.isFinite(rowAmt) ? formatRupiah(rowAmt) : "—"}</strong>
                                  </div>
                                </>
                              )}
                              <RowActionMenu vertical label={t(`Aksi untuk item ${iIdx + 1}`, `Actions for item ${iIdx + 1}`)}>
                                <button type="button" role="menuitem" tabIndex={-1} disabled={iIdx === 0 && (!isTerang || sIdx === 0)} onClick={() => moveItem(sIdx, iIdx, -1)}><Icon path={actionPaths.up} size={15} />{t("Naikkan item", "Move item up")}</button>
                                <button type="button" role="menuitem" tabIndex={-1} disabled={iIdx === section.items.length - 1 && (!isTerang || sIdx === sections.length - 1)} onClick={() => moveItem(sIdx, iIdx, 1)}><Icon path={actionPaths.down} size={15} />{t("Turunkan item", "Move item down")}</button>
                                <button type="button" role="menuitem" tabIndex={-1} data-action="delete" disabled={section.items.length <= 1 && (!isTerang || sections.length === 1)} onClick={() => removeItem(sIdx, iIdx)}><Icon path={actionPaths.remove} size={15} />{t("Hapus item", "Remove item")}</button>
                              </RowActionMenu>
                            </div>
                          );
                        })}
                      </div>

                      {(!isTerang || sIdx === sections.length - 1) && <div className="cms-invoice-section-footer">
                        <ItemAction icon="add"
                          onClick={() => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, items: [...s.items, emptyItem(s.items.at(-1))] } : s))} label={t("Tambah Item", "Add Item")} />
                      </div>}
                      </div>
                    </div>
                    );
                  })}
                </div>
              </fieldset>

              {/* Totals and optional VAT */}
              <div className="cms-invoice-totals-layout">
                <div className="cms-invoice-totals">
                  {!isTerang && !preserveBilling && (
                    <div className="cms-invoice-vat-toggle">
                      <div className="cms-invoice-vat-toggle-copy">
                        <strong>{t("PPN (Pajak Pertambahan Nilai)", "VAT (Value Added Tax)")}</strong>
                        <span>{t("Terapkan pajak ke invoice ini", "Apply tax to this invoice")}</span>
                      </div>
                      <label className="cms-invoice-vat-switch" aria-label={t("Terapkan PPN", "Apply VAT")}>
                        <input type="checkbox" role="switch" aria-label={t("Terapkan PPN ke invoice ini", "Apply VAT to this invoice")} checked={vatEnabled} onChange={(e) => setVatEnabled(e.target.checked)} />
                        <span className="cms-invoice-vat-switch-track" aria-hidden="true" />
                      </label>
                    </div>
                  )}
                  {!applyVat && !isTerang && !preserveBilling && <div className="cms-invoice-vat-divider" />}
                  {applyVat && (
                    <div className="cms-invoice-vat-rate-row">
                      <label className="cms-field cms-invoice-vat-rate-field">
                        <span>{t("Tarif VAT (%)", "VAT rate (%)")}</span>
                        <span className="cms-invoice-vat-rate-input">
                          <input required inputMode="decimal" {...attributes("vatBps")} value={rate} onChange={(e) => setRate(decimalText(e.target.value, rate))} />
                          <span aria-hidden="true">%</span>
                        </span>
                        {fieldIssue("vatBps")}
                      </label>
                      <output className="cms-invoice-vat-amount">{previewTotals ? formatRupiah(previewTotals.taxAmount) : "\u2014"}</output>
                    </div>
                  )}
                  {applyVat && <div className="cms-invoice-vat-divider" />}
                  <div className="cms-invoice-subtotal-row">
                    <span>{t("Subtotal", "Subtotal")}</span>
                    <strong>{previewTotals ? formatRupiah(previewTotals.subtotal) : "\u2014"}</strong>
                  </div>
                  {applyVat && <div className="cms-invoice-vat-row"><span>{t(`PPN (${rate}%)`, `VAT (${rate}%)`)}</span><strong>{previewTotals ? formatRupiah(previewTotals.taxAmount) : "\u2014"}</strong></div>}
                  <div className="cms-invoice-total">
                    <strong>{preserveBilling ? "Total" : applyVat ? t("Total akhir", "Grand total") : t("Total", "Total")}</strong>
                    <strong>{previewTotals ? formatRupiah(previewTotals.total) : "\u2014"}</strong>
                  </div>
                </div>
                {isTerang ? <div className="invoice-notes">
                  <div className="invoice-notes-head">
                    <label>
                      <input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />
                      {t("Keterangan", "Notes")}
                    </label>
                    {enabled && <small id={formId + "-notes-count"}>
                      {normalizedNotes.length}/1000 {t("karakter", "characters")}
                    </small>}
                  </div>
                  {enabled && <>
                    <small>{t("Setiap baris berisi teks menjadi satu nomor dalam PDF.", "Each non-empty line becomes a numbered point in the PDF.")}</small>
                    <textarea id={formId + "-notes"} {...attributes("notes")} rows={8}
                      aria-describedby={fieldErrors.has("notes") ? fieldId("notes") : formId + "-notes-count"}
                      aria-label={t("Keterangan", "Notes")}
                      value={entries.join("\n")}
                      onChange={event => setEntries(event.target.value.split(/\r?\n/))} />
                    {fieldIssue("notes")}
                    <div className="cms-row-actions">
                      <button type="button" className="cms-button" onClick={() => confirmNeutral({
                        title: t("Kembalikan keterangan default?", "Restore default notes?"),
                        description: t("Daftar saat ini akan diganti dengan lima keterangan awal.", "The five default entries will replace your current list."),
                        label: t("Pulihkan bawaan", "Reset defaults"),
                      }, () => setEntries(defaults))}>{t("Pulihkan bawaan", "Reset defaults")}</button>
                    </div>
                  </>}
                </div> : <label className="cms-field">
                  <span>{t("Catatan", "Notes")}</span>
                  <textarea rows={2} maxLength={1000} {...attributes("notes")} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Catatan tambahan (opsional)…", "Additional notes (optional)…")} />
                    {fieldIssue("notes")}
                </label>}

              </div>

            </section>
            <section data-step="equipment" id={formId + "-equipment"} hidden={active !== "equipment"} tabIndex={-1}>
              {/* Equipment Specification Editor (TERANG only) */}
              {isTerang && (
                <fieldset className="cms-invoice-fieldset">
                  <div className="cms-invoice-section-head-bar">
                    <div>
                      <legend>{t("Spesifikasi Alat (Halaman 2)", "Equipment Specification (Page 2)")}</legend>
                      <small className="cms-field-hint">
                        {t("Hanya daftar alat dan tidak memengaruhi nominal tagihan.", "Equipment list only — does not affect billing totals.")}
                      </small>
                    </div>
                    <ItemAction icon="add"
                      disabled={specs.length >= 300 || groups.length >= 300}
                      onClick={() => {
                        const id = nextGroupId.current++;
                        setGroups(previous => [...previous, { id, category: "", items: [] }]);
                        requestAnimationFrame(() => document.getElementById(formId + "-category-" + id)?.focus());
                      }} label={t("Tambah kategori", "Add category")} />
                  </div>
                  {groups.map((group, position) => {
                    const closed = collapsed.includes(group.id);
                    const first = group.items.find(item => item.name.trim());
                    return (
                      <div className="invoice-category" key={group.id}>
                        <div className="invoice-category-head">
                          <label className="cms-field">
                            {t("Kategori", "Category")}
                            <input id={formId + "-category-" + group.id} maxLength={80} value={group.category}
                              placeholder="Lighting" {...attributes(first ? `specs.${specIndexes.get(first)}.category` : "")}
                              onChange={event => {
                                const category = event.target.value;
                                changeGroup(group.id, current => ({ ...current, category }));
                              }} />
                            {first && fieldIssue(`specs.${specIndexes.get(first)}.category`)}
                          </label>
                          <ItemAction icon={closed ? "expand" : "collapse"} aria-expanded={!closed}
                            label={closed ? t("Buka kategori", "Expand category") : t("Lipat kategori", "Collapse category")}
                            onClick={() => setCollapsed(prev => closed ? prev.filter(id => id !== group.id) : [...prev, group.id])} />
                          <ItemAction icon="up" disabled={!position} onClick={() => setGroups(reorder(groups, position, -1))} label={t("Naikkan kategori", "Move category up")} />
                          <ItemAction icon="down" disabled={position === groups.length - 1} onClick={() => setGroups(reorder(groups, position, 1))} label={t("Turunkan kategori", "Move category down")} />
                          <ItemAction icon="remove" onClick={() => removeGroup(group)} label={t("Hapus kategori", "Remove category")} />
                        </div>
                        <div className="invoice-equipment-items" hidden={closed}>
                          {group.items.map((spec, idx) => (
                            <div className="cms-invoice-spec-row" key={idx}>
                              <label className="cms-invoice-item-field cms-invoice-spec-name">
                                <span className="cms-invoice-item-label">{t("Nama Alat", "Equipment Name")}</span>
                                <input
                                  id={formId + "-equipment-" + group.id + "-" + idx} maxLength={200}
                                  {...attributes(`specs.${specIndexes.get(spec)}.name`)} value={spec.name}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, name: e.target.value } : sp))}
                                  placeholder={t("Mis. Beam 280 / Truss 30x30", "e.g. Beam 280")}
                                />
                                {fieldIssue(`specs.${specIndexes.get(spec)}.name`)}
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">Qty</span>
                                <input
                                  type="text" inputMode="decimal"
                                  {...attributes(`specs.${specIndexes.get(spec)}.quantity`)} value={spec.quantity}
                                  onKeyDown={event => stepDecimal(event, nextValue => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, quantity: nextValue } : sp)))}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, quantity: decimalText(e.target.value, sp.quantity) } : sp))}
                                />
                                {fieldIssue(`specs.${specIndexes.get(spec)}.quantity`)}
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Satuan", "Unit")}</span>
                                <input
                                  maxLength={20}
                                  {...attributes(`specs.${specIndexes.get(spec)}.unit`)} value={spec.unit}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, unit: e.target.value } : sp))}
                                  placeholder="Unit"
                                />
                                {fieldIssue(`specs.${specIndexes.get(spec)}.unit`)}
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Frek.", "Freq")}</span>
                                <input
                                  type="text" inputMode="decimal"
                                  {...attributes(`specs.${specIndexes.get(spec)}.freq`)} value={spec.freq}
                                  onKeyDown={event => stepDecimal(event, nextValue => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, freq: nextValue } : sp)))}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, freq: decimalText(e.target.value, sp.freq) } : sp))}
                                />
                                {fieldIssue(`specs.${specIndexes.get(spec)}.freq`)}
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Satuan frek.", "Freq Unit")}</span>
                                <input
                                  maxLength={20}
                                  {...attributes(`specs.${specIndexes.get(spec)}.freqUnit`)} value={spec.freqUnit}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, freqUnit: e.target.value } : sp))}
                                  placeholder="Day"
                                />
                                {fieldIssue(`specs.${specIndexes.get(spec)}.freqUnit`)}
                              </label>
                              <div className="cms-invoice-item-actions">
                                <ItemAction icon="up" disabled={!idx} onClick={() => changeItems(group.id, items => reorder(items, idx, -1))} label={t("Naikkan alat", "Move equipment up")} />
                                <ItemAction icon="down" disabled={idx === group.items.length - 1} onClick={() => changeItems(group.id, items => reorder(items, idx, 1))} label={t("Turunkan alat", "Move equipment down")} />
                                <ItemAction icon="remove" onClick={() => removeSpec(group, idx)} label={t("Hapus alat", "Remove equipment")} />
                              </div>
                            </div>
                          ))}
                          <ItemAction icon="add" disabled={specs.length >= 300} onClick={() => addEquipment(group)} label={t("Tambah Alat", "Add Equipment")} />
                        </div>
                      </div>
                    );
                  })}
                </fieldset>
              )}

            </section>
            <section hidden={active !== "review"} className="invoice-review">
              <header className="invoice-review-heading">
                <h2>{t("Tinjau invoice Anda", "Review your invoice")}</h2>
                <p>{t("Periksa informasi berikut sebelum menyimpan.", "Check the information below before saving.")}</p>
              </header>
              <article className="invoice-review-card invoice-review-number">
                <div className="invoice-review-number-main">
                  <small>{t("Nomor invoice", "Invoice number")}</small>
                  <strong>{invoice || numberPreview ? displayInvoiceNumber(templateKey, invoice?.number ?? numberPreview ?? "", invoice?.issuer.numberPrefix ?? lookup?.numberPrefix) : "\u2014"}</strong>
                </div>
                <span className="invoice-review-template">{templateKey.toUpperCase()}</span>
                <div className="invoice-review-two-col invoice-review-dates">
                  <div><small>{t("Tanggal invoice", "Invoice date")}</small><span>{dateLabel(issueDate)}</span></div>
                  <div><small>{t("Jatuh tempo", "Due date")}</small><span>{dueDate ? dateLabel(dueDate) : "\u2014"}</span></div>
                </div>
              </article>
              <article className="invoice-review-card">
                <h3><span><Icon path="M4 21v-3c0-4 16-4 16 0v3M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8" size={18} />{t("Informasi pelanggan", "Customer information")}</span><button type="button" className="invoice-review-edit" onClick={() => navigate("info")}>{t("Ubah", "Edit")}</button></h3>
                <div className="invoice-review-details">
                  <small>{t("Pelanggan", "Customer")}</small><strong>{customerName || "\u2014"}</strong>
                  {customerPic && <><small>{t("Kontak PIC", "Contact person")}</small><span>{customerPic}</span></>}
                  {customerAddress && <><small>{t("Alamat", "Address")}</small><span>{customerAddress}</span></>}
                  {customerPhone && <><small>{t("Telepon", "Phone")}</small><span>{customerPhone}</span></>}
                </div>
              </article>
              <article className="invoice-review-card">
                <h3><span><Icon path="M3 5h18v16H3zM16 3v4M8 3v4M3 10h18" size={18} />{t("Informasi acara", "Event information")}</span><button type="button" className="invoice-review-edit" onClick={() => navigate("info")}>{t("Ubah", "Edit")}</button></h3>
                <div className="invoice-review-details">
                  <small>{t("Nama acara", "Event name")}</small><strong>{projectName || "\u2014"}</strong>
                  <div className="invoice-review-two-col">
                    <div><small>{t("Lokasi", "Venue")}</small><span>{projectVenue || "\u2014"}</span></div>
                    <div><small>{t("Tanggal acara", "Event date")}</small><span>{dateLabel(projectDate)}{range && endDate ? ` ${"\u2013"} ${dateLabel(endDate)}` : ""}</span></div>
                  </div>
                  {isTerang && <button type="button" className="invoice-review-edit invoice-review-equipment" onClick={() => navigate("equipment")}>{labels.equipment} {"\u00b7"} {t("Ubah", "Edit")}</button>}
                </div>
              </article>
              <article className="invoice-review-card invoice-review-billing">
                <h3><span><Icon path="M6 3h12v18l-3-2-3 2-3-2-3 2V3zm3 5h6m-6 4h6m-6 4h4" size={18} />{t("Ringkasan tagihan", "Billing summary")}</span><button type="button" className="invoice-review-edit" onClick={() => navigate("billing")}>{t("Ubah", "Edit")}</button></h3>
                <div className="invoice-review-details">
                  <div className="invoice-review-summary-row"><span>{t("Mode harga", "Pricing mode")}</span><strong>{isTerang ? t("Per item", "Per item") : pricingMode === "ITEM" ? t("Per item", "Per item") : pricingMode === "SECTION" ? t("Per bagian", "Per section") : t("Paket", "Package")}</strong></div>
                  <div className="invoice-review-summary-row"><span>{t("Bagian", "Sections")}</span><strong>{t("{count} bagian \u00b7 {items} item", "{count} sections \u00b7 {items} items").replace("{count}", String(draft.sections.length)).replace("{items}", String(draft.sections.reduce((count, section) => count + section.items.length, 0)))}</strong></div>
                  {previewTotals && <>
                    <div className="invoice-review-summary-row invoice-review-total-row"><span>{t("Subtotal", "Subtotal")}</span><strong>{formatRupiah(previewTotals.subtotal)}</strong></div>
                    {!isTerang && <div className="invoice-review-summary-row"><span>{t("PPN", "VAT")}{(preserveBilling ? invoice?.vatBps : vatBps) != null ? ` (${Number((preserveBilling ? invoice?.vatBps : vatBps)) / 100}%)` : ""}</span><strong>{formatRupiah(previewTotals.taxAmount)}</strong></div>}
                    {preserveBilling && invoice.discountAmount > 0 && <div className="invoice-review-summary-row"><span>{t("Diskon", "Discount")}</span><strong>{"\u2212"}{formatRupiah(invoice.discountAmount)}</strong></div>}
                    <div className="invoice-review-grand"><strong>{t("Total akhir", "Grand total")}</strong><strong>{formatRupiah(previewTotals.total)}</strong></div>
                  </>}
                  {draft.notes && <p className="invoice-review-notes"><strong>{t(isTerang ? "Keterangan" : "Catatan", "Notes")}</strong><span>{draft.notes}</span></p>}
                </div>
              </article>
              <p className="invoice-review-completion" role="status">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9.25" />{!incompleteSteps.size && <path d="m8 12.2 2.5 2.5 5.5-5.7" />}</svg>
                {incompleteSteps.size ? t("Masih ada informasi yang perlu dilengkapi.", "Some required information is still missing.") : t("Semua informasi wajib sudah lengkap.", "All required information is complete.")}
              </p>
            </section>
          </div>
          <div className="invoice-feedback">
            {fieldErrors.size > 0 && (fieldErrors.size > 1 || active === "review" ||
              Array.from(fieldErrors.keys()).some(path => sectionFor(path) !== active)) && (
              <nav className="invoice-error-links" aria-label={t("Kolom perlu diperiksa", "Fields to check")}>
                <strong>{t("Perlu diperiksa", "Check fields")} ({fieldErrors.size})</strong>
                {Array.from(fieldErrors).map(([path, message]) =>
                  <button type="button" key={path} className="cms-field-issue" onClick={() => reveal(path)}>
                    {contextLabel(path)} &middot; {message}
                  </button>)}
              </nav>
            )}
            <Feedback error={error} />
          </div>

          <div className="cms-invoice-form-actions">
            <button type="button" className="cms-button" onClick={() => requestLeave(onCancel)} disabled={busy}>{t("Batal", "Cancel")}</button>
            {current > 0 && <button type="button" className="cms-button" disabled={busy} onClick={() => navigate(steps[current - 1])}>{t("Kembali", "Previous")}</button>}
            {active === "review" ? (
              <PendingButton key="save" type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan...", "Saving...")}>
                {t("Simpan Invoice", "Save Invoice")}
              </PendingButton>
            ) : (
              <button key="next" type="button" className="cms-primary" onClick={() => {
                if (validateStep(active)) navigate(steps[current + 1]);
              }}>{t("Selanjutnya", "Next")}</button>
              )}
          </div>
        </form>

        <div className="cms-invoice-preview-slot">
          <InvoicePreview
            waiting={!issuerId}
            blocked={blocked}
            partial={problems.size > 0}
            draft={JSON.stringify({ ...draft, invoiceId: invoice?.id })}
          />
        </div>
      </div>

      {confirmation}
    </div>
  );
}
