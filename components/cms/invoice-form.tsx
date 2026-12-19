"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { api, CmsError, Feedback, PendingButton, useConfirm, useLanguage, useToast, useUnsaved } from "./core";
import { CustomerDialog, type BankAccountDto, type CustomerDto, type IssuerDto } from "./invoice-masters";
import { InvoicePreview } from "./invoice-preview";
import { formatRupiah } from "@/lib/server/invoice-format";
import { addDays, invoiceTotals, isValidQuantity, lineAmount, todayIso, type InvoiceStatus } from "@/lib/server/invoice-math";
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

export type InvoiceSummaryDto = {
  id: string;
  number: string | null;
  numberIsCustom: boolean;
  status: InvoiceStatus;
  issuerId: string;
  customerId: string;
  bankAccountId: string;
  issueDate: string;
  dueDate: string;
  projectName: string;
  projectVenue: string | null;
  projectDate: string | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  logoWidth: number | null;
  logoHeight: number | null;
  footerWidth: number | null;
  footerHeight: number | null;
  notes: string | null;
  overdue: boolean;
  issuedAt: string | null;
  paidAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
  issuer: { id: string; name: string; docCode: string };
  customer: { id: string; name: string };
};

export type InvoiceDto = InvoiceSummaryDto & {
  issuer: InvoiceSummaryDto["issuer"] & {
    numberPrefix: string;
    logoMediaId: string | null;
    signatureMediaId: string | null;
    footerMediaId: string | null;
  };
  preview: InvoicePdfModel;
  sections: Array<{
    id: string;
    order: number;
    title: string;
    items: Array<{
      id: string;
      order: number;
      description: string;
      quantity: number | null;
      unit: string | null;
      unitPrice: number;
      amount: number;
    }>;
  }>;
};

type ItemDraft = {
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
};

type SectionDraft = {
  title: string;
  items: ItemDraft[];
};

type UndoEntry =
  | { message: string; kind: "section"; index: number; section: SectionDraft }
  | { message: string; kind: "item"; sectionIndex: number; index: number; item: ItemDraft };

type FormSnapshotInput = {
  customerSearch: string;
  issuerId: string;
  customerId: string;
  bankAccountId: string;
  issueDate: string;
  dueDate: string;
  projectName: string;
  projectVenue: string;
  projectDate: string;
  discountAmount: string;
  taxAmount: string;
  logoWidth: number | null;
  logoHeight: number | null;
  footerWidth: number | null;
  footerHeight: number | null;
  notes: string;
  sections: SectionDraft[];
};

function serializeForm(input: FormSnapshotInput): string {
  return JSON.stringify(input);
}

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

function fieldPathToId(formId: string, path: string): string | undefined {
  if (path === "issuerId") return `${formId}-issuerId`;
  if (path === "bankAccountId") return `${formId}-bankAccountId`;
  if (path === "customerId") return `${formId}-customerId`;
  if (path === "issueDate") return `${formId}-issueDate`;
  if (path === "dueDate") return `${formId}-dueDate`;
  if (path === "projectName") return `${formId}-projectName`;
  if (path === "discountAmount") return `${formId}-discountAmount`;
  if (path === "taxAmount") return `${formId}-taxAmount`;
  const secMatch = /^sections\.(\d+)\.title$/.exec(path);
  if (secMatch) return `${formId}-section-${secMatch[1]}-title`;
  const priceMatch = /^sections\.(\d+)\.items\.(\d+)\.unitPrice$/.exec(path);
  if (priceMatch) return `${formId}-item-${priceMatch[1]}-${priceMatch[2]}-unitPrice`;
  const qtyMatch = /^sections\.(\d+)\.items\.(\d+)\.quantity$/.exec(path);
  if (qtyMatch) return `${formId}-item-${qtyMatch[1]}-${qtyMatch[2]}-quantity`;
  return undefined;
}

const emptyItem = (): ItemDraft => ({ description: "", quantity: "", unit: "", unitPrice: "0" });

// Default VAT rate. Kept in one place so the live recompute and the button agree.
const PPN_RATE = 0.11;

function safeInt(value: string, fallback = 0): number {
  const num = Number(value);
  return Number.isSafeInteger(num) && num >= 0 ? num : fallback;
}

function safeIso(value: string, fallback: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
}

export function buildDraftPreviewModel(params: {
  number: string | null;
  issueDate: string;
  dueDate: string;
  projectName: string;
  projectVenue: string;
  projectDate: string;
  discountAmount: string;
  taxAmount: string;
  logoWidth?: number | null;
  logoHeight?: number | null;
  footerWidth?: number | null;
  footerHeight?: number | null;
  notes: string;
  sections: SectionDraft[];
  rowAmounts: number[][];
  previewTotals: { subtotal: number; total: number } | null;
  issuer?: IssuerDto;
  customer?: CustomerDto;
  bankAccount?: BankAccountDto;
  labels: {
    issuerPlaceholder: string;
    customerPlaceholder: string;
    projectPlaceholder: string;
    sectionPlaceholder: string;
    itemPlaceholder: string;
    bankPlaceholder: string;
  };
}): InvoicePdfModel {
  const fallbackToday = todayIso();
  const safeIssue = safeIso(params.issueDate, fallbackToday);
  const safeDue = safeIso(params.dueDate, safeIssue);
  const safeProjDate = params.projectDate.trim() ? safeIso(params.projectDate.trim(), "") || null : null;

  const subtotal = params.previewTotals?.subtotal ?? 0;
  const discount = safeInt(params.discountAmount, 0);
  const tax = safeInt(params.taxAmount, 0);
  const total = params.previewTotals?.total ?? Math.max(0, subtotal - discount + tax);

  return buildInvoicePdfModel({
    number: params.number,
    issueDate: safeIssue,
    dueDate: safeDue,
    projectName: params.projectName.trim() || params.labels.projectPlaceholder,
    projectVenue: params.projectVenue.trim() || null,
    projectDate: safeProjDate,
    subtotal,
    discountAmount: discount,
    taxAmount: tax,
    total,
    logoWidth: params.logoWidth ?? null,
    logoHeight: params.logoHeight ?? null,
    footerWidth: params.footerWidth ?? null,
    footerHeight: params.footerHeight ?? null,
    notes: params.notes.trim() || null,
    issuedSnapshot: null,
    issuer: {
      name: params.issuer?.name ?? params.labels.issuerPlaceholder,
      tagline: params.issuer?.tagline ?? null,
      website: params.issuer?.website ?? null,
      contactPhone: params.issuer?.contactPhone ?? null,
      docCode: params.issuer?.docCode ?? "TRG",
      accentColor: params.issuer?.accentColor ?? INVOICE_DEFAULT_ACCENT,
      paperColor: params.issuer?.paperColor ?? INVOICE_DEFAULT_PAPER,
      logoWidth: params.issuer?.logoWidth ?? INVOICE_DEFAULT_LOGO_WIDTH,
      logoHeight: params.issuer?.logoHeight ?? INVOICE_DEFAULT_LOGO_HEIGHT,
      footerWidth: params.issuer?.footerWidth ?? INVOICE_DEFAULT_FOOTER_WIDTH,
      footerHeight: params.issuer?.footerHeight ?? INVOICE_DEFAULT_FOOTER_HEIGHT,
    },
    customer: {
      name: params.customer?.name ?? params.labels.customerPlaceholder,
      address: params.customer?.address ?? null,
    },
    bankAccount: {
      bankName: params.bankAccount?.bankName ?? params.labels.bankPlaceholder,
      accountNumber: params.bankAccount?.accountNumber ?? "—",
      accountName: params.bankAccount?.accountName ?? "—",
    },
    sections: params.sections.map((sec, sIdx) => ({
      title: sec.title.trim() || params.labels.sectionPlaceholder,
      items: sec.items.map((item, iIdx) => {
        const qty = item.quantity.trim() === "" ? null : Number(item.quantity);
        const validQty = qty !== null && isValidQuantity(qty) ? qty : null;
        const unitPrice = safeInt(item.unitPrice || "0", 0);
        const rawAmt = params.rowAmounts[sIdx]?.[iIdx];
        const amount = Number.isSafeInteger(rawAmt) && rawAmt >= 0 ? rawAmt : 0;
        return {
          description: item.description.trim() || params.labels.itemPlaceholder,
          quantity: validQty,
          unit: item.unit.trim() || null,
          unitPrice,
          amount,
        };
      }),
    })),
  });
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

  const [mobilePane, setMobilePane] = useState<"form" | "preview">("form");
  const [issuers, setIssuers] = useState<IssuerDto[]>([]);
  const [customerOptions, setCustomerOptions] = useState<CustomerDto[]>([]);
  const [customerSearch, setCustomerSearch] = useState(invoice?.customer.name ?? "");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerOpen, setCustomerOpen] = useState(false);
  const [activeCustomerIndex, setActiveCustomerIndex] = useState(-1);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDto>();
  const [archivedCustomer, setArchivedCustomer] = useState<CustomerDto>();
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<BankAccountDto[]>([]);

  const [issuerId, setIssuerId] = useState(invoice?.issuerId ?? "");
  const [customerId, setCustomerId] = useState(invoice?.customerId ?? "");
  const [bankAccountId, setBankAccountId] = useState(invoice?.bankAccountId ?? "");
  const [issueDate, setIssueDate] = useState(invoice?.issueDate ?? todayIso());
  const [dueDate, setDueDate] = useState(invoice?.dueDate ?? "");
  const [dueManual, setDueManual] = useState(Boolean(invoice));
  const [projectName, setProjectName] = useState(invoice?.projectName ?? "");
  const [projectVenue, setProjectVenue] = useState(invoice?.projectVenue ?? "");
  const [projectDate, setProjectDate] = useState(invoice?.projectDate ?? "");
  const [discountAmount, setDiscountAmount] = useState(String(invoice?.discountAmount ?? 0));
  const [taxAmount, setTaxAmount] = useState(String(invoice?.taxAmount ?? 0));
  const [taxAuto, setTaxAuto] = useState(false);
  // NULL means "follow the issuer's logo limits"; resizing the logo in the
  // preview stores an explicit per-invoice override.
  const [logoWidth, setLogoWidth] = useState<number | null>(invoice?.logoWidth ?? null);
  const [logoHeight, setLogoHeight] = useState<number | null>(invoice?.logoHeight ?? null);
  const [footerWidth, setFooterWidth] = useState<number | null>(invoice?.footerWidth ?? null);
  const [footerHeight, setFooterHeight] = useState<number | null>(invoice?.footerHeight ?? null);
  const [notes, setNotes] = useState(invoice?.notes ?? "");
  const [sections, setSections] = useState<SectionDraft[]>(() =>
    invoice?.sections.length
      ? invoice.sections.map((s) => ({
          title: s.title,
          items: s.items.map((i) => ({
            description: i.description,
            quantity: i.quantity !== null ? String(i.quantity) : "",
            unit: i.unit ?? "",
            unitPrice: String(i.unitPrice),
          })),
        }))
      : [{ title: "EQUIPMENT", items: [emptyItem()] }],
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const formId = useId();
  const initialIssueDateRef = useRef(issueDate);
  const issuerChangedByUser = useRef(false);

  const { confirmNeutral, confirmation } = useConfirm();
  const [undo, setUndo] = useState<UndoEntry | null>(null);
  const snapshot = serializeForm({
    customerSearch,
    issuerId,
    customerId,
    bankAccountId,
    issueDate,
    dueDate,
    projectName,
    projectVenue,
    projectDate,
    discountAmount,
    taxAmount,
    logoWidth,
    logoHeight,
    footerWidth,
    footerHeight,
    notes,
    sections,
  });
  const [baseline, setBaseline] = useState<string>(() => snapshot);
  const dirty = snapshot !== baseline;

  useUnsaved(dirty && !busy);

  // The undo bar clears itself so a stale removal is never restored later.
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 15000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  // Load issuers (and draft's existing customer if editing) once on mount.
  useEffect(() => {
    const controller = new AbortController();
    const tasks: [Promise<{ data: IssuerDto[] }>, Promise<{ data: CustomerDto } | null>] = [
      api<IssuerDto[]>("admin/issuers", "GET", undefined, controller.signal),
      invoice?.customerId
        ? api<CustomerDto>(`admin/customers/${encodeURIComponent(invoice.customerId)}`, "GET", undefined, controller.signal).catch(() => null)
        : Promise.resolve(null),
    ];
    void Promise.all(tasks)
      .then(([issRes, custRes]) => {
        if (controller.signal.aborted) return;
        setIssuers(issRes.data);
        if (!invoice && issRes.data.length === 1) {
          const only = issRes.data[0];
          const nextDue = addDays(initialIssueDateRef.current, only.defaultTermsDays);
          setIssuerId(only.id);
          setDueDate(nextDue);
          setBaseline(serializeForm({
            customerSearch,
            issuerId: only.id,
            customerId,
            bankAccountId,
            issueDate: initialIssueDateRef.current,
            dueDate: nextDue,
            projectName,
            projectVenue,
            projectDate,
            discountAmount,
            taxAmount,
            logoWidth,
            logoHeight,
            footerWidth,
            footerHeight,
            notes,
            sections,
          }));
        }
        if (custRes?.data) {
          setSelectedCustomer(custRes.data);
          setCustomerSearch(custRes.data.name);
          if (custRes.data.isArchived) {
            setArchivedCustomer(custRes.data);
          }
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason);
      });
    return () => controller.abort();
    // Master data loads once per invoice; baseline values are only read inside the initial load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice]);

  // Debounced customer search for combobox.
  useEffect(() => {
    const timer = window.setTimeout(() => setCustomerQuery(customerSearch.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [customerSearch]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: "20" });
    if (customerQuery && customerQuery !== selectedCustomer?.name) {
      params.set("q", customerQuery);
    }
    void api<CustomerDto[]>(`admin/customers?${params}`, "GET", undefined, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setCustomerOptions(res.data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [customerQuery, selectedCustomer?.name]);

  function selectCustomer(customer: CustomerDto) {
    setCustomerId(customer.id);
    setSelectedCustomer(customer);
    setArchivedCustomer(customer.isArchived ? customer : undefined);
    setCustomerSearch(customer.name);
    setCustomerOpen(false);
    setActiveCustomerIndex(-1);
  }

  function openCustomerDialog() {
    setCustomerOpen(false);
    setActiveCustomerIndex(-1);
    setCustomerDialogOpen(true);
  }

  function handleCustomerKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const addIndex = customerOptions.length;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCustomerOpen(true);
      setActiveCustomerIndex((prev) => (prev < 0 || prev >= addIndex ? 0 : prev + 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setCustomerOpen(true);
      setActiveCustomerIndex((prev) => (prev <= 0 ? addIndex : prev - 1));
      return;
    }
    if (event.key === "Home") {
      if (!customerOpen) return;
      event.preventDefault();
      setActiveCustomerIndex(0);
      return;
    }
    if (event.key === "End") {
      if (!customerOpen) return;
      event.preventDefault();
      setActiveCustomerIndex(addIndex);
      return;
    }
    if (event.key === "Enter") {
      if (!customerOpen) return;
      event.preventDefault();
      if (activeCustomerIndex < 0) return;
      if (activeCustomerIndex < addIndex) selectCustomer(customerOptions[activeCustomerIndex]);
      else openCustomerDialog();
      return;
    }
    if (event.key === "Escape") {
      setCustomerOpen(false);
      setActiveCustomerIndex(-1);
    }
  }

  // Keep the keyboard-highlighted customer option inside the scrollable list.
  useEffect(() => {
    if (!customerOpen || activeCustomerIndex < 0) return;
    const optionId = activeCustomerIndex < customerOptions.length
      ? `${formId}-customer-opt-${activeCustomerIndex}`
      : `${formId}-customer-opt-add`;
    document.getElementById(optionId)?.scrollIntoView({ block: "nearest" });
  }, [activeCustomerIndex, customerOpen, customerOptions.length, formId]);

  useEffect(() => {
    if (!issuerId) return;
    const controller = new AbortController();
    void api<BankAccountDto[]>(`admin/bank-accounts?issuerId=${encodeURIComponent(issuerId)}`, "GET", undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setBankAccounts(res.data);
        const def = res.data.find((b) => b.isDefault) ?? res.data[0];
        const hasCurrent = res.data.some((b) => b.id === bankAccountId);
        const nextBankId = hasCurrent ? bankAccountId : def?.id ?? "";
        setBankAccountId(nextBankId);
        if (!hasCurrent && def) {
          if (!issuerChangedByUser.current) {
            setBaseline(serializeForm({
              customerSearch,
              issuerId,
              customerId,
              bankAccountId: def.id,
              issueDate,
              dueDate,
              projectName,
              projectVenue,
              projectDate,
              discountAmount,
              taxAmount,
              logoWidth,
              logoHeight,
              footerWidth,
              footerHeight,
              notes,
              sections,
            }));
          }
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason);
      });
    return () => controller.abort();
    // Reload bank accounts only when the issuer changes; the baseline snapshot is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issuerId]);

  function handleIssuerChange(nextIssuerId: string) {
    issuerChangedByUser.current = true;
    setIssuerId(nextIssuerId);
    setBankAccountId("");
    if (!nextIssuerId) setBankAccounts([]);
    const selected = issuers.find((i) => i.id === nextIssuerId);
    if (selected && !dueManual && issueDate) {
      try {
        setDueDate(addDays(issueDate, selected.defaultTermsDays));
      } catch {
        // Ignore invalid date input while typing.
      }
    }
  }

  function handleIssueDateChange(nextDate: string) {
    setIssueDate(nextDate);
    const selected = issuers.find((i) => i.id === issuerId);
    if (selected && !dueManual && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      try {
        setDueDate(addDays(nextDate, selected.defaultTermsDays));
      } catch {
        // Ignore invalid date input while typing.
      }
    }
  }

  const fieldErrors = new Map<string, string>(Object.entries(clientErrors));
  if (error instanceof CmsError) {
    for (const detail of error.details) {
      if (detail.path && !fieldErrors.has(detail.path)) {
        fieldErrors.set(detail.path, detail.message);
      }
    }
  }

  // Live preview calculation using pure invoice-math module.
  const rowAmounts: number[][] = [];
  const allAmounts: number[] = [];
  for (const section of sections) {
    const secAmounts: number[] = [];
    for (const item of section.items) {
      const qty = item.quantity.trim() === "" ? null : Number(item.quantity);
      const price = Number(item.unitPrice || "0");
      try {
        const amt = lineAmount(qty, price);
        secAmounts.push(amt);
        allAmounts.push(amt);
      } catch {
        secAmounts.push(Number.NaN);
      }
    }
    rowAmounts.push(secAmounts);
  }

  const amountsValid = allAmounts.length > 0 && !rowAmounts.flat().some(Number.isNaN);
  const previewSubtotal = amountsValid ? allAmounts.reduce((sum, amount) => sum + amount, 0) : null;
  // While "PPN 11%" is active the tax is derived from the live taxable base,
  // so editing a line item or the discount never leaves a stale amount behind.
  const autoTaxAmount = previewSubtotal === null
    ? null
    : String(Math.round(Math.max(0, previewSubtotal - safeInt(discountAmount, 0)) * PPN_RATE));
  const effectiveTaxAmount = taxAuto && autoTaxAmount !== null ? autoTaxAmount : taxAmount;
  let previewTotals: { subtotal: number; total: number } | null = null;
  if (amountsValid) {
    try {
      previewTotals = invoiceTotals(allAmounts, Number(discountAmount || "0"), Number(effectiveTaxAmount || "0"));
    } catch {
      previewTotals = null;
    }
  }

  const selectedIssuer = issuers.find((i) => i.id === issuerId);
  const selectedBank = bankAccounts.find((b) => b.id === bankAccountId);

  const previewModel = buildDraftPreviewModel({
    number: invoice?.number ?? null,
    issueDate,
    dueDate,
    projectName,
    projectVenue,
    projectDate,
    discountAmount,
    taxAmount: effectiveTaxAmount,
    logoWidth,
    logoHeight,
    footerWidth,
    footerHeight,
    notes,
    sections,
    rowAmounts,
    previewTotals,
    issuer: selectedIssuer,
    customer: selectedCustomer,
    bankAccount: selectedBank,
    labels: {
      issuerPlaceholder: t("Pilih Penerbit", "Select Issuer"),
      customerPlaceholder: t("Nama Pelanggan", "Customer Name"),
      projectPlaceholder: t("Nama Proyek", "Project Name"),
      sectionPlaceholder: t("BAGIAN", "SECTION"),
      itemPlaceholder: t("Deskripsi item…", "Item description…"),
      bankPlaceholder: t("Pilih Rekening Bank", "Select Bank Account"),
    },
  });

  function applyPpn() {
    if (!previewTotals) return;
    setTaxAuto(true);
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

  // Re-insert only what was removed, so edits made after the removal are kept.
  function undoRemoval() {
    if (!undo) return;
    const entry = undo;
    setUndo(null);
    if (entry.kind === "section") {
      setSections((prev) => {
        if (prev.length >= 20) return prev;
        const next = [...prev];
        next.splice(Math.min(entry.index, next.length), 0, entry.section);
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
        description: t(
          "Semua perubahan pada draf invoice ini akan hilang.",
          "All changes to this invoice draft will be lost.",
        ),
        label: t("Buang Perubahan", "Discard Changes"),
      },
      () => {
        setBaseline(snapshot);
        onCancel();
      },
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const nextClientErrors: Record<string, string> = {};
    if (!issuerId) nextClientErrors.issuerId = t("Penerbit wajib dipilih.", "Issuer is required.");
    if (!bankAccountId) nextClientErrors.bankAccountId = t("Rekening bank wajib dipilih.", "Bank account is required.");
    if (!customerId) {
      nextClientErrors.customerId = t("Pelanggan wajib dipilih.", "Customer is required.");
    } else if (archivedCustomer && customerId === archivedCustomer.id) {
      nextClientErrors.customerId = t("Pilih pelanggan aktif lain sebelum menyimpan.", "Select an active customer before saving.");
    }
    if (!projectName.trim()) nextClientErrors.projectName = t("Nama proyek wajib diisi.", "Project name is required.");

    const firstClientKey = Object.keys(nextClientErrors)[0];
    if (firstClientKey) {
      setClientErrors(nextClientErrors);
      setMobilePane("form");
      const targetId = fieldPathToId(formId, firstClientKey);
      if (targetId) window.requestAnimationFrame(() => document.getElementById(targetId)?.focus());
      return;
    }

    setClientErrors({});
    setBusy(true);
    setError(undefined);
    try {
      const payload = {
        issuerId,
        customerId,
        bankAccountId,
        issueDate,
        dueDate: dueDate.trim() || null,
        projectName: projectName.trim(),
        projectVenue: projectVenue.trim() || null,
        projectDate: projectDate.trim() || null,
        discountAmount: Number(discountAmount || "0"),
        taxAmount: Number(effectiveTaxAmount || "0"),
        logoWidth,
        logoHeight,
        footerWidth,
        footerHeight,
        notes: notes.trim() || null,
        sections: sections.map((sec) => ({
          title: sec.title.trim(),
          items: sec.items.map((item) => ({
            description: item.description.trim(),
            quantity: item.quantity.trim() === "" ? null : Number(item.quantity),
            unit: item.unit.trim() || null,
            unitPrice: Number(item.unitPrice || "0"),
          })),
        })),
      };

      const res = invoice
        ? await api<InvoiceDto>(`admin/invoices/${invoice.id}`, "PUT", payload)
        : await api<InvoiceDto>("admin/invoices", "POST", payload);
      notify(invoice ? t("Draf invoice diperbarui.", "Invoice draft updated.") : t("Draf invoice dibuat.", "Invoice draft created."));
      onSaved(res.data);
    } catch (reason) {
      setError(reason);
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
      setBusy(false);
    }
  }

  return (
    <div className="cms-invoice-builder" data-mobile-pane={mobilePane}>
      <div className="cms-invoice-mobile-switch" role="tablist" aria-label={t("Mode tampilan", "View mode")}>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "form"}
          onClick={() => setMobilePane("form")}
        >
          {t("Editor Form", "Form Editor")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "preview"}
          onClick={() => setMobilePane("preview")}
        >
          {t("Pratinjau", "Preview")} · {previewTotals ? formatRupiah(previewTotals.total) : "—"}
        </button>
      </div>

      <div className="cms-invoice-split">
        <form onSubmit={submit} className="cms-panel cms-invoice-form">
          <fieldset className="cms-invoice-fieldset">
            <legend>{t("Penerbit & Pelanggan", "Issuer & Customer")}</legend>
            <div className="cms-invoice-grid-3">
              <label className="cms-field">
                <span>{t("Penerbit *", "Issuer *")}</span>
                <select
                  id={`${formId}-issuerId`}
                  required
                  value={issuerId}
                  aria-invalid={fieldErrors.has("issuerId") || undefined}
                  aria-describedby={fieldErrors.has("issuerId") ? `${formId}-issuerId-err` : undefined}
                  onChange={(e) => handleIssuerChange(e.target.value)}
                >
                  <option value="">{t("Pilih penerbit…", "Select issuer…")}</option>
                  {issuers.map((iss) => (
                    <option key={iss.id} value={iss.id}>{iss.name} ({iss.docCode})</option>
                  ))}
                </select>
                {fieldErrors.get("issuerId") && (
                  <small role="alert" id={`${formId}-issuerId-err`} className="cms-field-issue">{fieldErrors.get("issuerId")}</small>
                )}
              </label>

              <label className="cms-field">
                <span>{t("Rekening Bank *", "Bank Account *")}</span>
                <select
                  id={`${formId}-bankAccountId`}
                  required
                  value={bankAccountId}
                  disabled={!issuerId}
                  aria-invalid={fieldErrors.has("bankAccountId") || undefined}
                  aria-describedby={fieldErrors.has("bankAccountId") ? `${formId}-bankAccountId-err` : undefined}
                  onChange={(e) => setBankAccountId(e.target.value)}
                >
                  <option value="">{t("Pilih rekening…", "Select bank account…")}</option>
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.bankName} — {acc.accountNumber}</option>
                  ))}
                </select>
                {fieldErrors.get("bankAccountId") && (
                  <small role="alert" id={`${formId}-bankAccountId-err`} className="cms-field-issue">{fieldErrors.get("bankAccountId")}</small>
                )}
              </label>

              <div className="cms-field cms-invoice-combobox-wrap">
                <label htmlFor={`${formId}-customerId`}><span>{t("Pelanggan *", "Customer *")}</span></label>
                <input
                  id={`${formId}-customerId`}
                  type="text"
                  role="combobox"
                  aria-expanded={customerOpen}
                  aria-controls={`${formId}-customer-listbox`}
                  aria-autocomplete="list"
                  aria-activedescendant={
                    customerOpen && activeCustomerIndex >= 0
                      ? activeCustomerIndex < customerOptions.length
                        ? `${formId}-customer-opt-${activeCustomerIndex}`
                        : `${formId}-customer-opt-add`
                      : undefined
                  }
                  aria-invalid={fieldErrors.has("customerId") || (archivedCustomer && customerId === archivedCustomer.id) ? true : undefined}
                  aria-describedby={fieldErrors.has("customerId") ? `${formId}-customerId-err` : undefined}
                  autoComplete="off"
                  required
                  value={customerSearch}
                  placeholder={t("Cari & pilih pelanggan…", "Search & select customer…")}
                  onFocus={() => setCustomerOpen(true)}
                  onBlur={() => {
                    setCustomerOpen(false);
                    setActiveCustomerIndex(-1);
                  }}
                  onKeyDown={handleCustomerKeyDown}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomerSearch(val);
                    setCustomerOpen(true);
                    setActiveCustomerIndex(-1);
                    if (selectedCustomer && val !== selectedCustomer.name) {
                      setCustomerId("");
                      setSelectedCustomer(undefined);
                    }
                  }}
                />
                {customerOpen && (
                  <ul id={`${formId}-customer-listbox`} role="listbox" className="cms-invoice-combobox-list">
                    {customerOptions.length === 0 ? (
                      <li className="cms-invoice-combobox-empty">{t("Pelanggan tidak ditemukan.", "No customers found.")}</li>
                    ) : (
                      customerOptions.map((c, index) => (
                        <li
                          key={c.id}
                          id={`${formId}-customer-opt-${index}`}
                          role="option"
                          aria-selected={c.id === customerId}
                          data-active={index === activeCustomerIndex}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => selectCustomer(c)}
                        >
                          <strong>{c.name}</strong>
                          {c.contactName ? <small>{c.contactName}</small> : null}
                          {c.isArchived ? <small>{t("Diarsipkan", "Archived")}</small> : null}
                        </li>
                      ))
                    )}
                    <li
                      id={`${formId}-customer-opt-add`}
                      role="option"
                      aria-selected={false}
                      data-active={activeCustomerIndex === customerOptions.length}
                      className="cms-invoice-combobox-add"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={openCustomerDialog}
                    >
                      {t("+ Tambah pelanggan baru", "+ Add new customer")}
                    </li>
                  </ul>
                )}
                {archivedCustomer && customerId === archivedCustomer.id && (
                  <small className="cms-field-issue" role="alert">
                    {t(
                      `Pelanggan "${archivedCustomer.name}" sudah diarsipkan. Pilih pelanggan aktif lain sebelum menyimpan.`,
                      `Customer "${archivedCustomer.name}" is archived. Select an active customer before saving.`,
                    )}
                  </small>
                )}
                {fieldErrors.get("customerId") && (
                  <small role="alert" id={`${formId}-customerId-err`} className="cms-field-issue">{fieldErrors.get("customerId")}</small>
                )}
              </div>
            </div>
          </fieldset>

          <fieldset className="cms-invoice-fieldset">
            <legend>{t("Tanggal & Proyek", "Dates & Project")}</legend>
            <div className="cms-invoice-grid-meta">
              <label className="cms-field">
                <span>{t("Tanggal Terbit *", "Issue Date *")}</span>
                <input
                  id={`${formId}-issueDate`}
                  type="date"
                  required
                  value={issueDate}
                  aria-invalid={fieldErrors.has("issueDate") || undefined}
                  aria-describedby={fieldErrors.has("issueDate") ? `${formId}-issueDate-err` : undefined}
                  onChange={(e) => handleIssueDateChange(e.target.value)}
                />
                {fieldErrors.get("issueDate") && (
                  <small role="alert" id={`${formId}-issueDate-err`} className="cms-field-issue">{fieldErrors.get("issueDate")}</small>
                )}
              </label>

              <label className="cms-field">
                <span>{t("Jatuh Tempo", "Due Date")}</span>
                <input
                  id={`${formId}-dueDate`}
                  type="date"
                  value={dueDate}
                  aria-invalid={fieldErrors.has("dueDate") || undefined}
                  aria-describedby={fieldErrors.has("dueDate") ? `${formId}-dueDate-err` : undefined}
                  onChange={(e) => { setDueManual(true); setDueDate(e.target.value); }}
                />
                {fieldErrors.get("dueDate") && (
                  <small role="alert" id={`${formId}-dueDate-err`} className="cms-field-issue">{fieldErrors.get("dueDate")}</small>
                )}
              </label>

              <label className="cms-field cms-invoice-span-2">
                <span>{t("Nama Proyek *", "Project Name *")}</span>
                <input
                  id={`${formId}-projectName`}
                  required
                  maxLength={160}
                  value={projectName}
                  aria-invalid={fieldErrors.has("projectName") || undefined}
                  aria-describedby={fieldErrors.has("projectName") ? `${formId}-projectName-err` : undefined}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder={t("Mis. Annual Gala Dinner 2026", "e.g. Annual Gala Dinner 2026")}
                />
                {fieldErrors.get("projectName") && (
                  <small role="alert" id={`${formId}-projectName-err`} className="cms-field-issue">{fieldErrors.get("projectName")}</small>
                )}
              </label>

              <label className="cms-field">
                <span>{t("Lokasi / Venue", "Venue")}</span>
                <input maxLength={160} value={projectVenue} onChange={(e) => setProjectVenue(e.target.value)} placeholder={t("Mis. Ballroom Jakarta", "e.g. Jakarta Ballroom")} />
              </label>

              <label className="cms-field">
                <span>{t("Tanggal Acara", "Event Date")}</span>
                <input type="date" value={projectDate} onChange={(e) => setProjectDate(e.target.value)} />
              </label>
            </div>
          </fieldset>

          <fieldset className="cms-invoice-fieldset">
            <div className="cms-invoice-section-head-bar">
              <legend>{t("Rincian Item", "Line Items")}</legend>
              <button
                type="button"
                className="cms-button"
                disabled={sections.length >= 20}
                onClick={() => setSections((prev) => [...prev, { title: "", items: [emptyItem()] }])}
              >
                {t("Tambah Bagian", "Add Section")}
              </button>
            </div>

            {undo && (
              <div className="cms-invoice-undo-bar" role="status">
                <span>{undo.message}</span>
                <div className="cms-row-actions">
                  <button
                    type="button"
                    className="cms-button"
                    onClick={undoRemoval}
                  >
                    {t("Urungkan", "Undo")}
                  </button>
                  <button type="button" className="cms-button" aria-label={t("Tutup", "Dismiss")} onClick={() => setUndo(null)}>×</button>
                </div>
              </div>
            )}

            <div className="cms-invoice-sections">
              {sections.map((section, sIdx) => (
                <div key={sIdx} className="cms-invoice-section">
                  <div className="cms-invoice-section-bar">
                    <input
                      id={`${formId}-section-${sIdx}-title`}
                      required
                      maxLength={80}
                      value={section.title}
                      aria-invalid={fieldErrors.has(`sections.${sIdx}.title`) || undefined}
                      aria-describedby={fieldErrors.has(`sections.${sIdx}.title`) ? `${formId}-section-${sIdx}-title-err` : undefined}
                      onChange={(e) => setSections((prev) => prev.map((s, i) => i === sIdx ? { ...s, title: e.target.value } : s))}
                      placeholder={t("Judul bagian (mis. EQUIPMENT)", "Section title (e.g. EQUIPMENT)")}
                      aria-label={t("Judul bagian", "Section title")}
                      className="cms-invoice-section-title"
                    />
                    <div className="cms-invoice-section-controls">
                      <button type="button" className="cms-button" disabled={sIdx === 0} onClick={() => moveSection(sIdx, -1)} aria-label={t("Naikkan bagian", "Move section up")}>↑</button>
                      <button type="button" className="cms-button" disabled={sIdx === sections.length - 1} onClick={() => moveSection(sIdx, 1)} aria-label={t("Turunkan bagian", "Move section down")}>↓</button>
                      <button type="button" className="cms-button" disabled={sections.length <= 1} onClick={() => removeSection(sIdx)}>
                        {t("Hapus Bagian", "Remove Section")}
                      </button>
                    </div>
                  </div>
                  {fieldErrors.get(`sections.${sIdx}.title`) && (
                    <small role="alert" id={`${formId}-section-${sIdx}-title-err`} className="cms-field-issue">{fieldErrors.get(`sections.${sIdx}.title`)}</small>
                  )}

                  <div className="cms-invoice-items-list">
                    {section.items.map((item, iIdx) => {
                      const rowAmt = rowAmounts[sIdx]?.[iIdx];
                      return (
                        <div key={iIdx} className="cms-invoice-item">
                          <label className="cms-invoice-item-field cms-invoice-item-desc">
                            <span className="cms-invoice-item-label">{t("Deskripsi *", "Description *")}</span>
                            <input
                              required
                              maxLength={300}
                              value={item.description}
                              onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, description: e.target.value } : it) } : s))}
                              placeholder={t("Deskripsi item *", "Item description *")}
                            />
                          </label>
                          <label className="cms-invoice-item-field cms-invoice-item-qty">
                            <span className="cms-invoice-item-label">{t("Qty", "Qty")}</span>
                            <input
                              id={`${formId}-item-${sIdx}-${iIdx}-quantity`}
                              type="number"
                              min={0.01}
                              max={100000}
                              step="0.01"
                              value={item.quantity}
                              aria-invalid={fieldErrors.has(`sections.${sIdx}.items.${iIdx}.quantity`) || undefined}
                              aria-describedby={fieldErrors.has(`sections.${sIdx}.items.${iIdx}.quantity`) ? `${formId}-item-${sIdx}-${iIdx}-quantity-err` : undefined}
                              onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, quantity: e.target.value } : it) } : s))}
                              placeholder="—"
                            />
                            {fieldErrors.get(`sections.${sIdx}.items.${iIdx}.quantity`) && (
                              <small role="alert" id={`${formId}-item-${sIdx}-${iIdx}-quantity-err`} className="cms-field-issue">
                                {fieldErrors.get(`sections.${sIdx}.items.${iIdx}.quantity`)}
                              </small>
                            )}
                          </label>
                          <label className="cms-invoice-item-field cms-invoice-item-unit">
                            <span className="cms-invoice-item-label">{t("Satuan", "Unit")}</span>
                            <input
                              maxLength={20}
                              value={item.unit}
                              onChange={(e) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, unit: e.target.value } : it) } : s))}
                              placeholder={t("Hari / Unit", "Day / Unit")}
                            />
                          </label>
                          <label className="cms-invoice-item-field cms-invoice-item-price">
                            <span className="cms-invoice-item-label">{t("Harga Satuan (Rp)", "Unit Price (Rp)")}</span>
                            <RupiahInput
                              id={`${formId}-item-${sIdx}-${iIdx}-unitPrice`}
                              required
                              value={item.unitPrice}
                              invalid={fieldErrors.has(`sections.${sIdx}.items.${iIdx}.unitPrice`)}
                              describedBy={fieldErrors.has(`sections.${sIdx}.items.${iIdx}.unitPrice`) ? `${formId}-item-${sIdx}-${iIdx}-unitPrice-err` : undefined}
                              onChange={(val) => setSections((prev) => prev.map((s, si) => si === sIdx ? { ...s, items: s.items.map((it, ii) => ii === iIdx ? { ...it, unitPrice: val } : it) } : s))}
                              placeholder="Rp 0"
                            />
                          </label>
                          <div className="cms-invoice-item-amount">
                            <span className="cms-invoice-item-label">{t("Jumlah", "Amount")}</span>
                            <strong>{Number.isFinite(rowAmt) ? formatRupiah(rowAmt) : "—"}</strong>
                          </div>
                          <div className="cms-invoice-item-actions">
                            <button type="button" className="cms-button" disabled={iIdx === 0} onClick={() => moveItem(sIdx, iIdx, -1)} aria-label={t("Naikkan item", "Move item up")}>↑</button>
                            <button type="button" className="cms-button" disabled={iIdx === section.items.length - 1} onClick={() => moveItem(sIdx, iIdx, 1)} aria-label={t("Turunkan item", "Move item down")}>↓</button>
                            <button type="button" className="cms-button" disabled={section.items.length <= 1} onClick={() => removeItem(sIdx, iIdx)} aria-label={t("Hapus item", "Remove item")}>×</button>
                          </div>
                          <details className="cms-invoice-item-menu">
                            <summary aria-label={t("Aksi item", "Item actions")}>⋯</summary>
                            <div>
                              <button type="button" className="cms-button" disabled={iIdx === 0} onClick={() => moveItem(sIdx, iIdx, -1)}>{t("Naikkan item", "Move item up")}</button>
                              <button type="button" className="cms-button" disabled={iIdx === section.items.length - 1} onClick={() => moveItem(sIdx, iIdx, 1)}>{t("Turunkan item", "Move item down")}</button>
                              <button type="button" className="cms-button" disabled={section.items.length <= 1} onClick={() => removeItem(sIdx, iIdx)}>{t("Hapus item", "Remove item")}</button>
                            </div>
                          </details>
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

          <div className="cms-invoice-totals-layout">
            <label className="cms-field">
              <span>{t("Catatan", "Notes")}</span>
              <textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Syarat pembayaran atau catatan tambahan…", "Payment terms or additional notes…")} />
            </label>

            <div className="cms-invoice-totals">
              <div className="cms-invoice-subtotal-row">
                <span>{t("Subtotal", "Subtotal")}</span>
                <strong>{previewTotals ? formatRupiah(previewTotals.subtotal) : "—"}</strong>
              </div>
              <label className="cms-field">
                <span>{t("Diskon (Rp)", "Discount (Rp)")}</span>
                <RupiahInput
                  id={`${formId}-discountAmount`}
                  value={discountAmount}
                  invalid={fieldErrors.has("discountAmount")}
                  describedBy={fieldErrors.has("discountAmount") ? `${formId}-discountAmount-err` : undefined}
                  onChange={setDiscountAmount}
                />
                {fieldErrors.get("discountAmount") && (
                  <small role="alert" id={`${formId}-discountAmount-err`} className="cms-field-issue">{fieldErrors.get("discountAmount")}</small>
                )}
              </label>
              <div className="cms-field">
                <div className="cms-invoice-tax-head">
                  <label htmlFor={`${formId}-taxAmount`}>{t("Pajak (Rp)", "Tax (Rp)")}</label>
                  <button
                    type="button"
                    className="cms-button cms-invoice-ppn-btn"
                    disabled={!previewTotals}
                    aria-pressed={taxAuto}
                    onClick={applyPpn}
                    title={t("Hitung 11% dari subtotal setelah diskon", "Calculate 11% of the subtotal after discount")}
                  >
                    PPN 11%
                  </button>
                </div>
                <RupiahInput
                  id={`${formId}-taxAmount`}
                  value={effectiveTaxAmount}
                  invalid={fieldErrors.has("taxAmount")}
                  describedBy={fieldErrors.has("taxAmount") ? `${formId}-taxAmount-err` : undefined}
                  onChange={(value) => {
                    setTaxAuto(false);
                    setTaxAmount(value);
                  }}
                />
                {taxAuto && (
                  <small className="cms-field-hint">
                    {t(
                      "Pajak dihitung otomatis 11% dari subtotal setelah diskon.",
                      "Tax follows 11% of the subtotal after discount.",
                    )}
                  </small>
                )}
                {fieldErrors.get("taxAmount") && (
                  <small role="alert" id={`${formId}-taxAmount-err`} className="cms-field-issue">{fieldErrors.get("taxAmount")}</small>
                )}
              </div>
              <div className="cms-invoice-total">
                <strong>{t("Total", "Total")}</strong>
                <strong>{previewTotals ? formatRupiah(previewTotals.total) : "—"}</strong>
              </div>
            </div>
          </div>

          <Feedback error={error} />

          <div className="cms-invoice-form-actions">
            <button type="button" className="cms-button" onClick={requestCancel} disabled={busy}>{t("Batal", "Cancel")}</button>
            <PendingButton type="submit" className="cms-primary" pending={busy} pendingLabel={t("Menyimpan…", "Saving…")}>
              {invoice ? t("Simpan Perubahan", "Save Changes") : t("Simpan Draf", "Save Draft")}
            </PendingButton>
          </div>
        </form>

        <div className="cms-invoice-preview-slot">
          <InvoicePreview
            model={previewModel}
            media={{
              logoMediaId: selectedIssuer?.logoMediaId,
              signatureMediaId: selectedIssuer?.signatureMediaId,
              footerMediaId: selectedIssuer?.footerMediaId,
            }}
            status={invoice?.status ?? "draft"}
            overdue={invoice?.overdue}
            onLogoResize={(width, height) => {
              setLogoWidth(width);
              setLogoHeight(height);
            }}
            onFooterResize={(width, height) => {
              setFooterWidth(width);
              setFooterHeight(height);
            }}
          />
        </div>
      </div>

      {customerDialogOpen && (
        <CustomerDialog
          initialName={customerSearch.trim()}
          close={() => setCustomerDialogOpen(false)}
          onSaved={(saved) => {
            setCustomerDialogOpen(false);
            if (saved) selectCustomer(saved);
          }}
        />
      )}
      {confirmation}
    </div>
  );
}
