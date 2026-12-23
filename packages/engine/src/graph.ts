import type { AstNode, CompileOutput } from "./compiler.ts";

export type Guard = { kind: "owner" | "role" | "sender" | "none"; detail: string };
export type StateWrite = { name: string; type: string; increases: boolean; decreases: boolean };
export type EntryPoint = {
  name: string;
  signature: string;
  guard: Guard;
  reaches: string[];
  writes: StateWrite[];
  reads: { name: string; type: string }[];
  movesValue: boolean;
};
export type ContractGraph = { contract: string; entryPoints: EntryPoint[] };

type Facts = { calls: Set<AstNode>; writes: Map<string, StateWrite>; reads: Map<string, { name: string; type: string }>; movesValue: boolean; senderCheck: boolean; reached: Set<string> };

const isNode = (v: unknown): v is AstNode => typeof v === "object" && v !== null && "nodeType" in v;
const children = (node: AstNode): AstNode[] => Object.values(node).flatMap((v) => (Array.isArray(v) ? v.filter(isNode) : isNode(v) ? [v] : []));
const typeOf = (node: AstNode): string => (node.typeDescriptions as { typeString?: string } | undefined)?.typeString ?? "";
const params = (fn: AstNode): AstNode[] => ((fn.parameters as { parameters?: AstNode[] } | undefined)?.parameters ?? []);
const plainType = (type: string) => type.replace(/ (storage|memory|calldata)( ref| pointer)?/g, "").replace(/^(contract|struct|enum) /, "");
const keyOf = (fn: AstNode) => `${(fn.name as string) || ((fn.kind as string | undefined) ?? "fallback")}(${params(fn).map((p) => plainType(typeOf(p))).join(",")})`;

function* walk(node: AstNode): Generator<AstNode> {
  yield node;
  for (const child of children(node)) yield* walk(child);
}

export function buildGraph(output: CompileOutput, path: string, contractName: string): ContractGraph | null {
  const nodes = new Map<number, AstNode>();
  for (const source of Object.values(output.sources ?? {})) if (source.ast) for (const node of walk(source.ast)) if (typeof node.id === "number") nodes.set(node.id, node);
  const root = output.sources?.[path]?.ast;
  const contract = root && [...walk(root)].find((n) => n.nodeType === "ContractDefinition" && n.name === contractName);
  if (!contract) return null;

  const linearized = (contract.linearizedBaseContracts as number[]).map((id) => nodes.get(id)).filter((n): n is AstNode => !!n);
  const resolved = new Map<string, AstNode>();
  const modifiers = new Map<string, AstNode>();
  const stateVars = new Map<number, AstNode>();
  for (const base of linearized) {
    for (const node of children(base)) {
      if (node.nodeType === "FunctionDefinition" && node.body && !resolved.has(keyOf(node))) resolved.set(keyOf(node), node);
      if (node.nodeType === "ModifierDefinition" && !modifiers.has(node.name as string)) modifiers.set(node.name as string, node);
      if (node.nodeType === "VariableDeclaration" && node.stateVariable) stateVars.set(node.id, node);
    }
  }

  const collect = (entry: AstNode): Facts => {
    const facts: Facts = { calls: new Set(), writes: new Map(), reads: new Map(), movesValue: false, senderCheck: false, reached: new Set() };
    const queue: AstNode[] = [entry];
    const senderAliases = new Set<string>(["_msgSender", "msgSender"]);
    while (queue.length) {
      const fn = queue.pop()!;
      if (facts.calls.has(fn)) continue;
      facts.calls.add(fn);
      if (fn !== entry && fn.name) facts.reached.add(fn.name as string);
      for (const node of walk(fn)) {
        if (node.nodeType === "ModifierInvocation") {
          const modifier = modifiers.get(((node.modifierName as AstNode).name as string) ?? "");
          if (modifier) queue.push(modifier);
        }
        if (node.nodeType === "FunctionCall") {
          const callee = node.expression as AstNode;
          const target = nodes.get(callee.referencedDeclaration as number);
          if (target?.nodeType === "FunctionDefinition") {
            const isSuper = callee.nodeType === "MemberAccess" && ((callee.expression as AstNode).name as string) === "super";
            const isExternal = typeOf(callee.nodeType === "MemberAccess" ? (callee.expression as AstNode) : callee).startsWith("contract ") && !isSuper;
            if (!isExternal) queue.push(isSuper ? target : (resolved.get(keyOf(target)) ?? target));
          }
          const member = callee.nodeType === "MemberAccess" ? (callee.memberName as string) : callee.nodeType === "FunctionCallOptions" ? ((callee.expression as AstNode).memberName as string) : "";
          const self = callee.nodeType === "MemberAccess" ? typeOf(callee.expression as AstNode) : "";
          if (callee.nodeType === "FunctionCallOptions" && member === "call") facts.movesValue = true;
          if (["sendValue", "safeTransfer", "safeTransferETH", "safeTransferFrom", "forceSafeTransfer"].includes(member)) facts.movesValue = true;
          if (["transfer", "send"].includes(member) && /^(address|contract)/.test(self)) facts.movesValue = true;
        }
        if (node.nodeType === "Assignment") note(node.leftHandSide as AstNode, facts, direction(node));
        if (node.nodeType === "UnaryOperation" && ["++", "--", "delete"].includes(node.operator as string)) note(node.subExpression as AstNode, facts, { up: node.operator === "++", down: node.operator !== "++" });
        if (node.nodeType === "Identifier") {
          const variable = stateVars.get(node.referencedDeclaration as number);
          if (variable) facts.reads.set(variable.name as string, { name: variable.name as string, type: typeOf(variable) });
        }
        if (node.nodeType === "MemberAccess" && isStorageStruct(node)) facts.reads.set(node.memberName as string, { name: node.memberName as string, type: typeOf(node) });
        if (node.nodeType === "BinaryOperation" && ["==", "!="].includes(node.operator as string) && [node.leftExpression, node.rightExpression].some((side) => mentionsSender(side as AstNode, senderAliases))) facts.senderCheck = true;
        if (node.nodeType === "IndexAccess" && typeOf(node) === "bool" && mentionsSender(node.indexExpression as AstNode, senderAliases)) facts.senderCheck = true;
      }
    }
    return facts;
  };

  const note = (target: AstNode, facts: Facts, { up, down }: Direction) => {
    const save = (name: string, type: string) => {
      const known = facts.writes.get(name);
      facts.writes.set(name, { name, type, increases: up || (known?.increases ?? false), decreases: down || (known?.decreases ?? false) });
    };
    let node: AstNode | undefined = target;
    while (node && node.nodeType !== "Identifier") {
      if (node.nodeType === "MemberAccess" && isStorageStruct(node)) return save(node.memberName as string, typeOf(node));
      node = (node.baseExpression ?? node.expression) as AstNode | undefined;
    }
    const variable = node && stateVars.get(node.referencedDeclaration as number);
    if (variable) save(variable.name as string, typeOf(variable));
  };

  const entryPoints: EntryPoint[] = [];
  for (const fn of resolved.values()) {
    const isFunction = !fn.kind || ["function", "receive", "fallback"].includes(fn.kind as string);
    if (!isFunction || fn.isConstructor || !["external", "public"].includes(fn.visibility as string)) continue;
    const facts = collect(fn);
    entryPoints.push({
      name: (fn.name as string) || (fn.kind as string) || "fallback",
      signature: keyOf(fn),
      guard: guardOf(fn, facts),
      reaches: [...facts.reached].sort(),
      writes: ["view", "pure"].includes(fn.stateMutability as string) ? [] : [...facts.writes.values()].sort((a, b) => (a.name < b.name ? -1 : 1)),
      reads: [...facts.reads.values()].sort((a, b) => (a.name < b.name ? -1 : 1)),
      movesValue: facts.movesValue,
    });
  }
  return { contract: contractName, entryPoints: entryPoints.sort((a, b) => (a.signature < b.signature ? -1 : 1)) };
}

const isStorageStruct = (node: AstNode) => /^struct .* storage/.test(typeOf(node.expression as AstNode)) && node.referencedDeclaration !== undefined;

const mentionsSender = (node: AstNode, aliases: Set<string>): boolean =>
  [...walk(node)].some((n) => (n.nodeType === "MemberAccess" && n.memberName === "sender" && ((n.expression as AstNode).name as string) === "msg") || (n.nodeType === "Identifier" && aliases.has(n.name as string)));

type Direction = { up: boolean; down: boolean };

function direction(node: AstNode): Direction {
  if (node.operator === "+=") return { up: true, down: false };
  if (node.operator === "-=") return { up: false, down: true };
  if (node.operator !== "=") return { up: false, down: false };
  const right = [...walk(node.rightHandSide as AstNode)];
  const uses = (operator: string, member: string) => right.some((n) => (n.nodeType === "BinaryOperation" && n.operator === operator) || (n.nodeType === "MemberAccess" && n.memberName === member));
  return { up: uses("+", "add"), down: uses("-", "sub") };
}

function guardOf(fn: AstNode, facts: Facts): Guard {
  const names = [...((fn.modifiers as AstNode[] | undefined) ?? []).map((m) => ((m.modifierName as AstNode).name as string) ?? ""), ...facts.reached];
  // ERC-721 _checkAuthorized is a holder approval check, not a privileged gate.
  const role = names.find((n) => /role|authorized|minter|operator|restricted|^auth$|requiresAuth/i.test(n) && !/^(grant|revoke|renounce|_grant|_revoke|_set)/i.test(n) && !/^_(check|is)Authorized$/.test(n));
  const owner = names.find((n) => /onlyOwner|_checkOwner|onlyAdmin|onlyGovernance|onlyGov/i.test(n));
  if (owner) return { kind: "owner", detail: owner };
  if (role) return { kind: "role", detail: role };
  return facts.senderCheck ? { kind: "sender", detail: "compares msg.sender" } : { kind: "none", detail: "open to any caller" };
}
