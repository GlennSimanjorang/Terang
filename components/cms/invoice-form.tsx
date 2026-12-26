"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api, CmsError, Feedback, PendingButton, useConfirm, useLanguage, useToast, useUnsaved } from "./core";
import type { IssuerDto } from "./invoice-masters";
import { InvoicePreview } from "./invoice-preview";
import { formatRupiah } from "@/lib/server/invoice-format";
import { hasLegacyBilling, grossUp, isValidFreq, isValidQuantity, lineAmount, todayIso } from "@/lib/server/invoice-math";
import {
  buildInvoicePdfModel,
  INVOICE_DEFAULT_ACCENT,
  INVOICE_DEFAULT_FOOTER_HEIGHT,
  INVOICE_DEFAULT_FOOTER_WIDTH,
  INVOICE_DEFAULT_LOGO_HEIGHT,
  INVOICE_DEFAULT_LOGO_WIDTH,
  INVOICE_DEFAULT_PAPER,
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
  category: string;
  name: string;
  quantity: string;
  unit: string;
  freq: string;
  freqUnit: string;
};

type UndoEntry =
  | { message: string; kind: "section"; index: number; section: SectionDraft }
  | { message: string; kind: "item"; sectionIndex: number; index: number; item: ItemDraft }
  | { message: string; kind: "spec"; index: number; spec: SpecDraft };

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
        const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
        onChange(digits);
      }}
    />
  );
}

const emptyItem = (): ItemDraft => ({
  description: "",
  quantity: "1",
  unit: "Unit",
  freq: "1",
  freqUnit: "Day",
  unitPrice: "0",
});

const emptySpec = (category = "Lighting"): SpecDraft => ({
  category,
  name: "",
  quantity: "1",
  unit: "Unit",
  freq: "1",
  freqUnit: "Day",
});

function safeInt(value: string, fallback = 0): number {
  const num = Number(value);
  return Number.isSafeInteger(num) && num >= 0 ? num : fallback;
}

function safeIso(value: string, fallback: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
}

function fieldPathToId(formId: string, path: string): string | undefined {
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
  const numberPreview = lookup?.issuerId === issuerId && lookup.issueDate === issueDate ? lookup.number : undefined;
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

  const [specs, setSpecs] = useState<SpecDraft[]>(() =>
    invoice?.specs.length
      ? invoice.specs.map((sp) => ({
          category: sp.category,
          name: sp.name,
          quantity: sp.quantity !== null ? String(sp.quantity) : "",
          unit: sp.unit ?? "",
          freq: sp.freq !== null ? String(sp.freq) : "",
          freqUnit: sp.freqUnit ?? "",
        }))
      : [],
  );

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
    notes,
    mode,
    packagePrice,
    sections,
    specs,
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
    if (invoice || !issuerId) return;
    const controller = new AbortController();
    setLookup(undefined);
    if (!issueDate) {
      setLookup({ issuerId, issueDate, number: null });
      return;
    }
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

  const fallbackToday = todayIso();
  const safeIssue = safeIso(issueDate, fallbackToday);
  const safeProjDate = projectDate.trim() ? safeIso(projectDate.trim(), "") || null : null;

  const previewModel = buildInvoicePdfModel({
    number: (invoice ? invoice.number : numberPreview) ?? "—",
    issueDate: safeIssue,
    dueDate: dueDate.trim() ? safeIso(dueDate, safeIssue) : null,
    customerName: customerName.trim() || t("Nama Pelanggan", "Customer Name"),
    customerPic: customerPic.trim() || null,
    customerAddress: customerAddress.trim() || null,
    customerPhone: customerPhone.trim() || null,
    projectName: projectName.trim() || t("Nama Acara", "Event Name"),
    projectVenue: projectVenue.trim() || null,
    projectEndDate: range && endDate >= projectDate ? endDate || null : null,
    projectDate: safeProjDate,
    pricingMode,
    subtotal: previewTotals?.subtotal ?? 0,
    discountAmount: preserveBilling ? invoice.discountAmount : 0,
    vatBps,
    taxAmount: previewTotals?.taxAmount ?? 0,
    total: previewTotals?.total ?? 0,
    logoWidth: invoice?.logoWidth ?? null,
    logoHeight: invoice?.logoHeight ?? null,
    footerWidth: invoice?.footerWidth ?? null,
    footerHeight: invoice?.footerHeight ?? null,
    notes: (!isTerang && notes.trim()) || null,
    issuedSnapshot: invoice?.preview
      ? {
          issuer: {
            templateKey: invoice.preview.templateKey,
            name: invoice.preview.issuer.name,
            ownerName: invoice.preview.issuer.ownerName,
            address: invoice.preview.issuer.address,
            email: invoice.preview.issuer.email,
            tagline: invoice.preview.issuer.tagline,
            website: invoice.preview.issuer.website,
            contactName: invoice.preview.issuer.contactName,
            contactPhone: invoice.preview.issuer.contactPhone,
            contactEmail: invoice.preview.issuer.contactEmail,
            signatoryName: invoice.preview.issuer.signatoryName,
            signatoryCity: invoice.preview.issuer.signatoryCity,
            docCode: invoice.preview.docCode,
            accentColor: invoice.preview.issuer.accentColor,
            paperColor: invoice.preview.issuer.paperColor,
            logoWidth: invoice.preview.issuer.logoWidth,
            logoHeight: invoice.preview.issuer.logoHeight,
            footerWidth: invoice.preview.issuer.footerWidth,
            footerHeight: invoice.preview.issuer.footerHeight,
          },
          payment: {
            bankName: invoice.preview.payment.bankName,
            accountNumber: invoice.preview.payment.accountNumber,
            accountName: invoice.preview.payment.accountName,
          },
        }
      : null,
    issuer: {
      templateKey,
      numberPrefix: invoice?.issuer.numberPrefix ?? lookup?.numberPrefix,
      name: selectedIssuer?.name ?? (isTerang ? "TERANG" : "PARATAXIS"),
      ownerName: selectedIssuer?.ownerName ?? null,
      address: selectedIssuer?.address ?? null,
      email: selectedIssuer?.email ?? null,
      tagline: null,
      website: selectedIssuer?.website ?? null,
      contactName: selectedIssuer?.contactName ?? null,
      contactPhone: selectedIssuer?.contactPhone ?? null,
      contactEmail: selectedIssuer?.contactEmail ?? null,
      signatoryName: isTerang ? selectedIssuer?.signatoryName ?? null : null,
      signatoryCity: isTerang ? selectedIssuer?.signatoryCity ?? null : null,
      docCode: isTerang ? "TRG" : "PRT",
      accentColor: selectedIssuer?.accentColor ?? INVOICE_DEFAULT_ACCENT,
      paperColor: selectedIssuer?.paperColor ?? INVOICE_DEFAULT_PAPER,
      logoWidth: INVOICE_DEFAULT_LOGO_WIDTH,
      logoHeight: INVOICE_DEFAULT_LOGO_HEIGHT,
      footerWidth: INVOICE_DEFAULT_FOOTER_WIDTH,
      footerHeight: INVOICE_DEFAULT_FOOTER_HEIGHT,
    },
    bankAccount: {
      bankName: selectedIssuer?.bankAccount?.bankName ?? t("Atur di Pengaturan", "Configure in Settings"),
      accountNumber: selectedIssuer?.bankAccount?.accountNumber ?? "—",
      accountName: selectedIssuer?.bankAccount?.accountName ?? "—",
    },
    sections: sections.map((sec, sIdx) => ({
      sectionPrice: pricingMode === "SECTION" ? Number(sec.sectionPrice ?? 0) : null,
      title: sec.title.trim() || t("BAGIAN", "SECTION"),
      items: sec.items.map((item, iIdx) => {
        const qty = item.quantity.trim() === "" ? null : Number(item.quantity);
        const freq = (!isTerang && !preserveBilling) || item.freq.trim() === "" ? null : Number(item.freq);
        const validQty = qty !== null && isValidQuantity(qty) ? qty : null;
        const validFreq = freq !== null && isValidFreq(freq) ? freq : null;
        const unitPrice = pricingMode !== "ITEM" ? 0 : safeInt(item.unitPrice || "0", 0);
        const rawAmt = rowAmounts[sIdx]?.[iIdx];
        return {
          description: item.description.trim() || t("Deskripsi item…", "Item description…"),
          quantity: validQty,
          unit: item.unit.trim() || null,
          freq: validFreq,
          freqUnit: ((isTerang || preserveBilling) && item.freqUnit.trim()) || null,
          unitPrice,
          amount: Number.isSafeInteger(rawAmt) && rawAmt >= 0 ? rawAmt : 0,
        };
      }),
    })),
    specs: isTerang
      ? specs
          .filter((sp) => sp.name.trim() || sp.category.trim())
          .map((sp) => {
            const qty = sp.quantity.trim() === "" ? null : Number(sp.quantity);
            const freq = sp.freq.trim() === "" ? null : Number(sp.freq);
            return {
              category: sp.category.trim() || "Lainnya",
              name: sp.name.trim() || "—",
              quantity: qty !== null && isValidQuantity(qty) ? qty : null,
              unit: sp.unit.trim() || null,
              freq: freq !== null && isValidFreq(freq) ? freq : null,
              freqUnit: sp.freqUnit.trim() || null,
            };
          })
      : [],
  });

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
    if (sections.length <= 1) return;
    setUndo({ message: t("Bagian dihapus.", "Section removed."), kind: "section", index, section: sections[index] });
    setSections((prev) => prev.filter((_, i) => i !== index));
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

  function moveSpec(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= specs.length) return;
    setSpecs((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function removeSpec(index: number) {
    setUndo({ message: t("Spesifikasi dihapus.", "Specification removed."), kind: "spec", index, spec: specs[index] });
    setSpecs((prev) => prev.filter((_, i) => i !== index));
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
      setSpecs((prev) => {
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

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    const nextClientErrors: Record<string, string> = {};
    if (range && (!projectDate || !endDate || endDate < projectDate)) nextClientErrors.projectEndDate = t("Periksa rentang tanggal.", "Check date range.");
    if (!previewTotals) nextClientErrors.vatBps = t("Periksa harga dan VAT.", "Check prices and VAT.");
    if (!issuerId) nextClientErrors.issuerId = t("Template wajib dipilih.", "Template is required.");
    if (!customerName.trim()) nextClientErrors["customer.name"] = t("Nama perusahaan / pelanggan wajib diisi.", "Company / customer name is required.");
    if (!projectName.trim()) nextClientErrors.projectName = t("Nama acara / proyek wajib diisi.", "Event / project name is required.");

    const firstClientKey = Object.keys(nextClientErrors)[0];
    if (firstClientKey) {
      setClientErrors(nextClientErrors);
      setMobilePane("form");
      const targetId = fieldPathToId(formId, firstClientKey);
      if (targetId) window.requestAnimationFrame(() => document.getElementById(targetId)?.focus());
      return;
    }

    setClientErrors({});
    submitting.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const payload = {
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
        notes: (!isTerang && notes.trim()) || null,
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
          ? specs
              .filter((sp) => sp.name.trim())
              .map((sp) => ({
                category: sp.category.trim() || "Lainnya",
                name: sp.name.trim(),
                quantity: sp.quantity.trim() === "" ? null : Number(sp.quantity),
                unit: sp.unit.trim() || null,
                freq: sp.freq.trim() === "" ? null : Number(sp.freq),
                freqUnit: sp.freqUnit.trim() || null,
              }))
          : [],
      };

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
        for (const detail of reason.details) {
          const targetId = detail.path ? fieldPathToId(formId, detail.path) : undefined;
          if (targetId) {
            window.requestAnimationFrame(() => document.getElementById(targetId)?.focus());
            break;
          }
        }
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
          {t("Editor Form", "Form Editor")}
        </button>
        <button type="button" role="tab" aria-selected={mobilePane === "preview"} onClick={() => setMobilePane("preview")}>
          {t("Pratinjau", "Preview")} · {previewTotals ? formatRupiah(previewTotals.total) : "—"}
        </button>
      </div>

      <div className="cms-invoice-split">
        <form onSubmit={submit} className="cms-panel cms-invoice-form">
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
                  value={invoice || numberPreview ? previewModel.number : ""}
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
                <input type="date" required={range} value={projectDate} onChange={(e) => setProjectDate(e.target.value)} />
              </label>
              {range && <label className="cms-field">
                {t("Tanggal akhir", "End date")}
                <input type="date" required min={projectDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                {endDate && endDate < projectDate && <span role="alert">{t("Tanggal akhir mendahului tanggal mulai.", "End date precedes start date.")}</span>}
              </label>}
            </div>
          </fieldset>

          {undo && (
            <div className="cms-invoice-undo-bar" role="status">
              <span>{undo.message}</span>
              <div className="cms-row-actions">
                <button type="button" className="cms-button" onClick={undoRemoval}>{t("Urungkan", "Undo")}</button>
                <button type="button" className="cms-button" aria-label={t("Tutup", "Dismiss")} onClick={() => setUndo(null)}>×</button>
              </div>
            </div>
          )}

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
                  {!isTerang && (
                    <div className="cms-invoice-section-bar">
                      <input
                        id={`${formId}-section-${sIdx}-title`}
                        required
                        maxLength={80}
                        value={section.title}
                        onChange={(e) => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, title: e.target.value } : s))}
                        placeholder={t("Judul bagian (mis. EQUIPMENT)", "Section title (e.g. EQUIPMENT)")}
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
                              value={item.description}
                              onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, description: e.target.value } : it) } : s))}
                              placeholder={t("Nama paket / item tagihan…", "Item description…")}
                            />
                          </label>
                          <label className="cms-invoice-item-field">
                            <span className="cms-invoice-item-label">{t("Qty", "Qty")}</span>
                            <input
                              id={`${formId}-item-${sIdx}-${iIdx}-quantity`}
                              type="number"
                              min={0.01}
                              max={100000}
                              step="0.01"
                              value={item.quantity}
                              onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, quantity: e.target.value } : it) } : s))}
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
                              type="number"
                              min={0.01}
                              max={100000}
                              step="0.01"
                              value={item.freq}
                              onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, freq: e.target.value } : it) } : s))}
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
                      onClick={() => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, items: [...s.items, emptyItem()] } : s))}
                    >
                      {t("Tambah Item", "Add Item")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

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
                  disabled={specs.length >= 300}
                  onClick={() => {
                    const lastCat = specs[specs.length - 1]?.category || "Lighting";
                    setSpecs((prev) => [...prev, emptySpec(lastCat)]);
                  }}
                >
                  {t("Tambah Alat", "Add Equipment")}
                </button>
              </div>

              {specs.length === 0 ? (
                <p className="cms-field-hint">{t("Belum ada spesifikasi alat ditambahkan.", "No equipment specifications added yet.")}</p>
              ) : (
                <div className="cms-invoice-items-list">
                  {specs.map((spec, idx) => (
                    <div key={idx} className="cms-invoice-spec-row">
                      <label className="cms-invoice-item-field">
                        <span className="cms-invoice-item-label">{t("Kategori", "Category")}</span>
                        <input
                          maxLength={80}
                          value={spec.category}
                          onChange={(e) => setSpecs((prev) => prev.map((sp, i) => i === idx ? { ...sp, category: e.target.value } : sp))}
                          placeholder="Lighting"
                        />
                      </label>
                      <label className="cms-invoice-item-field cms-invoice-spec-name">
                        <span className="cms-invoice-item-label">{t("Nama Alat", "Equipment Name")}</span>
                        <input
                          maxLength={200}
                          value={spec.name}
                          onChange={(e) => setSpecs((prev) => prev.map((sp, i) => i === idx ? { ...sp, name: e.target.value } : sp))}
                          placeholder={t("Mis. Beam 280 / Truss 30x30", "e.g. Beam 280")}
                        />
                      </label>
                      <label className="cms-invoice-item-field">
                        <span className="cms-invoice-item-label">Qty</span>
                        <input
                          type="number"
                          min={0.01}
                          max={100000}
                          step="0.01"
                          value={spec.quantity}
                          onChange={(e) => setSpecs((prev) => prev.map((sp, i) => i === idx ? { ...sp, quantity: e.target.value } : sp))}
                        />
                      </label>
                      <label className="cms-invoice-item-field">
                        <span className="cms-invoice-item-label">{t("Satuan", "Unit")}</span>
                        <input
                          maxLength={20}
                          value={spec.unit}
                          onChange={(e) => setSpecs((prev) => prev.map((sp, i) => i === idx ? { ...sp, unit: e.target.value } : sp))}
                          placeholder="Unit"
                        />
                      </label>
                      <label className="cms-invoice-item-field">
                        <span className="cms-invoice-item-label">Freq</span>
                        <input
                          type="number"
                          min={0.01}
                          max={100000}
                          step="0.01"
                          value={spec.freq}
                          onChange={(e) => setSpecs((prev) => prev.map((sp, i) => i === idx ? { ...sp, freq: e.target.value } : sp))}
                        />
                      </label>
                      <label className="cms-invoice-item-field">
                        <span className="cms-invoice-item-label">{t("Satuan Freq", "Freq Unit")}</span>
                        <input
                          maxLength={20}
                          value={spec.freqUnit}
                          onChange={(e) => setSpecs((prev) => prev.map((sp, i) => i === idx ? { ...sp, freqUnit: e.target.value } : sp))}
                          placeholder="Day"
                        />
                      </label>
                      <div className="cms-invoice-item-actions">
                        <button type="button" className="cms-button" disabled={idx === 0} onClick={() => moveSpec(idx, -1)} aria-label={t("Naikkan alat", "Move up")}>↑</button>
                        <button type="button" className="cms-button" disabled={idx === specs.length - 1} onClick={() => moveSpec(idx, 1)} aria-label={t("Turunkan alat", "Move down")}>↓</button>
                        <button type="button" className="cms-button" onClick={() => removeSpec(idx)} aria-label={t("Hapus alat", "Remove")}>×</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </fieldset>
          )}

          {/* Totals (NO PPN) */}
          <div className="cms-invoice-totals-layout">
            {!isTerang && <label className="cms-field">
              <span>{t("Catatan", "Notes")}</span>
              <textarea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Catatan tambahan (opsional)…", "Additional notes (optional)…")} />
            </label>}

            <div className="cms-invoice-totals">
              {!isTerang && !preserveBilling && (
                <label><input type="checkbox" checked={vatEnabled} onChange={(e) => setVatEnabled(e.target.checked)} /> VAT</label>
              )}
              {applyVat && (
                <label className="cms-field">
                  {t("Tarif VAT (%)", "VAT rate (%)")}
                  <input required inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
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
          </div>

          <Feedback error={error} />

          <div className="cms-invoice-form-actions">
            <button type="button" className="cms-button" onClick={requestCancel} disabled={busy}>{t("Batal", "Cancel")}</button>
            <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>
              {invoice ? t("Simpan Perubahan", "Save Changes") : t("Simpan Invoice", "Save Invoice")}
            </PendingButton>
          </div>
        </form>

        <div className="cms-invoice-preview-slot">
          <InvoicePreview
            model={previewModel}
            media={{
              logoMediaId: selectedIssuer?.logoMediaId ?? invoice?.issuer.logoMediaId,
              signatureMediaId: isTerang ? selectedIssuer?.signatureMediaId ?? invoice?.issuer.signatureMediaId : null,
              footerMediaId: selectedIssuer?.footerMediaId ?? invoice?.issuer.footerMediaId,
            }}
          />
        </div>
      </div>

      {confirmation}
    </div>
  );
}
