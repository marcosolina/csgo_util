// Prints the map of a demo and the Workshop addons its header names, as JSON: dem-manager has the map's 3D files made
// when a demo of a new map arrives (ADR-010).
//
//   npx ts-node --transpile-only mapOf.ts <demo.dem>
//
// Exit codes: 0 printed; 1 not a CS2 demo, or one that cannot be read.
import { parseHeader } from "@laihoe/demoparser2";
import { demoKind } from "./replay/demoFile";

const [demoPath] = process.argv.slice(2);
if (demoPath && demoKind(demoPath) === "cs2") {
  const header = parseHeader(demoPath);
  process.stdout.write(`${JSON.stringify({ map: header.map_name ?? "", addons: header.addons ?? "" })}\n`);
} else process.exitCode = 1;
