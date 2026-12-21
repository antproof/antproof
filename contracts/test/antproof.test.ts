import assert from "node:assert/strict";
import { describe, it } from "node:test";
import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades/viem";
import { encodeFunctionData, keccak256, stringToHex, toHex, zeroAddress, zeroHash, type Hex } from "viem";

const connection = await hre.network.create();
const { viem, networkHelpers } = connection;
const api = await upgrades(hre, connection);
const DELAY = 3600n;
const SKILL_HASH = keccak256(stringToHex("skill content"));

const proofTypes = {
  Proof: [
    { name: "submitter", type: "address" },
    { name: "target", type: "address" },
    { name: "targetChainId", type: "uint64" },
    { name: "inspectedBlock", type: "uint64" },
    { name: "skillKey", type: "bytes32" },
    { name: "skillHash", type: "bytes32" },
    { name: "analyzer", type: "bytes32" },
    { name: "sourceHash", type: "bytes32" },
    { name: "runtimeHash", type: "bytes32" },
    { name: "resultDigest", type: "bytes32" },
    { name: "verdicts", type: "uint40" },
    { name: "deadline", type: "uint64" },
  ],
} as const;

async function deploy() {
  const [deployer, attester, user, stranger] = await viem.getWalletClients();
  const timelock = await viem.deployContract("AntProofTimelock", [DELAY, [deployer!.account.address], [deployer!.account.address]]);
  const registry = await api.deployProxy("AntProofRegistry", [timelock.address, deployer!.account.address], { kind: "uups" });
  const recorder = await api.deployProxy("AntProofRecorder", [timelock.address, attester!.account.address, registry.address], { kind: "uups" });
  const reg = await viem.getContractAt("AntProofRegistry", registry.address);
  const rec = await viem.getContractAt("AntProofRecorder", recorder.address);
  await reg.write.publishSkill(["pons-token", "1.0.0", SKILL_HASH]);
  const skillKey = await reg.read.skillKey(["pons-token", "1.0.0"]);
  const proof = {
    target: "0x00000000000000000000000000000000000000AA" as Hex,
    targetChainId: 46630n,
    inspectedBlock: 100n,
    skillKey,
    skillHash: SKILL_HASH,
    analyzer: toHex("1.0.0", { size: 32 }),
    sourceHash: zeroHash,
    runtimeHash: keccak256("0x01"),
    resultDigest: keccak256("0x02"),
    verdicts: Number(0x0501020000n),
  };
  const client = await viem.getPublicClient();
  const sign = async (signer: typeof attester, submitter: Hex, deadline: bigint, p = proof) =>
    signer!.signTypedData({
      domain: { name: "AntProofRecorder", version: "1", chainId: await client.getChainId(), verifyingContract: rec.address },
      types: proofTypes,
      primaryType: "Proof",
      message: { ...p, submitter, deadline },
    });
  const deadline = BigInt(await networkHelpers.time.latest()) + 600n;
  return { deployer: deployer!, attester: attester!, user: user!, stranger: stranger!, timelock, reg, rec, proof, sign, deadline, skillKey };
}

describe("AntProofRegistry", () => {
  it("publishes a version once and keeps its hash", async () => {
    const { reg, skillKey } = await networkHelpers.loadFixture(deploy);
    assert.equal((await reg.read.getSkill([skillKey])).contentHash, SKILL_HASH);
    await viem.assertions.revertWithCustomError(reg.write.publishSkill(["pons-token", "1.0.0", keccak256("0x09")]), reg, "SkillAlreadyPublished");
    await viem.assertions.revertWithCustomError(reg.write.publishSkill(["x", "1.0.0", zeroHash]), reg, "EmptyHash");
    await viem.assertions.revertWithCustomError(reg.write.setSkillStatus([zeroHash, true]), reg, "SkillNotFound");
  });

  it("rejects callers without the publisher role", async () => {
    const { reg, stranger, skillKey } = await networkHelpers.loadFixture(deploy);
    const opts = { account: stranger.account };
    await viem.assertions.revertWithCustomError(reg.write.publishSkill(["x", "1.0.0", SKILL_HASH], opts), reg, "AccessControlUnauthorizedAccount");
    await viem.assertions.revertWithCustomError(reg.write.setSkillStatus([skillKey, false], opts), reg, "AccessControlUnauthorizedAccount");
  });
});

describe("AntProofRecorder", () => {
  it("records an official proof signed for the caller", async () => {
    const { rec, proof, sign, attester, user, deadline } = await networkHelpers.loadFixture(deploy);
    const signature = await sign(attester, user.account.address, deadline);
    await rec.write.recordOfficial([proof, deadline, signature], { account: user.account });
    const id = await rec.read.latestOfficial([46630n, proof.target]);
    const entry = await rec.read.getProof([id]);
    assert.equal(entry.label, 1);
    assert.equal(entry.submitter.toLowerCase(), user.account.address.toLowerCase());
    assert.equal(entry.resultDigest, proof.resultDigest);
    await viem.assertions.revertWithCustomError(rec.write.recordOfficial([proof, deadline, signature], { account: user.account }), rec, "AlreadyRecorded");
  });

  it("rejects a borrowed, tampered, foreign or expired signature", async () => {
    const { rec, proof, sign, attester, user, stranger, deadline } = await networkHelpers.loadFixture(deploy);
    const signature = await sign(attester, user.account.address, deadline);
    await viem.assertions.revertWithCustomError(rec.write.recordOfficial([proof, deadline, signature], { account: stranger.account }), rec, "InvalidAttester");
    await viem.assertions.revertWithCustomError(rec.write.recordOfficial([{ ...proof, verdicts: 1 }, deadline, signature], { account: user.account }), rec, "InvalidAttester");
    const foreign = await sign(stranger, user.account.address, deadline);
    await viem.assertions.revertWithCustomError(rec.write.recordOfficial([proof, deadline, foreign], { account: user.account }), rec, "InvalidAttester");
    await networkHelpers.time.increaseTo(deadline + 1n);
    await viem.assertions.revertWithCustomError(rec.write.recordOfficial([proof, deadline, signature], { account: user.account }), rec, "SignatureExpired");
  });

  it("stops official proofs once a skill version is retired", async () => {
    const { rec, reg, proof, sign, attester, user, deadline, skillKey } = await networkHelpers.loadFixture(deploy);
    await reg.write.setSkillStatus([skillKey, false]);
    const signature = await sign(attester, user.account.address, deadline);
    await viem.assertions.revertWithCustomError(rec.write.recordOfficial([proof, deadline, signature], { account: user.account }), rec, "SkillNotActive");
  });

  it("labels open submissions as community and never as latest official", async () => {
    const { rec, proof, user, stranger } = await networkHelpers.loadFixture(deploy);
    await rec.write.recordCommunity([proof], { account: user.account });
    await rec.write.recordCommunity([proof], { account: stranger.account });
    assert.equal(await rec.read.proofCount(), 2n);
    assert.equal(await rec.read.latestOfficial([46630n, proof.target]), zeroHash);
    await viem.assertions.revertWithCustomError(rec.write.recordCommunity([{ ...proof, target: zeroAddress }]), rec, "InvalidProof");
    await viem.assertions.revertWithCustomError(rec.write.recordCommunity([{ ...proof, resultDigest: zeroHash }]), rec, "InvalidProof");
  });

  it("emits agent receipts", async () => {
    const { rec } = await networkHelpers.loadFixture(deploy);
    await viem.assertions.emit(rec.write.recordReceipt([SKILL_HASH, keccak256("0x02"), toHex("run_rule_check", { size: 32 })]), rec, "ReceiptRecorded");
  });
});

describe("Upgrades", () => {
  it("locks initializers on proxies and implementations", async () => {
    const { rec, reg, stranger } = await networkHelpers.loadFixture(deploy);
    const impl = await viem.deployContract("AntProofRecorder");
    const args = [stranger.account.address, stranger.account.address, reg.address] as const;
    await viem.assertions.revertWithCustomError(rec.write.initialize(args), rec, "InvalidInitialization");
    await viem.assertions.revertWithCustomError(impl.write.initialize(args), impl, "InvalidInitialization");
  });

  it("accepts a compatible layout and rejects an incompatible one", async () => {
    await api.validateUpgrade("AntProofRecorder", "RecorderUpgradeMock", { kind: "uups" });
    await assert.rejects(api.validateUpgrade("AntProofRecorder", "BadLayoutMock", { kind: "uups" }));
  });

  it("upgrades only through the timelock after the delay, keeping state", async () => {
    const { rec, proof, timelock, deployer, user } = await networkHelpers.loadFixture(deploy);
    await rec.write.recordCommunity([proof], { account: user.account });
    const next = await viem.deployContract("RecorderUpgradeMock");
    await viem.assertions.revertWithCustomError(rec.write.upgradeToAndCall([next.address, "0x"], { account: deployer.account }), rec, "AccessControlUnauthorizedAccount");
    const data = encodeFunctionData({ abi: rec.abi, functionName: "upgradeToAndCall", args: [next.address, "0x"] });
    const op = [rec.address, 0n, data, zeroHash, zeroHash] as const;
    await timelock.write.schedule([...op, DELAY]);
    await viem.assertions.revertWithCustomError(timelock.write.execute([...op]), timelock, "TimelockUnexpectedOperationState");
    await networkHelpers.time.increase(DELAY);
    await timelock.write.execute([...op]);
    const upgraded = await viem.getContractAt("RecorderUpgradeMock", rec.address);
    assert.equal(await upgraded.read.version(), 2n);
    assert.equal(await upgraded.read.proofCount(), 1n);
  });
});
