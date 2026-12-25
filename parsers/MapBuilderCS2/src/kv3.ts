// Valve's KeyValues3 as Source 2 Viewer prints it: objects, arrays, numbers, texts, and what comes after a
// "resource:" flag. Only what the maps' files hold; binary blobs are read over.

export type Kv = string | number | boolean | null | Kv[] | { [key: string]: Kv };

export function parseKv3(text: string): Kv {
  let i = text.indexOf("-->");
  i = i < 0 ? 0 : i + 3;
  const fail = (what: string): never => {
    throw new Error(`KV3: ${what} at ${i}: ${JSON.stringify(text.slice(i, i + 40))}`);
  };
  const space = () => {
    for (;;) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13 || c === 44) i++;
      else if (c === 47 && text[i + 1] === "/") i = endOf(text.indexOf("\n", i));
      else return;
    }
  };
  const endOf = (at: number) => (at < 0 ? text.length : at);
  const quoted = (): string => {
    if (text.startsWith('"""', i)) {
      const end = text.indexOf('"""', i + 3);
      if (end < 0) fail("an open text");
      const s = text.slice(i + 3, end);
      i = end + 3;
      return s;
    }
    let s = "";
    for (i++; text[i] !== '"'; i++) {
      if (i >= text.length) fail("an open text");
      if (text[i] === "\\") {
        i++;
        s += text[i] === "n" ? "\n" : text[i] === "t" ? "\t" : text[i];
      } else s += text[i];
    }
    i++;
    return s;
  };
  const value = (): Kv => {
    space();
    const c = text[i];
    if (c === "{") {
      i++;
      const o: { [key: string]: Kv } = {};
      for (space(); text[i] !== "}"; space()) {
        const key = text[i] === '"' ? quoted() : word();
        space();
        if (text[i] !== "=") fail(`no = after ${key}`);
        i++;
        o[key] = value();
      }
      i++;
      return o;
    }
    if (c === "[") {
      i++;
      const a: Kv[] = [];
      for (space(); text[i] !== "]"; space()) a.push(value());
      i++;
      return a;
    }
    if (c === "#") {
      i = endOf(text.indexOf("]", i)) + 1;
      return null;
    }
    if (c === '"') return quoted();
    const w = word();
    if (text[i] === ":" ) {
      i++;
      return value();
    }
    if (w === "true") return true;
    if (w === "false") return false;
    if (w === "null") return null;
    const n = Number(w);
    return Number.isNaN(n) ? w : n;
  };
  const word = (): string => {
    const from = i;
    while (i < text.length && !/[\s=,:\[\]{}"]/.test(text[i])) i++;
    if (i === from) fail("nothing to read");
    return text.slice(from, i);
  };
  return value();
}

/** The object under a key, an empty one when there is none */
export function objectAt(value: Kv | undefined, key: string): { [key: string]: Kv } {
  const o = value && typeof value === "object" && !Array.isArray(value) ? value[key] : undefined;
  return o && typeof o === "object" && !Array.isArray(o) ? o : {};
}

export function listAt(value: Kv | undefined, key: string): Kv[] {
  const a = value && typeof value === "object" && !Array.isArray(value) ? value[key] : undefined;
  return Array.isArray(a) ? a : [];
}
