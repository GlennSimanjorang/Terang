import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { runIsolatedRegression } from "./content-regression.mjs";

let regressionStage = "fixture setup";
let regressionDiagnostic = "";
async function invoicePaginationRegression({ db, request, origin, token, adminEmail, adminPassword }) {
  const issuer = await db.issuer.findFirstOrThrow({ include: { bankAccounts: true } });
  const bankAccount = issuer.bankAccounts[0] ?? await db.bankAccount.create({
    data: { issuerId: issuer.id, bankName: "Fixture Bank", accountNumber: "0011000000", accountName: "Invoice Pagination" },
  });
  const fixture = "pagination-regression-" + Date.now();
  const createdAt = new Date("2026-01-01T00:00:00.000Z");
  const invoices = await Promise.all(Array.from({ length: 11 }, (_, index) => db.invoice.create({
    data: {
      issuerId: issuer.id,
      bankAccountId: bankAccount.id,
      projectName: `${fixture}-${String(index + 1).padStart(2, "0")}`,
      issueDate: new Date("2026-12-01T00:00:00.000Z"),
      createdAt: new Date(createdAt.getTime() + index * 1000),
    },
    select: { id: true, projectName: true },
  })));
  try {
    const getPage = async (page) => {
      const response = await request(`/api/v1/admin/invoices?page=${page}&limit=10`, { token });
      assert.equal(response.status, 200);
      return response.body;
    };
    const apiPage1 = await getPage(1);
    const apiPage2 = await getPage(2);
    assert.equal(apiPage1.data.length, 10);
    assert.equal(apiPage2.data.length, 1);
    assert.equal(apiPage1.meta.pagination.page, 1);
    assert.equal(apiPage2.meta.pagination.page, 2);
    assert.equal(apiPage1.meta.pagination.total, 11);
    assert.equal(apiPage1.meta.pagination.totalPages, 2);
    assert.notDeepEqual(apiPage1.data.map((item) => item.id), apiPage2.data.map((item) => item.id));
    assert.equal(apiPage2.data[0].id, invoices[0].id);
    console.log("PASS admin API pagination metadata and distinct page data");

    regressionStage = "browser launch";
    const browser = await chromium.launch({ headless: true, channel: "msedge" });
    try {
      const context = await browser.newContext();
      await context.addInitScript(() => {
        const nativeSetTimeout = window.setTimeout.bind(window);
        window.setTimeout = ((handler, timeout, ...args) => nativeSetTimeout(handler, timeout === 280 ? 1800 : timeout, ...args));
      });
      const login = await fetch(`${origin}/api/cms/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin, "X-Terang-CMS": "1" },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      assert.equal(login.status, 200, "BFF login failed in isolated browser test");
      const cookiePair = login.headers.getSetCookie()[0].split(";", 1)[0];
      const bffPage1Response = await fetch(`${origin}/api/cms/admin/invoices?page=1&limit=10`, { headers: { Cookie: cookiePair, "X-Terang-CMS": "1" } });
      assert.equal(bffPage1Response.status, 200, "BFF did not return page 1");
      const bffPage1 = await bffPage1Response.json();
      assert.equal(bffPage1.meta.pagination.page, 1);
      assert.equal(bffPage1.data.length, 10);
      const separator = cookiePair.indexOf("=");
      await context.addCookies([{ name: cookiePair.slice(0, separator), value: cookiePair.slice(separator + 1), url: origin }]);
      const page = await context.newPage();
      page.setDefaultTimeout(90_000);
      const listRequests = [];
      const listResponses = [];
      page.on("request", (req) => {
        if (req.url().includes("/api/cms/admin/invoices?")) listRequests.push(new URL(req.url()).searchParams.get("page"));
      });
      page.on("response", (response) => {
        if (response.url().includes("/api/cms/admin/invoices?")) listResponses.push(response.status());
      });
      regressionStage = "invoice list first page";
      await page.goto(`${origin}/cms/invoices`, { waitUntil: "domcontentloaded" });
      const rows = page.locator(".invoice-history-scroll tbody tr");
      regressionDiagnostic = `url=${new URL(page.url()).pathname}; body=${(await page.locator("body").innerText()).slice(0, 180)}; requests=${listRequests.join(",")}; responses=${listResponses.join(",")}`;
      await rows.first().waitFor();
      regressionDiagnostic = `requests=${listRequests.join(",")}; responses=${listResponses.join(",")}; first=${(await rows.first().innerText()).slice(0, 120)}`;
      assert.ok((await rows.first().innerText()).includes(invoices[10].projectName), regressionDiagnostic);
      assert.equal(await rows.count(), 10);
      regressionStage = "click Next and load page 2";
      await page.locator(".cms-users-list-footer nav button").last().click();
      await page.waitForFunction(() => document.querySelector(".cms-users-list-footer nav small")?.textContent?.trim() === "2 / 2");
      await rows.first().getByText(invoices[0].projectName).waitFor();
      regressionDiagnostic = `requests=${listRequests.join(",")}; responses=${listResponses.join(",")}; page2first=${(await rows.first().innerText()).slice(0, 120)}`;
      assert.ok((await rows.first().innerText()).includes(invoices[0].projectName), regressionDiagnostic);
      assert.equal(await rows.count(), 1);
      assert.ok(listRequests.includes("2"), `BFF did not receive page=2: ${listRequests.join(",")}`);
      await page.waitForTimeout(1900);
      assert.equal(await page.locator(".cms-users-list-footer nav small").innerText(), "2 / 2", "Search debounce reset the selected page after Next");
      assert.ok((await rows.first().innerText()).includes(invoices[0].projectName), "Page 2 data was replaced after the search debounce");
      console.log("PASS invoice pagination: page 2 returned different data through the BFF and Next click");
    } finally {
      await browser.close();
    }
  } finally {
    await db.invoice.deleteMany({ where: { id: { in: invoices.map(({ id }) => id) } } });
  }
}

try {
  await runIsolatedRegression(invoicePaginationRegression);
} catch (error) {
  console.error(error instanceof assert.AssertionError ? error.message : `Invoice pagination regression failed during ${regressionStage} (${error.code ?? error.name}) ${regressionDiagnostic}`);
  process.exitCode = 1;
}
