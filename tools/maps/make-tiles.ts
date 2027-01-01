// Make the add-on that brings the players the pictures of the vote's tiles (ADR-013): one for each Workshop map that the
// game knows by name, from the CS2 server page's pictures, and ours for the maps it does not know, which all share one.
// The official maps have the game's own. Valve's Workshop Tools have to be installed: their compiler makes the game's kind
// of picture, and their Workshop Manager publishes the add-on. See README.md.
//
// usage: node make-tiles.ts --cs2 <game/csgo folder>
// writes content/csgo_addons/ixigo_map_tiles (the pictures) and game/csgo_addons/ixigo_map_tiles (what is published),
// and preview.jpg beside the pictures, for the item's page

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import sharp, { type Sharp } from "sharp";
import { REPO_ROOT, UI_PUBLIC } from "../lib/source2.ts";
import type { PickerEntry } from "./picker.ts";
import { needsPicture, type VoteMap } from "./vote.ts";

const USAGE = "usage: node make-tiles.ts --cs2 <game/csgo folder>";
const ADDON = "ixigo_map_tiles";
const TILES = "map_icons/screenshots/360p";
/** The tile shows the middle of a picture, as high as the picture is: 110 by 192 on a screen of 1080 lines */
const WIDTH = 240;
const HEIGHT = 360;
/** What the game shows for a map it does not know */
const UNKNOWN = "random";
/** The compiler takes a picture only when a screen shows it: this one, which is not published */
const SCREEN = "panorama/layout/custom_game/ixigo_map_tiles";

function compile(cs2: string, screen: string): void {
  const exe = path.join(cs2, "..", "bin", "win64", "resourcecompiler.exe");
  if (!fs.existsSync(exe)) throw new Error(`${exe} not found: install the Workshop Tools (Steam, Counter-Strike 2, Properties, DLC)`);
  const run = spawnSync(exe, ["-nop4", "-f", "-i", screen], { encoding: "utf8", cwd: path.dirname(exe) });
  if (run.error) throw run.error;
  if (run.status !== 0 || !/\bOK: \d+ compiled, 0 failed/.test(run.stdout)) throw new Error(`the compiler failed:\n${run.stdout.slice(-2000)}${run.stderr}`);
}

async function main(): Promise<number> {
  const [flag, folder] = process.argv.slice(2);
  if (flag !== "--cs2" || !folder || !fs.existsSync(path.join(folder, "pak01_dir.vpk"))) {
    console.error(USAGE);
    return 2;
  }
  const cs2 = path.resolve(folder);
  const pictures = path.join(UI_PUBLIC, "maps", "cs2");
  const entries = (JSON.parse(fs.readFileSync(path.join(pictures, "maps.json"), "utf8")) as { maps: PickerEntry[] }).maps;
  const vote = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "plugins", "IxigoPlugin", "maps.json"), "utf8")) as VoteMap[];

  // Both made anew, so that a map taken out of the list leaves no picture behind
  const content = path.join(cs2, "..", "..", "content", "csgo_addons", ADDON);
  const game = path.join(cs2, "..", "csgo_addons", ADDON);
  const tiles = path.join(content, "panorama", "images", TILES);
  for (const dir of [content, game]) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(tiles, { recursive: true });
  const names: string[] = [];
  const write = async (name: string, picture: Sharp): Promise<void> => {
    await picture.removeAlpha().png().toFile(path.join(tiles, `${name}.png`));
    names.push(name);
  };
  for (const m of vote.filter(needsPicture)) {
    const entry = entries.find((e) => e.workshop_id === m.workshop_id);
    if (!entry) throw new Error(`${m.map} is in the plugin's list and not on the site's page: run extract-maps.ts`);
    await write(m.tile, sharp(path.join(pictures, entry.picture)).resize(WIDTH, HEIGHT, { fit: "cover", position: "centre" }));
  }
  const logo = (width: number) => sharp(path.join(REPO_ROOT, "docs", "pictures", "ixigo-logo.png")).resize({ width }).toBuffer();
  const plain = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#d7dee8" } });
  await write(UNKNOWN, plain(WIDTH, HEIGHT).composite([{ input: await logo(WIDTH - 40), top: 60, left: 20 }]));
  await plain(640, 360).composite([{ input: await logo(480) }]).jpeg({ quality: 90 }).toFile(path.join(content, "preview.jpg"));

  const screen = path.join(content, ...`${SCREEN}.vxml`.split("/"));
  fs.mkdirSync(path.dirname(screen), { recursive: true });
  fs.writeFileSync(screen, `<root>\n\t<Panel>\n${names.map((n) => `\t\t<Image src="file://{images}/${TILES}/${n}.png" />`).join("\n")}\n\t</Panel>\n</root>\n`);
  compile(cs2, screen);
  for (const dir of [content, game]) fs.rmSync(path.join(dir, "panorama", "layout"), { recursive: true });
  fs.writeFileSync(
    path.join(game, "addoninfo.txt"),
    "<!-- kv3 encoding:text:version{e21c7f3c-8a33-41c5-9977-a76d3a32aa0d} format:generic:version{7412167c-06e9-4698-aff2-e63eb59037e7} -->\n{\n}\n",
  );

  const made = names.map((n) => path.join(game, "panorama", "images", TILES, `${n}_png.vtex_c`));
  const missing = made.filter((f) => !fs.existsSync(f));
  if (missing.length) throw new Error(`not made: ${missing.join(", ")}`);
  const size = made.reduce((all, f) => all + fs.statSync(f).size, 0);
  console.log(`${made.length} pictures, ${(size / 1024 / 1024).toFixed(1)} MB, in ${game}`);
  return 0;
}

main().then(
  (code) => (process.exitCode = code),
  (e) => {
    console.error(`error: ${(e as Error).message}`);
    process.exitCode = 1;
  },
);
