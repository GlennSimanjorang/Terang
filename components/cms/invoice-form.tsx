"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api, CmsError, Feedback, PendingButton, useConfirm, useLanguage, useToast, useUnsaved } from "./core";
import type { IssuerDto } from "./invoice-masters";
import { InvoicePreview } from "./invoice-preview";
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
  | { message: string; kind: "section"; index: number; section: SectionDraft }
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
}: {
  id?: string;
  value: string;
  onChange: (nextNumeric: string) => void;
  required?: boolean;
  placeholder?: string;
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
  const [issue, setIssue] = useState("");
  const editor = useRef<HTMLDivElement>(null);
  const invalid = useRef<HTMLElement | null>(null);

  const [mobilePane, setMobilePane] = useState<"form" | "preview">("form");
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
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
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
  useUnsaved(dirty && !busy);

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
  const notesTooLong = isTerang && enabled && normalizedNotes.length > 1000;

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
        title: sec.title.trim() || "EQUIPMENT",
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

  const fieldErrors = new Map<string, string>(Object.entries(clientErrors));
  if (error instanceof CmsError) {
    for (const detail of error.details) {
      if (detail.path && !fieldErrors.has(detail.path)) {
        fieldErrors.set(detail.path, detail.message);
      }
    }
  }

  function moveSection(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    setSections((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function moveItem(sIdx: number, iIdx: number, delta: -1 | 1) {
    setSections((prev) =>
      prev.map((sec, idx) => {
        if (idx !== sIdx) return sec;
        const target = iIdx + delta;
        if (target < 0 || target >= sec.items.length) return sec;
        const items = [...sec.items];
        const [moved] = items.splice(iIdx, 1);
        items.splice(target, 0, moved);
        return { ...sec, items };
      }),
    );
  }

  function removeSection(index: number) {
    if (preserveBilling || sections.length <= 1) return;
    const section = sections[index];
    const remove = () => {
      setUndo({ message: t("Bagian dihapus.", "Section removed."), kind: "section", index, section });
      setSections(previous => previous.filter(row => row !== section));
    };
    const populated = Number(section.sectionPrice) > 0 || section.items.some(item =>
      item.description.trim() || Number(item.unitPrice) > 0 || item.quantity !== "1" ||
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
    if (!section || section.items.length <= 1) return;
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

  function requestCancel() {
    if (!dirty || busy) {
      onCancel();
      return;
    }
    confirmNeutral(
      {
        title: t("Buang perubahan yang belum disimpan?", "Discard unsaved changes?"),
        description: t("Semua perubahan pada invoice ini akan hilang.", "All changes to this invoice will be lost."),
        label: t("Buang Perubahan", "Discard Changes"),
      },
      () => {
        setBaseline(snapshot);
        onCancel();
      },
    );
  }

  const [originalRevision] = useState(invoice?.revision);
  const submitting = useRef(false);
  const submission = useRef<string | null>(null);

  const labels = {
    info: t("Informasi", "Information"),
    billing: t("Rincian Tagihan", "Billing details"),
    equipment: "Equipment",
    review: "Review",
  };
  const steps: Step[] = isTerang ? ["info", "billing", "equipment", "review"] : ["info", "billing", "review"];
  const current = steps.indexOf(active);
  const draft = invoicePayload();
  const issues = invoiceInputSchema.safeParse(draft).error?.issues ?? [];
  const problems = new Map<string, string>();
  for (const item of issues) problems.set(item.path.join("."), item.message);
  if (range && (!projectDate || !endDate || endDate < projectDate)) {
    problems.set(projectDate ? "projectEndDate" : "projectDate", t("Periksa rentang tanggal.", "Check date range."));
  }
  if (!previewTotals) problems.set("vatBps", t("Periksa harga dan VAT.", "Check prices and VAT."));

  function sectionFor(path: string): Step {
    const root = path.split(".")[0];
    if (root === "specs") return isTerang ? "equipment" : "billing";
    if (["sections", "vatBps", "packagePrice", "notes", "pricingMode"].includes(root)) return "billing";
    return "info";
  }

  const incompleteSteps = new Set(Array.from(problems.keys(), sectionFor));
  if (!preserveBilling && (!isTerang || sections.length > 1) && sections.some(section => !section.title.trim())) incompleteSteps.add("billing");

  function navigate(step: Step) {
    setVisited(previous => Array.from(new Set([...previous, active, step])));
    setActive(step);
    setMobilePane("form");
    window.requestAnimationFrame(() => {
      editor.current?.scrollTo(0, 0);
      editor.current?.focus({ preventScroll: true });
    });
  }

  function reveal(path: string, message: string, control?: HTMLElement) {
    const step = sectionFor(path);
    if (step === "equipment") setCollapsed([]);
    invalid.current?.removeAttribute("aria-invalid");
    invalid.current?.removeAttribute("aria-errormessage");
    setIssue(message);
    navigate(step);
    requestAnimationFrame(() => {
      invalid.current?.removeAttribute("data-invalid");
      const panel = document.getElementById(formId + "-" + step);
      const id = path === "notes" && isTerang ? formId + "-notes-count" : fieldPathToId(formId, path);
      const mapped = id ? document.getElementById(id) : null;
      const target = control ?? (mapped?.matches(":disabled") ? null : mapped) ??
        Array.from(panel?.querySelectorAll<HTMLElement>("[data-path]") ?? []).find(node => node.dataset.path === path) ??
        panel?.querySelector<HTMLElement>("input:enabled, textarea:enabled, select:enabled") ?? panel;
      if (!target) return;
      invalid.current = target;
      target.dataset.invalid = "true";
      target.setAttribute("aria-invalid", "true");
      target.setAttribute("aria-errormessage", formId + "-validation");
      target.scrollIntoView({ block: "center", inline: "nearest" });
      target.focus({ preventScroll: true });
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || active !== "review") return;
    setError(undefined);
    const form = event.currentTarget as HTMLFormElement;
    const first = form.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      "input:invalid, textarea:invalid, select:invalid",
    );
    const failure = problems.entries().next().value;
    const panel = first?.closest<HTMLElement>("[data-step]");
    const step = panel?.dataset.step as Step;
    setClientErrors(Object.fromEntries(problems));
    if (failure && (!first || steps.indexOf(sectionFor(failure[0])) < steps.indexOf(step))) {
      reveal(failure[0], failure[1]);
      return;
    }
    if (first) {
      const path = first.dataset.path ?? (step === "billing" ? "sections" : step === "equipment" ? "specs" : "customer.name");
      reveal(path, first.validationMessage, first);
      return;
    }
    setClientErrors({});
    submitting.current = true;
    setBusy(true);
    try {
      const payload = draft;
      if (!invoice) submission.current ??= crypto.randomUUID();
      const res = invoice
        ? await api<InvoiceDto>(`admin/invoices/${encodeURIComponent(invoice.id)}`, "PUT", { ...payload, revision: originalRevision })
        : await api<InvoiceDto>("admin/invoices", "POST", { ...payload, submissionId: submission.current });
      notify(invoice ? t("Perubahan invoice disimpan.", "Invoice updated.") : t("Invoice berhasil disimpan.", "Invoice saved."));
      onSaved(res.data);
    } catch (reason) {
      const uncertain = !invoice && submission.current &&
        (!(reason instanceof CmsError) || reason.status >= 500 || reason.status === 408 || reason.status < 400);
      setError(uncertain ? new CmsError(0, "INVOICE_CREATE_UNCERTAIN", "") : reason);
      setMobilePane("form");
      if (reason instanceof CmsError) {
        const detail = reason.details.find(entry => entry.path);
        if (detail?.path) reveal(detail.path, detail.message);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="cms-invoice-builder" data-mobile-pane={mobilePane}>
      <div className="cms-invoice-mobile-switch" role="tablist" aria-label={t("Mode tampilan", "View mode")}>
        <button type="button" role="tab" aria-selected={mobilePane === "form"} onClick={() => setMobilePane("form")}>
          Form
        </button>
        <button type="button" role="tab" aria-selected={mobilePane === "preview"} onClick={() => setMobilePane("preview")}>
          Preview PDF
        </button>
      </div>

      <div className="cms-invoice-split">
        <form noValidate onSubmit={submit} className="cms-panel cms-invoice-form" onChange={() => {
          setVisited(previous => previous.includes(active) ? previous : [...previous, active]);
          setIssue("");
          setClientErrors({});
          invalid.current?.removeAttribute("data-invalid");
          invalid.current?.removeAttribute("aria-invalid");
          invalid.current?.removeAttribute("aria-errormessage");
        }}>
          <header>
            <strong>{invoice ? t("Edit Invoice", "Edit Invoice") : t("Buat Invoice", "Create Invoice")} &middot; {templateKey.toUpperCase()}</strong>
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
                      id={`${formId}-issuerId`}
                      className="cms-invoice-template-picker"
                      role="radiogroup"
                      aria-label={t("Pilih template", "Choose template")}
                      aria-required="true"
                      aria-invalid={fieldErrors.has("issuerId") || undefined}
                      aria-describedby={fieldErrors.has("issuerId") ? `${formId}-issuerId-err` : undefined}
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
                {fieldErrors.get("issuerId") && (
                  <small role="alert" id={`${formId}-issuerId-err`} className="cms-field-issue">{fieldErrors.get("issuerId")}</small>
                )}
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
                    {fieldErrors.get("number") && (
                      <small role="alert" className="cms-field-issue">{fieldErrors.get("number")}</small>
                    )}
                  </label>
                  <label className="cms-field">
                    <span>{t("Tanggal Invoice *", "Invoice Date *")}</span>
                    <input
                      id={`${formId}-issueDate`}
                      type="date"
                      required
                      value={issueDate}
                      onChange={(e) => handleIssueDateChange(e.target.value)}
                    />
                  </label>
                  <label className="cms-field">
                    <span>{t("Tgl Jatuh Tempo", "Due Date")}</span>
                    <input
                      id={`${formId}-dueDate`}
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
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
                      id={`${formId}-customer-name`}
                      required
                      maxLength={160}
                      value={customerName}
                      aria-invalid={fieldErrors.has("customer.name") || undefined}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={t("PT Contoh Nusantara", "Company name")}
                    />
                    {fieldErrors.get("customer.name") && (
                      <small role="alert" className="cms-field-issue">{fieldErrors.get("customer.name")}</small>
                    )}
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
                      id={`${formId}-projectName`}
                      required
                      maxLength={160}
                      value={projectName}
                      aria-invalid={fieldErrors.has("projectName") || undefined}
                      onChange={(e) => setProjectName(e.target.value)}
                      placeholder={t("Mis. Annual Gala Dinner 2026", "e.g. Annual Gala Dinner 2026")}
                    />
                    {fieldErrors.get("projectName") && (
                      <small role="alert" className="cms-field-issue">{fieldErrors.get("projectName")}</small>
                    )}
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
                    <input type="date" required={range} data-path="projectDate" value={projectDate} onChange={(e) => setProjectDate(e.target.value)} />
                  </label>
                  {range && <label className="cms-field">
                    {t("Tanggal akhir", "End date")}
                    <input type="date" required min={projectDate} data-path="projectEndDate" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                    {endDate && endDate < projectDate && <span role="alert">{t("Tanggal akhir mendahului tanggal mulai.", "End date precedes start date.")}</span>}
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
                    <RupiahInput id={`${formId}-packagePrice`} required value={packagePrice} onChange={setPackagePrice} />
                  </label>
                )}
                <div className="cms-invoice-section-head-bar">
                  <legend>{t("Item Tagihan", "Line Items")}</legend>
                  <button
                    type="button"
                    className="cms-button"
                    disabled={sections.length >= 20}
                    onClick={() => setSections((prev) => [...prev, { title: "", items: [emptyItem()] }])}
                  >
                    {t("Tambah Bagian", "Add Section")}
                  </button>
                </div>

                <div className="cms-invoice-sections">
                  {sections.map((section, sIdx) => (
                    <div key={sIdx} className="cms-invoice-section">
                      {(!isTerang || sections.length > 1) && (
                        <div className="cms-invoice-section-bar">
                          <input
                            id={`${formId}-section-${sIdx}-title`}
                            required
                            maxLength={80}
                            value={section.title}
                            onChange={(e) => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, title: e.target.value } : s))}
                            placeholder={isTerang ? "EQUIPMENT" : "SHOW MANAGEMENT"}
                            className="cms-invoice-section-title"
                          />
                          <div className="cms-invoice-section-controls">
                            <button type="button" className="cms-button" disabled={sIdx === 0} onClick={() => moveSection(sIdx, -1)} aria-label={t("Naikkan bagian", "Move section up")}>↑</button>
                            <button type="button" className="cms-button" disabled={sIdx === sections.length - 1} onClick={() => moveSection(sIdx, 1)} aria-label={t("Turunkan bagian", "Move section down")}>↓</button>
                            <button type="button" className="cms-button" disabled={sections.length <= 1} onClick={() => removeSection(sIdx)}>{t("Hapus", "Remove")}</button>
                          </div>
                        </div>
                      )}

                      <div className="cms-invoice-items-list">
                        {pricingMode === "SECTION" && (
                          <label>
                            {t("Harga bagian (Rp)", "Section price (Rp)")}
                            <RupiahInput
                              id={`${formId}-section-${sIdx}-price`}
                              required
                              value={section.sectionPrice ?? "0"}
                              onChange={(sectionPrice) => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, sectionPrice } : s))}
                            />
                          </label>
                        )}
                        {section.items.map((item, iIdx) => {
                          const rowAmt = rowAmounts[sIdx]?.[iIdx];
                          return (
                            <div key={iIdx} className="cms-invoice-item cms-invoice-item-v2">
                              <label className="cms-invoice-item-field cms-invoice-item-desc">
                                <span className="cms-invoice-item-label">{t("Deskripsi (bisa multi-baris) *", "Description (multi-line supported) *")}</span>
                                <textarea
                                  rows={2}
                                  required
                                  maxLength={1000}
                                  data-path={`sections.${sIdx}.items.${iIdx}.description`} value={item.description}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, description: e.target.value } : it) } : s))}
                                  placeholder={t("Nama paket / item tagihan…", "Item description…")}
                                />
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Qty", "Qty")}</span>
                                <input
                                  id={`${formId}-item-${sIdx}-${iIdx}-quantity`}
                                  type="text" inputMode="decimal"
                                  value={item.quantity}
                                  onKeyDown={event => stepDecimal(event, nextValue => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, quantity: nextValue } : it) } : s)))}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, quantity: decimalText(e.target.value, it.quantity) } : it) } : s))}
                                  placeholder="1"
                                />
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Satuan", "Unit")}</span>
                                <input
                                  maxLength={20}
                                  value={item.unit}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, unit: e.target.value } : it) } : s))}
                                  placeholder="Set / Unit"
                                />
                              </label>
                              {isTerang && <>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Freq", "Freq")}</span>
                                <input
                                  id={`${formId}-item-${sIdx}-${iIdx}-freq`}
                                  type="text" inputMode="decimal"
                                  value={item.freq}
                                  onKeyDown={event => stepDecimal(event, nextValue => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, freq: nextValue } : it) } : s)))}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, freq: decimalText(e.target.value, it.freq) } : it) } : s))}
                                  placeholder="1"
                                />
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Satuan Freq", "Freq Unit")}</span>
                                <input
                                  maxLength={20}
                                  value={item.freqUnit}
                                  onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, freqUnit: e.target.value } : it) } : s))}
                                  placeholder="Day"
                                />
                              </label>
                              </>}
                              {pricingMode === "ITEM" && (
                                <>
                                  <label className="cms-invoice-item-field cms-invoice-item-price">
                                    <span className="cms-invoice-item-label">{t("Unit Price (Rp)", "Unit Price (Rp)")}</span>
                                    <RupiahInput
                                      id={`${formId}-item-${sIdx}-${iIdx}-unitPrice`}
                                      required
                                      value={item.unitPrice}
                                      onChange={(val) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, unitPrice: val } : it) } : s))}
                                    />
                                  </label>
                                  <div className="cms-invoice-item-amount">
                                    <span className="cms-invoice-item-label">{preserveBilling ? "Total" : isTerang ? t("Total (Qty ? Freq ? Harga)", "Total (Qty ? Freq ? Price)") : t("Total (Qty ? Harga)", "Total (Qty ? Price)")}</span>
                                    <strong>{Number.isFinite(rowAmt) ? formatRupiah(rowAmt) : "—"}</strong>
                                  </div>
                                </>
                              )}
                              <div className="cms-invoice-item-actions">
                                <button type="button" className="cms-button" disabled={iIdx === 0} onClick={() => moveItem(sIdx, iIdx, -1)} aria-label={t("Naikkan item", "Move item up")}>↑</button>
                                <button type="button" className="cms-button" disabled={iIdx === section.items.length - 1} onClick={() => moveItem(sIdx, iIdx, 1)} aria-label={t("Turunkan item", "Move item down")}>↓</button>
                                <button type="button" className="cms-button" disabled={section.items.length <= 1} onClick={() => removeItem(sIdx, iIdx)} aria-label={t("Hapus item", "Remove item")}>×</button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="cms-invoice-section-footer">
                        <button
                          type="button"
                          className="cms-button"
                          onClick={() => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, items: [...s.items, emptyItem(s.items.at(-1))] } : s))}
                        >
                          {t("Tambah Item", "Add Item")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>

              {/* Totals (NO PPN) */}
              <div className="cms-invoice-totals-layout">
                <div className="cms-invoice-totals">
                  {!isTerang && !preserveBilling && (
                    <label><input type="checkbox" checked={vatEnabled} onChange={(e) => setVatEnabled(e.target.checked)} /> VAT</label>
                  )}
                  {applyVat && (
                    <label className="cms-field">
                      {t("Tarif VAT (%)", "VAT rate (%)")}
                      <input required inputMode="decimal" data-path="vatBps" value={rate} onChange={(e) => setRate(decimalText(e.target.value, rate))} />
                      <output>{previewTotals ? formatRupiah(previewTotals.taxAmount) : "?"}</output>
                      {!previewTotals && <span role="alert">{t("Periksa nilai dan tarif VAT (0 hingga kurang dari 100%, maks. dua desimal).", "Check amounts and VAT rate (0 to below 100%, up to two decimals).")}</span>}
                    </label>
                  )}
                  <div className="cms-invoice-subtotal-row">
                    <span>{t("Subtotal", "Subtotal")}</span>
                    <strong>{previewTotals ? formatRupiah(previewTotals.subtotal) : "—"}</strong>
                  </div>
                  <div className="cms-invoice-total">
                    <strong>{preserveBilling ? "Total" : t("Total (tanpa PPN)", "Total (no tax)")}</strong>
                    <strong>{previewTotals ? formatRupiah(previewTotals.total) : "—"}</strong>
                  </div>
                </div>
                {isTerang ? <div className="invoice-notes">
                  <div className="invoice-notes-head">
                    <label>
                      <input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />
                      Keterangan
                    </label>
                    {enabled && <small id={formId + "-notes-count"} tabIndex={-1} role={notesTooLong ? "alert" : undefined}>
                      {normalizedNotes.length}/1000 {t("karakter", "characters")}
                      {notesTooLong && t(" - Persingkat keterangan.", " - Shorten notes.")}
                    </small>}
                  </div>
                  {enabled && <>
                    <ol id={formId + "-entries"}>
                      {entries.map((entry, index) => (
                        <li key={index}>
                          <label>
                            <span>{index + 1}.</span>
                            <input aria-label={`Keterangan ${index + 1}`} value={entry}
                              onChange={event => setEntries(entries.map((value, i) => i === index ? event.target.value : value))} />
                          </label>
                          <div className="cms-row-actions">
                            {[-1, 1].map(step => (
                              <button key={step} type="button" className="cms-button"
                                aria-label={t(step < 0 ? "Naikkan" : "Turunkan", step < 0 ? "Move up" : "Move down") + " " + (index + 1)}
                                disabled={index + step < 0 || index + step >= entries.length}
                                onClick={() => setEntries(reorder(entries, index, step))}>
                                {step < 0 ? "↑" : "↓"}
                              </button>
                            ))}
                            <button type="button" className="cms-button" aria-label={t("Hapus", "Remove") + " " + (index + 1)}
                              onClick={() => setEntries(entries.filter((_, i) => i !== index))}>{t("Hapus", "Remove")}</button>
                          </div>
                        </li>
                      ))}
                    </ol>
                    <div className="cms-row-actions">
                      <button type="button" className="cms-button" onClick={() => {
                        setEntries([...entries, ""]);
                        requestAnimationFrame(() => document.getElementById(formId + "-entries")?.querySelector<HTMLInputElement>("li:last-child input")?.focus());
                      }}>{t("Tambah keterangan", "Add note")}</button>
                      <button type="button" className="cms-button" onClick={() => confirmNeutral({
                        title: t("Kembalikan keterangan default?", "Restore default notes?"),
                        description: t("Daftar saat ini akan diganti dengan lima keterangan awal.", "The five default entries will replace your current list."),
                        label: t("Reset Default", "Reset defaults"),
                      }, () => setEntries(defaults))}>{t("Reset Default", "Reset defaults")}</button>
                    </div>
                  </>}
                </div> : <label className="cms-field">
                  <span>{t("Catatan", "Notes")}</span>
                  <textarea rows={2} maxLength={1000} data-path="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Catatan tambahan (opsional)…", "Additional notes (optional)…")} />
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
                    <button
                      type="button"
                      className="cms-button"
                      disabled={specs.length >= 300 || groups.length >= 300}
                      onClick={() => {
                        const id = nextGroupId.current++;
                        setGroups(previous => [...previous, { id, category: "", items: [] }]);
                        requestAnimationFrame(() => document.getElementById(formId + "-category-" + id)?.focus());
                      }}
                    >
                      {t("Tambah kategori", "Add category")}
                    </button>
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
                              placeholder="Lighting" data-path={first && `specs.${specIndexes.get(first)}.category`}
                              onChange={event => {
                                const category = event.target.value;
                                changeGroup(group.id, current => ({ ...current, category }));
                              }} />
                          </label>
                          <button type="button" className="cms-button" aria-expanded={!closed}
                            onClick={() => setCollapsed(prev => closed ? prev.filter(id => id !== group.id) : [...prev, group.id])}>
                            {closed ? t("Buka", "Expand") : t("Lipat", "Collapse")} ({group.items.length})
                          </button>
                          <button type="button" className="cms-button" disabled={!position} onClick={() => setGroups(reorder(groups, position, -1))} aria-label={t("Naikkan kategori", "Move category up")}>&uarr;</button>
                          <button type="button" className="cms-button" disabled={position === groups.length - 1} onClick={() => setGroups(reorder(groups, position, 1))} aria-label={t("Turunkan kategori", "Move category down")}>&darr;</button>
                          <button type="button" className="cms-button" onClick={() => removeGroup(group)}>{t("Hapus kategori", "Remove category")}</button>
                        </div>
                        <div hidden={closed}>
                          {group.items.map((spec, idx) => (
                            <div className="cms-invoice-spec-row" key={idx}>
                              <label className="cms-invoice-item-field cms-invoice-spec-name">
                                <span className="cms-invoice-item-label">{t("Nama Alat", "Equipment Name")}</span>
                                <input
                                  id={formId + "-equipment-" + group.id + "-" + idx} maxLength={200}
                                  data-path={`specs.${specIndexes.get(spec)}.name`} value={spec.name}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, name: e.target.value } : sp))}
                                  placeholder={t("Mis. Beam 280 / Truss 30x30", "e.g. Beam 280")}
                                />
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">Qty</span>
                                <input
                                  type="text" inputMode="decimal"
                                  data-path={`specs.${specIndexes.get(spec)}.quantity`} value={spec.quantity}
                                  onKeyDown={event => stepDecimal(event, nextValue => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, quantity: nextValue } : sp)))}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, quantity: decimalText(e.target.value, sp.quantity) } : sp))}
                                />
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Satuan", "Unit")}</span>
                                <input
                                  maxLength={20}
                                  data-path={`specs.${specIndexes.get(spec)}.unit`} value={spec.unit}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, unit: e.target.value } : sp))}
                                  placeholder="Unit"
                                />
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">Freq</span>
                                <input
                                  type="text" inputMode="decimal"
                                  data-path={`specs.${specIndexes.get(spec)}.freq`} value={spec.freq}
                                  onKeyDown={event => stepDecimal(event, nextValue => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, freq: nextValue } : sp)))}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, freq: decimalText(e.target.value, sp.freq) } : sp))}
                                />
                              </label>
                              <label className="cms-invoice-item-field">
                                <span className="cms-invoice-item-label">{t("Satuan Freq", "Freq Unit")}</span>
                                <input
                                  maxLength={20}
                                  data-path={`specs.${specIndexes.get(spec)}.freqUnit`} value={spec.freqUnit}
                                  onChange={(e) => changeItems(group.id, (prev) => prev.map((sp, i) => i === idx ? { ...sp, freqUnit: e.target.value } : sp))}
                                  placeholder="Day"
                                />
                              </label>
                              <div className="cms-invoice-item-actions">
                                <button type="button" className="cms-button" disabled={!idx} onClick={() => changeItems(group.id, items => reorder(items, idx, -1))} aria-label={t("Naikkan alat", "Move equipment up")}>&uarr;</button>
                                <button type="button" className="cms-button" disabled={idx === group.items.length - 1} onClick={() => changeItems(group.id, items => reorder(items, idx, 1))} aria-label={t("Turunkan alat", "Move equipment down")}>&darr;</button>
                                <button type="button" className="cms-button" onClick={() => removeSpec(group, idx)}>{t("Hapus", "Remove")}</button>
                              </div>
                            </div>
                          ))}
                          <button type="button" className="cms-button" disabled={specs.length >= 300} onClick={() => addEquipment(group)}>
                            {t("Tambah Alat", "Add Equipment")}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </fieldset>
              )}

            </section>
            <section hidden={active !== "review"} className="invoice-review">
                <h2>Review</h2>
                <button type="button" className="cms-button" onClick={() => navigate("info")}>{labels.info}</button>
                <strong>{templateKey.toUpperCase()} &middot; {invoice || numberPreview ? displayInvoiceNumber(templateKey, invoice?.number ?? numberPreview ?? "", invoice?.issuer.numberPrefix ?? lookup?.numberPrefix) : "—"}</strong>
                <span>{t("Tanggal terbit", "Issued")} {issueDate} {dueDate && <>{t("Jatuh tempo", "Due")} {dueDate}</>}</span>
                <strong>{customerName || "—"}</strong>
                <span>{[customerPic, customerPhone, customerAddress].filter(Boolean).join(" · ")}</span>
                <strong>{projectName || "—"}</strong>
                <span>{[projectVenue, projectDate, range && endDate].filter(Boolean).join(" · ")}</span>
                <button type="button" className="cms-button" onClick={() => navigate("billing")}>{labels.billing}</button>
                {!isTerang && <span>{pricingMode} {draft.packagePrice != null && formatRupiah(draft.packagePrice)}</span>}
                {draft.sections.map((section, i) => (
                  <div key={i}>
                    <strong>{section.title} {section.sectionPrice != null && formatRupiah(section.sectionPrice)}</strong>
                    {section.items.map((item, j) => (
                      <p key={j}>{item.description || "—"} · {item.quantity} {item.unit} {item.freq} {item.freqUnit}
                        {(pricingMode === "ITEM" || preserveBilling) && Number.isFinite(rowAmounts[i][j]) && <> · {formatRupiah(rowAmounts[i][j])}</>}
                      </p>
                    ))}
                  </div>
                ))}
                {previewTotals && <>
                  <span>Subtotal · {formatRupiah(previewTotals.subtotal)}</span>
                  {!isTerang && <span>VAT · {formatRupiah(previewTotals.taxAmount)}</span>}
                  {preserveBilling && invoice.discountAmount > 0 && <span>{t("Diskon", "Discount")} &middot; {formatRupiah(invoice.discountAmount)}</span>}
                  <strong>Grand Total · {formatRupiah(previewTotals.total)}</strong>
                </>}
                {draft.notes && <p><strong>{isTerang ? "Keterangan" : t("Catatan", "Notes")}</strong>{"\n"}{draft.notes}</p>}
                {isTerang && <>
                  <button type="button" className="cms-button" onClick={() => navigate("equipment")}>Equipment</button>
                  {draft.specs.map((spec, i) => <span key={i}>{spec.category} · {spec.name} · {spec.quantity} {spec.unit} {spec.freq} {spec.freqUnit}</span>)}
                  {!draft.specs.length && <span>—</span>}
                </>}
            </section>
          </div>
          <div className="invoice-feedback">
            {issue && <small id={formId + "-validation"} role="alert" className="cms-field-issue">{issue}</small>}
            <Feedback error={error} />
          </div>

          <div className="cms-invoice-form-actions">
            <button type="button" className="cms-button" onClick={requestCancel} disabled={busy}>{t("Batal", "Cancel")}</button>
            {current > 0 && <button type="button" className="cms-button" disabled={busy} onClick={() => navigate(steps[current - 1])}>{t("Kembali", "Previous")}</button>}
            {active === "review" ? (
              <PendingButton key="save" type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan...", "Saving...")}>
                {t("Simpan Invoice", "Save Invoice")}
              </PendingButton>
            ) : (
              <button key="next" type="button" className="cms-primary" onClick={() => navigate(steps[current + 1])}>{t("Selanjutnya", "Next")}</button>
            )}
          </div>
        </form>

        <div className="cms-invoice-preview-slot">
          <InvoicePreview
            draft={JSON.stringify({ ...draft, invoiceId: invoice?.id })}
          />
        </div>
      </div>

      {confirmation}
    </div>
  );
}
