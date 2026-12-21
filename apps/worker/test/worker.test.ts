import { expect, it, vi } from "vitest";

vi.mock("../src/context.ts", () => ({ db: {}, log: () => {}, errorText: String, targetClients: {} }));
vi.mock("../src/env.ts", () => ({ env: {} }));
const { isPublicAddress } = await import("../src/watches.ts");
const { gitBlobSha } = await import("../src/reviews.ts");

it("blocks webhook targets on private networks", () => {
  for (const address of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "2002:7f00:1::", "not-an-ip"]) expect(isPublicAddress(address), address).toBe(false);
  for (const address of ["1.1.1.1", "8.8.8.8", "2606:4700::1111"]) expect(isPublicAddress(address), address).toBe(true);
});

it("computes the same blob id as git", () => expect(gitBlobSha("hello\n")).toBe("ce013625030ba8dba906f756967f9e9ca394464a"));
