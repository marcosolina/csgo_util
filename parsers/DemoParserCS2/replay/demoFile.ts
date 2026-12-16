import { closeSync, openSync, readSync } from "fs";

export type DemoKind = "cs2" | "csgo" | "unknown";

/** The first 8 bytes of a demo say which game recorded it (dem-manager's DemFileFormatChecker does the same). */
export function demoKind(path: string): DemoKind {
  const fd = openSync(path, "r");
  try {
    const head = Buffer.alloc(8);
    const read = readSync(fd, head, 0, 8, 0);
    const magic = head.subarray(0, read).toString("latin1");
    if (magic === "PBDEMS2\0") return "cs2";
    if (magic === "HL2DEMO\0") return "csgo";
    return "unknown";
  } finally {
    closeSync(fd);
  }
}

/** demoparser2 gives the patch as a string; null when it is missing or not a number. */
export function patchNumber(value: unknown): number | null {
  const n = Number(value);
  return value === undefined || value === null || value === "" || Number.isNaN(n) ? null : n;
}

/**
 * The header's `addons`: the Workshop item the server loaded (an id such as "3070563536"), or a map name for
 * a few community maps, as the header gives it with the spaces around it trimmed; null when there is none. It is not always the map's own
 * item: official maps were played with another item loaded.
 */
export function addonsOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text === "" ? null : text;
}
