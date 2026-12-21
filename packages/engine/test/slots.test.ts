import { expect, it } from "vitest";
import { keccak256, stringToHex, toFunctionSelector, toHex } from "viem";
import { SELECTOR, SLOTS } from "../src/inspect.ts";

const minusOne = (label: string) => toHex(BigInt(keccak256(stringToHex(label))) - 1n, { size: 32 });

it("uses the published proxy slots and selectors", () => {
  expect(SLOTS.implementation).toBe(minusOne("eip1967.proxy.implementation"));
  expect(SLOTS.admin).toBe(minusOne("eip1967.proxy.admin"));
  expect(SLOTS.beacon).toBe(minusOne("eip1967.proxy.beacon"));
  expect(SLOTS.legacyImplementation).toBe(keccak256(stringToHex("org.zeppelinos.proxy.implementation")));
  expect(SLOTS.proxiable).toBe(keccak256(stringToHex("PROXIABLE")));
  const signatures = { owner: "owner()", getThreshold: "getThreshold()", getMinDelay: "getMinDelay()", hasRole: "hasRole(bytes32,address)", upgradeTo: "upgradeTo(address)", upgradeToAndCall: "upgradeToAndCall(address,bytes)", facets: "facets()" };
  for (const [key, signature] of Object.entries(signatures)) expect(SELECTOR[key as keyof typeof SELECTOR]).toBe(toFunctionSelector(signature));
});
