import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { InvoicePdfModel } from "@/lib/server/invoice-pdf-model";

const SUBTOTAL_BG = "#EFEFEF";
const TEXT_DARK = "#111111";
const TEXT_MUTED = "#555555";
const BORDER_LIGHT = "#D4D0C8";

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
      margin: 40,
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

    const left = 40;
    const right = doc.page.width - 40;
    const contentWidth = right - left;
    const pageBottom = doc.page.height - 65;

    const ensureSpace = (needed: number) => {
      if (doc.y + needed > pageBottom) {
        doc.addPage();
        doc.y = 40;
      }
    };

    // Header: logo (left) + doc metadata (right)
    const headerTop = 40;
    if (isSupportedImage(images.logo)) {
      try {
        doc.image(images.logo, left, headerTop, { fit: [150, 42] });
      } catch (error) {
        console.warn("[invoice-pdf] Skipping unreadable logo image", error instanceof Error ? error.message : "");
        doc.font(names.display).fontSize(16).fillColor(TEXT_DARK).text(model.issuer.name, left, headerTop, { width: 240 });
      }
    } else {
      doc.font(names.display).fontSize(16).fillColor(TEXT_DARK).text(model.issuer.name, left, headerTop, { width: 240 });
    }

    doc.font(names.mono).fontSize(8.5).fillColor(TEXT_DARK);
    doc.text(`DOC / ${model.docCode} / INV`, left + 260, headerTop, { width: contentWidth - 260, align: "right" });
    doc.font(names.bodyBold).fontSize(10).text(model.number, left + 260, headerTop + 14, { width: contentWidth - 260, align: "right" });
    doc.font(names.mono).fontSize(8).fillColor(TEXT_MUTED)
      .text(`DATE ${model.issueDate}  |  DUE ${model.dueDate}`, left + 260, headerTop + 28, { width: contentWidth - 260, align: "right" });

    // Outline INVOICE / title
    const titleY = headerTop + 56;
    doc.save();
    doc.font(names.display).fontSize(40).lineWidth(1.1).strokeColor(TEXT_DARK);
    doc.text("INVOICE /", left, titleY, { stroke: true, fill: false });
    doc.restore();

    // Bill To & Project block
    const metaY = titleY + 56;
    const colHalf = (contentWidth - 20) / 2;
    doc.font(names.bodyBold).fontSize(8).fillColor(TEXT_MUTED).text("BILL TO", left, metaY);
    doc.font(names.bodyBold).fontSize(11).fillColor(TEXT_DARK).text(model.billTo.name, left, metaY + 12, { width: colHalf });
    const billToBottom = doc.y;
    if (model.billTo.address) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED).text(model.billTo.address, left, billToBottom + 2, { width: colHalf });
    }
    const leftBlockBottom = doc.y;

    const projX = left + colHalf + 20;
    doc.font(names.bodyBold).fontSize(8).fillColor(TEXT_MUTED).text("PROJECT", projX, metaY);
    doc.font(names.bodyBold).fontSize(11).fillColor(TEXT_DARK).text(model.project.name, projX, metaY + 12, { width: colHalf });
    if (model.project.detail) {
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED).text(model.project.detail, projX, doc.y + 2, { width: colHalf });
    }
    const rightBlockBottom = doc.y;

    doc.y = Math.max(leftBlockBottom, rightBlockBottom) + 18;

    // Table columns (total = 515.28)
    const cols = {
      no: { x: left + 6, w: 28 },
      desc: { x: left + 38, w: 215 },
      qty: { x: left + 255, w: 38 },
      unit: { x: left + 297, w: 48 },
      price: { x: left + 347, w: 80 },
      amount: { x: left + 429, w: contentWidth - 435 },
    };

    const drawTableHeader = () => {
      ensureSpace(28);
      const y = doc.y;
      doc.save();
      doc.rect(left, y, contentWidth, 22).fill(model.issuer.accentColor);
      doc.restore();
      doc.font(names.bodyBold).fontSize(8).fillColor(TEXT_DARK);
      const ty = y + 7;
      doc.text("NO", cols.no.x, ty, { width: cols.no.w });
      doc.text("DESCRIPTION", cols.desc.x, ty, { width: cols.desc.w });
      doc.text("QTY", cols.qty.x, ty, { width: cols.qty.w, align: "right" });
      doc.text("UNIT", cols.unit.x, ty, { width: cols.unit.w });
      doc.text("UNIT PRICE", cols.price.x, ty, { width: cols.price.w, align: "right" });
      doc.text("AMOUNT", cols.amount.x, ty, { width: cols.amount.w, align: "right" });
      doc.y = y + 26;
    };

    drawTableHeader();

    for (const section of model.sections) {
      ensureSpace(26);
      const secY = doc.y + 4;
      doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK);
      doc.text(section.numberLabel, cols.no.x, secY, { width: cols.no.w });
      doc.text(section.title, cols.desc.x, secY, { width: cols.desc.w + 180 });
      doc.y = Math.max(doc.y, secY + 16);

      for (const row of section.rows) {
        doc.font(names.body).fontSize(9);
        const descH = doc.heightOfString(row.description, { width: cols.desc.w });
        const rowH = Math.max(descH + 8, 20);
        ensureSpace(rowH + 4);
        const ry = doc.y + 3;
        doc.fillColor(TEXT_DARK).font(names.body).fontSize(9);
        doc.text(row.description, cols.desc.x, ry, { width: cols.desc.w });
        if (row.quantity) doc.text(row.quantity, cols.qty.x, ry, { width: cols.qty.w, align: "right" });
        if (row.unit) doc.text(row.unit, cols.unit.x, ry, { width: cols.unit.w });
        doc.text(row.unitPrice, cols.price.x, ry, { width: cols.price.w, align: "right" });
        doc.font(names.bodyBold).text(row.amount, cols.amount.x, ry, { width: cols.amount.w, align: "right" });

        const lineY = ry + rowH - 3;
        doc.save();
        doc.moveTo(left, lineY).lineTo(right, lineY).lineWidth(0.5).strokeColor(BORDER_LIGHT).stroke();
        doc.restore();
        doc.y = lineY + 2;
      }
      doc.y += 4;
    }

    // Totals block
    const totalsW = 230;
    const totalsX = right - totalsW;
    ensureSpace(110);
    doc.y += 8;

    const subY = doc.y;
    doc.save();
    doc.rect(totalsX, subY, totalsW, 24).fill(SUBTOTAL_BG);
    doc.restore();
    doc.font(names.bodyBold).fontSize(9).fillColor(TEXT_DARK);
    doc.text("SUBTOTAL", totalsX + 10, subY + 7, { width: 90 });
    doc.text(model.subtotal, totalsX + 100, subY + 7, { width: totalsW - 110, align: "right" });
    doc.y = subY + 28;

    if (model.discount) {
      const dy = doc.y;
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED);
      doc.text("DISCOUNT", totalsX + 10, dy + 2, { width: 90 });
      doc.text(`- ${model.discount}`, totalsX + 100, dy + 2, { width: totalsW - 110, align: "right" });
      doc.y = dy + 18;
    }

    if (model.tax) {
      const ty = doc.y;
      doc.font(names.body).fontSize(9).fillColor(TEXT_MUTED);
      doc.text("TAX", totalsX + 10, ty + 2, { width: 90 });
      doc.text(model.tax, totalsX + 100, ty + 2, { width: totalsW - 110, align: "right" });
      doc.y = ty + 18;
    }

    const totalY = doc.y + 4;
    doc.save();
    doc.rect(totalsX, totalY, totalsW, 30).fill(model.issuer.accentColor);
    doc.restore();
    doc.font(names.display).fontSize(11).fillColor(TEXT_DARK);
    doc.text("TOTAL /", totalsX + 10, totalY + 9, { width: 80 });
    doc.font(names.bodyBold).fontSize(12).text(model.total, totalsX + 85, totalY + 8, { width: totalsW - 95, align: "right" });
    doc.y = totalY + 42;

    if (model.notes) {
      ensureSpace(45);
      doc.font(names.bodyBold).fontSize(8).fillColor(TEXT_MUTED).text("NOTES", left, doc.y);
      doc.font(names.body).fontSize(9).fillColor(TEXT_DARK).text(model.notes, left, doc.y + 2, { width: contentWidth });
      doc.y += 14;
    }

    // Payment instruction + 100x100 e-meterai blank space + signature
    ensureSpace(135);
    const payTop = doc.y + 6;
    doc.font(names.display).fontSize(10).fillColor(TEXT_DARK).text("PAYMENT INSTRUCTION /", left, payTop);
    const payRows: Array<[string, string]> = [
      ["BANK", model.payment.bankName],
      ["ACCOUNT NO", model.payment.accountNumber],
      ["ACCOUNT NAME", model.payment.accountName],
      ["PAYMENT DUE", model.payment.dueDate],
    ];
    if (model.issuer.contactPhone) payRows.push(["FOR INFO", model.issuer.contactPhone]);

    let py = payTop + 18;
    for (const [label, value] of payRows) {
      doc.font(names.bodyBold).fontSize(8).fillColor(TEXT_MUTED).text(label, left, py, { width: 85 });
      doc.font(names.bodyBold).fontSize(8.5).fillColor(TEXT_DARK).text(value, left + 90, py, { width: 195 });
      py += 15;
    }

    // Right side: 100x100 pt reserved e-meterai space on left of signature
    const sigBoxX = right - 120;
    if (isSupportedImage(images.signature)) {
      try {
        doc.image(images.signature, sigBoxX, payTop + 12, { fit: [110, 65], align: "center" });
      } catch (error) {
        console.warn("[invoice-pdf] Skipping unreadable signature image", error instanceof Error ? error.message : "");
      }
    }
    doc.save();
    doc.moveTo(sigBoxX, payTop + 86).lineTo(right, payTop + 86).lineWidth(0.75).strokeColor(TEXT_DARK).stroke();
    doc.restore();
    doc.font(names.bodyBold).fontSize(8.5).fillColor(TEXT_DARK).text(model.issuer.name, sigBoxX, payTop + 92, { width: 120, align: "center" });

    // Footer at bottom of current page
    const footerY = doc.page.height - 52;
    if (isSupportedImage(images.footer)) {
      try {
        doc.image(images.footer, left, footerY - 6, { fit: [140, 26] });
      } catch (error) {
        console.warn("[invoice-pdf] Skipping unreadable footer image", error instanceof Error ? error.message : "");
        if (model.issuer.tagline) {
          doc.font(names.bodyBold).fontSize(8.5).fillColor(TEXT_DARK).text(model.issuer.tagline, left, footerY, { width: 280 });
        }
      }
    } else if (model.issuer.tagline) {
      doc.font(names.bodyBold).fontSize(8.5).fillColor(TEXT_DARK).text(model.issuer.tagline, left, footerY, { width: 280 });
    }

    if (model.issuer.website) {
      doc.font(names.mono).fontSize(8).fillColor(TEXT_MUTED).text(model.issuer.website, right - 200, footerY, { width: 200, align: "right" });
    }

    doc.end();
  });
}
