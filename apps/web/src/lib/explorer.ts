import "server-only";
import { chains, type ChainId } from "@antproof/engine/client";
import { antProofRecorderAbi, antProofRegistryAbi, antProofTimelockAbi } from "@antproof/protocol";
import { erc20Abi, formatEther, formatUnits, isAddress, isHash, parseAbi, parseAbiItem, toEventSelector, type Abi, type Address, type Hex } from "viem";
import { getServer } from "./server";

const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
// Public nodes answer at most 100,000 blocks per log query.
const TRANSFER_WINDOW = 99_999n;
// About seven days of Robinhood Chain blocks (100,000 blocks take a little over three hours).
const EVENT_WINDOW = 5_000_000n;
// Names for the events a contract emits: ours, plus the OpenZeppelin control events most contracts share.
const COMMON = parseAbi([
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
  "event OwnershipTransferred(address indexed previousOwner, address indexed newOwner)",
  "event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner)",
  "event Upgraded(address indexed implementation)",
  "event AdminChanged(address previousAdmin, address newAdmin)",
  "event BeaconUpgraded(address indexed beacon)",
  "event Paused(address account)",
  "event Unpaused(address account)",
  "event ApprovalForAll(address indexed owner, address indexed operator, bool approved)",
  "event TransferSingle(address indexed operator, address indexed from, address indexed to, uint256 id, uint256 value)",
  "event TransferBatch(address indexed operator, address indexed from, address indexed to, uint256[] ids, uint256[] values)",
]);
const EVENT_NAMES = new Map(([TRANSFER, ...COMMON, ...antProofRecorderAbi, ...antProofRegistryAbi, ...antProofTimelockAbi] as Abi).flatMap((item) => (item.type === "event" ? [[toEventSelector(item), item.name] as const] : [])));
export const eventName = (topic0: Hex | undefined) => (topic0 && EVENT_NAMES.get(topic0)) ?? (topic0 ? `Event ${topic0.slice(0, 10)}` : "Anonymous event");
const amount = (value: bigint, decimals: number) => Number(formatUnits(value, decimals)).toLocaleString("en-US", { maximumSignificantDigits: 6 });

export type Found =
  | { kind: "block"; data: Awaited<ReturnType<typeof readBlock>> }
  | { kind: "tx"; data: NonNullable<Awaited<ReturnType<typeof readTx>>> }
  | { kind: "address"; data: Awaited<ReturnType<typeof readAddress>> }
  | { kind: "none" };

export async function latestBlocks(chainId: ChainId, take = 8) {
  const client = getServer().targets[chainId];
  const head = await client.getBlockNumber();
  const blocks = await Promise.all(Array.from({ length: take }, (_, i) => client.getBlock({ blockNumber: head - BigInt(i) })));
  return blocks.map((b) => ({ number: b.number.toString(), at: new Date(Number(b.timestamp) * 1000).toISOString(), txs: b.transactions.length, gas: Number(b.gasUsed) }));
}

async function readBlock(chainId: ChainId, blockNumber: bigint) {
  const block = await getServer().targets[chainId].getBlock({ blockNumber, includeTransactions: true });
  return { number: block.number.toString(), hash: block.hash, at: new Date(Number(block.timestamp) * 1000), gasUsed: block.gasUsed, baseFeeGwei: Number(block.baseFeePerGas ?? 0n) / 1e9, total: block.transactions.length, txs: block.transactions.slice(0, 50).map((t) => ({ hash: t.hash, from: t.from, to: t.to, value: t.value ? formatEther(t.value) : null })) };
}

async function readTx(chainId: ChainId, hash: Hex) {
  const client = getServer().targets[chainId];
  const [tx, receipt] = await Promise.all([client.getTransaction({ hash }).catch(() => null), client.getTransactionReceipt({ hash }).catch(() => null)]);
  if (!tx || !receipt) return null;
  const block = await client.getBlock({ blockNumber: receipt.blockNumber });
  return { hash, from: tx.from, to: tx.to, created: receipt.contractAddress ?? null, ok: receipt.status === "success", block: receipt.blockNumber.toString(), at: new Date(Number(block.timestamp) * 1000), value: tx.value ? formatEther(tx.value) : null, gasUsed: receipt.gasUsed, fee: formatEther(receipt.gasUsed * receipt.effectiveGasPrice), method: tx.input.length >= 10 ? tx.input.slice(0, 10) : null, contracts: [...new Set(receipt.logs.map((l) => l.address))].slice(0, 12), events: receipt.logs.length };
}

async function readAddress(chainId: ChainId, address: Address) {
  const { targets, db } = getServer();
  const client = targets[chainId];
  const [balance, nonce, code, head, check] = await Promise.all([client.getBalance({ address }), client.getTransactionCount({ address }), client.getCode({ address }), client.getBlockNumber(), db.analysis.findFirst({ where: { chainId, address, status: "DONE" }, orderBy: { finishedAt: "desc" }, select: { id: true, passCount: true, failCount: true, unknownCount: true, errorCount: true, sourceStatus: true } })]);
  const read = async <T,>(work: Promise<T>) => work.catch(() => null);
  const token = code ? { symbol: await read(client.readContract({ address, abi: erc20Abi, functionName: "symbol" })), name: await read(client.readContract({ address, abi: erc20Abi, functionName: "name" })), decimals: await read(client.readContract({ address, abi: erc20Abi, functionName: "decimals" })), supply: await read(client.readContract({ address, abi: erc20Abi, functionName: "totalSupply" })) } : null;
  const isToken = !!token && token.decimals !== null && token.supply !== null;
  const fromBlock = head > TRANSFER_WINDOW ? head - TRANSFER_WINDOW : 0n;
  const logs = isToken ? await read(client.getLogs({ address, event: TRANSFER, fromBlock, toBlock: head })) : null;
  // Tokens show transfers; any other contract shows whatever it emitted in the same window.
  // Quiet contracts need a long look back: a week of blocks first, and the node's 100,000-block limit if it refuses that.
  const weekFrom = head > EVENT_WINDOW ? head - EVENT_WINDOW : 0n;
  const week = code && !isToken ? await read(client.getLogs({ address, fromBlock: weekFrom, toBlock: head })) : null;
  const emitted = week ?? (code && !isToken ? await read(client.getLogs({ address, fromBlock, toBlock: head })) : null);
  return {
    address, balance: balance ? formatEther(balance) : null, nonce, codeBytes: code ? (code.length - 2) / 2 : 0, check,
    token: isToken ? { symbol: token.symbol ?? "Token", name: token.name, supply: token.supply ? amount(token.supply, token.decimals!) : null } : null,
    transfers: (logs ?? []).slice(-12).reverse().map((l) => ({ hash: l.transactionHash, block: l.blockNumber.toString(), from: l.args.from!, to: l.args.to!, amount: l.args.value ? amount(l.args.value, token!.decimals!) : null })),
    transferCount: logs?.length ?? 0,
    events: (emitted ?? []).slice(-12).reverse().map((l) => ({ hash: l.transactionHash!, block: l.blockNumber!.toString(), name: eventName(l.topics[0]) })),
    eventCount: emitted?.length ?? 0,
    eventSpan: week ? "in the last week" : "in the last 100,000 blocks",
  };
}

export async function lookup(chainId: ChainId, q: string): Promise<Found> {
  const text = q.trim().replace(/,/g, "");
  if (/^\d{1,12}$/.test(text)) return readBlock(chainId, BigInt(text)).then((data): Found => ({ kind: "block", data })).catch((): Found => ({ kind: "none" }));
  if (isHash(text)) {
    const data = await readTx(chainId, text);
    return data ? { kind: "tx", data } : { kind: "none" };
  }
  if (isAddress(text, { strict: false })) return { kind: "address", data: await readAddress(chainId, text) };
  return { kind: "none" };
}
export const explorerUrl = (chainId: ChainId) => chains[chainId].blockExplorers.default.url;
