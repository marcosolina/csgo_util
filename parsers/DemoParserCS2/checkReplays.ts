// Builds the replay of every .dem file under a folder and prints, for each, the time it took, the
// compressed size, the map, rounds, players, and the shots, hits and kills. A quick check after changing the replay
// builder or upgrading demoparser2:
//
//   npm run check-replays -- <folder>
import { readdirSync, statSync } from "fs";
import { join } from "path";
import { gzipSync } from "zlib";
import { buildReplay } from "./replay/buildReplay";
import { demoKind } from "./replay/demoFile";

function demoFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return demoFiles(path);
    return name.endsWith(".dem") ? [path] : [];
  });
}

function check(path: string): string {
  const name = path.split(/[\\/]/).pop();
  const kind = demoKind(path);
  if (kind !== "cs2") return `${name}: skipped (${kind})`;
  const started = Date.now();
  try {
    const replay = buildReplay(path);
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const kb = Math.round(gzipSync(JSON.stringify(replay)).length / 1024);
    const minutes = ((replay.frameCount * replay.sampleEvery) / replay.demo.tickRate / 60).toFixed(1);
    const last = replay.rounds[replay.rounds.length - 1];
    const score = last ? `CT ${last.scoreCT} : T ${last.scoreT}` : "no rounds";
    const events = `${replay.shots.length} shots, ${replay.hits.length} hits, ${replay.kills.length} kills`;
    return `${name}: ${seconds} s, ${kb} KB, ${replay.demo.map}, ${minutes} min, ${replay.rounds.length} rounds (${score}), ${replay.players.length} players, ${events}`;
  } catch (error) {
    return `${name}: FAILED ${error instanceof Error ? error.message : String(error)}`;
  }
}

const folder = process.argv[2];
if (!folder) {
  process.stderr.write("usage: npm run check-replays -- <folder>\n");
  process.exitCode = 1;
} else {
  for (const path of demoFiles(folder)) console.log(check(path));
}
