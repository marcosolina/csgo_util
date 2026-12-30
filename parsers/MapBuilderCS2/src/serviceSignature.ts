// How our programs recognise each other: server-helper answers to them alone. A call carries the time and a signature of
// it made with a key that only they have (IXIGO_SECURITY_KEYS, separated by commas), never the key. The same as
// ServiceSignature.java in libs/IxigoLibrary: change them together.
import { createHmac } from "node:crypto";

export const HEADER = "x-ixigo-signature";

/** The header of a call made now; none without a key, as when the builder is run by hand against a server-helper on a PC */
export function signedNow(keys = process.env.IXIGO_SECURITY_KEYS ?? "", now = Date.now()): Record<string, string> {
  const all = keys.split(",").map((key) => key.trim()).filter(Boolean);
  if (all.length === 0) return {};
  const seconds = Math.floor(now / 1000);
  return { [HEADER]: [seconds, ...all.map((key) => createHmac("sha256", key).update(`ixigo-service:${seconds}`).digest("hex"))].join(".") };
}
