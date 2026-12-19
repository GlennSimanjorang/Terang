import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { InvoicePdfModel } from "@/lib/server/invoice-pdf-model";

const SUBTOTAL_BG = "#EFEFEF";
const TEXT_DARK = "#111111";
const TEXT_MUTED = "#555555";

// Layout is expressed in PDF points (A4 = 595 x 842). The CMS preview
// (components/cms/invoice-preview.tsx + invoice-workspace.css) mirrors these
// numbers 1:1 with 1pt = 1 CSS px on a 595px-wide sheet, so keep both in sync.
const MARGIN = 40;
const TOTALS_WIDTH = 230;
const LIME_WIDTH = 100;

type FontMap = {
  display: string;
  body: string;
  bodyBold: string;
  mono: string;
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
      const buf = await readFile(path.join(dir, filename));
      buffers[key] = buf;
      names[key] = key;
    } catch (error) {
      console.warn(`[invoice-pdf] Font ${filename} unavailable, falling back to ${fallback}`, error instanceof Error ? error.message : "");
    }
  }
  return { buffers, names };
}

export async function renderInvoicePdf(
  model: InvoicePdfModel,
  images: { logo?: Buffer; signature?: Buffer; footer?: Buffer } = {},
): Promise<Buffer> {
  const { buffers, names } = await loadFonts();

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
    const pageBottom = doc.page.height - 96; // keep the footer zone free

    const ensureSpace = (needed: number) => {
      if (doc.y + needed > pageBottom) {
        doc.addPage();
        doc.y = MARGIN;
      }
    };

    // Header: logo (left) + doc metadata (right)
    const headerTop = MARGIN;
    const metaW = 200;
    const metaX = right - metaW;
    if (isSupportedImage(images.logo)) {
      try {
        doc.image(images.logo, left, headerTop, { fit: [model.issuer.logoWidth, model.issuer.logoHeight] });
      } catch (error) {
        console.warn("[invoice-pdf] Skipping unreadable logo image", error instanceof Error ? error.message : "");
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

    // Outline INVOICE / title
    const titleY = headerTop + 56;
    doc.save();
    doc.font(names.display).fontSize(48).lineWidth(1.2).strokeColor(TEXT_DARK);
    doc.text("INVOICE /", left, titleY, { stroke: true, fill: false, lineBreak: false });
    doc.restore();

    // Bill to & Project block
    const metaY = titleY + 70;
    const colHalf = (contentWidth - 20) / 2;
    doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK).text("Bill to", left, metaY);
    doc.font(names.bodyBold).fontSize(11).fillColor(TEXT_DARK).text(model.billTo.name, left, metaY + 14, { width: colHalf });
    const billToBottom = doc.y;
    if (model.billTo.address) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED).text(model.billTo.address, left, billToBottom + 2, { width: colHalf });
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

    // Table columns. Qty / Unit show only when some row uses them; Unit Price
    // only makes sense next to a quantity, so lump-sum invoices show one amount.
    const showQty = model.sections.some((s) => s.rows.some((r) => r.quantity));
    const showUnit = model.sections.some((s) => s.rows.some((r) => r.unit));
    const showPrice = showQty;

    const cols = {
      no: { x: left + 6, w: 28 },
      desc: { x: left + 38, w: 0 },
      qty: { x: left + 252, w: 36 },
      unit: { x: left + 302, w: 44 },
      price: { x: left + 347, w: 80 },
      amount: { x: left + 429, w: contentWidth - 435 },
    };
    const descEnd = showQty ? cols.qty.x : showUnit ? cols.unit.x : showPrice ? cols.price.x : cols.amount.x;
    cols.desc.w = descEnd - cols.desc.x - 10;

    const drawTableHeader = () => {
      ensureSpace(28);
      const y = doc.y;
      // Full-bleed accent band, like the reference
      doc.save();
      doc.rect(0, y, pageWidth, 22).fill(model.issuer.accentColor);
      doc.restore();
      doc.font(names.bodyBold).fontSize(8.5).fillColor(TEXT_DARK);
      const ty = y + 7;
      doc.text("No", cols.no.x, ty, { width: cols.no.w, lineBreak: false });
      doc.text("Description", cols.desc.x, ty, { width: cols.desc.w, lineBreak: false });
      if (showQty) doc.text("Qty", cols.qty.x, ty, { width: cols.qty.w, align: "right", lineBreak: false });
      if (showUnit) doc.text("Unit", cols.unit.x, ty, { width: cols.unit.w, lineBreak: false });
      if (showPrice) doc.text("Unit Price", cols.price.x, ty, { width: cols.price.w, align: "right", lineBreak: false });
      doc.text("Amount", cols.amount.x, ty, { width: cols.amount.w, align: "right", lineBreak: false });
      doc.y = y + 26;
    };

    drawTableHeader();

    // Re-draw the table header whenever a new page starts inside the table,
    // so continuation pages are not orphaned rows.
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
      ensureTableSpace(26);
      const secY = doc.y + 4;
      doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK);
      doc.text(section.numberLabel, cols.no.x, secY, { width: cols.no.w });
      doc.text(section.title, cols.desc.x, secY, { width: cols.amount.x - cols.desc.x });
      doc.y = Math.max(doc.y, secY + 16);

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
        if (showPrice) doc.text(row.unitPrice, cols.price.x, ry, { width: cols.price.w, align: "right", lineBreak: false });
        doc.font(names.bodyBold).text(row.amount, cols.amount.x, ry, { width: cols.amount.w, align: "right", lineBreak: false });
        doc.y = ry + rowH - 1;
      }
      doc.y += 4;
    }

    // Totals: full-bleed grey band, accent block only behind "TOTAL /"
    const adjRows = (model.discount ? 1 : 0) + (model.tax ? 1 : 0);
    const rowsH = 12 + 18 + adjRows * 16 + 8;
    const limeH = 36;
    ensureSpace(rowsH + limeH + 20);
    const bandTop = doc.y + 10;
    const totalsX = right - TOTALS_WIDTH;
    const valueW = right - (totalsX + 100);

    doc.save();
    doc.rect(0, bandTop, pageWidth, rowsH + limeH).fill(SUBTOTAL_BG);
    doc.restore();

    let ty = bandTop + 12;
    doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK);
    doc.text("SUBTOTAL", totalsX + 10, ty, { width: 90, lineBreak: false });
    doc.text(model.subtotal, totalsX + 100, ty, { width: valueW, align: "right", lineBreak: false });
    ty += 18;

    if (model.discount) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED);
      doc.text("DISCOUNT", totalsX + 10, ty, { width: 90, lineBreak: false });
      doc.text(`- ${model.discount}`, totalsX + 100, ty, { width: valueW, align: "right", lineBreak: false });
      ty += 16;
    }

    if (model.tax) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED);
      doc.text("TAX", totalsX + 10, ty, { width: 90, lineBreak: false });
      doc.text(model.tax, totalsX + 100, ty, { width: valueW, align: "right", lineBreak: false });
      ty += 16;
    }

    const limeY = bandTop + rowsH;
    doc.save();
    doc.rect(totalsX, limeY, LIME_WIDTH, limeH).fill(model.issuer.accentColor);
    doc.restore();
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

    // Payment instruction (left) + signature image (right, no line/name)
    ensureSpace(135);
    const payTop = doc.y + 8;
    doc.font(names.display).fontSize(10).fillColor(TEXT_DARK).text("PAYMENT INSTRUCTION /", left, payTop, { lineBreak: false });
    const payRows: Array<[string, string]> = [
      ["BANK", model.payment.bankName],
      ["ACCOUNT NO", model.payment.accountNumber],
      ["ACCOUNT NAME", model.payment.accountName],
      ["PAYMENT DUE", model.payment.dueDate],
    ];
    if (model.issuer.contactPhone) payRows.push(["FOR INFO", model.issuer.contactPhone]);

    let py = payTop + 20;
    for (const [label, value] of payRows) {
      if (label === "FOR INFO") py += 8; // small gap before the contact line, as in the reference
      doc.font(names.body).fontSize(8.5).fillColor(TEXT_DARK).text(label, left, py, { width: 85, lineBreak: false });
      doc.font(names.body).fontSize(8.5).fillColor(TEXT_DARK).text(value, left + 90, py, { width: 195 });
      py += 15;
    }

    const sigBoxX = right - 120;
    if (isSupportedImage(images.signature)) {
      try {
        doc.image(images.signature, sigBoxX, payTop + 8, { fit: [120, 70], align: "center" });
      } catch (error) {
        console.warn("[invoice-pdf] Skipping unreadable signature image", error instanceof Error ? error.message : "");
      }
    }

    // Footer: centred logo, website bottom-right. The footer sits inside the
    // bottom margin, so lift the margin to stop pdfkit from adding a page.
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
      } catch (error) {
        console.warn("[invoice-pdf] Skipping unreadable footer image", error instanceof Error ? error.message : "");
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
