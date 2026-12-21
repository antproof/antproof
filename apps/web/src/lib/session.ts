import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAddress, type Address } from "viem";
import { parseSiweMessage } from "viem/siwe";
import { env } from "./env";
import { HttpError } from "./http";
import { getServer } from "./server";

const SESSION = "antproof_session";
const NONCE = "antproof_nonce";
const SESSION_SECONDS = 7 * 86_400;
const NONCE_SECONDS = 600;

const sign = (value: string) => createHmac("sha256", env().SESSION_SECRET).update(value).digest("base64url");
const seal = (kind: string, value: string, seconds: number) => {
  const body = `${kind}.${value}.${Math.floor(Date.now() / 1000) + seconds}`;
  return `${body}.${sign(body)}`;
};

function open(kind: string, token: string | undefined): string | null {
  const [k, value, expires, signature] = token?.split(".") ?? [];
  if (!k || !value || !expires || !signature || k !== kind) return null;
  const expected = Buffer.from(sign(`${k}.${value}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Number(expires) > Date.now() / 1000 ? value : null;
}

const options = (maxAge: number) => ({ httpOnly: true, sameSite: "strict" as const, secure: env().PUBLIC_URL.startsWith("https://"), path: "/", maxAge });

export async function createNonce(): Promise<string> {
  const nonce = randomBytes(16).toString("hex");
  (await cookies()).set(NONCE, seal("nonce", nonce, NONCE_SECONDS), options(NONCE_SECONDS));
  return nonce;
}

export async function signIn(message: string, signature: `0x${string}`): Promise<Address> {
  const jar = await cookies();
  const nonce = open("nonce", jar.get(NONCE)?.value);
  const parsed = parseSiweMessage(message);
  const { client, deployment } = getServer();
  if (!nonce || !parsed.address || parsed.chainId !== deployment.chainId || parsed.uri !== env().PUBLIC_URL) throw new HttpError(401, "The sign-in request expired. Try again.");
  const valid = await client.verifySiweMessage({ message, signature, nonce, domain: new URL(env().PUBLIC_URL).host });
  if (!valid) throw new HttpError(401, "The signature does not match this wallet.");
  const address = getAddress(parsed.address);
  jar.delete(NONCE);
  jar.set(SESSION, seal("session", address, SESSION_SECONDS), options(SESSION_SECONDS));
  return address;
}

export const currentUser = async (): Promise<Address | null> => open("session", (await cookies()).get(SESSION)?.value) as Address | null;

export async function requireUser(): Promise<Address> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "Sign in with your wallet first.");
  return user;
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION);
}
