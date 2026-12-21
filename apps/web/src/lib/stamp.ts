export const STAMP_EVENT = "antproof:stamp";
export const stamp = () => window.dispatchEvent(new Event(STAMP_EVENT));
