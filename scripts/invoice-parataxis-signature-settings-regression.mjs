import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DOMMatrix, ImageData, createCanvas } from "@napi-rs/canvas";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import sharp from "sharp";
import { fileURLToPath } from "node:url";

globalThis.DOMMatrix ??= DOMMatrix;
globalThis.ImageData ??= ImageData;
import { runIsolatedRegression } from "./content-regression.mjs";

function expected(response, status) {
  assert.equal(response.status, status, `HTTP ${response.status}: ${JSON.stringify(response.body)}`);
  assert.equal(response.body.success, status < 400);
  return response.body.data;
}

async function inspectPdf(bytes) {
  const pdf = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  try {
    const pages = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      const operators = await page.getOperatorList();
      pages.push({
        text: content.items.filter((item) => "str" in item).map((item) => item.str),
        imageCount: operators.fnArray.filter((fn) => fn === OPS.paintImageXObject || fn === OPS.paintImageXObjectRepeat).length,
      });
    }
    return pages;
  } finally {
    await pdf.destroy();
  }
}

async function savePagePreview(bytes) {
  const pdf = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    const path = join(tmpdir(), "terang-parataxis-header-preview.png");
    await writeFile(path, canvas.toBuffer("image/png"));
    console.log(`PARATAXIS HEADER PREVIEW ${path}`);
  } finally {
    await pdf.destroy();
  }
}

async function signatureSettingsRegression({ db, request, origin, token, uploadRoot }) {
  const issuers = expected(await request("/api/v1/admin/issuers", { token }), 200);
  const parataxis = issuers.find((issuer) => issuer.templateKey === "parataxis");
  const terangBefore = issuers.find((issuer) => issuer.templateKey === "terang");
  assert.ok(parataxis, "Seeded PARATAXIS issuer is missing");
  assert.ok(terangBefore, "Seeded TERANG issuer is missing");

  if (!parataxis.bankAccount) {
    await db.bankAccount.create({
      data: { issuerId: parataxis.id, bankName: "Fixture Bank", accountNumber: "0000000001", accountName: "Fixture Holder" },
    });
  }
  const input = {
    issuerId: parataxis.id,
    customer: { name: "Signature Preview Fixture" },
    issueDate: "2026-12-28",
    projectName: "Signature Preview Fixture",
    projectVenue: "Jakarta",
    projectDate: "2026-12-30",
    pricingMode: "ITEM",
    sections: [{ title: "Rental", items: [{ description: "Lighting", quantity: 1, unitPrice: 100000 }] }],
  };
  const defaultPreview = await fetch(`${origin}/api/v1/admin/invoices/preview`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  assert.equal(defaultPreview.status, 200, `Default draft preview returned HTTP ${defaultPreview.status}`);
  const defaultBytes = Buffer.from(await defaultPreview.arrayBuffer());
  const defaultPages = await inspectPdf(defaultBytes);
  await savePagePreview(defaultBytes);
  const defaultText = defaultPages.flatMap((page) => page.text);
  const defaultSignatory = (parataxis.ownerName || parataxis.contactName || parataxis.name).toUpperCase();
  assert.ok(defaultText.includes("DOC / PTX / INV"), "PARATAXIS document code is missing");
  assert.ok(defaultText.includes("INVOICE"), "Outlined title was wrapped or omitted");
  assert.ok(defaultText.includes("Bill to") && defaultText.includes("Project"), "Invoice parties are missing");
  assert.ok(defaultText.some((text) => text.startsWith("NO INV/")), "Invoice number metadata is missing");
  assert.ok(defaultText.some((text) => text.startsWith("Date ")), "Invoice date metadata is missing");
  assert.ok(defaultText.some((text) => text.startsWith("JAKARTA,")), "Default city fallback is missing");
  assert.ok(defaultText.includes(defaultSignatory), "Default signatory fallback is missing");
  assert.ok(defaultPages.some((page) => page.imageCount >= 2), "Default signature artwork is missing");

  const signaturePath = new URL("../public/assets/invoice/terang/signature.png", import.meta.url);
  const signatureSource = fileURLToPath(signaturePath);
  const signatureFile = `${randomUUID()}.png`;
  await mkdir(join(uploadRoot, "invoices"), { recursive: true });
  await copyFile(signatureSource, join(uploadRoot, "invoices", signatureFile));
  const imageInfo = await sharp(signatureSource).metadata();
  const media = await db.media.create({
    data: {
      folder: "invoices",
      url: `/uploads/invoices/${signatureFile}`,
      mimeType: "image/png",
      width: imageInfo.width,
      height: imageInfo.height,
    },
    select: { id: true },
  });
  const customName = "FIXTURE SIGNATORY PARATAXIS";
  const customCity = "BANDUNG TEST";

  expected(await request(`/api/v1/admin/issuers/${encodeURIComponent(parataxis.id)}`, {
    method: "PUT", token, body: {
      signatureMediaId: media.id,
      signatoryName: customName,
      signatoryCity: customCity,
    },
  }), 200);

  const savedSettings = expected(await request("/api/v1/admin/issuers", { token }), 200);
  const savedParataxis = savedSettings.find((issuer) => issuer.templateKey === "parataxis");
  assert.equal(savedParataxis.signatureMediaId, media.id);
  assert.equal(savedParataxis.signatoryName, customName);
  assert.equal(savedParataxis.signatoryCity, customCity);
  assert.deepEqual(savedSettings.find((issuer) => issuer.templateKey === "terang"), terangBefore);

  const preview = await fetch(`${origin}/api/v1/admin/invoices/preview`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  assert.equal(preview.status, 200, `Draft preview returned HTTP ${preview.status}: ${await preview.clone().text()}`);
  const previewPages = await inspectPdf(await preview.arrayBuffer());
  const previewText = previewPages.flatMap((page) => page.text);
  assert.ok(previewText.some((text) => text.startsWith(`${customCity},`)), "Draft preview is missing the configured city");
  assert.ok(previewText.includes(customName), "Draft preview is missing the configured signatory name");
  assert.ok(previewPages.some((page) => page.imageCount >= 2), "Draft preview is missing configured signature artwork");

  const created = expected(await request("/api/v1/admin/invoices", {
    method: "POST", token, body: { ...input, submissionId: randomUUID() },
  }), 201);
  try {
    const response = await fetch(`${origin}/api/v1/admin/invoices/${encodeURIComponent(created.id)}/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200, `Stored PDF returned HTTP ${response.status}`);
    const storedPages = await inspectPdf(await response.arrayBuffer());
    const storedText = storedPages.flatMap((page) => page.text);
    assert.ok(storedText.some((text) => text.startsWith(`${customCity},`)), "Stored PDF is missing the configured city");
    assert.ok(storedText.includes(customName), "Stored PDF is missing the configured signatory name");
    assert.ok(storedPages.some((page) => page.imageCount >= 2), "Stored PDF is missing configured signature artwork");
  } finally {
    expected(await request(`/api/v1/admin/invoices/${encodeURIComponent(created.id)}`, { method: "DELETE", token }), 200);
  }

  const longInput = {
    ...input,
    customer: { name: "Customer with a deliberately long legal and event organization name ".repeat(2).trim() },
    projectName: "A very long event project name that must wrap across multiple lines without colliding with the table",
    notes: "Long production note with additional information. ".repeat(18),
    sections: Array.from({ length: 20 }, (_, section) => ({
      title: `Production section ${section + 1}`,
      items: Array.from({ length: 10 }, (_, item) => ({
        description: `Detailed production equipment, crew and on-site support package ${section + 1}-${item + 1} for the complete event setup.`,
        quantity: 1,
        unit: "Unit",
        unitPrice: 100000,
      })),
    })),
  };
  const longCreated = expected(await request("/api/v1/admin/invoices", {
    method: "POST", token, body: { ...longInput, submissionId: randomUUID() },
  }), 201);
  try {
    const response = await fetch(`${origin}/api/v1/admin/invoices/${encodeURIComponent(longCreated.id)}/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    const longPages = await inspectPdf(await response.arrayBuffer());
    assert.ok(longPages.length > 1, "Long invoice did not exercise pagination");
    const firstPageText = longPages[0].text;
    assert.ok(firstPageText.includes("INVOICE") && firstPageText.includes("Bill to") && firstPageText.includes("Project"),
      "Long names displaced or obscured the first-page header");
    const lastPage = longPages.at(-1);
    assert.ok(lastPage.text.includes("PAYMENT INSTRUCTION /"), "Payment and signature block was separated from the final page");
    assert.ok(lastPage.text.some((text) => text.startsWith(`${customCity},`)), "Final page is missing the configured signature city");
    assert.ok(lastPage.text.includes(customName), "Final page is missing the configured signatory name");
    assert.ok(lastPage.imageCount >= 2, "Final page is missing signature or footer artwork");
  } finally {
    expected(await request(`/api/v1/admin/invoices/${encodeURIComponent(longCreated.id)}`, { method: "DELETE", token }), 200);
  }

  console.log("PASS PARATAXIS signature settings persist independently and appear in draft preview and stored PDF");
}

try {
  await runIsolatedRegression(signatureSettingsRegression);
} catch (error) {
  console.error(error instanceof assert.AssertionError ? error.message : `PARATAXIS signature settings regression failed (${error.message ?? error.code ?? error.name})`);
  process.exitCode = 1;
}
