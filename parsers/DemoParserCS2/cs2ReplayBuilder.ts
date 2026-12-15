// Builds the replay of one CS2 demo for the 2D viewer of the IxiGo UI, as a gzip JSON file
// (format in replay/FORMAT.md). dem-manager runs it on demand:
//
//   npx ts-node --transpile-only cs2ReplayBuilder.ts <demo.dem> <output.json.gz>
//
// Exit codes: 0 written; 2 not a CS2 demo (a CSGO one); 1 any other failure, with one line on stderr.
// The output appears only when complete (written to a temporary file, then renamed), and nothing
// large is printed.
import { renameSync, rmSync, writeFileSync } from "fs";
import { gzipSync } from "zlib";
import { buildReplay } from "./replay/buildReplay";
import { demoKind } from "./replay/demoFile";

const EXIT_FAILED = 1;
const EXIT_NOT_CS2 = 2;

function main(args: string[]): number {
  if (args.length !== 2) {
    process.stderr.write("usage: cs2ReplayBuilder.ts <demo.dem> <output.json.gz>\n");
    return EXIT_FAILED;
  }
  const [demoPath, outputPath] = args;
  const temporaryPath = `${outputPath}.${process.pid}.tmp`;
  try {
    const kind = demoKind(demoPath);
    if (kind === "csgo") {
      process.stderr.write(`not a CS2 demo (CSGO): ${demoPath}\n`);
      return EXIT_NOT_CS2;
    }
    if (kind === "unknown") {
      process.stderr.write(`not a demo file: ${demoPath}\n`);
      return EXIT_FAILED;
    }
    const replay = buildReplay(demoPath);
    writeFileSync(temporaryPath, gzipSync(JSON.stringify(replay)));
    renameSync(temporaryPath, outputPath);
    return 0;
  } catch (error) {
    rmSync(temporaryPath, { force: true });
    const reason = error instanceof Error ? error.message : String(error);
    process.stderr.write(`replay failed for ${demoPath}: ${reason.split("\n")[0]}\n`);
    return EXIT_FAILED;
  }
}

process.exitCode = main(process.argv.slice(2));
