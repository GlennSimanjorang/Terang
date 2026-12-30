import { chromium, expect } from "@playwright/test";
import { runIsolatedRegression } from "./content-regression.mjs";

// Use only the temporary Next project and database created by the regression harness.
await runIsolatedRegression(async ({ origin, adminEmail, adminPassword }) => {
  const browser = await chromium.launch({ executablePath: process.env.CMS_TEST_BROWSER || undefined });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(120_000);
    await page.goto(origin + "/cms/login", { waitUntil: "domcontentloaded" });
    await page.locator("input[type=email]").fill(adminEmail);
    await page.locator("input[type=password]").fill(adminPassword);
    await page.locator("button[type=submit]").click();
    await page.waitForURL(origin + "/cms", { waitUntil: "domcontentloaded" });

    for (const template of ["TERANG", "PARATAXIS"]) {
      await page.goto(origin + "/cms/invoices?new=1", { waitUntil: "domcontentloaded" });
      await page.locator(".cms-invoice-template-card").filter({ hasText: template }).first().click();
      await page.getByRole("button", { name: /Rincian Tagihan|Billing details/ }).click();
      const add = page.getByRole("button", { name: /Tambah Bagian|Add Section/ });
      const sections = page.locator(".cms-invoice-section");
      const remove = page.getByRole("button", { name: /^(Hapus bagian|Remove section) 2$/ });
      if (template === "TERANG") {
        await expect(add).toHaveCount(0);
        await expect(page.locator(".cms-invoice-section-title")).toHaveCount(0);
        await page.getByRole("button", { name: /Tambah Item|Add Item/ }).click();
        await expect(page.locator(".cms-invoice-item")).toHaveCount(2);
        await page.locator(".cms-invoice-item-actions button:last-child").last().click();
        await expect(page.locator(".cms-invoice-item")).toHaveCount(1);
        console.log("PASS TERANG flat items and minimum");
        continue;
      }
      await add.click();
      await expect(remove).toBeInViewport();
      await remove.click();
      await expect(sections).toHaveCount(1);

      // A title by itself is user data, even before a price or line is entered.
      await add.click();
      const title = sections.last().locator(".cms-invoice-section-title");
      await title.fill("Custom section");
      await remove.click();
      const confirm = page.getByRole("button", { name: /^(Hapus bagian|Remove section)$/ });
      await expect(confirm).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(title).toHaveValue("Custom section");
      await remove.click();
      await confirm.click();
      await expect(sections).toHaveCount(1);
      if (template === "PARATAXIS") {
        await expect(sections.getByRole("button", { name: /^(Hapus bagian|Remove section) 1$/ })).toBeDisabled();
      }
      console.log("PASS", template, "empty, cancel, confirm and minimum");
    }
  } finally {
    await browser.close();
  }
}, { useAppSiteUrl: true });
