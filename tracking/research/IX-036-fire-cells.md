# IX-036 The real shape of fires, through demoinfocs-golang

**Status:** done (2026-12-15, iteration 4, research phase).

## Question

A molotov or incendiary fire in CS2 is a set of burning cells, kept on the fire's `CInferno` entity (`m_firePositions`, `m_fireCount`, `m_bFireIsBurning`). demoparser2 0.42.3 does not return them ([IX-034](IX-034-map-events.md), section 6), so today a fire can only be a circle around its start point. The Go parser demoinfocs-golang tracks the fires and their cells. Can it give the real burning area of every fire in our demos, how exact is it, what does it cost, and how would it run in the dem-manager image beside the Node builder? Also: what else it gives that demoparser2 lacks (smokes, the bomb, flashes), and its licence.

## Short answer

**On demos up to patch 14119 (November 2025), yes, exactly.** demoinfocs-golang v4.5.1 gives every fire's cells: 59 fires and 908 cells on 5 demos. Each fire starts on the same tick as demoparser2's `inferno_startburn` and ends on the same tick as `inferno_expire`, every time, with the first cell at the event's point.

**On the demos of the December 2026 patch (14201), no.** v4.5.1, the latest v4 (January 2026), stops at the first player entity of all three demos of 2026-12-07. That covers every game played from now on. The patch added a fixed-width integer encoding that v4.5.1 does not know; fixing it locally gets further, then the parse fails again. No demoinfocs release, v4 or v5, is newer than the patch: the latest is v5.3.0 of 2026-11-13, not tested (this spike was allowed to fetch v4 only).

**What a fire is:**

- At most 16 cells, about 38 units apart. They appear over a median of 1.3 s (up to 6 s) and never move.
- A molotov spreads exactly up to 150 units from its start point, an incendiary up to 110, whoever throws it.
- All cells go out on the same tick, at 7.0 s for a molotov and 5.5 s for an incendiary, or at once when a smoke lands on the fire.
- Players burn within 72 units (flat) of a burning cell. Each cell drawn as a disc of about 60 units gives the burning area. The convex outline of the cells alone holds only half of the burned players.

**Cost:**

- The Go program is a whole extra parse of the demo: 4.1 s in a Linux container (5.4 s on Windows) for the largest demo, 3.2 s (4.2) for mirage24, 0.4 s (0.5) for the 8-minute 2023 demo.
- It runs on one core, with 90 to 110 MB of memory.
- Run beside the Node builder (1.9 to 2.7 s on the largest demo, IX-034), it becomes the longest step: about 1.5 to 3.5 s more per build of a full game.
- The cells of a full game add 1.0 to 1.7 KB gzip to a replay, about 1%.

**Integration:** a 10.8 MB static binary from a Go build stage (8.7 s to compile), run by the Node builder as a child process, with circles as the fallback when it fails. **Licences:** MIT, BSD and Apache 2.0, all permissive.

**Recommendation:** the Go program cannot be the source of fire shapes until a demoinfocs release reads patch 14201. Define the replay's fire layer now with optional cells. Draw fires as circles sized by type (about 165 units for a molotov, 135 for an incendiary) until cells exist. Check demoinfocs v5.3.0 on the new demos with Marco's OK, and ask upstream demoparser2 for the cells, which would cost no extra parse.

## Method

Measured on 2026-12-15 on the development PC (Windows 11, 16 logical processors, Docker Desktop 27.2.0). Go was not installed. The official `golang:1` image (Go 1.27.5, linux/amd64, 904 MB) ran with the scratch folder and the demo folder mounted, the demos read-only. Inside it, `go get github.com/markus-wa/demoinfocs-golang/v4@latest` fetched v4.5.1 and its dependencies through the Go module proxy. demoparser2 0.42.3 for the comparisons is the copy IX-034 used (`spike042\node_modules`), run with Node 24.16.0 on Windows. The demos are the read-only copies of IX-034 in `C:\Users\marco\ixigo-local\demfiles\`, with the same keys (inferno26, cbble26, lake26 of patch 14201; inferno25, rooftop25, rialto25, mirage24, inferno23).

Everything is in `C:\Users\marco\AppData\Local\Temp\claude\s\527174921483\scratchpad\ix036\` (called `ix036\` below; it is not kept):

- `src\` is a Go module pinned to demoinfocs-golang v4.5.1 (`go.mod`, `go.sum`):
  - `cmd\probe`: does the demo parse; warnings and errors; the properties of the first `CInferno` and of the first smoke projectile.
  - `cmd\firecells`: reference recorder. After every demo frame it reads each live fire's cells through the library's `Inferno.Fires()` and writes a state whenever anything changed. `-mode bare` only parses, to time the library itself.
  - `cmd\firelean`: the shape a production tool could take, see Findings 9.
  - `cmd\extras`: smoke voxel data, the bomb's path after a drop, plant and defuse aborts, flashes.
  - Binaries are in `src\bin\` (Linux and a Windows `.exe` cross-compiled for native timing).
- `scripts\` holds the Node scripts (run with `NODE_PATH=<spike042\node_modules>`):
  - `analyze.js`: the cells against demoparser2's events and fire damage, and the size of five representations.
  - `area.js`: the burning area against the outline and IX-034's circle.
  - `bomb.js`: the bomb's rest spot against `parseWeapons`.
  - `picture.js`: SVG pictures of fires.
  - They use IX-034's `dp.js` and `frames.js` for the demo paths and the match start.
- `debug\` holds a patched copy of v4.5.1 that names the field where the 14201 parse fails (Findings 11), with the trace files.
- `out\` holds the outputs:
  - `fires-<key>.json`, `lean-*.json`, `extras-<key>.json`, `analysis-<key>.json`;
  - `rep-<key>-<representation>.json`;
  - `analyze.txt`, `area*.txt`, `bomb.txt`;
  - `timing-*.txt`;
  - `fires-inferno25.svg` and `fires-mirage24.svg` (8 fires each: cells, 60-unit discs, outline, IX-034's 150-unit circle).

Timings are medians or ranges of 2 or 3 interleaved runs. The PC ran another spike (IX-037) at the same time.

## Findings

### 1. Which demos it parses

| Demo | Patch | Result with v4.5.1 |
|---|---|---|
| inferno26 | 14201 | Error at demo frame 779 (0.07 s): `nextByte: insufficient buffer (701 of 701)` |
| cbble26 | 14201 | The same error at frame 862, after 3 warnings "Player team swap game-event occurred but player is nil" |
| lake26 | 14201 | The same error at frame 606, after 4 of those warnings |
| inferno25 | 14119 | Parsed, 18 fires |
| rooftop25 | 14117 | Parsed, 13 fires; one warning: unknown event `endmatch_mapvote_selecting_map` |
| rialto25 | 14126 | Parsed, 2 fires |
| mirage24 | 14023 | Parsed, 24 fires |
| inferno23 | 13952 | Parsed, 2 fires |

On every parsed demo the number of `CInferno` entities equals the number of `inferno_startburn` and of `inferno_expire` events (both counted by demoinfocs too). Why 14201 fails is in Findings 11.

Versions on the module proxy on 2026-12-15: v4 ends with v4.5.1 (2026-01-08). v5 is the main line since v5.0.0 (2025-07-21); its latest is v5.3.0 (2026-11-13), a month before patch 14201.

### 2. A fire in the demo

The `CInferno` entity of a fire has 347 properties. The cells are four arrays of 64 slots: `m_firePositions` (world coordinates), `m_fireParentPositions` (the cell it spread from), `m_bFireIsBurning` and `m_BurnNormal` (the surface's normal). `m_fireCount` says how many slots are used. Also there:

- `m_nInfernoType`: 0 for the 26 molotovs, 1 for the 33 incendiaries. It agrees with the projectile's `m_bIsIncGrenade` on all 59 fires, so the fire itself says which kind it is.
- `m_nFireLifetime`: 7 or 5.5 seconds.
- `m_nFireEffectTickBegin`: the start tick.
- `m_hOwnerEntity`: the thrower's pawn; demoinfocs gives the thrower's name and Steam ID.

On the October 2023 patch the positions are not there yet. The cells are whole-unit offsets from the entity's origin (`m_fireXDelta`, `m_fireYDelta`, `m_fireZDelta`, as in CS:GO), and those arrays do not exist when the entity is created. The library's `Inferno.Fires()` reads both forms.

**The entity outlives its fire.** It is removed 1.1 to 19.9 s (median 14.6 s) after the last cell went out. demoinfocs's own `InfernoExpired` event, sent when the entity is removed, is therefore not the end of the fire. The end is the tick when the last cell stops burning.

### 3. Start and end against demoparser2

| | Result over 59 fires |
|---|---|
| Entity created against `inferno_startburn`, same entity id | Same tick, 59 of 59 |
| Entity origin and first cell against the event's point | 0.0 to 0.1 units apart |
| Last cell out against `inferno_expire`, same entity id | Same tick, 59 of 59 |
| Burn time, molotov | 448 to 450 ticks (7.0 s), 26 fires |
| Burn time, incendiary | 352 to 354 ticks (5.5 s), except two put out by smokes and one thrown into a smoke |

The fires can therefore be matched to demoparser2's events by entity id and tick with no tolerance. The start, the end and the centre stay with demoparser2; only the cells come from Go.

### 4. Growth, shape, and smokes

**Growth**: one cell at the start tick. Then cells appear one to three at a time every 6 or 7 ticks:

- Full size: 10 to 16 cells, median 16 (56 fires not put out early).
- Time to full size: median 85 ticks (1.3 s), p90 250 (3.9 s), max 392 (6.1 s).
- A fire changes 2 to 17 times over its life, median 12.

**Cells never move and the count never drops**: over all states of all fires, no cell changed position. 907 of the 908 cells burned until the fire's end; one (mirage24, entity 108) was out from its first frame, near a smoke that stood 182 units away, unexplained. A fire does not shrink: it grows, then disappears at once.

**Shape at full size**:

| | Molotov (26) | Incendiary (30) |
|---|---|---|
| Farthest cell from the start point | median 150, max 150 (24 of 26 reach exactly 150) | median 110, max 110 |
| Area of the convex outline of the cells | median 35,960 sq units | median 18,136 sq units |
| Area of discs of 60 units around the cells, as a circle of radius | median 166 (136 to 179) | median 137 (119 to 147) |

- Outline corners: 6 to 10, median 8. demoinfocs's `ConvexHull2D` gives the same counts.
- Spacing to the nearest cell: median 38 units per fire (32 to 60).
- Height range of a fire's cells: median 11 units, p90 59, max 115 (fires that flow down steps or a ledge).

The server binary of the CS2 install names the console variables behind this: `inferno_max_flames`, `inferno_max_range`, `inferno_max_range_ct`, `inferno_flame_spacing`, `inferno_flame_lifetime`, `inferno_flame_lifetime_incendiary`, `inferno_spread_speed_mult` and its `_ct` variant, `inferno_damage`. The binary holds no default values. The data fits 16 flames, a range of 150 (molotov, T) and 110 (incendiary, CT), and lifetimes of 7 and 5.5 s. On mirage24 a T threw an incendiary (IX-034), and no incendiary went past 110: the range follows the grenade, not the thrower's side.

**Smokes**: three fires ended early, all on mirage24, and each went out whole on one tick:

- entity 295 (16 cells) after 3.53 s: a smoke burst at the fire's start point 4 ticks before;
- entity 119 (16 cells) after 3.83 s: a smoke burst 92 units from the start (17 from the nearest cell) 26 ticks before;
- entity 310 (1 cell) after 0.13 s: thrown 126 units from a smoke that had burst 9.6 s before.

`inferno_expire` marks that moment exactly, so a smoked fire needs nothing extra.

### 5. Fire damage and the size of a cell

All 63 fire damage events of the five demos (`player_hurt` with weapon `inferno`, warmup included) fall while a fire burns. The victim's position (demoparser2, at the event's tick) against the cells burning at that tick:

| Victim against the burning cells | Result |
|---|---|
| Nearest cell, flat | median 29.6, p90 60.8, max 72.4 units |
| Nearest cell, in 3D | max 87.5 units; the victim is at the cell's height (median 0, max 67 units above) |
| Inside the convex outline | 31 of 63 |
| Outside it, distance to it | median 32.4, max 71.4 units |
| Within 48 / 60 / 64 / 72 / 80 units of a cell, flat | 47 / 54 / 58 / 62 / 63 of 63 |

**The outline alone is too small**: half of the burned players stand outside it. **A cell burns about 60 units around it**: every burn is within 72 units of a cell's centre. That fits a flame of about 60 units touching a player 32 units wide (16 from the centre). The game files give no number, so 60 is measured, not read.

IX-034's widest burn, 213 units from the fire's start, matches a molotov's 150-unit range plus about 60 for the cell.

**The circle against the real area** (discs of 60 units around the cells, sampled every 4 units, `area-by-type.txt`):

| Circle around the start point | Molotov: fire outside the circle / circle not burning | Incendiary: the same |
|---|---|---|
| 130 | 47% / 14% | 26% / 18% |
| 150 | 32% / 18% | 9% / 25% |
| 170 | 18% / 23% | 0% / 35% |
| 200 | 2% / 33% | 0% / 53% |

No circle fits well, because fires spread unevenly from where the bottle breaks. The best compromise is about 165 units for a molotov and 135 for an incendiary, the area-equivalent radii.

The outline grown by 60 units is only 3 to 20% (median 6%) larger than the discs. A viewer can draw either. The discs follow corners, where the grown outline cuts across them.

### 6. Representations and size

Fires after the match start, gzip -9, in bytes. inferno25 has 16 fires and 247 cells, mirage24 24 fires and 366 cells, rooftop25 13 fires.

| Representation | inferno25 | mirage24 | rooftop25 |
|---|---|---|---|
| IX-034's circle: start, end, centre | 236 | 338 | 191 |
| The outline at every frame (8 ticks) while burning | 1,784 | 3,070 | 1,471 |
| The outline only when it changes, at frame resolution | 1,520 | 2,801 | 1,302 |
| The cells as an array of objects: appearance tick, x, y, z | 1,873 | 2,722 | 1,474 |
| The cells compact (columns, differences), appearance in ticks, with z | 1,299 | 1,762 | 1,040 |
| The cells compact, appearance in frames, with z | 1,259 | 1,722 | 997 |
| The cells compact, appearance in frames, without z | 1,034 | 1,485 | 887 |

**The cells are the right thing to store.** They are lossless (positions never change, and all cells go out with the fire). They are the smallest form, and the viewer can draw discs or an outline from them. The outline every frame repeats the same polygon for about 5 s; stored only when it changes it is still bigger, and it cannot become discs again. A compact v2 replay of the largest demo is 134 KB (IX-034), so the cells add about 1%.

### 7. Cost

**Parse time** (s):

| Demo | Linux container, bare parse | Linux, `firelean` | Windows native, bare parse |
|---|---|---|---|
| inferno25 (24 min, 177 MB) | 4.10 to 4.12 | 4.05 to 4.23 | 5.40 to 5.63 |
| mirage24 (25 min, 169 MB) | 3.18 | 3.16 to 3.29 | 4.16 to 4.25 |
| rooftop25 (13 min, 145 MB) | not measured | 3.72 to 3.85 | not measured |
| rialto25 (12 min, 39 MB) | not measured | 1.06 to 1.09 | not measured |
| inferno23 (8 min, 9 MB) | 0.41 | 0.40 to 0.43 | 0.48 to 0.52 |

- The Linux runs used the `golang:1` image with the demo copied into the container first, so the Windows mount did not slow them.
- The short demo of 2026 cannot be timed: it fails after 0.1 s. inferno23 stands in for it.
- **Recording the fires costs nothing measurable** when done right (Findings 9). The first recorder, which builds property names with `fmt.Sprintf` on every frame while a fire lives, added 0.5 to 0.8 s.
- **One core**: with `GOMAXPROCS` 1 the largest demo takes 6.0 to 8.2 s; with 2, 4 or 8 it takes 5.35 to 5.57 s on Windows. The library's message queue uses a second core a little.
- **Memory**: 51 to 119 MB of heap from the system; 1.4 to 1.6 GB allocated and collected over a large demo.

**Against the build of a replay**: IX-034's version 2 builder takes 2.7 s in sequence, 1.9 s with its worker thread, on the largest demo on this PC (measured on Windows). Started at the same time as a child process, the Go parse ends last: 1.4 to 2.2 s later at its Linux time (4.1 s), 2.7 to 3.5 s later at its Windows time (5.4 s). The mini PC (Ryzen 5 5600U) was not measured.

**Its by-products**: the same read gives the dropped bomb's path (Findings 8), which would replace `parseWeapons` (0.35 s) only if the Go read is done anyway.

### 8. What else demoinfocs adds for iteration 4

- **Smokes: the voxel data is all there.**
  - demoparser2 returns one byte of `m_VoxelFrameData` per tick (IX-034). demoinfocs returns all 3,072 slots.
  - `m_nVoxelFrameDataSize` grows from about 680 to 2,680 bytes over a smoke's life, and `m_nVoxelUpdate` counts about 202 updates for a full smoke (one every 7 ticks).
  - The bytes are undocumented. One sample has a 7-byte header, then 8-byte records that look like grid coordinates (values 11 to 21 around the burst) with a flag byte, then other sections. Not decoded here: a lead for [IX-037](IX-037-nav-mesh-smokes.md).
  - `m_vSmokeColor` and `m_vSmokeDetonationPos` are also there. No property gives the cloud's radius (`m_DmgRadius` 100 is the grenade's).
- **The dropped bomb**: demoinfocs follows the C4 entity on every tick, so it gives the bomb's flight from the dropper to where it stops.
  - It stops after a median of 48 to 72 ticks, 131 to 191 units from the dropper (medians per demo).
  - Its spot 64 ticks after the drop equals demoparser2's `parseWeapons` within 0.7 units (41 drops on inferno25, mirage24 and rooftop25).
- **The planted bomb**: its position at `BombPlanted` equals the planter's (0 units apart), as IX-034 already assumed. Nothing new.
- **Aborted plants and defuses**: demoinfocs derives `BombPlantAborted` and `BombDefuseAborted` from the bomb's properties. mirage24: 9 defuse starts, 4 aborts, 5 defuses. inferno25: 8 plant starts, 2 aborts, 6 plants (warmup included). IX-034 derives the same from a start without its end.
- **Flashes**: `PlayerFlashed` gives the player, the thrower and the duration, as demoparser2's `player_blind` does. Nothing new.

### 9. Integration into the dem-manager image

**The program** (`ix036\src\cmd\firelean`, about 180 lines, the base for a real one):

- **Input**: `ixigo-firecells <demo.dem> [out.json]`.
- **Output**: one JSON object.
  - `tool`, `error`, `parseMs`, `lastTick`;
  - `fires`: one entry per fire, with `entity`, `start`, `end` (the last cell out), `type` (0 molotov, 1 incendiary), `throwerSteamId`, `throwerName`, and `cells` as `[tick, x, y, z, outTick]`.
  - 10 to 14 KB raw on a full game.
- **How it reads**: one `FrameDone` handler. While a fire burns, it reads `m_fireCount`, the positions of new cells (or the 2023 offsets) and the burning flags, with property names prepared once. Hooks on the properties alone do not work: on the 2023 patch the cell arrays do not exist when the entity is created.
- **Check**: its output equals the reference recorder's on all 59 fires and 908 cells, end ticks included.
- **How it fails**:
  - Exit code 1 with `error` set and the fires read so far, when the parse fails. On a 14201 demo that happens after 0.1 to 0.13 s with no fires.
  - Exit code 2 on a usage or file error.
  - The library turns a panic into that error (seen with a bug in an early version of the probe), so the program does not crash.

**Build** (measured in the `golang:1` container):

- The modules download in under a second here (36 MB in the module cache).
- Compiling from nothing takes 8.7 s (35 s of CPU over 16 threads); after a source change, 0.4 s.
- Cross-compiling for arm64 takes 8.6 s and needs no emulator, since `CGO_ENABLED=0`.
- The binary, stripped (`-trimpath -ldflags="-s -w"`), is 10.8 MB for amd64 and 10.4 MB for arm64. The local `dem-manager:dev` image is 782 MB, so it adds about 1.4%.

**The Dockerfile change** (described, not made). The Go source would live in its own folder, for example `parsers/FireCellsGo/`, not in a `bin` folder (`.dockerignore` drops `**/bin`):

```dockerfile
# Fire cells (Go, static): reads the CInferno cells that demoparser2 does not return.
# Runs on the build machine's platform and cross-compiles, like the Maven and React stages.
FROM --platform=$BUILDPLATFORM golang:1.27-bookworm AS firecells-build
ARG TARGETOS TARGETARCH
WORKDIR /src
COPY parsers/FireCellsGo/go.mod parsers/FireCellsGo/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY parsers/FireCellsGo/ ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH \
    go build -trimpath -ldflags="-s -w" -o /out/ixigo-firecells .

# in the dem-manager stage, beside the parsers:
COPY --from=firecells-build /out/ixigo-firecells /demParserCs2/bin/ixigo-firecells
```

Consequences:

- `ci-deploy.sh` on the mini PC and `local-stack.ps1` here pull the `golang` image once (904 MB) and reach `proxy.golang.org` at build time, as the npm and Maven stages already reach their registries.
- Later builds reuse the cache mounts and compile again only when the Go folder changes.
- `build-and-push.ps1` for arm64 works through the cross-compile.
- The licence texts of the modules (Findings 10) should go into the image next to the binary, for example `go-licenses` output or the copied `LICENSE` files.

**The Node side** (`cs2ReplayBuilder.ts`):

- **Start it first.** The builder starts the binary as a child process before its own demoparser2 reads, with the output file argument in its temporary folder. A file, not stdout: the demoparser2 calls are synchronous and block Node's event loop, so a pipe would not be read during them.
- **Merge the result.** After its reads the builder waits for the child and reads the file. It attaches the cells to the fires it built from `inferno_startburn` and `inferno_expire` by entity id and start tick.
- **Fall back to circles.** A non-zero exit, a missing binary (a builder run by hand on Windows), invalid JSON or a time limit of about 30 s each mean no cells, never a failed replay.
- **Time limit.** `ReplayBuilderImp` already kills the builder's descendants when its own time limit passes, so a hung Go process dies with it.

**Upkeep**: a second parser to keep in step with CS2 patches, as demoparser2 had to be for 14201 (IX-008). Each patch that breaks demoinfocs would silently turn fires back into circles until a new release is pinned.

### 10. Licences

Modules compiled into the binary (`go version -m`):

| Module | Licence |
|---|---|
| `github.com/markus-wa/demoinfocs-golang/v4` v4.5.1 | MIT (Markus Walther) |
| `markus-wa/gobitread`, `godispatch`, `go-unassert`, `ice-cipher-go`, `quickhull-go/v2` | MIT (Markus Walther); `ice-cipher-go` says it was inspired by an MIT-licensed project |
| `github.com/pkg/errors` v0.9.1 | BSD 2-clause |
| `github.com/golang/snappy` v0.0.4 | BSD 3-clause |
| `google.golang.org/protobuf` v1.36.4 | BSD 3-clause, plus Go's patent grant (`PATENTS`) |
| `github.com/golang/geo` | Apache 2.0, no `NOTICE` file |
| `github.com/oklog/ulid/v2` v2.1.0 | Apache 2.0, no `NOTICE` file |
| The Go standard library | BSD 3-clause |

demoinfocs's other dependencies (`draw2d`, `go-heatmap`, `testify` and more) serve its examples and tests and are not compiled in. All of it is permissive. Shipping the binary in an image only asks for the copyright notices and licence texts to go with it. demoinfocs says it was originally based on Valve's `demoinfogo` and StatsHelix's `demoinfo`, and is MIT as a whole.

### 11. Why v4.5.1 fails on patch 14201

A copy of v4.5.1 that reports the field being decoded shows the failure on the first `CCSPlayerController` entity (SourceTV), after 482 of its 483 fields.

The values go wrong at `m_iCompetitiveRankType`: it reads -64, and the next fields read nonsense such as `m_iPawnBotDifficulty` -8388608. In the 14201 demos that field is declared `int8` with a new encoder `fixed8`. v4.5.1 reads every `int8` as a variable-length integer, so from there it reads at the wrong bit position.

Reading `fixed8`, `fixed16` and `fixed32` integers as fixed-width (`debug\dic\pkg\demoinfocs\sendtables2\ix036_fixed.go`) gets 1 to 3 s further into each demo. Then other errors stop it:

- "unable to find existing entity";
- a read past the data on `CCSObserverPawn.m_flSimulationTime`;
- several new types, such as `CUtlBinaryBlock` (`m_topology`), that fall back to a default decoder.

Supporting 14201 is a real update of the library, not a one-line fix. demoparser2 0.42.3 already reads these demos.

## Options

| Option | Fires on new demos (14201) | Shape | Extra build time, largest demo | Upkeep |
|---|---|---|---|---|
| A. Circles from demoparser2's events, sized by type | Yes | About 165 units (molotov) or 135 (incendiary) around the start; 20 to 35% of the circle does not burn, 0 to 20% of the fire falls outside | None | None |
| B. A Go program on demoinfocs-golang, run beside the Node builder | **No**, until a release reads 14201 (v5.3.0 untested) | Exact cells, 1.0 to 1.7 KB a game | About +1.5 to 3.5 s (a 4 to 5.4 s parse in parallel) | A second parser and a Go stage in the Dockerfile, to update after CS2 patches |
| C. Ask upstream demoparser2 to return the `CInferno` cells (for example as extra fields of `parseGrenades`) | Whenever upstream adds it | Exact cells | Probably small (one of the existing reads) | None beyond today's library |
| D. IX-037's floor model: a circle per type, cut to the walkable floor | Yes | Better than A at walls; still not the real cells | Depends on IX-037 | Depends on IX-037 |

## Recommendation

1. **Do not build the Go program into iteration 4 now.** Its library cannot read any demo since the December 2026 patch, which means every new game. Also, at 4 s for a large demo, it is the slowest read of the build.
2. **Define the replay's fire layer for cells now.** Each fire gets type, thrower, start tick and end tick from demoparser2, plus an optional compact list of cells: appearance as a frame offset, x, y, z as differences, about 1.3 to 1.7 KB a game. The viewer draws each burning cell as a disc of about 60 units when the cells are there. Otherwise it draws a circle of about 165 units (molotov) or 135 (incendiary) around the start point, from `inferno_startburn` to `inferno_expire`. A later source of cells then needs no format change.
3. **Re-test with demoinfocs v5.3.0, with Marco's OK** (this spike was not allowed to fetch it): run `probe` and `firelean` from `ix036\src` against the three 14201 demos. If v5.3.0 reads them, or once a later release does, build the program from `firelean` with the Dockerfile change and the Node fallback described in Findings 9.
4. **Ask upstream demoparser2 for the inferno cells.** That route gives the same data inside the reads the builder already does, with no second parser. Opening the issue is for Marco to decide.
5. Hand IX-037 the smoke finding: demoinfocs returns the whole voxel byte stream, which demoparser2 does not.

No ADR is needed yet. If the Go program is ever added, its place in the image and the fallback deserve one.

## Open points

- **demoinfocs and patch 14201**: does v5.3.0 (or a later release) read the 2026-12-07 demos? Needs one download of v5 and a run of the two programs above.
- **Timing on the mini PC**: the Go parse and the Node build side by side on the Ryzen 5 5600U were not measured (IX-016 measures the first view there).
- **The cell's radius**: 60 units is measured from 63 burns, not read from the game. Check it by eye in the viewer against a few fires Marco remembers.
- **The one cell out from its first frame** (mirage24, entity 108) is unexplained. It changes nothing visible.
- **Smoke voxels**: the byte format is not decoded. It is a lead for IX-037, not part of this spike.
- **Bots**: no bot threw a fire in these demos, as in IX-034. The thrower comes from the pawn handle and should cover bots.

## Sources

Checked on 2026-12-15:

- **demoinfocs-golang v4.5.1 source**, as fetched through the Go module proxy: `LICENSE.md`, `README.md`, `go.mod`, `pkg/demoinfocs/common/inferno.go` (the `Inferno`, `Fires` and `ConvexHull2D` types), `datatables.go` (fires, bomb), `sendtables2/entity.go` and `field_decoder.go` (decoding).
- **The Go module proxy** (`proxy.golang.org`): the version lists and dates of `github.com/markus-wa/demoinfocs-golang/v4` and `/v5`.
- **The licence files** of the modules listed in Findings 10, from the module cache.
- **The CS2 install's server binary** (`game/csgo/bin/win64/server.dll`, read only): the names of the `inferno_*` console variables.
- **demoparser2 0.42.3** (IX-034's install) and **the 8 demos**, read with the scripts listed in Method.
