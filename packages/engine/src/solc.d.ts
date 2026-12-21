declare module "solc/wrapper" {
  export default function wrapper(soljson: unknown): { compile(input: string): string; version(): string };
}
