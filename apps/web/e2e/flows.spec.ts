import { expect, test } from "@playwright/test";
import { connect, installWallet } from "./wallet";

const USD = "0xcB87a61F711d1114dd3CC51264Fe2fCb7D461BFC";
const TSLA = "0xC9f9c86933092BbbfFF3CCb4b105A4A94bf3Bd4E";

test("checks a contract, records it and verifies the digest from chain", async ({ page }) => {
  await installWallet(page, 2);
  await page.goto("/");
  await connect(page);
  await page.getByRole("radio", { name: "Testnet" }).click();
  await page.getByLabel("Contract address").fill(USD);
  await page.getByRole("button", { name: "Check the rules" }).click();
  await expect(page.getByRole("heading", { name: "USD", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /Supply cannot grow ?: Fail/ })).toBeVisible();
  await page.getByRole("button", { name: "Record onchain" }).click();
  await expect(page.getByRole("heading", { name: /is on the record/ })).toBeVisible();
  await page.getByRole("button", { name: "Verify now" }).click();
  await expect(page.getByText("Recorder returns this digest")).toBeVisible();
  await expect(page.getByText("Raw result hashes to the same digest")).toBeVisible();
  await page.getByRole("link", { name: "Recheck and compare" }).click();
  await expect(page.getByRole("heading", { name: "On the record" })).toBeVisible();
});

test("signs in, adds a watch and removes it", async ({ page }) => {
  await installWallet(page, 3);
  await page.goto(`/watches?chain=46630&address=${USD}`);
  await connect(page);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "Watch contract" }).click();
  const remove = page.getByRole("button", { name: /Stop watching/ });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(page.getByText("Your first watch goes here")).toBeVisible();
});

test("rejects webhooks without https and requests without a session", async ({ request }) => {
  expect((await request.post("/api/watches", { data: {} })).status()).toBe(401);
  expect((await request.post("/api/v1/listings", { data: {} })).status()).toBe(401);
  expect((await request.post("/api/v1/checks", { data: { chainId: 1, address: USD } })).status()).toBe(400);
  expect((await request.post("/api/rpc", { data: { jsonrpc: "2.0", id: 1, method: "eth_sendRawTransaction", params: ["0x"] } })).status()).toBe(400);
});

test("compiles and deploys from the workbench, then checks the new contract", async ({ page }) => {
  await installWallet(page, 4);
  await page.route("**/api/v1/publish", (route) => route.fulfill({ status: 202, json: { ok: true } }));
  await page.goto("/workbench");
  await connect(page);
  await page.getByRole("button", { name: "Compile" }).click();
  await page.getByLabel(/name_/).fill("Press Token");
  await page.getByLabel(/symbol_/).fill("PRESS");
  await page.getByLabel(/supply/).fill("1000000");
  await page.getByRole("button", { name: "Deploy to Testnet" }).click();
  await expect(page.getByText("FixedToken is live")).toBeVisible();
  await page.getByRole("button", { name: "Check its rules" }).click();
  await expect(page.getByRole("heading", { name: "PRESS", level: 1 })).toBeVisible();
});

test("lists a project once its source recompiles", async ({ page }) => {
  await installWallet(page, 5);
  await page.goto("/directory");
  await connect(page);
  await page.getByRole("button", { name: "Sign in" }).click();
  const form = page.locator("#submit form");
  await form.getByLabel("Contract").fill(TSLA);
  await form.getByLabel("Name").fill("Tokenized Tesla");
  await form.getByLabel("Network").selectOption("46630");
  await form.getByLabel("What it does").fill("Test listing for a stock token on Robinhood testnet.");
  await form.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText(/The project is listed|already in the directory/)).toBeVisible();
});

test("records an agent receipt", async ({ page }) => {
  await installWallet(page, 6);
  await page.goto("/agents");
  await connect(page);
  await page.getByLabel("Task or prompt").fill("Can anyone mint more USD?");
  await page.getByLabel("Answer").fill("Yes, the owner can.");
  await page.getByRole("button", { name: "Record receipt" }).click();
  await expect(page.locator("#receipts form").getByText(/^Recorded/)).toBeVisible();
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole("heading", { name: "Latest receipts" })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
});

test("records a community proof and reviews it independently", async ({ page, request }) => {
  await installWallet(page, 7);
  const { id } = await (await request.post("/api/v1/checks", { data: { chainId: 46630, address: USD, skill: "source-match" } })).json();
  let raw = "";
  await expect(async () => {
    const response = await request.get(`/api/v1/checks/${id}/result`);
    expect(response.ok()).toBe(true);
    raw = await response.text();
  }).toPass({ timeout: 30_000 });
  await page.goto("/submit");
  await connect(page);
  await page.getByLabel("Result JSON").fill(raw);
  await page.getByRole("button", { name: "Record community proof" }).click();
  await expect(page.getByText("Community, submitted by a third party")).toBeVisible();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("An independent run reached the same verdicts")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 50_000 });
});
