import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import PDFDocument from "pdfkit";
import type { InvoicePdfModel } from "@/lib/server/invoice-pdf-model";
import { TERANG_TERMS_SECTIONS } from "@/lib/server/invoice-templates";

// Template roles use the registered local families. Sizes are A4 points.
const typography = {
  terang: { title: 12, secondary: 11, meta: 10, identity: 11, contact: 10, billing: 10, terms: 10, closing: 8.1 },
  parataxis: { title: 33, code: 11, meta: 9, label: 10, primary: 11, heading: 9, total: 13, payment: 8 },
};

// Solid fills sampled from the source PDF's vector drawing operators.
const TABLE_LIME = "#C8FD31";
const TOTAL_LIME = "#C7FF00";

async function visibleArtwork(bytes: Buffer) {
  // Remove uniform light or transparent margins without resizing the glyphs.
  return sharp(bytes).rotate().trim({ threshold: 8 }).png().toBuffer();
}

async function centeredSignature(bytes?: Buffer) {
  if (!bytes) return undefined;
  try {
    return await visibleArtwork(bytes);
  } catch {
    return bytes;
  }
}

const TEXT_DARK = "#111111";
const TEXT_MUTED = "#555555";

// TERANG template palette per docs/2026-12-25-invoice-refinement.md §3.12
const TRG_BLUE = "#0070C0";
const TRG_BLACK = "#000000";
const TRG_WHITE = "#FFFFFF";
const TRG_FOOTER_GRAY = "#7F7F7F";
const TRG_EMAIL_BLUE = "#0000FF";

// Shared PARATAXIS layout constants in PDF points (A4 = 595 x 842).
const MARGIN = 29;
const TOTALS_WIDTH = 268;
const LIME_WIDTH = 134;

type FontMap = {
  display: string;
  body: string;
  bodyBold: string;
  mono: string;
};

type PdfImages = {
  logo?: Buffer;
  signature?: Buffer;
  footer?: Buffer;
};

function isSupportedImage(buffer?: Buffer): buffer is Buffer {
  if (!buffer || buffer.length < 4) return false;
  const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  return isPng || isJpeg;
}

async function loadFonts(): Promise<{ buffers: Partial<Record<keyof FontMap, Buffer>>; names: FontMap }> {
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), "assets", "fonts", "invoice");
  const files: Array<[keyof FontMap, string, string]> = [
    ["display", "display.ttf", "Helvetica-Bold"],
    ["body", "body.ttf", "Helvetica"],
    ["bodyBold", "body-bold.ttf", "Helvetica-Bold"],
    ["mono", "mono.ttf", "Courier"],
  ];

  const buffers: Partial<Record<keyof FontMap, Buffer>> = {};
  const names: FontMap = {
    display: "Helvetica-Bold",
    body: "Helvetica",
    bodyBold: "Helvetica-Bold",
    mono: "Courier",
  };

  for (const [key, filename, fallback] of files) {
    try {
      const buf = await readFile(path.join(/* turbopackIgnore: true */ dir, filename));
      buffers[key] = buf;
      names[key] = key;
    } catch (error) {
      console.warn(`[invoice-pdf] Font ${filename} unavailable, falling back to ${fallback}`, error instanceof Error ? error.message : "");
    }
  }
  return { buffers, names };
}

function registerLoadedFonts(
  doc: PDFKit.PDFDocument,
  buffers: Partial<Record<keyof FontMap, Buffer>>,
  names: FontMap,
) {
  for (const [key, buf] of Object.entries(buffers)) {
    if (buf) {
      try {
        doc.registerFont(key, buf);
      } catch (error) {
        console.warn(`[invoice-pdf] Failed to register font ${key}`, error instanceof Error ? error.message : "");
        names[key as keyof FontMap] = key === "mono" ? "Courier" : key === "body" ? "Helvetica" : "Helvetica-Bold";
      }
    }
  }
}

export async function effectiveArtwork(template: "terang" | "parataxis", slot: "logo" | "signature", media?: Buffer) {
  const configured = template === "terang" ? isSupportedImage(media) : media != null;
  let source = media;
  if (!configured) {
    try {
      const assetTemplate = template === "parataxis" && slot === "signature" ? "terang" : template;
      source = await readFile(path.join(/* turbopackIgnore: true */ process.cwd(),
        "public", "assets", "invoice", assetTemplate, slot + ".png"));
    } catch (error) {
      if (template === "terang" || slot === "signature") return;
      throw error;
    }
  }
  if (!source) return;
  const bytes = slot === "signature" ? await centeredSignature(source)
    : template === "parataxis" ? await visibleArtwork(source) : source;
  return { bytes, configured };
}

export async function renderInvoicePdf(
  model: InvoicePdfModel,
  images: PdfImages = {},
): Promise<Buffer> {
  const { buffers, names } = await loadFonts();
  if (model.templateKey === "terang") {
    const [logo, signature] = await Promise.all([
      effectiveArtwork("terang", "logo", images.logo),
      effectiveArtwork("terang", "signature", images.signature),
    ]);
    return renderTerangPdf(
      model,
      {
        logo: logo?.bytes,
        signature: signature?.bytes,
        footer: images.footer,
      },
      buffers,
      names,
    );
  }
  const artwork = (file: string) =>
    readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "public/assets/invoice/parataxis", file));
  const [logo, signature] = await Promise.all([
    effectiveArtwork("parataxis", "logo", images.logo),
    effectiveArtwork("parataxis", "signature", images.signature),
  ]);
  return renderParataxisPdf(model, {
    logo: logo?.bytes,
    signature: signature?.bytes,
    footer: isSupportedImage(images.footer) ? images.footer : await artwork("footer.png"),
  }, buffers, names);
}

// Only split descriptions taller than a continuation page. Keep prices and
// quantities on the first fragment and leave the final fragment with totals.
function descriptionParts(doc: PDFKit.PDFDocument, text: string, width: number, height: number, lineGap = 0) {
  const parts: string[] = [];
  const options = { width, lineGap };
  let remaining = text;
  while (doc.heightOfString(remaining, options) > height) {
    let low = 1;
    let high = remaining.length;
    while (low + 1 < high) {
      const middle = Math.floor((low + high) / 2);
      if (doc.heightOfString(remaining.slice(0, middle), options) <= height) low = middle;
      else high = middle;
    }
    const boundary = remaining.lastIndexOf(" ", low);
    const split = boundary > low / 2 ? boundary : low;
    parts.push(remaining.slice(0, split));
    remaining = remaining.slice(split).trimStart();
  }
  parts.push(remaining);
  return parts;
}

function renderTerangPdf(
  model: InvoicePdfModel,
  images: PdfImages,
  buffers: Partial<Record<keyof FontMap, Buffer>>,
  names: FontMap,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      bufferPages: true,
      info: {
        Title: `Invoice ${model.number}`,
        Author: model.issuer.name,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    registerLoadedFonts(doc, buffers, names);

    const type = typography.terang;
    const drawPageChrome = (title: string, isFirstPage = false) => {
      doc.save().rect(0, 0, 595, 842).fill(TRG_WHITE).restore();

        if (isSupportedImage(images.logo)) {
        try {
          doc.image(images.logo, 53, 34, { fit: [188, 22], valign: "center" });
        } catch {
          doc.font(names.display).fontSize(14).fillColor(TRG_BLACK).text(model.issuer.name, 54, 36, { width: 220, lineBreak: false });
        }
      } else {
        doc.font(names.display).fontSize(14).fillColor(TRG_BLACK).text(model.issuer.name, 54, 36, { width: 220, lineBreak: false });
      }

      // Right-aligned title
      const titleY = isFirstPage ? 76 : 68;
      const titleSize = isFirstPage ? type.title : type.secondary;
      doc.font(names.display).fontSize(titleSize).fillColor(TRG_BLUE)
        .text(title, 260, titleY, { width: 303, align: "right", lineBreak: false });
    };

    const pageBottom = 768;

    // ===================== PAGE 1: INVOICE =====================
    drawPageChrome("INVOICE", true);

    let refY = 94;
    const refRows = [
      ["Ref:", model.number],
      ["Date:", model.issueDate],
      ["Tgl Jatuh Tempo:", model.dueDate],
    ];
    for (const [index, [label, value]] of refRows.entries()) {
      if (!value) continue;
      doc.font(names.body).fontSize(type.meta).fillColor(TRG_BLACK)
        .text(label, 408, refY, { width: 85 });
      doc.font(index === 2 ? names.bodyBold : names.body).fontSize(type.meta)
        .text(index ? `[${value}]` : value, 494, refY, { width: 69, align: "right" });
      refY = doc.y;
    }

    const partyY = Math.max(151, refY + 20);
    doc.font(names.bodyBold).fontSize(type.identity).fillColor(TRG_BLACK).text("From:", 55, partyY, { width: 230 });
    let fromY = partyY + 14;
    doc.font(names.bodyBold).fontSize(type.identity).fillColor(TRG_BLACK).text(model.issuer.name, 55, fromY, { width: 230 });
    fromY = doc.y + 2;
    if (model.issuer.ownerName) {
      doc.font(names.body).fontSize(type.contact).fillColor(TRG_BLACK).text(model.issuer.ownerName, 55, fromY, { width: 230 });
      fromY = doc.y + 10;
    }
    if (model.issuer.address) {
      doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK).text(model.issuer.address, 55, fromY, { width: 230, lineGap: 0 });
      fromY = doc.y + 10;
    }
    if (model.issuer.email) {
      doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_EMAIL_BLUE).text(model.issuer.email, 55, fromY, { width: 230, underline: true });
      fromY = doc.y + 2;
    }
    if (model.issuer.contactPhone) {
      doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK).text(model.issuer.contactPhone, 55, fromY, { width: 230 });
      fromY = doc.y + 1;
    }

    doc.font(names.bodyBold).fontSize(type.identity).fillColor(TRG_BLACK).text("To:", 305, partyY, { width: 258 });
    let toY = partyY + 14;
    doc.font(names.bodyBold).fontSize(type.identity).fillColor(TRG_BLACK).text((model.billTo.name || "—").toUpperCase(), 305, toY, { width: 258 });
    toY = doc.y + 2;
    if (model.billTo.contactName) {
      doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK).text(model.billTo.contactName.toUpperCase(), 305, toY, { width: 258 });
      toY = doc.y + 10;
    }
    if (model.billTo.address) {
      doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK).text(model.billTo.address, 305, toY, { width: 258, lineGap: 0 });
      toY = doc.y + 10;
    }
    if (model.billTo.phone) {
      doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK).text(model.billTo.phone, 305, toY, { width: 258 });
      toY = doc.y + 1;
    }

    // Event block (blue bold italic + underline, matching reference PDF)
    let eventY = Math.max(fromY, toY) + 20;
    doc.font("Helvetica-BoldOblique").fontSize(10).fillColor(TRG_BLUE)
      .text(model.project.name.toUpperCase(), 55, eventY, { width: 508, underline: true });
    eventY = doc.y + 2;
    if (model.project.venue) {
      doc.font("Helvetica-BoldOblique").fontSize(10).fillColor(TRG_BLUE)
        .text(model.project.venue.toUpperCase(), 55, eventY, { width: 508, underline: true });
      eventY = doc.y + 2;
    }
    if (model.project.date) {
      doc.font("Helvetica-BoldOblique").fontSize(10).fillColor(TRG_BLUE)
        .text(model.project.date.toUpperCase(), 55, eventY, { width: 508, underline: true });
      eventY = doc.y + 2;
    }

    // Table columns: x 29..566 (width 537)
    const tblX = 29;
    const tblW = 537;
    const colItem = { x: 29, w: 168 };
    const colQty = { x: 197, w: 55 };
    const colFreq = { x: 252, w: 56 };
    const colPrice = { x: 308, w: 105 };
    const colTotal = { x: 413, w: 153 };

    const drawItemTableHeader = (y: number) => {
      doc.save().rect(tblX, y, tblW, 28).fill(TRG_BLUE).restore();
      doc.save().lineWidth(0.55).strokeColor(TRG_WHITE);
      for (const col of [colQty, colFreq, colPrice, colTotal]) {
        doc.moveTo(col.x, y).lineTo(col.x, y + 28).stroke();
      }
      doc.moveTo(colQty.x, y + 15).lineTo(colPrice.x, y + 15).stroke().restore();
      doc.font(names.bodyBold).fontSize(type.identity).fillColor(TRG_WHITE);
      doc.text("Item", colItem.x + 6, y + 8, { width: colItem.w - 12, align: "center", lineBreak: false });
      doc.text("Qty", colQty.x + 2, y + 1, { width: colQty.w - 4, align: "center", lineBreak: false });
      doc.text("Freq", colFreq.x + 2, y + 1, { width: colFreq.w - 4, align: "center", lineBreak: false });
      doc.text("Unit Price", colPrice.x + 2, y + 8, { width: colPrice.w - 4, align: "center", lineBreak: false });
      doc.text("Total", colTotal.x + 2, y + 8, { width: colTotal.w - 4, align: "center", lineBreak: false });
      doc.font(names.bodyBold).fontSize(8).fillColor(TRG_WHITE);
      doc.text("Unit", colQty.x + 2, y + 17, { width: colQty.w - 4, align: "center", lineBreak: false });
      doc.text("St", colFreq.x + 2, y + 17, { width: colFreq.w - 4, align: "center", lineBreak: false });
      return y + 28;
    };

    let curY = eventY + 16;

    doc.font(names.bodyBold).fontSize(type.billing);
    const allRows = model.sections.flatMap((section) => section.rows).flatMap((row, rowIndex) => {
      const firstCapacity = pageBottom - curY - 42;
      const capacity = rowIndex === 0 && firstCapacity > 100 ? firstCapacity : pageBottom - 206;
      return descriptionParts(doc, row.description, colItem.w - 12, capacity, -1)
        .map((description, index) => ({ ...row, description, continuation: index > 0 }));
    });
    const firstRow = allRows[0];
    const firstHeight = firstRow
      ? doc.heightOfString(firstRow.description, { width: colItem.w - 12, lineGap: -1 }) + 14
      : 30;
    if (curY + 28 + Math.max(30, firstHeight) > pageBottom) {
      doc.addPage();
      drawPageChrome("INVOICE", true);
      curY = 112;
    }
    curY = drawItemTableHeader(curY);
    for (const [index, row] of allRows.entries()) {
      doc.font(names.bodyBold).fontSize(type.billing);
      const descH = doc.heightOfString(row.description, { width: colItem.w - 12, lineGap: -1 });
      const qtyText = [row.quantity, row.unit].filter(Boolean).join(" ") || "?";
      const freqText = [row.freq, row.freqUnit].filter(Boolean).join(" ") || "?";
      doc.font(names.body).fontSize(type.billing);
      const qtyH = doc.heightOfString(qtyText, { width: colQty.w - 4 });
      const freqH = doc.heightOfString(freqText, { width: colFreq.w - 4 });
      const rowH = Math.max(30, descH + 14, row.continuation ? 0 : Math.max(qtyH, freqH) + 8);
      const reserve = index === allRows.length - 1 ? 62 : 0;
      if (curY + rowH + reserve > pageBottom) {
        doc.addPage();
        drawPageChrome("INVOICE", true);
        curY = drawItemTableHeader(112);
      }

      doc.save().rect(tblX, curY, tblW, rowH - 1).fill("#F0F6FB").restore();
      const midY = curY + (rowH - doc.currentLineHeight(true)) / 2;

      doc.font(names.bodyBold).fontSize(type.billing).fillColor(TRG_BLACK)
        .text(row.description, colItem.x + 6, curY + 7, { width: colItem.w - 12, lineGap: -1 });
      if (!row.continuation) {
        doc.font(names.body).fontSize(type.billing).fillColor(TRG_BLACK)
          .text(qtyText, colQty.x + 2, curY + (rowH - qtyH) / 2, { width: colQty.w - 4, align: "center" });
        doc.font(names.body).fontSize(type.billing).fillColor(TRG_BLACK)
          .text(freqText, colFreq.x + 2, curY + (rowH - freqH) / 2, { width: colFreq.w - 4, align: "center" });
        doc.font("Helvetica-Bold").fontSize(type.billing).fillColor(TRG_BLACK)
          .text(row.unitPrice, colPrice.x + 2, midY, { width: colPrice.w - 6, align: "center", lineBreak: false });
        doc.font("Helvetica-Bold").fontSize(type.billing).fillColor(TRG_BLACK)
          .text(row.amount, colTotal.x + 2, midY, { width: colTotal.w - 6, align: "center", lineBreak: false });
      }
      curY += rowH;
    }

    function ensureSpace(height: number) {
      if (curY + height > pageBottom) {
        doc.addPage();
        drawPageChrome("INVOICE", true);
        curY = 112;
      }
    }

    ensureSpace(60);
    curY += 10;
    for (const [label, amount] of [["Sub Total", model.subtotal], ["Grand Total", model.total]]) {
      const grand = label === "Grand Total";
      if (grand) doc.save().rect(colPrice.x, curY, colPrice.w + colTotal.w, 24).fill(TRG_BLUE).restore();
      doc.font(names.bodyBold).fontSize(10).fillColor(grand ? TRG_WHITE : TRG_BLACK)
        .text(label, colPrice.x + 6, curY + 6, { lineBreak: false })
        .text(amount, colTotal.x + 2, curY + 6, { width: colTotal.w - 6, align: "center", lineBreak: false });
      curY += 24;
    }

    if (model.notes?.trim()) {
      curY += 14;
      ensureSpace(42);
      doc.font(names.bodyBold).fontSize(10).fillColor(TRG_BLACK).text("Keterangan", 55, curY);
      curY = doc.y + 3;
      const entries = model.notes.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      entries.forEach((entry, index) => {
        doc.font(names.body).fontSize(9);
        for (const [partIndex, part] of descriptionParts(doc, entry, 484, 540).entries()) {
          const height = doc.heightOfString(part, { width: 484 });
          ensureSpace(height);
          doc.font(names.body).fontSize(9).fillColor(TRG_BLACK);
          if (!partIndex) doc.text(`${index + 1}.`, 55, curY, { lineBreak: false });
          doc.text(part, 79, curY, { width: 484 });
          curY = doc.y + 1;
        }
      });
    }

    // Bottom payment & signature block
    const paymentLines = [
      model.payment.bankName, model.payment.accountNumber, `A/N ${model.payment.accountName.toUpperCase()}`,
      [model.issuer.contactName, model.issuer.contactPhone, model.issuer.contactEmail].filter(Boolean).join(" "),
    ];
    doc.font(names.bodyBold).fontSize(type.contact);
    const extraHeight = paymentLines.reduce((sum, text) =>
      sum + Math.max(0, doc.heightOfString(text, { width: 290 }) - doc.currentLineHeight(true)), 0);
    const useNewPageForFooter = curY + 18 + 130 + extraHeight > pageBottom;
    if (useNewPageForFooter) {
      doc.addPage();
      drawPageChrome("INVOICE", true);
      curY = 120;
    } else {
      curY += 18;
    }

    // Payment instructions & contact (left) — matching reference PDF
    let payY = curY;
    doc.font("Helvetica-Oblique").fontSize(type.contact).fillColor(TRG_BLACK)
      .text("Make all checks payable to:", 55, payY, { width: 290 });
    payY = doc.y + 12;
    doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK)
      .text(`${model.payment.bankName.toUpperCase()} :`, 55, payY, { width: 290 });
    payY = doc.y + 2;
    doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK)
      .text(model.payment.accountNumber, 55, payY, { width: 290 });
    payY = doc.y + 2;
    doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK)
      .text(`A/N ${model.payment.accountName.toUpperCase()}`, 55, payY, { width: 290 });
    payY = doc.y + 14;

    if (model.issuer.contactName || model.issuer.contactPhone || model.issuer.contactEmail) {
      doc.font("Helvetica-Oblique").fontSize(type.contact).fillColor(TRG_BLACK)
        .text("If you have any questions concerning this invoice", 55, payY, { width: 300 });
      payY = doc.y + 1;
      doc.font("Helvetica-Oblique").fontSize(type.contact).fillColor(TRG_BLACK)
        .text("Contact :", 55, payY, { width: 300 });
      payY = doc.y + 2;
      const prefix = [model.issuer.contactName, model.issuer.contactPhone].filter(Boolean).join(" ");
      if (prefix && model.issuer.contactEmail) {
        doc.font(names.body).fontSize(type.contact).fillColor(TRG_BLACK)
          .text(`${prefix}, `, 55, payY, { continued: true, width: 300 });
        doc.fillColor(TRG_EMAIL_BLUE).text(model.issuer.contactEmail, { underline: true });
      } else if (prefix) {
        doc.font(names.body).fontSize(type.contact).fillColor(TRG_BLACK).text(prefix, 55, payY, { width: 300 });
      } else if (model.issuer.contactEmail) {
        doc.font(names.body).fontSize(type.contact).fillColor(TRG_EMAIL_BLUE)
          .text(model.issuer.contactEmail, 55, payY, { width: 300, underline: true });
      }
    }

    // Keep the signature aligned with payment on the final billing page.
    const cityDate = [model.issuer.signatoryCity, model.issueDateLong].filter(Boolean).join(", ");
    const sigBaseY = curY;
    doc.font(names.body).fontSize(type.contact).fillColor(TRG_BLACK)
      .text(cityDate, 404, sigBaseY, { width: 173, align: "center" });

    const sigY = doc.y + 8;
    if (isSupportedImage(images.signature)) {
      try {
        doc.image(images.signature, 427, sigY, { fit: [127, 78], align: "center", valign: "center" });
      } catch {
        // Leave signature box clean if image cannot be decoded.
      }
    }

    if (model.issuer.signatoryName) {
      doc.font(names.bodyBold).fontSize(type.contact).fillColor(TRG_BLACK)
        .text(model.issuer.signatoryName, 404, sigY + 82, { width: 173, align: "center" });
    }

    // ===================== PAGE 2: SPECIFICATION =====================
    doc.addPage();
    drawPageChrome("SPECIFICATION");

    const spX = 104;
    const spW = 396;
    const spCat = { x: spX, w: 110 };
    const spName = { x: spX + 110, w: 174 };
    const spQty = { x: spX + 284, w: 28 };
    const spUnit = { x: spX + 312, w: 30 };
    const spFreq = { x: spX + 342, w: 22 };
    const spFreqUnit = { x: spX + 364, w: 32 };

    let specY = 108;

    if (model.specs.length === 0) {
      doc.save().rect(spX, specY, spW, 30).strokeColor(TRG_BLACK).lineWidth(1).stroke().restore();
      doc.font(names.body).fontSize(8.5).fillColor(TRG_FOOTER_GRAY)
        .text("Belum ada daftar spesifikasi alat.", spX + 8, specY + 10, { width: spW - 16, align: "center" });
      specY += 30;
    } else {
      for (const group of model.specs) {
        let groupStartY = specY;
        let groupAccH = 0;

        const flushCategoryLabel = (label: string, startY: number, height: number) => {
          doc.save().rect(spX, startY, spW, height).strokeColor(TRG_BLACK).lineWidth(1).stroke().restore();
          doc.save().rect(spCat.x, startY, spCat.w, height).strokeColor(TRG_BLACK).lineWidth(1.2).stroke().restore();
          const upperLabel = label.toUpperCase();
          doc.font(names.bodyBold).fontSize(8).fillColor(TRG_BLACK);
          const labelHeight = doc.heightOfString(upperLabel, { width: spCat.w - 8, lineGap: 1 });
          doc.font(names.bodyBold).fontSize(8).fillColor(TRG_BLACK)
            .text(upperLabel, spCat.x + 4, startY + Math.max(1, (height - labelHeight) / 2), {
              width: spCat.w - 8,
              align: "center",
              lineGap: 1,
            });
        };

        for (let rIdx = 0; rIdx < group.rows.length; rIdx += 1) {
          const row = group.rows[rIdx];
          doc.font(names.body).fontSize(7.5);
          const rowValues = [row.name, row.quantity || "—", row.unit || "—", row.freq || "—", row.freqUnit || "—"];
          const rowWidths = [spName.w - 8, spQty.w - 2, spUnit.w - 2, spFreq.w - 2, spFreqUnit.w - 2];
          const contentHeight = Math.max(...rowValues.map((value, index) =>
            doc.heightOfString(value, { width: rowWidths[index], lineGap: 1 }),
          ));
          doc.font(names.bodyBold).fontSize(8);
          const fullCategoryHeight = Math.ceil(doc.heightOfString(group.category.toUpperCase(), { width: spCat.w - 8, lineGap: 1 }) + 8);
          let rowH = Math.max(12, Math.ceil(contentHeight) + 2, groupAccH === 0 ? fullCategoryHeight : 0);
          if (specY + rowH > pageBottom - 36) {
            if (groupAccH > 0) flushCategoryLabel(group.category, groupStartY, groupAccH);
            doc.addPage();
            drawPageChrome("SPECIFICATION");
            specY = 108;
            groupStartY = specY;
            groupAccH = 0;
            rowH = Math.max(rowH, fullCategoryHeight);
          }

          doc.save().strokeColor(TRG_BLACK).lineWidth(0.35);
          doc.rect(spName.x, specY, spName.w, rowH).stroke();
          doc.rect(spQty.x, specY, spQty.w, rowH).stroke();
          doc.rect(spUnit.x, specY, spUnit.w, rowH).stroke();
          doc.rect(spFreq.x, specY, spFreq.w, rowH).stroke();
          doc.rect(spFreqUnit.x, specY, spFreqUnit.w, rowH).stroke();
          doc.restore();

          const ty = specY + Math.max(1, (rowH - contentHeight) / 2);
          doc.font(names.body).fontSize(7.5).fillColor(TRG_BLACK)
            .text(row.name, spName.x + 4, ty, { width: spName.w - 8, lineGap: 1 });
          doc.text(row.quantity || "—", spQty.x + 1, ty, { width: spQty.w - 2, align: "center", lineGap: 1 });
          doc.text(row.unit || "—", spUnit.x + 1, ty, { width: spUnit.w - 2, align: "center", lineGap: 1 });
          doc.text(row.freq || "—", spFreq.x + 1, ty, { width: spFreq.w - 2, align: "center", lineGap: 1 });
          doc.text(row.freqUnit || "—", spFreqUnit.x + 1, ty, { width: spFreqUnit.w - 2, align: "center", lineGap: 1 });

          specY += rowH;
          groupAccH += rowH;
        }
        if (groupAccH > 0) flushCategoryLabel(group.category, groupStartY, groupAccH);
      }
    }

    doc.font(names.display).fontSize(type.closing).fillColor(TRG_BLACK)
      .text("THANK YOU FOR YOUR BUSINESS!", 55, Math.min(747, Math.max(specY + 35, 525)), { width: 485, align: "center", lineBreak: false });

    // ===================== PAGE 3: SYARAT DAN KETENTUAN =====================
    doc.addPage();
    drawPageChrome("SYARAT DAN KETENTUAN");

    let tcY = 98;
    const termsBottom = 779;
    for (const section of TERANG_TERMS_SECTIONS) {
      doc.font(names.bodyBold).fontSize(type.terms);
      const headingH = doc.heightOfString(section.title, { width: 471, lineGap: 0 });
      const lineHeight = 0.8 + doc.heightOfString("Ag", { width: 471, lineGap: 0 });
      const bodyLines = section.items.map((line) => {
        // Preserve the approved strings, including punctuation and subpoint numbering.
        const boldUntil = [4, 6].includes(section.number) ? line.indexOf(",") + 1
          : section.number === 7 && line.startsWith("7.1.") ? 4
          : section.number >= 5 ? line.length : 0;
        const subpoint = /^\d+\.\d+\./.test(line);
        const firstX = subpoint ? 77 : 72;
        const nextX = subpoint ? 99 : firstX;
        const wrapped: Array<{ text: string; x: number; bold: boolean; newLine: boolean }> = [];
        let x = firstX;
        let newLine = true;
        let lineWidth = 0;
        let text = "";
        let bold = false;
        for (const match of line.matchAll(/\S+\s*/g)) {
          const word = match[0];
          const strong = match.index < boldUntil;
          doc.font(strong ? names.bodyBold : names.body).fontSize(type.terms);
          const width = doc.widthOfString(word);
          const wrap = x + lineWidth + width > 543;
          if (text && (wrap || strong !== bold)) {
            wrapped.push({ text, x, bold, newLine });
            newLine = wrap;
            x = wrap ? nextX : x + lineWidth;
            lineWidth = 0;
            text = "";
          }
          lineWidth += width;
          text += word;
          bold = strong;
        }
        if (text) wrapped.push({ text, x, bold, newLine });
        return wrapped;
      });
      const headingSpace = Math.max(headingH, 12) + 1;
      const blockH = headingSpace + bodyLines.reduce((sum, lines) =>
        sum + lines.filter((line) => line.newLine).length * lineHeight + 2, 0) + 9;
      if (tcY + blockH > termsBottom) {
        doc.addPage();
        drawPageChrome("SYARAT DAN KETENTUAN");
        tcY = 98;
      }

      doc.font(names.bodyBold).fontSize(type.terms).fillColor(TRG_BLACK)
        .text(`${section.number}.`, 54, tcY, { width: 18, lineBreak: false });
      doc.text(section.title, 72, tcY, { width: 471, lineGap: 0 });
      tcY += headingSpace;
      for (const lines of bodyLines) {
        for (const [index, run] of lines.entries()) {
          doc.font(run.bold ? names.bodyBold : names.body).fontSize(type.terms).fillColor(TRG_BLACK)
            .text(run.text, run.x, tcY, { lineBreak: false });
          if (!lines[index + 1] || lines[index + 1].newLine) tcY += lineHeight;
        }
        tcY += 2;
      }
      tcY += 9;
    }

    // Stamp footer on EVERY page: solid black rule + full gray date + blue page number
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc.save().rect(55, 789, 486, 1.6).fill(TRG_BLACK).restore();
      if (isSupportedImage(images.footer)) {
        try {
          doc.image(images.footer, 54, 798, { fit: [485, 16], valign: "center" });
        } catch {
          // Skip unreadable footer image.
        }
      }
      doc.font("Helvetica").fontSize(10.5).fillColor(TRG_FOOTER_GRAY)
        .text(model.issueDateFooter, 331, 799, { width: 204, align: "right", lineBreak: false });
      doc.font("Helvetica-Bold").fontSize(11).fillColor(TRG_BLUE)
        .text(`${i + 1}`, 546, 798, { width: 20, align: "right", lineBreak: false });
    }

    doc.end();
  });
}

function renderParataxisPdf(
  model: InvoicePdfModel,
  images: PdfImages,
  buffers: Partial<Record<keyof FontMap, Buffer>>,
  names: FontMap,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: MARGIN,
      info: {
        Title: `Invoice ${model.number}`,
        Author: model.issuer.name,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    registerLoadedFonts(doc, buffers, names);

    const paintPaper = () => {
      doc.save();
      doc.rect(0, 0, doc.page.width, doc.page.height).fill(model.issuer.paperColor);
      doc.restore();
    };
    paintPaper();
    doc.on("pageAdded", paintPaper);

    const pageWidth = doc.page.width;
    const left = MARGIN;
    const right = pageWidth - MARGIN;
    const contentWidth = right - left;
    const footerBoxW = 197;
    const footerBoxH = 19;
    const footerTop = doc.page.height - 45;
    const pageBottom = footerTop - 18;

    const ensureSpace = (needed: number) => {
      if (doc.y + needed > pageBottom) {
        doc.addPage();
        doc.y = MARGIN;
      }
    };

    const headerLeft = 20;
    const headerRight = pageWidth - 20;
    const headerWidth = headerRight - headerLeft;
    const metaWidth = headerWidth - 4;
    const headerTop = 29;
    const type = typography.parataxis;
    if (!images.logo) throw new Error("Missing PARATAXIS logo");
    doc.save().lineWidth(2).strokeColor(TEXT_DARK)
      .moveTo(headerLeft, 25).lineTo(headerRight, 25).stroke().restore();

    doc.font(names.bodyBold).fontSize(9.5).fillColor(TEXT_DARK)
      .text("DOC / PTX / INV", headerLeft, headerTop, { width: metaWidth, align: "right", lineBreak: false });
    doc.font(names.body).fontSize(8).fillColor(TEXT_MUTED)
      .text(`NO ${model.number}`, headerLeft, headerTop + 12, { width: metaWidth, align: "right", lineBreak: false });
    doc.font(names.body).fontSize(8).fillColor(TEXT_MUTED)
      .text(`Date ${model.issueDate}`, headerLeft, headerTop + 23, { width: metaWidth, align: "right", lineBreak: false });

    const title = "INVOICE";
    const titleSize = 116;
    doc.font(names.display).fontSize(titleSize);
    const titleNaturalWidth = doc.widthOfString(title);
    const titleHorizontalScaling = (headerWidth - 4) / titleNaturalWidth * 100;
    const titleY = 42;
    doc.save();
    doc.font(names.display).fontSize(titleSize).lineWidth(1.1).strokeColor(TOTAL_LIME);
    const titleOptions: PDFKit.Mixins.TextOptions & { horizontalScaling: number } = {
      width: titleNaturalWidth + 2, horizontalScaling: titleHorizontalScaling,
      stroke: true, fill: false, lineBreak: false,
    };
    doc.text(title, headerLeft, titleY, titleOptions);
    doc.restore();

    doc.image(images.logo, headerLeft + 15, titleY + 76, { fit: [300, 35], valign: "center" });

    const metaY = 168;
    const colHalf = (contentWidth - 20) / 2;
    const partyLines = [
      [model.billTo.name, model.billTo.contactName, model.billTo.address, model.billTo.phone],
      [model.project.name, model.project.detail],
    ];
    const partyHeight = Math.max(49, ...partyLines.map((lines) =>
      lines.reduce<number>((height, line, index) => {
        if (!line) return height;
        doc.font(index ? names.body : names.bodyBold).fontSize(index ? type.meta : type.primary);
        return height + doc.heightOfString(line, { width: colHalf }) + 2;
      }, 14),
    ));
    doc.save().rect(left - 3, metaY - 3, contentWidth + 6, partyHeight + 3).fillOpacity(0.42).fill("#FFFFFF").restore();
    doc.font(names.bodyBold).fontSize(type.label).fillColor(TEXT_DARK).text("Bill to", left, metaY);
    doc.font(names.bodyBold).fontSize(type.primary).fillColor(TEXT_DARK).text(model.billTo.name, left, metaY + 14, { width: colHalf });
    if (model.billTo.contactName) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED).text(model.billTo.contactName, left, doc.y + 1, { width: colHalf });
    }
    if (model.billTo.address) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED).text(model.billTo.address, left, doc.y + 2, { width: colHalf });
    }
    if (model.billTo.phone) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED).text(model.billTo.phone, left, doc.y + 1, { width: colHalf });
    }
    const leftBlockBottom = doc.y;

    const projX = left + colHalf + 20;
    doc.font(names.bodyBold).fontSize(type.label).fillColor(TEXT_DARK).text("Project", projX, metaY);
    doc.font(names.bodyBold).fontSize(type.primary).fillColor(TEXT_DARK).text(model.project.name, projX, metaY + 14, { width: colHalf });
    if (model.project.detail) {
      doc.font(names.body).fontSize(type.meta).fillColor(TEXT_DARK).text(model.project.detail, projX, doc.y + 2, { width: colHalf });
    }
    const rightBlockBottom = doc.y;
    doc.y = Math.max(leftBlockBottom, rightBlockBottom, metaY + partyHeight) + 2;

    const showQty = model.sections.some((s) => s.rows.some((r) => r.quantity));
    const showUnit = model.sections.some((s) => s.rows.some((r) => r.unit));
    const showFreq = model.sections.some((s) => s.rows.some((r) => r.freq || r.freqUnit));
    const showPrice = model.pricingMode === "ITEM";
    const payRows: Array<[string, string]> = [
      ["BANK", model.payment.bankName],
      ["ACCOUNT NO", model.payment.accountNumber],
      ["ACCOUNT NAME", model.payment.accountName],
    ];
    if (model.payment.dueDate) payRows.push(["PAYMENT DUE", model.payment.dueDate]);
    if (model.issuer.contactPhone) payRows.push(["FOR INFO", model.issuer.contactPhone]);
    doc.font(names.body).fontSize(type.payment);
    const paymentRowsHeight = payRows.reduce((height, [label, value]) =>
      height + (label === "FOR INFO" ? 10 : 0) + Math.max(doc.currentLineHeight(true), doc.heightOfString(value, { width: 195 })) + 1, 0);
    const paymentSignatureHeight = Math.max(106, 15 + paymentRowsHeight);
    const paymentBlockHeight = 18 + paymentSignatureHeight;

    const cols = {
      no: { x: left + 12, w: 27 },
      desc: { x: left + 42, w: 0 },
      qty: { x: left + 219, w: 34 },
      unit: { x: left + 272, w: 48 },
      freq: { x: left + 322, w: 45 },
      price: { x: left + (showFreq ? 369 : 335), w: showFreq ? 66 : 90 },
      amount: { x: right - (showPrice ? 96 : 124), w: showPrice ? 90 : 118 },
    };
    const descEnd = showQty ? cols.qty.x : showUnit ? cols.unit.x : showFreq ? cols.freq.x : cols.price.x;
    cols.desc.w = descEnd - cols.desc.x - 10;

    const drawTableHeader = () => {
      ensureSpace(28);
      const y = doc.y;
      doc.save().rect(left - 3, y, contentWidth + 6, 20).fill(TABLE_LIME).restore();
      doc.font(names.bodyBold).fontSize(type.heading).fillColor(TEXT_DARK);
      const ty = y + 4;
      doc.text("NO", cols.no.x, ty, { width: cols.no.w, lineBreak: false });
      doc.text("DESCRIPTION", cols.desc.x, ty, { width: cols.desc.w, lineBreak: false });
      if (showQty) doc.text("QTY", cols.qty.x, ty, { width: cols.qty.w, align: "right", lineBreak: false });
      if (showUnit) doc.text("UNIT", cols.unit.x, ty, { width: cols.unit.w, lineBreak: false });
      if (showFreq) doc.text("FREQ", cols.freq.x, ty, { width: cols.freq.w, align: "right", lineBreak: false });
      doc.text("UNIT PRICE", cols.price.x, ty, { width: cols.price.w, align: showPrice ? "right" : "center", lineBreak: false });
      doc.text("AMOUNT", cols.amount.x, ty, { width: cols.amount.w, align: showPrice ? "right" : "center", lineBreak: false });
      doc.y = y + 20;
    };

    const totalsHeight = 52 + (model.discount ? 12 : 0) + (model.tax ? 24 : 0);
    doc.font(names.body).fontSize(9);
    const notesHeight = model.notes ? 26 + doc.heightOfString(model.notes, { width: contentWidth }) : 0;
    const bottomBlocksHeight = totalsHeight + notesHeight + paymentBlockHeight;
    const sections = model.sections.map((section) => {
      const titleWidth = cols.price.x - cols.desc.x - 6;
      doc.font(names.bodyBold).fontSize(type.heading);
      const heading = doc.heightOfString(section.title, { width: titleWidth }) + 6;
      doc.font(names.body).fontSize(8);
      const rows = section.rows.flatMap((item) =>
        descriptionParts(doc, item.description, cols.desc.w, pageBottom - MARGIN - heading - totalsHeight - 30)
          .map((description, index) => ({
            ...item,
            description,
            continuation: index > 0,
          })),
      ).map((row) => {
        const frequency = row.continuation ? "" : [row.freq, row.freqUnit].filter(Boolean).join(" ");
        doc.font(names.body).fontSize(8);
        const height = Math.max(17,
          doc.heightOfString(row.description, { width: cols.desc.w }) + 5,
          row.continuation ? 0 : doc.heightOfString(row.unit, { width: cols.unit.w }) + 5,
          doc.heightOfString(frequency, { width: cols.freq.w }) + 5);
        return { row, height, frequency };
      });
      return { section, heading, titleWidth, rows };
    });

    const newTablePage = () => {
      doc.addPage();
      doc.y = MARGIN;
      drawTableHeader();
    };
    // Preserve one unbroken background from heading through last detail row.
    const detailRight = showPrice ? right + 3 : cols.amount.x - 5;
    const money = (value: string, y: number, column = cols.amount) => {
      doc.font(names.body).fontSize(9).fillColor(TEXT_DARK);
      doc.fontSize(Math.min(9, 9 * column.w / doc.widthOfString(value)));
      doc.text(value, column.x, y, { width: column.w, align: showPrice ? "right" : "center", lineBreak: false });
    };

    drawTableHeader();
    const packageTop = doc.y;
    let packageEnd = packageTop;
    let packagePrinted = false;
    const finishPackage = () => {
      if (model.pricingMode === "PACKAGE" && !packagePrinted && packageEnd > packageTop) {
        money(model.subtotal, (packageTop + packageEnd) / 2 - 5);
        packagePrinted = true;
      }
    };

    for (const [sectionIndex, { section, heading, titleWidth, rows }] of sections.entries()) {
      const lastSection = sectionIndex === sections.length - 1;
      const lastRowReserve = lastSection && rows.length <= 1 && MARGIN + 20 + bottomBlocksHeight <= pageBottom
        ? bottomBlocksHeight
        : 0;
      const firstHeight = (rows[0]?.height ?? 0) + lastRowReserve;
      if (doc.y + heading + firstHeight > pageBottom) {
        finishPackage();
        newTablePage();
      }
      const start = doc.y;
      doc.font(names.bodyBold).fontSize(type.heading).fillColor(TEXT_DARK);
      doc.text(section.numberLabel, cols.no.x, start + 2, { width: cols.no.w });
      doc.text(section.title, cols.desc.x, start + 2, { width: titleWidth });
      doc.y = start + heading;
      let sectionPrinted = false;
      const finishSection = () => {
        const end = doc.y;
        if (model.pricingMode === "SECTION" && !sectionPrinted) {
          money(section.sectionAmount, (start + end) / 2 - 5);
          sectionPrinted = true;
        }
        packageEnd = end;
        doc.y = end;
      };

      for (const [index, { row, height, frequency }] of rows.entries()) {
        const reserve = lastSection && index === rows.length - 1 && MARGIN + 20 + bottomBlocksHeight <= pageBottom
          ? bottomBlocksHeight
          : 0;
        if (doc.y + height + reserve > pageBottom) {
          finishSection();
          finishPackage();
          newTablePage();
        }
        const y = doc.y + 2;
        doc.save().rect(left - 3, doc.y, detailRight - left + 3, height).fillOpacity(0.38).fill("#FFFFFF").restore();
        doc.font(names.body).fontSize(8).fillColor(TEXT_DARK);
        doc.text(row.description, cols.desc.x, y, { width: cols.desc.w });
        if (!row.continuation && row.quantity) doc.text(row.quantity, cols.qty.x, y, { width: cols.qty.w, align: "right" });
        if (!row.continuation && row.unit) doc.text(row.unit, cols.unit.x, y, { width: cols.unit.w });
        if (frequency) doc.text(frequency, cols.freq.x, y, { width: cols.freq.w, align: "right" });
        if (showPrice && !row.continuation) {
          money(row.unitPrice, y, cols.price);
          money(row.amount, y);
        }
        doc.y = y + height - 2;
      }
      finishSection();
    }
    const bandTop = doc.y;
    finishPackage();
    const totalsX = right - TOTALS_WIDTH;
    let ty = bandTop + 2;
    const summary = (label: string, value: string) => {
      doc.font(names.bodyBold).fontSize(type.heading).fillColor(TEXT_DARK);
      doc.text(label, totalsX, ty, { width: LIME_WIDTH, align: "right", lineBreak: false });
      doc.text(value, totalsX + LIME_WIDTH, ty, { width: TOTALS_WIDTH - LIME_WIDTH - 4, align: "right", lineBreak: false });
      ty += 12;
    };
    summary("SUBTOTAL", model.subtotal);
    if (model.discount) summary("DISCOUNT", `- ${model.discount}`);
    if (model.tax && model.vatLabel) {
      summary("VAT (%)", model.vatLabel.replace(/^VAT /, ""));
      summary("VAT AMOUNT", model.tax);
    }
    doc.save().rect(totalsX, ty, TOTALS_WIDTH + 1, 34).fill(TOTAL_LIME).restore();
    doc.font(names.bodyBold).fontSize(type.total).fillColor(TEXT_DARK);
    doc.text("TOTAL /", totalsX, ty + 8, { width: 128, align: "right", lineBreak: false });
    doc.fontSize(Math.min(type.total, type.total * 131 / doc.widthOfString(model.total)));
    doc.text(model.total, totalsX + LIME_WIDTH, ty + 8, { width: 131, align: "right", lineBreak: false });
    doc.y = ty + 38;

    if (model.notes) {
      if (doc.y + notesHeight + paymentBlockHeight > pageBottom) {
        doc.addPage();
        doc.y = MARGIN;
      }
      doc.font(names.bodyBold).fontSize(8).fillColor(TEXT_MUTED).text("NOTES", left, doc.y);
      doc.font(names.body).fontSize(9).fillColor(TEXT_DARK).text(model.notes, left, doc.y + 2, { width: contentWidth });
      doc.y += 14;
    }

    if (doc.y + paymentBlockHeight > pageBottom) {
      doc.addPage();
      doc.y = MARGIN;
    }
    const payTop = doc.y + 18;
    doc.font(names.bodyBold).fontSize(type.label).fillColor(TEXT_DARK).text("PAYMENT INSTRUCTION /", left, payTop, { lineBreak: false });
    let py = payTop + 15;
    for (const [label, value] of payRows) {
      if (label === "FOR INFO") py += 10;
      doc.font(names.body).fontSize(type.payment).fillColor(TEXT_DARK).text(label, left, py, { width: 76, lineBreak: false });
      doc.font(names.body).fontSize(type.payment).fillColor(TEXT_DARK).text(value, left + 79, py, { width: 195 });
      py = doc.y + 1;
    }

    const sigBoxX = right - 173;
    const cityDate = `${model.issuer.signatoryCity?.trim() || "JAKARTA"}, ${model.issueDateLong}`;
    doc.font(names.body).fontSize(type.primary).fillColor(TEXT_DARK)
      .text(cityDate, sigBoxX, payTop, { width: 173, align: "center", lineBreak: false });
    if (isSupportedImage(images.signature)) {
      try {
        doc.image(images.signature, sigBoxX + 26, payTop + 17, { fit: [120, 70], align: "center", valign: "center" });
      } catch {
        // Skip unreadable signature.
      }
    }
    const signatoryName = model.issuer.signatoryName?.trim() || model.issuer.ownerName?.trim() || model.issuer.contactName?.trim() || model.issuer.name;
    doc.font(names.bodyBold).fontSize(type.primary).fillColor(TEXT_DARK)
      .text(signatoryName.toUpperCase(), sigBoxX, payTop + 91, { width: 173, align: "center", lineBreak: false });

    doc.page.margins.bottom = 0;
    if (isSupportedImage(images.footer)) {
      try {
        doc.image(images.footer, (pageWidth - footerBoxW) / 2, footerTop, {
          fit: [footerBoxW, footerBoxH],
          align: "center",
          valign: "center",
        });
      } catch {
        if (model.issuer.tagline) {
          doc.font(names.bodyBold).fontSize(8.5).fillColor(TEXT_DARK)
            .text(model.issuer.tagline, left, footerTop + 12, { width: contentWidth, align: "center", lineBreak: false });
        }
      }
    } else if (model.issuer.tagline) {
      doc.font(names.bodyBold).fontSize(8.5).fillColor(TEXT_DARK)
        .text(model.issuer.tagline, left, footerTop + 12, { width: contentWidth, align: "center", lineBreak: false });
    }

    if (model.issuer.website) {
      doc.font(names.mono).fontSize(8).fillColor(TEXT_MUTED)
        .text(model.issuer.website.toUpperCase(), right - 200, footerTop + 24, { width: 200, align: "right", lineBreak: false });
    }

    doc.end();
  });
}
