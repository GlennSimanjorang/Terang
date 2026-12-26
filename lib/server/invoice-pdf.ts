import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { InvoicePdfModel } from "@/lib/server/invoice-pdf-model";
import { TERANG_TERMS_SECTIONS } from "@/lib/server/invoice-templates";

const SUBTOTAL_BG = "#EFEFEF";
const TEXT_DARK = "#111111";
const TEXT_MUTED = "#555555";

// TERANG template palette per docs/2026-12-25-invoice-refinement.md §3.12
const TRG_BLUE = "#0070C0";
const TRG_BLACK = "#000000";
const TRG_WHITE = "#FFFFFF";
const TRG_FOOTER_GRAY = "#7F7F7F";
const TRG_EMAIL_BLUE = "#0000FF";

// Shared PARATAXIS layout constants in PDF points (A4 = 595 x 842).
const MARGIN = 40;
const TOTALS_WIDTH = 230;
const LIME_WIDTH = 100;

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

async function loadTerangStaticAssets(): Promise<{ logo?: Buffer; signature?: Buffer }> {
  const dir = path.join(/* turbopackIgnore: true */ process.cwd(), "public", "assets", "invoice", "terang");
  const load = async (filename: string): Promise<Buffer | undefined> => {
    try {
      return await readFile(path.join(dir, filename));
    } catch {
      return undefined;
    }
  };
  const [logo, signature] = await Promise.all([load("logo.png"), load("signature.png")]);
  return { logo, signature };
}

export async function renderInvoicePdf(
  model: InvoicePdfModel,
  images: PdfImages = {},
): Promise<Buffer> {
  const { buffers, names } = await loadFonts();
  if (model.templateKey === "terang") {
    const staticAssets = await loadTerangStaticAssets();
    return renderTerangPdf(
      model,
      {
        logo: isSupportedImage(images.logo) ? images.logo : staticAssets.logo,
        signature: isSupportedImage(images.signature) ? images.signature : staticAssets.signature,
        footer: images.footer,
      },
      buffers,
      names,
    );
  }
  return renderParataxisPdf(model, images, buffers, names);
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

    const drawPageChrome = (title: string, isFirstPage = false) => {
      doc.save().rect(0, 0, 595, 842).fill(TRG_WHITE).restore();

      // Logo: x 54, y 36, size 185 x 18
      if (isSupportedImage(images.logo)) {
        try {
          doc.image(images.logo, 54, 36, { fit: [185, 18], valign: "center" });
        } catch {
          doc.font(names.display).fontSize(14).fillColor(TRG_BLACK).text(model.issuer.name, 54, 36, { width: 220, lineBreak: false });
        }
      } else {
        doc.font(names.display).fontSize(14).fillColor(TRG_BLACK).text(model.issuer.name, 54, 36, { width: 220, lineBreak: false });
      }

      // Page title right-aligned around x 563
      const titleY = isFirstPage ? 70 : 66;
      const titleSize = isFirstPage ? 15.5 : 11.5;
      doc.font(names.display).fontSize(titleSize).fillColor(TRG_BLUE)
        .text(title, 260, titleY, { width: 303, align: "right", lineBreak: false });
    };

    const pageBottom = 768;

    // ===================== PAGE 1: INVOICE =====================
    drawPageChrome("INVOICE", true);

    // Ref / Date / Tgl Jatuh Tempo right-aligned under INVOICE
    const refX = 398;
    const refValX = 480;
    let refY = 92;
    const refRows: Array<[string, string, boolean]> = [
      ["Ref:", model.number, false],
      ["Date:", model.issueDate, false],
      ["Tgl Jatuh Tempo:", model.dueDate, true],
    ];
    for (const [index, [label, value, bold]] of refRows.entries()) {
      doc.font(names.body).fontSize(9.5).fillColor(TRG_BLACK).text(label, refX, refY, { width: 88, align: "right", lineBreak: false });
      const rightInset = index === 2 ? 10 : 0;
      doc.font(bold ? names.bodyBold : names.body).fontSize(9.5).fillColor(TRG_BLACK)
        .text(value, refValX + 10, refY, { width: 73 - rightInset, align: "right", lineBreak: false });
      refY += 14;
    }

    // From: (x 55, y 155) & To: (x 305, y 155)
    const partyY = 155;
    doc.font(names.bodyBold).fontSize(11).fillColor(TRG_BLACK).text("From:", 55, partyY, { width: 230 });
    let fromY = partyY + 18;
    doc.font(names.bodyBold).fontSize(10.5).fillColor(TRG_BLACK).text(model.issuer.name, 55, fromY, { width: 230 });
    fromY = doc.y + 2;
    if (model.issuer.ownerName) {
      doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK).text(model.issuer.ownerName.toUpperCase(), 55, fromY, { width: 230 });
      fromY = doc.y + 10;
    }
    if (model.issuer.address) {
      doc.font(names.body).fontSize(9.5).fillColor(TRG_BLACK).text(model.issuer.address, 55, fromY, { width: 230, lineGap: 1.5 });
      fromY = doc.y + 10;
    }
    if (model.issuer.email) {
      doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_EMAIL_BLUE).text(model.issuer.email, 55, fromY, { width: 230, underline: true });
      fromY = doc.y + 2;
    }
    if (model.issuer.contactPhone) {
      doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK).text(model.issuer.contactPhone, 55, fromY, { width: 230 });
      fromY = doc.y + 1;
    }

    doc.font(names.bodyBold).fontSize(11).fillColor(TRG_BLACK).text("To:", 305, partyY, { width: 258 });
    let toY = partyY + 18;
    doc.font(names.bodyBold).fontSize(10).fillColor(TRG_BLACK).text((model.billTo.name || "—").toUpperCase(), 305, toY, { width: 258 });
    toY = doc.y + 2;
    if (model.billTo.contactName) {
      doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK).text(model.billTo.contactName.toUpperCase(), 305, toY, { width: 258 });
      toY = doc.y + 10;
    }
    if (model.billTo.address) {
      doc.font(names.body).fontSize(9.5).fillColor(TRG_BLACK).text(model.billTo.address, 305, toY, { width: 258, lineGap: 1.5 });
      toY = doc.y + 10;
    }
    if (model.billTo.phone) {
      doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK).text(model.billTo.phone, 305, toY, { width: 258 });
      toY = doc.y + 1;
    }

    // Event block (blue bold italic + underline, matching reference PDF)
    let eventY = Math.max(fromY, toY, 325) + 18;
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
    const colItem = { x: 29, w: 196 };
    const colQty = { x: 225, w: 60 };
    const colFreq = { x: 285, w: 60 };
    const colPrice = { x: 345, w: 105 };
    const colTotal = { x: 450, w: 116 };

    const drawItemTableHeader = (y: number) => {
      doc.save().rect(tblX, y, tblW, 28).fill(TRG_BLUE).restore();
      doc.font(names.bodyBold).fontSize(10.5).fillColor(TRG_WHITE);
      doc.text("Item", colItem.x + 6, y + 8, { width: colItem.w - 12, align: "center", lineBreak: false });
      doc.text("Qty", colQty.x + 2, y + 5, { width: colQty.w - 4, align: "center", lineBreak: false });
      doc.text("Freq", colFreq.x + 2, y + 5, { width: colFreq.w - 4, align: "center", lineBreak: false });
      doc.text("Unit Price", colPrice.x + 2, y + 8, { width: colPrice.w - 4, align: "center", lineBreak: false });
      doc.text("Total", colTotal.x + 2, y + 8, { width: colTotal.w - 4, align: "center", lineBreak: false });
      doc.font(names.body).fontSize(7).fillColor(TRG_WHITE);
      doc.text("Unit", colQty.x + 2, y + 17, { width: colQty.w - 4, align: "center", lineBreak: false });
      doc.text("St", colFreq.x + 2, y + 17, { width: colFreq.w - 4, align: "center", lineBreak: false });
      return y + 28;
    };

    let curY = drawItemTableHeader(Math.max(402, eventY + 26));

    const allRows = model.sections.flatMap((section) => section.rows);
    for (const row of allRows) {
      doc.font(names.bodyBold).fontSize(9.5);
      const descH = doc.heightOfString(row.description, { width: colItem.w - 12 });
      const rowH = Math.max(30, descH + 14);
      if (curY + rowH > pageBottom - 20) {
        doc.addPage();
        drawPageChrome("INVOICE", true);
        curY = drawItemTableHeader(112);
      }

      const qtyText = [row.quantity, row.unit].filter(Boolean).join(" ") || "—";
      const freqText = [row.freq, row.freqUnit].filter(Boolean).join(" ") || "—";
      const midY = curY + Math.max(6, (rowH - 12) / 2);

      doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK)
        .text(row.description, colItem.x + 6, curY + 7, { width: colItem.w - 12, lineGap: 1 });
      doc.font(names.body).fontSize(9.5).fillColor(TRG_BLACK)
        .text(qtyText, colQty.x + 2, midY, { width: colQty.w - 4, align: "center", lineBreak: false });
      doc.font(names.body).fontSize(9.5).fillColor(TRG_BLACK)
        .text(freqText, colFreq.x + 2, midY, { width: colFreq.w - 4, align: "center", lineBreak: false });
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor(TRG_BLACK)
        .text(row.unitPrice, colPrice.x + 2, midY, { width: colPrice.w - 6, align: "center", lineBreak: false });
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor(TRG_BLACK)
        .text(row.amount, colTotal.x + 2, midY, { width: colTotal.w - 6, align: "center", lineBreak: false });

      curY += rowH;
    }

    // Per decision A2: show Grand Total row only when there is more than 1 item.
    if (model.itemCount > 1) {
      if (curY + 28 > pageBottom - 16) {
        doc.addPage();
        drawPageChrome("INVOICE", true);
        curY = 112;
      }
      doc.save().rect(colPrice.x, curY + 6, colPrice.w + colTotal.w, 24).fill(TRG_BLUE).restore();
      doc.font(names.bodyBold).fontSize(10).fillColor(TRG_WHITE)
        .text("TOTAL", colPrice.x + 12, curY + 12, { width: colPrice.w - 12, align: "left", lineBreak: false });
      doc.font("Helvetica-Bold").fontSize(10).fillColor(TRG_WHITE)
        .text(model.total, colTotal.x + 2, curY + 12, { width: colTotal.w - 10, align: "center", lineBreak: false });
      curY += 36;
    }

    // Bottom payment & signature block
    const useNewPageForFooter = curY + 160 > pageBottom;
    if (useNewPageForFooter) {
      doc.addPage();
      drawPageChrome("INVOICE", true);
      curY = 120;
    } else {
      curY = Math.max(curY + 24, 560);
    }

    // Payment instructions & contact (left) — matching reference PDF
    let payY = curY;
    doc.font("Helvetica-Oblique").fontSize(9.5).fillColor(TRG_BLACK)
      .text("Make all checks payable to:", 55, payY, { width: 290 });
    payY = doc.y + 12;
    doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK)
      .text(`${model.payment.bankName.toUpperCase()} :`, 55, payY, { width: 290 });
    payY = doc.y + 2;
    doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK)
      .text(model.payment.accountNumber, 55, payY, { width: 290 });
    payY = doc.y + 2;
    doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK)
      .text(`A/N ${model.payment.accountName.toUpperCase()}`, 55, payY, { width: 290 });
    payY = doc.y + 14;

    if (model.issuer.contactName || model.issuer.contactPhone || model.issuer.contactEmail) {
      doc.font("Helvetica-Oblique").fontSize(9.5).fillColor(TRG_BLACK)
        .text("If you have any questions concerning this invoice", 55, payY, { width: 300 });
      payY = doc.y + 1;
      doc.font("Helvetica-Oblique").fontSize(9.5).fillColor(TRG_BLACK)
        .text("Contact :", 55, payY, { width: 300 });
      payY = doc.y + 2;
      const prefix = [model.issuer.contactName, model.issuer.contactPhone].filter(Boolean).join(" ");
      if (prefix && model.issuer.contactEmail) {
        doc.font(names.body).fontSize(9).fillColor(TRG_BLACK)
          .text(`${prefix}, `, 55, payY, { continued: true, lineBreak: false });
        doc.fillColor(TRG_EMAIL_BLUE).text(model.issuer.contactEmail, { underline: true });
      } else if (prefix) {
        doc.font(names.body).fontSize(9).fillColor(TRG_BLACK).text(prefix, 55, payY, { width: 300 });
      } else if (model.issuer.contactEmail) {
        doc.font(names.body).fontSize(9).fillColor(TRG_EMAIL_BLUE)
          .text(model.issuer.contactEmail, 55, payY, { width: 300, underline: true });
      }
    }

    // City, date, signature (x 438, y 583, 115 x 80), signatory name (right)
    const cityDate = [model.issuer.signatoryCity, model.issueDateLong].filter(Boolean).join(", ");
    const sigBaseY = useNewPageForFooter ? curY : 560;
    doc.font(names.body).fontSize(9.5).fillColor(TRG_BLACK)
      .text(cityDate, 390, sigBaseY, { width: 173, align: "center" });

    const sigY = sigBaseY + 23;
    if (isSupportedImage(images.signature)) {
      try {
        doc.image(images.signature, 438, sigY, { fit: [115, 80], align: "center", valign: "center" });
      } catch {
        // Leave signature box clean if image cannot be decoded.
      }
    }

    if (model.issuer.signatoryName) {
      doc.font(names.bodyBold).fontSize(9.5).fillColor(TRG_BLACK)
        .text(model.issuer.signatoryName, 390, sigY + 84, { width: 173, align: "center" });
    }

    // ===================== PAGE 2: SPECIFICATION =====================
    doc.addPage();
    drawPageChrome("SPECIFICATION");

    const spX = 107;
    const spW = 394;
    const spCat = { x: spX, w: 110 };
    const spName = { x: spX + 110, w: 174 };
    const spQty = { x: spX + 284, w: 28 };
    const spUnit = { x: spX + 312, w: 30 };
    const spFreq = { x: spX + 342, w: 22 };
    const spFreqUnit = { x: spX + 364, w: 30 };

    const drawSpecHeader = (y: number) => {
      doc.save().rect(spX, y, spW, 20).fill(TRG_BLUE).strokeColor(TRG_BLACK).lineWidth(1).stroke().restore();
      doc.font(names.bodyBold).fontSize(7.5).fillColor(TRG_WHITE);
      doc.text("Kategori", spCat.x + 2, y + 6, { width: spCat.w - 4, align: "center", lineBreak: false });
      doc.text("Nama Alat", spName.x + 4, y + 6, { width: spName.w - 8, align: "left", lineBreak: false });
      doc.text("Qty", spQty.x + 1, y + 6, { width: spQty.w - 2, align: "center", lineBreak: false });
      doc.text("Unit", spUnit.x + 1, y + 6, { width: spUnit.w - 2, align: "center", lineBreak: false });
      doc.text("Frq", spFreq.x + 1, y + 6, { width: spFreq.w - 2, align: "center", lineBreak: false });
      doc.text("St", spFreqUnit.x + 1, y + 6, { width: spFreqUnit.w - 2, align: "center", lineBreak: false });
      return y + 20;
    };

    let specY = drawSpecHeader(108);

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
          doc.save().rect(spCat.x, startY, spCat.w, height).strokeColor(TRG_BLACK).lineWidth(1.2).stroke().restore();
          const upperLabel = label.toUpperCase();
          doc.font(names.bodyBold).fontSize(8).fillColor(TRG_BLACK);
          const labelHeight = doc.heightOfString(upperLabel, { width: spCat.w - 8, lineGap: 1 });
          doc.font(names.bodyBold).fontSize(8).fillColor(TRG_BLACK)
            .text(upperLabel, spCat.x + 4, startY + Math.max(4, (height - labelHeight) / 2), {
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
          let rowH = Math.max(16, Math.ceil(contentHeight) + 6, groupAccH === 0 ? fullCategoryHeight : 0);
          if (specY + rowH > pageBottom - 36) {
            if (groupAccH > 0) flushCategoryLabel(group.category, groupStartY, groupAccH);
            doc.addPage();
            drawPageChrome("SPECIFICATION");
            specY = drawSpecHeader(108);
            groupStartY = specY;
            groupAccH = 0;
            rowH = Math.max(rowH, fullCategoryHeight);
          }

          doc.save().strokeColor(TRG_BLACK).lineWidth(0.5);
          doc.rect(spName.x, specY, spName.w, rowH).stroke();
          doc.rect(spQty.x, specY, spQty.w, rowH).stroke();
          doc.rect(spUnit.x, specY, spUnit.w, rowH).stroke();
          doc.rect(spFreq.x, specY, spFreq.w, rowH).stroke();
          doc.rect(spFreqUnit.x, specY, spFreqUnit.w, rowH).stroke();
          doc.restore();

          const ty = specY + Math.max(3, (rowH - contentHeight) / 2);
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
      // Outer crisp border around entire specification block
      doc.save().rect(spX, 108, spW, specY - 108).strokeColor(TRG_BLACK).lineWidth(1.2).stroke().restore();
    }

    // Closing line on Specification page (black expanded display font per reference PDF)
    if (specY + 60 > pageBottom) {
      doc.addPage();
      drawPageChrome("SPECIFICATION");
      specY = 120;
    }
    doc.font(names.display).fontSize(10.6).fillColor(TRG_BLACK)
      .text("THANK YOU FOR YOUR BUSINESS!", 55, Math.max(specY + 120, 560), { width: 485, align: "center", lineBreak: false });

    // ===================== PAGE 3: SYARAT DAN KETENTUAN =====================
    doc.addPage();
    drawPageChrome("SYARAT DAN KETENTUAN");

    let tcY = 98;
    const termsBottom = 779;
    for (const section of TERANG_TERMS_SECTIONS) {
      doc.font(names.bodyBold).fontSize(10);
      const headingH = doc.heightOfString(section.title, { width: 471, lineGap: 0 });
      doc.font(names.body).fontSize(10);
      const lineHeight = doc.heightOfString("Ag", { width: 471, lineGap: 0 });
      const bodyLines = section.items.map((line) => {
        const subpoint = /^(\d+\.\d+\.)\s*(.*)$/.exec(line);
        const firstX = 72;
        const nextX = subpoint ? 90 : firstX;
        const words = line.split(/\s+/);
        const wrapped: Array<{ text: string; x: number; width: number }> = [];
        let current = "";
        for (const word of words) {
          const x = wrapped.length === 0 ? firstX : nextX;
          const width = 543 - x;
          const candidate = current ? `${current} ${word}` : word;
          if (current && doc.widthOfString(candidate) > width) {
            wrapped.push({ text: current, x, width });
            current = word;
          } else {
            current = candidate;
          }
        }
        if (current) {
          const x = wrapped.length === 0 ? firstX : nextX;
          wrapped.push({ text: current, x, width: 543 - x });
        }
        return wrapped;
      });
      const blockH = Math.max(headingH, 12) + 1 + bodyLines.reduce((sum, lines) => sum + lines.length * lineHeight + 1, 0) + 3;
      if (tcY + blockH > termsBottom) throw new Error("TERANG terms exceed page 3 content area");

      doc.font(names.bodyBold).fontSize(10).fillColor(TRG_BLACK)
        .text(`${section.number}.`, 54, tcY, { width: 18, lineBreak: false });
      doc.text(section.title, 72, tcY, { width: 471, lineGap: 0 });
      tcY += Math.max(headingH, 12) + 1;

      for (const lines of bodyLines) {
        doc.font(names.body).fontSize(10).fillColor(TRG_BLACK)
        for (const line of lines) {
          doc.text(line.text, line.x, tcY, { width: line.width, lineBreak: false });
          tcY += lineHeight;
        }
        tcY += 1;
      }
      tcY += 3;
    }

    // Stamp footer on EVERY page: solid black rule + full gray date + blue page number
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc.save().rect(56, 789, 485, 1.5).fill(TRG_BLACK).restore();
      if (isSupportedImage(images.footer)) {
        try {
          doc.image(images.footer, 54, 798, { fit: [485, 16], valign: "center" });
        } catch {
          // Skip unreadable footer image.
        }
      }
      doc.font("Helvetica").fontSize(9.5).fillColor(TRG_FOOTER_GRAY)
        .text(model.issueDateFooter, 340, 800, { width: 178, align: "right", lineBreak: false });
      doc.font("Helvetica-Bold").fontSize(10.5).fillColor(TRG_BLUE)
        .text(`${i + 1}`, 522, 799, { width: 20, align: "right", lineBreak: false });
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
    const pageBottom = doc.page.height - 96;

    const ensureSpace = (needed: number) => {
      if (doc.y + needed > pageBottom) {
        doc.addPage();
        doc.y = MARGIN;
      }
    };

    const headerTop = MARGIN;
    const metaW = 200;
    const metaX = right - metaW;
    if (isSupportedImage(images.logo)) {
      try {
        doc.image(images.logo, left, headerTop, { fit: [model.issuer.logoWidth, model.issuer.logoHeight] });
      } catch {
        doc.font(names.display).fontSize(16).fillColor(TEXT_DARK).text(model.issuer.name, left, headerTop, { width: 240 });
      }
    } else {
      doc.font(names.display).fontSize(16).fillColor(TEXT_DARK).text(model.issuer.name, left, headerTop, { width: 240 });
    }

    doc.font(names.mono).fontSize(8.5).fillColor(TEXT_DARK)
      .text(`DOC / ${model.docCode} / INV`, metaX, headerTop, { width: metaW, align: "right", lineBreak: false });
    doc.font(names.bodyBold).fontSize(10).fillColor(TEXT_DARK)
      .text(`NO. ${model.number}`, metaX, headerTop + 14, { width: metaW, align: "right", lineBreak: false });
    doc.font(names.mono).fontSize(8.5).fillColor(TEXT_DARK)
      .text(`DATE. ${model.issueDate}`, metaX, headerTop + 28, { width: metaW, align: "right", lineBreak: false });

    const titleY = headerTop + 56;
    doc.save();
    doc.font(names.display).fontSize(48).lineWidth(1.2).strokeColor(TEXT_DARK);
    doc.text("INVOICE /", left, titleY, { stroke: true, fill: false, lineBreak: false });
    doc.restore();

    const metaY = titleY + 70;
    const colHalf = (contentWidth - 20) / 2;
    doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK).text("Bill to", left, metaY);
    doc.font(names.bodyBold).fontSize(11).fillColor(TEXT_DARK).text(model.billTo.name, left, metaY + 14, { width: colHalf });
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
    doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK).text("Project", projX, metaY);
    doc.font(names.bodyBold).fontSize(11).fillColor(TEXT_DARK).text(model.project.name, projX, metaY + 14, { width: colHalf });
    if (model.project.detail) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED).text(model.project.detail, projX, doc.y + 2, { width: colHalf });
    }
    const rightBlockBottom = doc.y;
    doc.y = Math.max(leftBlockBottom, rightBlockBottom) + 20;

    const showQty = model.sections.some((s) => s.rows.some((r) => r.quantity));
    const showUnit = model.sections.some((s) => s.rows.some((r) => r.unit));
    const showFreq = model.sections.some((s) => s.rows.some((r) => r.freq));
    const showPrice = model.pricingMode === "ITEM";

    const cols = {
      no: { x: left + 6, w: 24 },
      desc: { x: left + 34, w: 0 },
      qty: { x: left + 220, w: 34 },
      unit: { x: left + 258, w: 42 },
      freq: { x: left + 302, w: 44 },
      price: { x: left + 348, w: 78 },
      amount: { x: left + 429, w: contentWidth - 435 },
    };
    const descEnd = showQty ? cols.qty.x : showUnit ? cols.unit.x : showFreq ? cols.freq.x : showPrice ? cols.price.x : cols.amount.x;
    cols.desc.w = descEnd - cols.desc.x - 10;

    const drawTableHeader = () => {
      ensureSpace(28);
      const y = doc.y;
      doc.save().rect(0, y, pageWidth, 22).fill(model.issuer.accentColor).restore();
      doc.font(names.bodyBold).fontSize(8.5).fillColor(TEXT_DARK);
      const ty = y + 7;
      doc.text("No", cols.no.x, ty, { width: cols.no.w, lineBreak: false });
      doc.text("Description", cols.desc.x, ty, { width: cols.desc.w, lineBreak: false });
      if (showQty) doc.text("Qty", cols.qty.x, ty, { width: cols.qty.w, align: "right", lineBreak: false });
      if (showUnit) doc.text("Unit", cols.unit.x, ty, { width: cols.unit.w, lineBreak: false });
      if (showFreq) doc.text("Freq", cols.freq.x, ty, { width: cols.freq.w, align: "right", lineBreak: false });
      if (showPrice) doc.text("Unit Price", cols.price.x, ty, { width: cols.price.w, align: "right", lineBreak: false });
      doc.text("Amount", cols.amount.x, ty, { width: cols.amount.w, align: "right", lineBreak: false });
      doc.y = y + 26;
    };

    drawTableHeader();

    const ensureTableSpace = (needed: number) => {
      if (doc.y + needed > pageBottom) {
        doc.addPage();
        doc.y = MARGIN;
        drawTableHeader();
        return true;
      }
      return false;
    };

    for (const section of model.sections) {
      doc.font(names.bodyBold).fontSize(9);
      const titleWidth = cols.amount.x - cols.desc.x - 6;
      ensureTableSpace(doc.heightOfString(section.title, { width: titleWidth }) + 20);
      const secY = doc.y + 4;
      doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK);
      doc.text(section.numberLabel, cols.no.x, secY, { width: cols.no.w });
      doc.text(section.title, cols.desc.x, secY, { width: titleWidth });
      const titleBottom = doc.y;
      if (section.sectionAmount) {
        doc.fontSize(7).text(section.sectionAmount, cols.amount.x, secY, { width: cols.amount.w, align: "right", lineBreak: false });
      }
      doc.y = Math.max(titleBottom + 4, secY + 16);

      for (const row of section.rows) {
        doc.font(names.body).fontSize(9);
        const descH = doc.heightOfString(row.description, { width: cols.desc.w });
        const rowH = Math.max(descH + 8, 20);
        ensureTableSpace(rowH + 4);
        const ry = doc.y + 3;
        doc.fillColor(TEXT_DARK).font(names.body).fontSize(9);
        doc.text(row.description, cols.desc.x, ry, { width: cols.desc.w });
        if (showQty && row.quantity) doc.text(row.quantity, cols.qty.x, ry, { width: cols.qty.w, align: "right", lineBreak: false });
        if (showUnit && row.unit) doc.text(row.unit, cols.unit.x, ry, { width: cols.unit.w, lineBreak: false });
        if (showFreq && row.freq) {
          const freqLabel = [row.freq, row.freqUnit].filter(Boolean).join(" ");
          doc.text(freqLabel, cols.freq.x, ry, { width: cols.freq.w, align: "right", lineBreak: false });
        }
        if (showPrice) doc.fontSize(7).text(row.unitPrice, cols.price.x, ry, { width: cols.price.w, align: "right", lineBreak: false });
        doc.font(names.bodyBold).fontSize(7).text(row.amount, cols.amount.x, ry, { width: cols.amount.w, align: "right", lineBreak: false });
        doc.y = ry + rowH - 1;
      }
      doc.y += 4;
    }

    // Totals block (no PPN/TAX row per refinement v2 §3.4)
    const adjRows = Number(!!model.discount) + Number(!!model.tax);
    const rowsH = 12 + 18 + adjRows * 16 + 8;
    const limeH = 36;
    ensureSpace(rowsH + limeH + 20);
    const bandTop = doc.y + 10;
    // Reserve enough space for the largest supported whole-IDR totals.
    doc.font(names.bodyBold).fontSize(13);
    const totalWidth = doc.widthOfString(model.total) + LIME_WIDTH + 12;
    const totalsX = right - Math.max(TOTALS_WIDTH, totalWidth);
    const valueW = right - (totalsX + 100);

    doc.save().rect(0, bandTop, pageWidth, rowsH + limeH).fill(SUBTOTAL_BG).restore();

    let ty = bandTop + 12;
    doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK);
    doc.text(model.pricingMode === "PACKAGE" ? "PACKAGE" : "SUBTOTAL", totalsX + 10, ty, { width: 90, lineBreak: false });
    doc.text(model.subtotal, totalsX + 100, ty, { width: valueW, align: "right", lineBreak: false });
    ty += 18;

    if (model.discount) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED);
      doc.text("DISCOUNT", totalsX + 10, ty, { width: 90, lineBreak: false });
      doc.text(`- ${model.discount}`, totalsX + 100, ty, { width: valueW, align: "right", lineBreak: false });
      ty += 16;
    }

    if (model.tax && model.vatLabel) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_DARK);
      doc.text(model.vatLabel, totalsX + 10, ty, { width: 90, lineBreak: false });
      doc.text(model.tax, totalsX + 100, ty, { width: valueW, align: "right", lineBreak: false });
    }
    const limeY = bandTop + rowsH;
    doc.save().rect(totalsX, limeY, LIME_WIDTH, limeH).fill(model.issuer.accentColor).restore();
    doc.font(names.display).fontSize(11).fillColor(TEXT_DARK);
    doc.text("TOTAL /", totalsX + 10, limeY + 13, { width: LIME_WIDTH - 10, lineBreak: false });
    doc.font(names.bodyBold).fontSize(13).fillColor(TEXT_DARK);
    doc.text(model.total, totalsX + LIME_WIDTH + 10, limeY + 11, {
      width: right - (totalsX + LIME_WIDTH + 10),
      align: "right",
      lineBreak: false,
    });
    doc.y = limeY + limeH + 16;

    if (model.notes) {
      ensureSpace(45);
      doc.font(names.bodyBold).fontSize(8).fillColor(TEXT_MUTED).text("NOTES", left, doc.y);
      doc.font(names.body).fontSize(9).fillColor(TEXT_DARK).text(model.notes, left, doc.y + 2, { width: contentWidth });
      doc.y += 14;
    }

    ensureSpace(135);
    const payTop = doc.y + 8;
    doc.font(names.display).fontSize(10).fillColor(TEXT_DARK).text("PAYMENT INSTRUCTION /", left, payTop, { lineBreak: false });
    const payRows: Array<[string, string]> = [
      ["BANK", model.payment.bankName],
      ["ACCOUNT NO", model.payment.accountNumber],
      ["ACCOUNT NAME", model.payment.accountName],
    ];
    if (model.payment.dueDate) payRows.push(["PAYMENT DUE", model.payment.dueDate]);
    if (model.issuer.contactPhone) payRows.push(["FOR INFO", model.issuer.contactPhone]);

    let py = payTop + 20;
    for (const [label, value] of payRows) {
      if (label === "FOR INFO") py += 8;
      doc.font(names.body).fontSize(8.5).fillColor(TEXT_DARK).text(label, left, py, { width: 85, lineBreak: false });
      doc.font(names.body).fontSize(8.5).fillColor(TEXT_DARK).text(value, left + 90, py, { width: 195 });
      py += 15;
    }

    const sigBoxX = right - 120;
    if (isSupportedImage(images.signature)) {
      try {
        doc.image(images.signature, sigBoxX, payTop + 8, { fit: [120, 70], align: "center" });
      } catch {
        // Skip unreadable signature.
      }
    }

    doc.page.margins.bottom = 0;
    const footerBoxW = model.issuer.footerWidth;
    const footerBoxH = model.issuer.footerHeight;
    const footerTop = doc.page.height - 82;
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
        .text(model.issuer.website.toUpperCase(), right - 200, doc.page.height - 34, { width: 200, align: "right", lineBreak: false });
    }

    doc.end();
  });
}
