import { createHmac } from "node:crypto";
import type { LookupFunction } from "node:net";
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import type { AnalysisResult, FieldChange } from "@antproof/engine";
import { findSkill, resultDigest } from "@antproof/engine";
import { db, errorText, log } from "./context.ts";
import { env } from "./env.ts";

const RETRY_MINUTES = [1, 5, 30, 120, 720];

const blocked = new BlockList();
for (const [network, prefix] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) blocked.addSubnet(network, prefix, "ipv4");

// Only global unicast IPv6 is allowed, which also rejects mapped, loopback and local ranges.
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  return family === 6 && /^[23]/.test(address) && !/^(2001:0?:|2002:|64:ff9b)/i.test(address);
}

export async function scheduleWatches(): Promise<void> {
  const due = await db.watch.findMany({ where: { active: true, nextRunAt: { lte: new Date() } }, take: 20 });
  for (const watch of due) {
    const analysis = await db.analysis.create({ data: { chainId: watch.chainId, address: watch.address, skillId: watch.skillId, skillVersion: findSkill(watch.skillId)?.version ?? "unknown", origin: "WATCH" } });
    await db.watch.update({ where: { id: watch.id }, data: { lastAnalysisId: analysis.id, nextRunAt: new Date(Date.now() + watch.intervalMinutes * 60_000) } });
  }
}

export async function queueWatchEvents(analysisId: string, result: AnalysisResult, changes: FieldChange[]): Promise<void> {
  if (!changes.length) return;
  const watches = await db.watch.findMany({ where: { active: true, webhookUrl: { not: null }, chainId: result.chainId, address: result.target, skillId: result.skill.id } });
  await db.delivery.createMany({
    data: watches.map((watch) => ({
      watchId: watch.id,
      event: "contract.changed",
      payload: { event: "contract.changed", chainId: result.chainId, address: result.target, skill: result.skill.id, block: result.block.number, digest: resultDigest(result), changes, url: `${env.PUBLIC_URL}/check/${analysisId}` },
    })),
  });
}

export async function deliverWebhooks(): Promise<void> {
  const due = await db.delivery.findMany({ where: { deliveredAt: null, nextAttemptAt: { lte: new Date() } }, include: { watch: true }, take: 10 });
  await Promise.all(due.map(async (delivery) => {
    const body = JSON.stringify({ id: delivery.id, ...(delivery.payload as object) });
    let statusCode: number | null = null;
    try {
      statusCode = await post(delivery.watch.webhookUrl!, body, delivery.watch.webhookSecret);
    } catch (error) {
      log("webhook", "attempt failed", { id: delivery.id, error: errorText(error) });
    }
    const ok = statusCode !== null && statusCode >= 200 && statusCode < 300;
    const wait = RETRY_MINUTES[delivery.attempts];
    await db.delivery.update({
      where: { id: delivery.id },
      data: { attempts: { increment: 1 }, statusCode, deliveredAt: ok ? new Date() : null, nextAttemptAt: ok || wait === undefined ? null : new Date(Date.now() + wait * 60_000) },
    });
  }));
}

// The address is validated inside the lookup used by the socket, so DNS cannot change after the check.
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { all: true }).then((addresses) => {
    const bad = addresses.find((a) => !isPublicAddress(a.address));
    if (bad || !addresses[0]) return callback(new Error("Webhook host does not resolve to a public address"), "", 4);
    if (options.all) return (callback as unknown as (e: null, a: typeof addresses) => void)(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  }, (error: NodeJS.ErrnoException) => callback(error, "", 4));
};

function post(url: string, body: string, secret: string): Promise<number> {
  const target = new URL(url);
  if (target.protocol !== "https:" || (isIP(target.hostname.replace(/^\[|\]$/g, "")) && !isPublicAddress(target.hostname.replace(/^\[|\]$/g, "")))) return Promise.reject(new Error("Webhook URL is not allowed"));
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return new Promise((resolve, reject) => {
    const req = request(target, { method: "POST", lookup: guardedLookup, timeout: 10_000, headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), "user-agent": "ANTPROOF-Webhook/1", "x-antproof-timestamp": timestamp, "x-antproof-signature": `sha256=${signature}` } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("timeout", () => req.destroy(new Error("Webhook timed out")));
    req.on("error", reject);
    req.end(body);
  });
}
