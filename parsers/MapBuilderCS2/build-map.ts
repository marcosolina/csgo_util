// Makes the files of a map's real walls, textures and light for the replay's 3D view (README.md, ADR-010).
//   node build-map.ts --map de_mirage --game <game/csgo folder> --s2v <Source2Viewer-CLI> --out <folder>
//   node build-map.ts --map de_lake --workshop 3219506727 --helper http://<host>:8089/ixigohelper --s2v ... --out ...

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { GameFiles } from "./src/files.ts";
import { gather, HelpedGame, InstalledGame, isMapName, NoSuchMap } from "./src/gameFiles.ts";
import { Gltf } from "./src/gltf.ts";
import { listAt, objectAt, parseKv3 } from "./src/kv3.ts";
import { brightnessOf, lightOfObjects, LOW, onPicture, RANGE, readLight, readSun } from "./src/light.ts";
import { recipeOf, type Kind } from "./src/materials.ts";
import { OutOfReach } from "./src/pieces.ts";
import { readLightLayouts, readTints, type Tints } from "./src/pieces3d.ts";
import { S2v } from "./src/s2v.ts";
import { forAfar, NEAR, simplify } from "./src/simplify.ts";
import { readSky } from "./src/sky.ts";
import { gatherSurfaces, VERTEX } from "./src/surfaces.ts";
import { makeTextures, type IPicture } from "./src/textures.ts";
import { writeMap, type IPart } from "./src/write.ts";

/** Raised when a map's files should be made again though the game's have not changed */
export const BUILDER = 3;
/** What was made, and of which files: small, where map.json is a megabyte */
const MADE = "made.json";
/** Exit codes: 5 when the Workshop item is there and has no such map, 6 when server-helper went away (it can go well another time), 1 for any other failure */
const NO_SUCH_MAP = 5;
const OUT_OF_REACH = 6;
/** What a build puts in its working folder: nothing of an earlier one is used again */
const WORK = ["game", "packages", "world", "light", "pictures"];
/** What the pictures may take on the graphics card, in bytes */
const BUDGET = 1.5e9;
/** The order in which a map is drawn: what is seen through comes last */
const ORDER: Kind[] = ["solid", "cutout", "overlay", "water", "glass"];

const { values: options } = parseArgs({
  options: {
    map: { type: "string" },
    workshop: { type: "string" },
    game: { type: "string" },
    items: { type: "string" },
    helper: { type: "string" },
    s2v: { type: "string" },
    out: { type: "string" },
    work: { type: "string" },
    keep: { type: "boolean", default: false },
    "if-changed": { type: "boolean", default: false },
  },
});

const started = Date.now();
const say = (text: string) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s  ${text}`);

async function build(): Promise<void> {
  const { map, workshop, game, helper, s2v: tool, out } = options;
  if (!map || !tool || !out || !game === !helper) throw new Error("--map, --s2v, --out, and --game or --helper are needed (README.md)");
  if (!isMapName(map) || (workshop && !/^\d+$/.test(workshop))) throw new Error("not a map's name, or not a Workshop item's number");
  const source = helper ? new HelpedGame(helper.replace(/\/$/, "")) : new InstalledGame(game!, options.items ?? path.resolve(game!, "..", "..", "..", "..", "workshop", "content", "730"));
  if (options["if-changed"] && fs.existsSync(path.join(out, MADE))) {
    const { stamp } = JSON.parse(fs.readFileSync(path.join(out, MADE), "utf8")) as { stamp: string };
    if (stamp === `${BUILDER}-${await source.stamp({ map, workshop })}`) return say("as the game has it now: nothing to do");
  }
  const work = options.work ?? fs.mkdtempSync(path.join(os.tmpdir(), "ixigo-map-"));
  // Names of its own: another build of the same map can be at work
  const mark = crypto.randomBytes(4).toString("hex");
  const [making, old] = [`${out}.${mark}.making`, `${out}.${mark}.old`];
  try {
    for (const name of WORK) fs.rmSync(path.join(work, name), { recursive: true, force: true });
    const s2v = new S2v(path.resolve(tool), path.join(work, "s2v"));
    // dem-manager tells the page that the map is being made from the first line on
    say(`the game's files for ${map}`);
    const files = await gather(source, { map, workshop }, s2v, work, say);
    say(`${map} at hand`);
    // As its package names it
    const inner = files.map;

    const world = path.join(work, "world", "maps", inner, "world.gltf");
    const [, nodes, layouts, entities, lighting] = await Promise.all([
      s2v.call(["-i", files.vpk, "-f", `maps/${inner}/world.vwrld_c`, "--gltf_export_format", "gltf", "--gltf_export_materials", "--threads", "6", "--game", files.game, "-q", "-o", path.join(work, "world") + path.sep]),
      s2v.block(files.vpk, `maps/${inner}/worldnodes/`, "DATA", "vwnod_c"),
      Promise.all(["CTRL", "MBUF", "VBIB"].map((block) => s2v.block(files.vpk, `maps/${inner}/worldnodes/`, block, "vmdl_c").catch(() => ""))),
      s2v.block(files.vpk, `maps/${inner}/entities/`, "DATA", "vents_c"),
      s2v.block(files.vpk, `maps/${inner}/world.vwrld_c`, "DATA"),
    ]);
    if (!fs.existsSync(world)) throw new Error(`Source 2 Viewer wrote no ${path.basename(world)}`);
    say("the map's world read");

    const tints: Tints = new Map(nodes.split(/(?=^\[\d+\/\d+\] )/m).filter((part) => part.includes("<!-- kv3")).flatMap((part) => [...readTints(part.slice(part.indexOf("<!-- kv3")))]));
    const lightLayouts = new Map<string, Set<number>>();
    for (const text of layouts) for (const [model, before] of readLightLayouts(text)) lightLayouts.set(model, new Set([...(lightLayouts.get(model) ?? []), ...before]));
    const worldLight = objectAt(parseKv3(lighting.slice(lighting.indexOf("<!-- kv3"))), "m_worldLightingInfo");
    const [scaleU = 1, scaleV = 1] = listAt(worldLight, "m_vLightmapUvScale").map(Number);
    const { sun, sky, skyName } = readSun(entities);

    const gltf = new Gltf(world);
    let before = 0;
    let after = 0;
    let afar = 0;
    const all = gatherSurfaces(gltf, {
      recipe: (material) => recipeOf(gltf.json.materials![material].extras!.vmat!, gltf.json.materials![material].alphaMode),
      tints,
      lightLayouts,
      within: () => true,
      simplify: (vertices, indices) => {
        before += indices.length / 3;
        const distance = roughness(vertices, indices);
        const made = distance > 0 ? simplify(vertices, indices, { ...NEAR, distance }) : { vertices, indices };
        const far = made.indices.length > 900 ? forAfar(made.vertices, made.indices) : made.indices;
        after += made.indices.length / 3;
        afar += far.length / 3;
        return { ...made, far };
      },
    });
    gltf.close();
    all.sort((a, b) => ORDER.indexOf(a.recipe.kind) - ORDER.indexOf(b.recipe.kind) || a.recipe.order - b.recipe.order);
    say(`${all.length} materials, ${Math.round(before)} triangles made ${Math.round(after)}, ${Math.round(afar)} from afar, ${tints.size} tints`);

    const light = await readLight(s2v, files.vpk, inner, work, sun.channel);
    say(light ? `the game's light, ${light.side} a side` : "no light of the game's in this map");
    let uvScale: [number, number] = [1, 1];
    if (light) {
      // The coordinates are shares of 1 to be scaled by what the map says, but Source 2 Viewer writes some maps' scaled
      const [plain, scaled] = [onPicture(all, light, [1, 1], false), onPicture(all, light, [scaleU, scaleV], false)];
      if (scaled > plain) uvScale = [scaleU, scaleV];
      say(`light coordinates on the picture: ${(plain * 100).toFixed(1)}% as they are, ${(scaled * 100).toFixed(1)}% scaled`);
      onPicture(all, light, uvScale, true);
    }
    const shades = lightOfObjects(all, light ?? { values: new Float32Array(3), side: 1 }, uvScale);
    const brightness = brightnessOf(light ? all : [], light ?? { values: new Float32Array(3), side: 1, reach: null }, uvScale, sun);
    say(`the light of what is on no picture; the map's brightness ${brightness.mean.toFixed(3)}, at most ${brightness.high.toFixed(2)}`);

    const finder = await GameFiles.open(s2v, files, source.shared, work);
    const skyAround = skyName ? await readSky(finder, skyName) : null;
    const { drawn, pictures } = await makeTextures(all, finder, BUDGET, say);
    const add = (picture: IPicture) => pictures.push(picture) - 1;
    const parts: IPart[] = all.map((surface, i) => ({ drawn: drawn[i], surface, light: shades[i] }));
    const made = writeMap(making, {
      map,
      workshop,
      stamp: `${BUILDER}-${files.stamp}`,
      sun: { direction: sun.direction, colour: sun.colour },
      sky,
      uvScale,
      brightness,
      ...(light ? { light: { light: add(light.light), from: add(light.from), sun: light.sun ? add(light.sun) : null, low: LOW, range: RANGE } } : {}),
      ...(skyAround ? { skyPicture: add(skyAround) } : {}),
    }, parts, pictures);
    fs.writeFileSync(path.join(making, MADE), `${JSON.stringify({ stamp: `${BUILDER}-${files.stamp}`, map, workshop, triangles: made.triangles, bytes: made.shape + made.pictures })}\n`);
    // Stopped at any moment, one of the two is there whole
    if (fs.existsSync(out)) fs.renameSync(out, old);
    fs.renameSync(making, out);
    say(`done: ${made.triangles} triangles, ${made.vertices} vertices, shape ${(made.shape / 1e6).toFixed(1)} MB, ${pictures.length} pictures ${(made.pictures / 1e6).toFixed(1)} MB, sky ${skyAround ? "" : "not "}drawn: ${skyName}`);
  } finally {
    if (!options.keep && !options.work) fs.rmSync(work, { recursive: true, force: true });
    fs.rmSync(making, { recursive: true, force: true });
    if (fs.existsSync(out)) fs.rmSync(old, { recursive: true, force: true });
    else if (fs.existsSync(old)) fs.renameSync(old, out);
  }
}

/** How far a dense piece's surface may move, in game units; 0 for one that is as it should be */
function roughness(vertices: Float32Array, indices: Uint32Array): number {
  const triangles = indices.length / 3;
  if (triangles < 400) return 0;
  const S = VERTEX.size;
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * S, indices[i + 1] * S, indices[i + 2] * S];
    const e = [0, 1, 2].map((k) => vertices[b + k] - vertices[a + k]);
    const h = [0, 1, 2].map((k) => vertices[c + k] - vertices[a + k]);
    area += Math.hypot(e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]) / 2;
  }
  const each = area / triangles;
  return each < 1.5 ? 0.45 : each < 6 ? 0.3 : each < 16 ? 0.18 : 0;
}

build().catch((e: Error) => {
  console.error(e.stack ?? e.message);
  process.exitCode = e instanceof NoSuchMap ? NO_SUCH_MAP : e instanceof OutOfReach ? OUT_OF_REACH : 1;
});
