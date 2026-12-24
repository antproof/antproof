import { expect, test } from "@playwright/test";
import { connect, installWallet, rpc } from "./wallet";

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

test("reports an owner change to a watch and shows it in the comparison", async ({ page }) => {
  const USDC = "0xbf4479C07Dc6fdc6dAa764A0ccA06969e894275F";
  const seeded = async () => ((await (await page.request.get(`/api/v1/contracts/46630/${USDC}`)).json()) as { checks: { id: string; skillId: string; status: string }[] }).checks.filter((c) => c.skillId === "token-core" && c.status === "DONE");
  await expect.poll(async () => (await seeded()).length, { timeout: 45_000 }).toBeGreaterThan(0);
  const [before] = await seeded();

  const owner = `0x${(await rpc<string>("eth_call", [{ to: USDC, data: "0x8da5cb5b" }, "latest"])).slice(-40)}`;
  const next = `0x${crypto.randomUUID().replaceAll("-", "")}c0ffee00`;
  await installWallet(page, 7);
  await rpc("anvil_impersonateAccount", [owner]);
  await rpc("anvil_setBalance", [owner, "0xde0b6b3a7640000"]);
  await rpc("eth_sendTransaction", [{ from: owner, to: USDC, data: `0xf2fde38b${next.slice(2).toLowerCase().padStart(64, "0")}` }]);
  await rpc("anvil_mine", ["0x3"]);

  await page.goto("/watches");
  await connect(page);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Watch contract" })).toBeVisible();
  const created = await page.evaluate(async (data) => (await fetch("/api/watches", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) })).status, { chainId: 46630, address: USDC, skillId: "token-core", intervalMinutes: 60, webhookUrl: process.env.WEBHOOK_URL ?? "https://hooks.invalid/antproof" });
  expect(created).toBe(201);

  type Watches = { watches: { deliveries: { attempts: number; statusCode: number | null; payload: { changes: { field: string; after: string }[] } }[] }[] };
  let delivery: Watches["watches"][number]["deliveries"][number] | undefined;
  await expect.poll(async () => {
    delivery = (await page.evaluate(async () => (await (await fetch("/api/watches")).json()) as Watches)).watches[0]?.deliveries[0];
    return delivery?.attempts ?? 0;
  }, { timeout: 45_000 }).toBeGreaterThan(0);
  expect(JSON.stringify(delivery!.payload.changes).toLowerCase()).toContain(next.toLowerCase());

  const [after] = await seeded();
  const compared = await page.request.get(`/api/v1/compare?before=${before!.id}&after=${after!.id}`);
  expect((await compared.text()).toLowerCase()).toContain(next.toLowerCase());
});

test("matches published source with the exact GitHub commit", async ({ request }) => {
  const statuses = async (commit: string) => {
    const { id } = await (await request.post("/api/v1/imports", { data: { chainId: 46630, address: "0x7943e237c7F95DA44E0301572D358911207852Fa", repository: "OffchainLabs/token-bridge-contracts", commit } })).json();
    let job: { status: string; matched: number; total: number } | undefined;
    await expect.poll(async () => (job = (await (await request.get(`/api/v1/imports?id=${id}`)).json()).import)?.status, { timeout: 45_000 }).toBe("DONE");
    return job!;
  };
  const [right, wrong] = await Promise.all([statuses("5bdf33259d2d9ae52ddc69bc5a9cbc558c4c40c7"), statuses("31f9b8034924ee6f328840f4ac4f8c3d26b047a1")]);
  expect(right.matched).toBe(right.total);
  expect(wrong.matched).toBeLessThan(wrong.total);
});

test("names the events a quiet contract emitted and keeps the network report on one chain", async ({ page }) => {
  // The mainnet registry: skills were published through it, so its event list carries SkillPublished.
  await page.goto("/explore?chain=4663&q=0x0D01810d28aE44081bD33297b55955A23d09FC3a");
  await expect(page.getByRole("heading", { name: "Recent events" })).toBeVisible();
  await expect(page.getByText("SkillPublished").first()).toBeVisible();
  await page.goto("/network?chain=46630");
  await expect(page.getByText(/grouped by what their latest recompile showed/)).toContainText("Robinhood Testnet");
  await expect(page.getByText("Launched by a Pons factory")).toHaveCount(0);
});
