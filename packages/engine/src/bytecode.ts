import { getAddress, hexToBytes, keccak256, size, slice, type Address, type Hex } from "viem";

const PUSH1 = 0x60;
const PUSH32 = 0x7f;
// STOP, JUMP, RETURN, REVERT, INVALID, SELFDESTRUCT
const HALTS = new Set([0x00, 0x56, 0xf3, 0xfd, 0xfe, 0xff]);

export type BytecodeFacts = { selectors: Set<string>; hasDelegatecall: boolean; hasSelfdestruct: boolean; hasCallcode: boolean };

export function readBytecode(code: Hex): BytecodeFacts {
  const bytes = hexToBytes(splitMetadata(code).code);
  const facts: BytecodeFacts = { selectors: new Set(), hasDelegatecall: false, hasSelfdestruct: false, hasCallcode: false };
  // Bytes after a halting opcode and before the next JUMPDEST can never execute: they are data, not code.
  let reachable = true;
  for (let i = 0; i < bytes.length; i++) {
    const op = bytes[i]!;
    if (op === 0x5b) reachable = true;
    if (reachable && op === 0xf4) facts.hasDelegatecall = true;
    if (reachable && op === 0xf2) facts.hasCallcode = true;
    if (reachable && op === 0xff) facts.hasSelfdestruct = true;
    if (HALTS.has(op)) reachable = false;
    if (op < PUSH1 || op > PUSH32) continue;
    const width = op - PUSH1 + 1;
    if (width <= 4 && isSelectorCompare(bytes, i + 1 + width)) {
      facts.selectors.add(`0x${Buffer.from(bytes.subarray(i + 1, i + 1 + width)).toString("hex").padStart(8, "0")}`);
    }
    i += width;
  }
  return facts;
}

// A dispatcher compares the selector with EQ, GT, LT, SUB or XOR within a few opcodes of the PUSH.
function isSelectorCompare(bytes: Uint8Array, at: number): boolean {
  for (let j = at; j < Math.min(at + 3, bytes.length); j++) {
    if (bytes[j] === 0x14 || bytes[j] === 0x11 || bytes[j] === 0x10 || bytes[j] === 0x03 || bytes[j] === 0x18) return true;
    if (bytes[j]! < 0x80 || bytes[j]! > 0x9f) return false;
  }
  return false;
}

export function splitMetadata(code: Hex): { code: Hex; metadata: Hex } {
  const total = size(code);
  if (total < 4) return { code, metadata: "0x" };
  const length = Number(BigInt(slice(code, total - 2))) + 2;
  if (length >= total || length < 12) return { code, metadata: "0x" };
  const metadata = slice(code, total - length);
  const marker = parseInt(metadata.slice(2, 4), 16);
  if (marker < 0xa1 || marker > 0xa4) return { code, metadata: "0x" };
  return { code: slice(code, 0, total - length), metadata };
}

const MINIMAL_PROXIES = [
  /^0x363d3d373d3d3d363d73([0-9a-f]{40})5af43d82803e903d91602b57fd5bf3/,
  /^0x3d3d3d3d363d3d37363d73([0-9a-f]{40})5af43d3d93803e602a57fd5bf3/,
  /^0x363d3d373d3d363d7f(?:[0-9a-f]{24})([0-9a-f]{40})5af43d/,
  /^0x36602c57343d527f/,
  /^0x366000600037611000600036600073([0-9a-f]{40})5af4/,
];

export function minimalProxyTarget(code: Hex): Address | null {
  for (const pattern of MINIMAL_PROXIES) {
    const match = pattern.exec(code.toLowerCase());
    if (match?.[1]) return getAddress(`0x${match[1]}`);
  }
  return null;
}

export type ByteRange = { start: number; length: number };

export function maskRanges(code: Hex, ranges: ByteRange[]): Hex {
  const bytes = hexToBytes(code);
  for (const { start, length } of ranges) bytes.fill(0, start, start + length);
  return `0x${Buffer.from(bytes).toString("hex")}`;
}

// Trailing zero bytes are allowed because some deployers pad init code.
const trimZeroPadding = (code: Hex): Hex => code.replace(/(00)+$/, "") as Hex;

export function compareCode(compiled: Hex, deployed: Hex, immutables: ByteRange[] = []): "exact" | "code" | "none" {
  const a = maskRanges(compiled, immutables);
  const b = maskRanges(deployed, immutables);
  if (a === b || trimZeroPadding(a) === trimZeroPadding(b)) return "exact";
  const left = splitMetadata(a);
  const right = splitMetadata(b);
  return left.metadata !== "0x" && left.code === right.code ? "code" : "none";
}

export const codeHash = (code: Hex | undefined): Hex => keccak256(code ?? "0x");
