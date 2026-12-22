export const STAMP_EVENT = "antproof:stamp";
// A stamp with detail comes from the check form: the hero prints a slip for that address.
export type StampDetail = { address: string; network: string; pack: string };
export const stamp = (detail?: StampDetail) => window.dispatchEvent(new CustomEvent(STAMP_EVENT, { detail }));
