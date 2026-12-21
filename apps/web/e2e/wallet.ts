import { expect, type Page } from "@playwright/test";

const NODE = process.env.NODE_URL ?? "http://127.0.0.1:8547";

export async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(NODE, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const body = (await response.json()) as { result: T; error?: { message: string } };
  if (body.error) throw new Error(body.error.message);
  return body.result;
}

// An injected wallet backed by one of the unlocked accounts of the local node.
export async function installWallet(page: Page, index: number): Promise<string> {
  const account = (await rpc<string[]>("eth_accounts"))[index]!;
  await page.exposeFunction("nodeRpc", async (method: string, params: unknown[]) => {
    const result = await rpc(method, params);
    // The indexer waits for confirmations, and an idle local node makes no blocks.
    if (method === "eth_sendTransaction") await rpc("anvil_mine", ["0x5"]);
    return result;
  });
  await page.addInitScript((address) => {
    const send = (window as unknown as { nodeRpc: (m: string, p: unknown[]) => Promise<unknown> }).nodeRpc;
    let approved = false;
    const request = async ({ method, params = [] }: { method: string; params?: unknown[] }) => {
      if (method === "eth_requestAccounts") approved = true;
      if (method === "eth_requestAccounts" || method === "eth_accounts") return approved ? [address] : [];
      if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") return null;
      if (method === "wallet_requestPermissions" || method === "wallet_getPermissions") return [{ parentCapability: "eth_accounts" }];
      return send(method, params);
    };
    Object.assign(window, { ethereum: { isMetaMask: false, request, on: () => {}, removeListener: () => {} } });
  }, account);
  return account;
}

export async function connect(page: Page): Promise<void> {
  await page.getByRole("banner").getByRole("button", { name: "Connect" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Browser Wallet/i }).click();
  await expect(page.getByRole("banner").getByText(/0x[0-9a-fA-F]{2}…/)).toBeVisible({ timeout: 10_000 });
}
