import { IReplayPlayer } from "../../../services/dem-manager";
import { IReplayBombEvent, IReplayKill } from "../../../services/dem-manager/replayInterfaces";
import { IMapFloor } from "../floors/mapFloors";
import { NO_PANEL_TRACKS } from "../playback/testTracks";
import { IHeights } from "./ground";
import { Levels, PULL } from "./levels";

const radar = { pos_x: 0, pos_y: 0, scale: 1, width: 1000, height: 1000 };
const floor = (number: number, from: number, to: number): IMapFloor => ({ number, image: "", from, to });
const FLOORS = [floor(-1, -Infinity, 0), floor(0, 0, 100), floor(1, 100, Infinity)];

/** Ten squares of 100 units in a line, with these heights */
const line = (...heights: number[]): IHeights => ({ left: 0, top: 0, square: 100, columns: 10, rows: 1, heights: Float32Array.from({ length: 10 }, (_, i) => heights[i] ?? NaN), lowest: Float32Array.from({ length: 10 }, (_, i) => heights[i] ?? NaN) });
// Below: ground under the first four squares; the main floor from the third to the eighth; above: over the third and the fourth
const GRIDS = [line(-90, -90, -90, -90), line(NaN, NaN, 10, 10, 10, 10, 10, 10), line(NaN, NaN, 140, 140)];

const player = (x: number[], z: number[]): IReplayPlayer => ({
  id: 1,
  name: "p",
  steamId: "0",
  isBot: true,
  x,
  y: x.map(() => -50),
  z,
  yaw: [],
  pitch: [],
  health: [],
  alive: x.map(() => 1),
  team: x.map(() => 2),
  weapon: [],
  ...NO_PANEL_TRACKS,
});
const replay = (players: IReplayPlayer[], bombEvents: IReplayBombEvent[] = [], kills: IReplayKill[] = []) => ({ players, bombEvents, kills, firstTick: 1000, frameCount: players[0]?.x.length ?? 0, sampleEvery: 8, demo: { tickRate: 64 } });

describe("the floors pulled apart", () => {
  const levels = new Levels(replay([]), radar, FLOORS, GRIDS);

  it("put a point on the floor with the nearest ground under it", () => {
    expect(levels.floorAt(250, -50, 145)).toBe(2);
    // A jump, or a grenade in the air
    expect(levels.floorAt(250, -50, 400)).toBe(2);
    expect(levels.floorAt(250, -50, 100)).toBe(1);
    expect(levels.floorAt(250, -50, -80)).toBe(0);
    expect(levels.floorAt(650, -50, 400)).toBe(1);
    expect(levels.floorAt(50, -50, 0)).toBe(0);
  });

  it("put a point where two floors join on the one whose own ground is there, not the other's widened to it", () => {
    // A ramp going down from the main floor: its edge, at 10, is widened over the first square of the floor below, at 0
    const ramp = [line(NaN, 0, -20), { ...line(10, 10), lowest: line(10).lowest }];
    const joined = new Levels(replay([]), radar, FLOORS.slice(0, 2), ramp);
    expect([50, 150, 250].map((x) => joined.floorAt(x, -50, 0))).toEqual([1, 0, 0]);
    // In a jump there too
    expect(joined.floorAt(150, -50, 50)).toBe(0);
  });

  it("keep a point on stairs whose square is a little higher than they are, and one under a ceiling below it", () => {
    const stairs = new Levels(replay([]), radar, FLOORS.slice(0, 2), [line(-244), line(135)]);
    expect(stairs.floorAt(50, -50, 112)).toBe(1);
    // A grenade flying 50 under the upper floor's ground, 70 over the lower one's
    const hall = new Levels(replay([]), radar, FLOORS.slice(0, 2), [line(0), line(120)]);
    expect([70, 121].map((z) => hall.floorAt(50, -50, z))).toEqual([0, 1]);
  });

  it("keep a point under a storey of its own floor there, not on the floor below", () => {
    // Nuke's rafters are over its hall on the main floor, and the tunnels under both
    const hall = [line(-90), { ...line(300), lowest: line(10).lowest }];
    const nuke = new Levels(replay([]), radar, FLOORS.slice(0, 2), hall);
    expect([-85, 12, 305].map((z) => nuke.floorAt(50, -50, z))).toEqual([0, 1, 1]);
    expect([12, 60, 305].map((z) => nuke.groundUnder(1, 50, -50, z))).toEqual([10, 10, 300]);
  });

  it("keep a point in a hole of its floor's mesh there: on a box in a corner, not on the ground far below", () => {
    // Nuke's site A, where the planter crouched at -400: the mesh has a hole at the box, and site B under it
    const site = [line(-765), { ...line(-411), lowest: line(NaN).lowest }];
    const nuke = new Levels(replay([]), radar, FLOORS.slice(0, 2), site);
    expect(nuke.floorAt(50, -50, -400)).toBe(1);
    expect(nuke.floorAt(50, -50, -750)).toBe(0);
  });

  it("leave who was on a floor there while no ground is near", () => {
    // Over ground of the lowest floor alone, 400 higher: on a rail of the floor over it
    expect(levels.floorAt(50, -50, 310)).toBe(0);
    expect(levels.floorAt(50, -50, 310, 2)).toBe(2);
    // Down to it, they are on it
    expect(levels.floorAt(50, -50, -20, 2)).toBe(0);
  });

  it("put who leaves the building the floors are of on the main one, however high: off the bank's roof along a wall", () => {
    // The bank is the first three squares, its roof at 140 over them; west of it a wall, 160 over the street
    const bank = [line(0, 0, 0, 0, 0, 0), line(140, 140, 140)];
    const [street, roof] = [floor(0, -Infinity, 100), floor(1, 100, Infinity)];
    // On its eaves they are on the roof still
    const along = [250, 340, 360, 450].map((x) => new Levels(replay([]), { ...radar, floors_within: [0, 0, 300, 100] }, [street, roof], bank).floorAt(x, -50, 160, 1));
    expect(along).toEqual([1, 1, 0, 0]);
    // Without walls it is the floor they were on: on a rail
    expect(new Levels(replay([]), radar, [street, roof], bank).floorAt(450, -50, 160, 1)).toBe(1);
    // Inside, in a jump high over the roof, they are on the roof still
    expect(new Levels(replay([]), { ...radar, floors_within: [0, 0, 300, 100] }, [street, roof], bank).floorAt(250, -50, 300, 1)).toBe(1);
  });

  it("put a point under all the ground there on the nearest above it, and one without ground by its height", () => {
    expect(levels.floorAt(650, -50, -300)).toBe(1);
    expect(levels.floorAt(950, -50, 150)).toBe(2);
    expect(levels.floorAt(950, -50, -20)).toBe(0);
  });

  it("move the main floor nowhere, the others 700 units each", () => {
    expect([0, 1, 2].map((i) => levels.liftOf(i))).toEqual([-PULL, 0, PULL]);
    expect(levels.liftAt(250, -50, 145)).toBe(700);
    expect(levels.groundUnder(2, 250, -50, 300)).toBe(140);
    expect(levels.groundUnder(1, 650, -50, -300)).toBeNull();
    expect(levels.groundUnder(2, 650, -50, 300)).toBeNull();
  });

  it("tell who is hidden under the floor that is open: on a box and in a jump too, and not for a step to its edge", () => {
    // Along the main floor at 10, under the upper one from the 10th frame on; a box and a jump, and one frame out of there
    const frames = Array.from({ length: 40 }, (_, f) => f);
    const x = frames.map((f) => (f < 10 || f === 25 ? 350 : 250));
    const z = frames.map((f) => (f >= 14 && f < 20 ? 45 : f >= 30 && f < 33 ? 60 : 10));
    const under = new Levels(replay([player(x, z)]), radar, FLOORS, GRIDS);
    // As the open map is drawn: a slab 130 over the ground, from 200 to 300 along x
    const marks = under.playerMarks(2, (px, _py, ground) => px > 200 && px < 300 && 140 > ground + 116);
    expect(Array.from(marks[0])).toEqual(frames.map((f) => (f < 10 ? 0 : -1)));
    // Nobody is under the floor they are on
    expect(Array.from(under.playerMarks(1, () => true)[0])).toEqual(frames.map(() => 0));
    // With the lowest open they are over it
    expect(Array.from(under.playerMarks(0, () => true)[0])).toEqual(frames.map(() => 1));
  });

  it("are in sight beside the building the floors are of, also while its lowest one is open", () => {
    // The building goes from 0 to 300 along x: out of it from the 20th frame on, but for a step back in of three
    const frames = Array.from({ length: 60 }, (_, f) => f);
    const x = frames.map((f) => (f < 20 || (f >= 40 && f < 43) ? 290 : 310));
    const z = frames.map(() => 10);
    const house = { ...radar, floors_within: [0, 0, 300, 100] as [number, number, number, number] };
    const levels = new Levels(replay([player(x, z)]), house, FLOORS, GRIDS);
    expect(Array.from(levels.playerMarks(0, () => true)[0])).toEqual(frames.map((f) => (f < 20 ? 1 : 0)));
    // So is what lies there; upstairs is over the open floor wherever it is, and with storeys all over the map so is the main one
    expect([levels.markOf(0, 1, 310, -50, 10, () => true), levels.markOf(0, 1, 290, -50, 10, () => true), levels.markOf(0, 2, 310, -50, 140, () => true)]).toEqual([0, 1, 1]);
    expect(new Levels(replay([]), radar, FLOORS, GRIDS).markOf(0, 1, 310, -50, 10, () => true)).toBe(1);
  });

  it("leave a map with one floor where it is", () => {
    const one = new Levels(replay([player([250, 250], [10, 10])]), radar, [], [GRIDS[1]]);
    expect([one.liftOf(0), one.liftAt(250, -50, 10), one.playerLift(0, 1)]).toEqual([0, 0, 0]);
  });
});

describe("a player's floor", () => {
  it("does not change for a jump shorter than half a second", () => {
    // Four frames are half a second: three on the floor above are none
    const z = Array.from({ length: 30 }, (_, f) => (f >= 10 && f < 13 ? 145 : 12));
    const levels = new Levels(replay([player(z.map(() => 250), z)]), radar, FLOORS, GRIDS);
    for (let f = 0; f < 30; f++) expect(levels.playerLift(0, f)).toBeCloseTo(0);
  });

  it("is theirs at once after a respawn, whatever floor they were on: they do not float down to it", () => {
    // Upstairs until the 20th frame, dead for six, then on the main floor a room away
    const x = Array.from({ length: 50 }, (_, f) => (f < 26 ? 250 : 750));
    const z = Array.from({ length: 50 }, (_, f) => (f < 26 ? 145 : 12));
    const dead = { ...player(x, z), alive: x.map((_, f) => (f >= 20 && f < 26 ? 0 : 1)) };
    // Alive until the round ends, then moved to the spawn from one frame to the next
    const moved = player(x, z);
    const levels = new Levels(replay([dead, moved]), radar, FLOORS, GRIDS);
    for (const p of [0, 1]) {
      for (let f = 26; f < 32; f += 0.25) expect(levels.playerLift(p, f)).toBeCloseTo(0);
      for (let f = 15; f < 20; f += 0.25) expect(levels.playerLift(p, f)).toBeCloseTo(PULL);
    }
    for (let f = 20; f < 26; f += 0.25) expect(levels.playerLift(1, f)).toBeCloseTo(PULL);
  });

  it("changes as a glide of half a second, the same forwards and backwards", () => {
    const z = Array.from({ length: 40 }, (_, f) => (f >= 20 ? 145 : 12));
    const levels = new Levels(replay([player(z.map(() => 250), z)]), radar, FLOORS, GRIDS);
    const lifts = Array.from({ length: 80 }, (_, i) => levels.playerLift(0, i / 2));
    expect(levels.playerLift(0, 17.9)).toBeCloseTo(0);
    expect(levels.playerLift(0, 20)).toBeCloseTo(PULL / 2);
    expect(levels.playerLift(0, 22.1)).toBeCloseTo(PULL);
    for (let i = 1; i < lifts.length; i++) {
      expect(lifts[i]).toBeGreaterThanOrEqual(lifts[i - 1] - 1e-6);
      expect(lifts[i] - lifts[i - 1]).toBeLessThanOrEqual(PULL / 8 + 1e-6);
    }
  });
});

describe("who is killed", () => {
  const FRAMES = 40;
  /** A player who stands for 20 frames, then goes this way, a place a frame, and is killed after its last one, half a frame later; where they are drawn */
  const killedOn = (stands: [number, number], way: [number, number][], [within, floors, grids]: [Partial<typeof radar> & { floors_within?: [number, number, number, number] }, IMapFloor[], IHeights[]] = [{}, FLOORS, GRIDS]) => {
    const places = Array.from({ length: FRAMES }, (_, f) => (f < 20 ? stands : way[Math.min(way.length - 1, f - 20)]));
    const last = 19 + way.length;
    const victim = { ...player(places.map(([x]) => x), places.map(([, z]) => z)), alive: places.map((_, f) => (f <= last ? 1 : 0)) };
    const tick = 1000 + last * 8 + 4;
    const kill = { tick, victim: 0, attacker: null, x: places[last][0], y: -50, z: places[last][1] } as IReplayKill;
    const levels = new Levels(replay([victim], [], [kill]), { ...radar, ...within }, floors, grids);
    return { levels, last, lies: [tick, tick + 200].map((t) => levels.playerFloor(0, t)), lifts: Array.from({ length: last * 4 + 4 }, (_, i) => levels.playerLift(0, i / 4)) };
  };

  it("as they land from the floor above lies on the one they came down to, and is there by then, gliding", () => {
    // Off the upper floor, at 140, over the main one's ground, at 10
    const fall: [number, number][] = [[350, 142], [380, 142], [410, 120], [440, 80], [450, 20], [460, 12], [470, 12]];
    for (const frames of [3, 4, 5, 6, 7]) {
      const { lies, lifts } = killedOn([350, 142], fall.slice(0, frames));
      expect(lies).toEqual([1, 1]);
      expect(lifts[60]).toBeCloseTo(PULL);
      // A quarter of a frame before its end
      expect(lifts[lifts.length - 1]).toBeLessThanOrEqual(PULL / 8);
      lifts.slice(1).forEach((lift, i) => expect(Math.abs(lift - lifts[i])).toBeLessThanOrEqual(PULL / 4));
    }
  });

  it("right as they come to another floor is marked as on it, however short they were there", () => {
    // Off the upper floor's edge, two frames over the main one's ground
    const { levels, last } = killedOn([350, 142], [[380, 142], [450, 20], [460, 12]]);
    const [marks] = levels.playerMarks(1, () => true);
    const floors = Array.from({ length: last + 1 }, (_, f) => levels.playerFloor(0, 1000 + f * 8));
    expect(floors.lastIndexOf(2)).toBeGreaterThanOrEqual(last - 3);
    expect(floors[last]).toBe(1);
    expect(Array.from(marks).slice(0, last + 1)).toEqual(floors.map((f) => (f === 2 ? 1 : 0)));
  });

  it("on a box or a rail the mesh has a hole at lies there, also dropping onto it, not on the ground far below", () => {
    // From the floor over the main one onto a rail of it, 420 over the ground of the lowest floor, the only one there
    const onRail = (...way: [number, number][]) => killedOn([250, 142], [...Array.from({ length: 8 }, (): [number, number] => [50, 330]), ...way]);
    expect(onRail([50, 330], [50, 330]).lies).toEqual([2, 2]);
    expect(onRail([50, 360], [50, 380], [50, 388], [50, 384], [50, 364], [50, 332]).lies).toEqual([2, 2]);
    const dropped = onRail([50, 326], [50, 300], [50, 262], [50, 212], [50, 212]);
    expect(dropped.lies).toEqual([2, 2]);
    for (const lift of dropped.lifts) expect(lift).toBeCloseTo(PULL);
    // Lower still they come near the ground there, and lie on it; only the last half second of their life goes down to it
    const fallen = onRail([50, 300], [50, 212], [50, 100], [50, 20]);
    expect(fallen.lies).toEqual([0, 0]);
    for (const lift of fallen.lifts.slice(0, 27 * 4)) expect(lift).toBeCloseTo(PULL);
    expect(fallen.lifts[fallen.lifts.length - 1]).toBeLessThanOrEqual(PULL * (2 / 8 - 1));
  });

  it("where two floors meet lies on theirs, whose ground is right under them", () => {
    // Down a step from the main floor's ground, at 10, to the lowest floor's, at 0, which goes on under it
    const step: Parameters<typeof killedOn>[2] = [{}, FLOORS.slice(0, 2), [line(0, 0, 0, 0), line(10, 10, 10, 4)]];
    expect(killedOn([250, 10], [[320, 2], [340, 2]], step).lies).toEqual([1, 1]);
  });

  it("in the air beside the building the floors are of lies in the street, however high; on a ledge there, on their floor", () => {
    // The bank is the first three squares, its roof at 140 over them and the street at -40
    const bank: Parameters<typeof killedOn>[2] = [{ floors_within: [0, 0, 300, 100] }, [floor(0, -Infinity, 100), floor(1, 100, Infinity)], [line(-40, -40, -40, -40, -40, -40), line(140, 140, 140)]];
    const beside = (...heights: number[]) => killedOn([290, 140], heights.map((z, i): [number, number] => [Math.min(340, 300 + i * 12), z]), bank).lies;
    // As high as a jump goes, a frame before and after, and stepping off the edge
    expect([[171, 190], [171, 190, 197], [171, 190, 197, 190], [140, 134, 115]].map((heights) => beside(...heights))).toEqual([[0, 0], [0, 0], [0, 0], [0, 0]]);
    // Standing on its eaves, and going down their slope
    expect([[140, 140, 140, 140], [140, 128, 116, 104, 92]].map((heights) => beside(...heights))).toEqual([[1, 1], [1, 1]]);
  });

  it("near the ceiling of a jump under another floor lies where they jumped", () => {
    expect(killedOn([250, 12], [[250, 40], [250, 60], [250, 70]]).lies).toEqual([1, 1]);
  });
});

describe("what a player had", () => {
  // The player walks on the floor over the main one, climbs a rail over ground of the lowest alone, and dies there
  const x = [250, 250, 250, 250, 250, 50, 50, 50, 50, 50, 50, 50];
  const z = [142, 142, 142, 142, 142, 330, 330, 330, 330, 330, 330, 330];
  const climber = { ...player(x, z), alive: x.map((_, f) => (f < 9 ? 1 : 0)) };
  const event = (kind: IReplayBombEvent["kind"], tick: number, at: [number, number, number]): IReplayBombEvent => ({ kind, tick, player: 0, x: at[0], y: at[1], z: at[2] }) as IReplayBombEvent;

  it("stays on their floor: they, where they died, and the bomb they planted there", () => {
    const levels = new Levels(replay([climber], [event("plant", 1056, [50, -50, 330])]), radar, FLOORS, GRIDS);
    for (let f = 0; f < 9; f += 0.5) expect(levels.playerLift(0, f)).toBeCloseTo(PULL);
    expect(levels.playerFloor(0, 1000 + 8.6 * 8)).toBe(2);
    expect(levels.playerFloor(0, 1090)).toBe(2);
    expect(levels.bombLift(1060)).toBe(PULL);
  });

  it("goes with the bomb as it falls to another floor, from their feet, in the second it takes", () => {
    const levels = new Levels(replay([climber], [event("drop", 1056, [50, -50, -88])]), radar, FLOORS, GRIDS);
    // Dropped at a height of 330, it is given the ground's, -88, from the start
    const feet = PULL + 330 + 88;
    expect([1056, 1088, 1120, 2000].map((tick) => levels.bombLift(tick))).toEqual([feet, (feet - PULL) / 2, -PULL, -PULL]);
    // None on the ground yet
    expect(levels.bombLift(1050)).toBe(0);
    // Off a ledge on a map with one floor
    const one = new Levels(replay([climber], [event("drop", 1056, [50, -50, 30])]), radar, [], [GRIDS[1]]);
    expect([1056, 1088, 1120].map((tick) => one.bombLift(tick))).toEqual([300, 150, 0]);
  });

  it("goes with a grenade they threw until it lands on another floor, once and gliding", () => {
    // From the upper floor over the edge: over the main floor's ground, high in the air, then down to it
    const points = Array.from({ length: 24 }, (_, i) => [250 + i * 16, -50, i < 16 ? 400 : 400 - (i - 15) * 48]);
    const grenade = { thrower: 0, throwTick: 1016, path: points.flat(), x: 620, y: -50, z: 12 };
    const levels = new Levels(replay([climber]), radar, FLOORS, GRIDS);
    const floors = Array.from({ length: 30 }, (_, i) => levels.grenadeFloor(grenade, 1016 + i * 4));
    expect([floors[0], floors[15], floors[29]]).toEqual([2, 2, 1]);
    expect(floors.filter((floor, i) => i > 0 && floor !== floors[i - 1])).toHaveLength(1);
    const lifts = Array.from({ length: 60 }, (_, i) => levels.grenadeLift(grenade, 1016 + i * 4));
    // There as it lands, with the last point of its path
    expect([lifts[0], lifts[23], lifts[59]]).toEqual([PULL, 0, 0]);
    lifts.slice(1).forEach((lift, i) => expect(Math.abs(lift - lifts[i])).toBeLessThanOrEqual(PULL / 8 + 1e-6));
  });

  it("stays on the floor of a grenade that flies low over another one and comes back, but not on that of one that rests there", () => {
    // Along the main floor, near the ground of the one over it for a second and a half, or for two and a half
    const along = (visit: number) => Array.from({ length: 64 }, (_, i) => (i >= 12 && i < 12 + visit ? [250, -50, 150] : [650, -50, 40]));
    const lifts = [24, 40].map((visit) => {
      const levels = new Levels(replay([player([650, 650], [12, 12])]), radar, FLOORS, GRIDS);
      const grenade = { thrower: 0, throwTick: 1000, path: along(visit).flat(), x: 650, y: -50, z: 12 };
      return Math.max(...Array.from({ length: 64 }, (_, i) => levels.grenadeLift(grenade, 1000 + i * 4)));
    });
    expect(lifts).toEqual([0, PULL]);
  });

  it("leaves the hand where they are drawn, also at the edge of another floor and on their way between two", () => {
    // Dropped over the edge at once: a step in front of the thrower it is already near the main floor's ground
    const over = Array.from({ length: 24 }, (_, i) => [250 + Math.min(1, i / 2) * 250, -50, Math.max(14, 170 - i * 30)]);
    const drop = { thrower: 0, throwTick: 1016, path: over.flat(), x: 500, y: -50, z: 12 };
    const edge = new Levels(replay([climber]), radar, FLOORS, GRIDS);
    expect(edge.grenadeFloor(drop, 1016)).toBe(2);
    const lifts = Array.from({ length: 97 }, (_, i) => edge.grenadeLift(drop, 1016 + i));
    expect(lifts[0]).toBeCloseTo(PULL);
    // Half a second later it is down there, as smoothly as a player
    expect(lifts[32]).toBeCloseTo(0);
    lifts.slice(1).forEach((lift, i) => expect(Math.abs(lift - lifts[i])).toBeLessThanOrEqual(PULL / 32 + 1e-6));

    // Up the stairs in the 20th frame, thrown in the middle of the glide, to where they go
    const stairs = Array.from({ length: 40 }, (_, f) => (f >= 20 ? 145 : 12));
    const between = new Levels(replay([player(stairs.map(() => 250), stairs)]), radar, FLOORS, GRIDS);
    const thrown = { thrower: 0, throwTick: 1160, path: Array.from({ length: 24 }, () => [250, -50, 200]).flat(), x: 250, y: -50, z: 145 };
    expect(between.playerLift(0, 20)).toBeCloseTo(PULL / 2);
    expect(between.grenadeLift(thrown, 1160)).toBeCloseTo(PULL / 2);
    expect(between.grenadeLift(thrown, 1192)).toBeCloseTo(PULL);
    // The bomb too
    const dropped = new Levels(replay([player(stairs.map(() => 250), stairs)], [event("drop", 1160, [250, -50, 142])]), radar, FLOORS, GRIDS);
    expect([1160, 1300].map((tick) => dropped.bombLift(tick))).toEqual([PULL / 2 + 3, PULL]);
  });

  it("is on the floor of its place when nobody threw it, and stays put on a map with one floor", () => {
    const levels = new Levels(replay([climber]), radar, FLOORS, GRIDS);
    expect(levels.grenadeFloor({ thrower: null, throwTick: 0, path: [], x: 250, y: -50, z: 145 }, 50)).toBe(2);
    const one = new Levels(replay([climber], [event("plant", 1056, [50, -50, 330])]), radar, [], [GRIDS[1]]);
    expect([one.bombLift(1060), one.grenadeLift({ thrower: 0, throwTick: 0, path: [], x: 0, y: 0, z: 0 }, 5), one.playerFloor(0, 1010)]).toEqual([0, 0, 0]);
  });
});
