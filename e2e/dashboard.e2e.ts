import { test, expect, type Page } from "@playwright/test";

async function select(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test("latest week, alert investigation and return to overview", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".cards b")).toHaveText([
    "10.45M",
    "0.60%",
    "$3,974.71",
  ]);
  await expect(page.locator(".finding")).toHaveCount(3);
  await page.getByRole("button", { name: "Investigate search" }).click();
  await expect(
    page.getByRole("heading", { name: "Service summary" }),
  ).toBeVisible();
  await expect(page.locator(".cards b")).toHaveText([
    "1.56M",
    "2.70%",
    "$782.03",
  ]);
  await expect(
    page
      .locator(".tabs")
      .getByRole("button", { name: "Error rate", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByText("Back to overview").click();
  await expect(page.locator("tbody tr")).toHaveCount(8);
});

test("service and region filters persist through refresh and history", async ({
  page,
}) => {
  await page.goto("/");
  await select(page, "Service", "ledger");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("tbody")).toContainText("ledger");
  await select(page, "Region", "eu-west-1");
  await expect(page.getByText("No matching services")).toBeVisible();
  await page.goBack();
  await expect(page.locator("tbody")).toContainText("ledger");
  await page.getByText("Reset filters").click();
  await expect(page.locator("tbody tr")).toHaveCount(8);
});

test("custom dates apply inclusively and cancellation preserves them", async ({
  page,
}) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Date range" });
  await trigger.click();
  for (const d of ["04", "20"])
    await page.locator('[data-day="2026-10-' + d + '"] button').click();
  await page.getByText("Apply", { exact: true }).click();
  await expect(page).toHaveURL(/startDate=2026-10-04&endDate=2026-10-20/);
  await expect(page.locator(".plot .recharts-reference-line-line")).toHaveCount(
    1,
  );
  await trigger.click();
  await page.getByText("Last 7 days").click();
  await page.getByText("Cancel").click();
  await expect(trigger).toContainText(/Oct 4.*20, 2026/);
});

test("search affects only the table, which sorts and opens a service", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByPlaceholder("Search services");
  await input.fill("PAY");
  const rows = page.locator("tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("payments-api");
  await expect(page.locator(".cards")).toContainText("10.45M");
  await input.fill("nonexistent");
  await expect(page.getByText("No matching services.")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).first().click();
  await page.locator("th").getByText("Cost").click();
  await expect(rows.first()).toContainText("web-gateway");
  await rows.first().click();
  await expect(
    page.getByRole("heading", { name: "web-gateway" }),
  ).toBeVisible();
});

test("quality drawer explains excluded costs and closes with Escape", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("View data quality").click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toContainText("239 of 240");
  await drawer
    .locator("summary")
    .filter({ hasText: "Unverified cost" })
    .click();
  await expect(drawer.getByText(/130.28 excluded/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test("incomplete month labels partial totals and metric-specific gaps", async ({
  page,
}) => {
  await page.goto("/?startDate=2026-10-01");
  await expect(page.getByText(/Trend alerts are unavailable/)).toBeVisible();
  await expect(page.locator(".cards .partial")).toHaveCount(3);
  await expect(page.locator(".chart-gaps")).toContainText("web-gateway");
  await page.locator(".tabs").getByText("Cost").click();
  await expect(page.locator(".chart-gaps")).toContainText("Oct 9 · search");
  await expect(page.locator(".recharts-reference-line-line")).toHaveCount(2);
});

test("missing service day differs from an unavailable metric", async ({
  page,
}) => {
  await page.goto(
    "/?service=web-gateway&startDate=2026-10-19&endDate=2026-10-19",
  );
  await expect(page.getByText("Missing service data")).toBeVisible();
  await page.goto("/?service=search&startDate=2026-10-09&endDate=2026-10-09");
  await page.locator(".tabs").getByText("Cost").click();
  await expect(page.locator(".plot")).toContainText("No cost values available");
  await expect(page.locator(".cards b").last()).toHaveText("—");
});

test("failed report can be retried", async ({ page }) => {
  const route = "**/api/v1/overview*";
  await page.route(route, (r) => r.fulfill({ status: 503 }));
  await page.goto("/");
  const retry = page.getByText(/Report unavailable/);
  await expect(retry).toBeVisible();
  await page.unroute(route);
  await retry.click();
  await expect(page.locator("tbody tr")).toHaveCount(8);
});

test("mobile layout fits and remembers the selected theme", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("Toggle theme").click();
  await page.reload();
  await expect(page.getByLabel("Toggle theme")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("tbody tr")).toHaveCount(8);
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
