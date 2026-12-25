import { SERVICES_URLS } from "../../lib/constants/paths";
import { inTurn } from "./inTurn";
import { readShape } from "./readShape";
import { IRealMap, IRealMapHead, REAL_MAP_FORMAT } from "./realMapInterfaces";

/** The large files come in parts of so many bytes, as dem-manager cuts them (GetRealMapFileHandler): a browser keeps those for the next visit, and not an answer of a hundred megabytes */
const PART = 4 * 1024 * 1024;
/** So many parts are asked for at once: a browser has six ways to a server, and the page needs one for the rest */
const AT_ONCE = 5;

/** How large a ready map's files are, by their names */
type Sizes = Record<string, number>;

/** Where a real map stands: there, with the mark of its version; still to come, with what is being done; or not to be had */
export type RealMapState = { status: "ready"; stamp: string; sizes: Sizes } | { status: "waiting" | "players" | "making"; step: string | null } | { status: "none" };

/** The files did not come: they can another time */
export class RealMapAway extends Error {}

/** dem-manager's answer (its SvcRealMap) */
interface IRealMapAnswer {
  state: "READY" | "WAITING" | "WAITING_FOR_PLAYERS" | "MAKING";
  stamp: string | null;
  step: string | null;
  sizes?: Sizes | null;
}

const COMING = { WAITING: "waiting", WAITING_FOR_PLAYERS: "players", MAKING: "making" } as const;

const addressOf = (name: string) => `${SERVICES_URLS["dem-manager"]["get-real-map"]}/${encodeURIComponent(name)}`;

/**
 * Asks dem-manager for a map, which has it made when it is not there (202 until then). There is none when the game server
 * does not have the map (404) or it could not be made (422); an empty answer is the gateway's while dem-manager restarts.
 */
export const fetchRealMapState = async (name: string): Promise<RealMapState> => {
  const resp = await fetch(addressOf(name), { cache: "no-store" });
  if (resp.status === 503 || resp.status >= 500) throw new Error(`Real map: ${resp.status}`);
  if (!resp.ok) return { status: "none" };
  const text = await resp.text();
  if (text === "") throw new Error("Real map: no answer");
  const answer = JSON.parse(text) as IRealMapAnswer;
  if (answer.state === "READY" && answer.stamp) return { status: "ready", stamp: answer.stamp, sizes: answer.sizes ?? {} };
  return answer.state === "READY" ? { status: "none" } : { status: COMING[answer.state], step: answer.step };
};

interface IFetchOptions {
  signal?: AbortSignal;
  /** Told how much of the files is here, from 0 to 1, also after the map is given */
  onBytes?: (share: number) => void;
}

/**
 * A map as it is now, whichever version the page was told of. It is given while its files still come: each array of its
 * shape is a promise, and so is each picture, asked for by its number.
 */
export const fetchRealMap = async (name: string, { signal, onBytes }: IFetchOptions = {}): Promise<IRealMap> => {
  // When one part fails, or nobody waits any more, the others are not to go on
  const all = new AbortController();
  const stop = () => all.abort();
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop);
  const away = (error: unknown): never => {
    stop();
    throw error instanceof RealMapAway ? error : new RealMapAway(String(error));
  };
  try {
    const now = await fetchRealMapState(name).catch(away);
    if (now.status !== "ready") throw new RealMapAway(`Real map: ${now.status}`);
    const ask = async (query: string): Promise<Response> => {
      const resp = await fetch(`${addressOf(name)}/${query}v=${encodeURIComponent(now.stamp)}`, { signal: all.signal });
      if (!resp.ok) throw new RealMapAway(`Real map: ${query} ${resp.status}`);
      return resp;
    };
    const head = (await ask("map.json?").then((resp) => resp.json()).catch(away)) as IRealMapHead;
    if (head.format !== REAL_MAP_FORMAT) throw new Error(`Real map: format ${head.format}`);
    const turn = inTurn(AT_ONCE);
    const whole = now.sizes["shape.bin.gz"] + now.sizes["pictures.bin"];
    let got = 0;
    const fileOf = (file: string) => {
      const parts: Promise<Uint8Array>[] = [];
      const begin = (part: number) => {
        if (part in parts) return;
        const bytes = turn(async () => {
          const resp = await ask(`${file}?part=${part}&`);
          const read = new Uint8Array(await resp.arrayBuffer());
          // The gateway's answer while dem-manager restarts
          if (read.length === 0) throw new RealMapAway(`Real map: nothing of ${file}`);
          got += read.length;
          onBytes?.(Math.min(1, got / whole));
          return read;
        }).catch(away);
        // Whoever needs it is told; nobody may need it any more
        bytes.catch(() => undefined);
        parts[part] = bytes;
      };
      return { parts, begin, beginAll: () => Array.from({ length: Math.ceil(now.sizes[file] / PART) }).forEach((_, part) => begin(part)) };
    };
    // The pictures of its light and the shape first: without them nothing can be shown, and the light's take the longest to unpack
    const ofLight = [head.light?.light, head.light?.from, head.light?.sun, head.skyPicture].flatMap((index) => {
      if (typeof index !== "number") return [];
      const { at, size } = head.pictures[index];
      const from = Math.floor(at / PART);
      return Array.from({ length: Math.floor((at + size - 1) / PART) - from + 1 }, (_, i) => from + i);
    });
    const [shape, pictures] = [fileOf("shape.bin.gz"), fileOf("pictures.bin")];
    ofLight.forEach(pictures.begin);
    shape.beginAll();
    pictures.beginAll();
    return { head, shape: readShape(head, (at, size) => piece(shape.parts, at, size)), picture: (index) => piece(pictures.parts, head.pictures[index].at, head.pictures[index].size), stop };
  } catch (error) {
    stop();
    throw error;
  }
};

/** So many bytes of a file from one on, as soon as the parts they are in have come */
const piece = async (file: Promise<Uint8Array>[], at: number, size: number): Promise<Uint8Array> => {
  const first = Math.floor(at / PART);
  const parts = await Promise.all(file.slice(first, Math.floor((at + size - 1) / PART) + 1));
  if (parts.length === 1) return parts[0].subarray(at - first * PART, at - first * PART + size);
  const joined = new Uint8Array(size);
  let done = 0;
  parts.forEach((part, i) => {
    const share = part.subarray(i === 0 ? at - first * PART : 0).subarray(0, size - done);
    joined.set(share, done);
    done += share.length;
  });
  return joined;
};
