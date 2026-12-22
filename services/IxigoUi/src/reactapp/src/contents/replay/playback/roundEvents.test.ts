import { IReplay, IReplayBombEvent, IReplayKill, IReplayPlayer } from "../../../services/dem-manager";
import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { playerPanelsAt } from "./playerPanels";
import { ReplayIndex } from "./replayIndex";
import { killFeedAt, roundKills } from "./roundKills";
import { beforeMark, roundMarks } from "./roundMarks";
import { scoreAt } from "./score";

// Ticks 1000 to 4992 at 64 a second, a frame every 8: round 1 from 1000, decided at 2600, round 2 from 3000, decided at
// 4600; the teams change places between them
const FRAMES = 500;
const fill = <T,>(value: T) => new Array<T>(FRAMES).fill(value);
const CHANGE = (3000 - 1000) / 8;
const sides = (first: number, then: number) => fill(first).map((side, frame) => (frame < CHANGE ? side : then));
const player = (id: number, team: IReplayPlayer["team"], values: Partial<IReplayPlayer> = {}): IReplayPlayer => ({
  id,
  name: `p${id}`,
  steamId: "0",
  isBot: true,
  x: fill(0),
  y: fill(0),
  z: fill(0),
  yaw: fill(0),
  pitch: fill(0),
  health: fill(100),
  alive: fill(1),
  team,
  weapon: fill(7),
  bullets: fill(30),
  grenades: fill(0),
  armor: fill(87),
  helmet: fill(1),
  kit: fill(0),
  money: fill(3550),
  kills: fill(5),
  deaths: fill(2),
  assists: fill(1),
  ...values,
});
const kill = (tick: number, attacker: number | null, victim: number, weapon = "ak47"): IReplayKill => ({
  tick, attacker, victim, weapon, assister: null, headshot: false, wallbang: false, noscope: false, throughSmoke: false, inAir: false, x: 0, y: 0, z: 0,
});
const bomb = (kind: IReplayBombEvent["kind"], tick: number, by: number | null = 1): IReplayBombEvent => ({ kind, tick, player: by, x: 0, y: 0, z: 0 });

const replay: IReplay = {
  format: 2,
  demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 1000,
  frameCount: FRAMES,
  rounds: [
    { number: 1, startTick: 1000, freezeEndTick: 1100, endTick: 2600, officialEndTick: 3000, winner: "T", reason: "ct_killed", scoreCT: 3, scoreT: 5, timeLimits: [] },
    { number: 2, startTick: 3000, freezeEndTick: 3100, endTick: 4600, officialEndTick: null, winner: "T", reason: "bomb_exploded", scoreCT: 5, scoreT: 4, timeLimits: [] },
  ],
  players: [player(1, sides(TEAM_CT, TEAM_T)), player(2, sides(TEAM_T, TEAM_CT)), player(3, fill(1)), player(4, fill<number | null>(TEAM_T).map((side, frame) => (frame < 100 ? null : side)))],
  grenadeSets: [[43, 43, 45], []],
  shots: [],
  hits: [],
  kills: [kill(1500, 1, 0), kill(1510, 0, 1, "world"), kill(2700, 1, 0), kill(2710, 0, 0, "world"), kill(3500, null, 1, "planted_c4")],
  grenades: [],
  blinds: [],
  bombCarrier: fill<number | null>(null).map((_, frame) => (frame < 50 ? 1 : null)),
  bombEvents: [bomb("pickup", 1010), bomb("plant_start", 1900), bomb("plant", 2100), bomb("defuse", 2600, 0), bomb("plant", 3300), bomb("explode", 4600, null)],
};
const index = new ReplayIndex(replay);

describe("scoreAt", () => {
  it("is the one before the round until it is decided, on the sides as they are in that round", () => {
    expect(scoreAt(index, 1000)).toEqual({ ct: 3, t: 4 });
    expect(scoreAt(index, 2599)).toEqual({ ct: 3, t: 4 });
    expect(scoreAt(index, 2600)).toEqual({ ct: 3, t: 5 });
    expect(scoreAt(index, 2999)).toEqual({ ct: 3, t: 5 });
    // The sides change: the five points are the Counter-Terrorists' now
    expect(scoreAt(index, 3000)).toEqual({ ct: 5, t: 3 });
    expect(scoreAt(index, 4600)).toEqual({ ct: 5, t: 4 });
  });

  it("keeps a side's score where the demo gives none, with the round's point", () => {
    const left = new ReplayIndex({ ...replay, rounds: [replay.rounds[0], { ...replay.rounds[1], scoreT: null }] });
    expect(scoreAt(left, 4599)).toEqual({ ct: 5, t: 5 });
    expect(scoreAt(left, 4600)).toEqual({ ct: 5, t: 6 });
  });

  it("is nil before the first round, and where the demo does not say", () => {
    expect(scoreAt(index, 900)).toEqual({ ct: 0, t: 0 });
    const unknown = new ReplayIndex({ ...replay, rounds: [{ ...replay.rounds[0], scoreCT: null, scoreT: null }] });
    expect(scoreAt(unknown, 1000)).toEqual({ ct: 0, t: 0 });
  });
});

describe("the kill feed", () => {
  const ticksAt = (tick: number, speed = 1, playing = false, most = 5) => killFeedAt(index, tick, speed, playing, most).map((k) => k.tick);

  it("holds each kill from its tick for 8 seconds, oldest first", () => {
    expect(ticksAt(1499)).toEqual([]);
    expect(ticksAt(1500)).toEqual([1500]);
    expect(ticksAt(1510)).toEqual([1500, 1510]);
    expect(ticksAt(1500 + 8 * 64 - 1)).toEqual([1500, 1510]);
    expect(ticksAt(1500 + 8 * 64)).toEqual([1510]);
  });

  it("holds it a second and a half of real time when the replay plays fast", () => {
    expect(ticksAt(1500 + 8 * 64 + 100, 8, true)).toEqual([1500, 1510]);
    expect(ticksAt(1500 + 8 * 64 + 100, 8, false)).toEqual([]);
  });

  it("keeps the last ones when there are too many", () => {
    expect(ticksAt(1600, 1, false, 1)).toEqual([1510]);
  });

  it("leaves out the deaths the server causes once the round is decided, not a kill after it", () => {
    expect(ticksAt(2750)).toEqual([2700]);
    expect(roundKills(index, 0).map((k) => k.tick)).toEqual([1500, 1510, 2700]);
  });

  it("leaves out the players sent off at the very tick the round is decided, not a fall that decided it", () => {
    const at = (kills: IReplayKill[]) => roundKills(new ReplayIndex({ ...replay, kills }), 0).map((k) => k.victim);
    expect(at([kill(1500, 1, 0), kill(2600, 0, 0, "world"), kill(2600, 1, 1, "world")])).toEqual([0]);
    expect(at([kill(1500, 1, 0), kill(2600, 1, 1, "world")])).toEqual([0, 1]);
  });

  it("holds nothing of the round before, and nothing before the first round", () => {
    expect(ticksAt(3000)).toEqual([]);
    expect(ticksAt(900)).toEqual([]);
  });
});

describe("the timeline's marks", () => {
  it("are the round's kills in the victim's side and the bomb's plant, defuse and explosion, by tick", () => {
    expect(roundMarks(index, 0).map((mark) => [mark.kind, mark.tick, mark.kind === "kill" ? mark.side : mark.player])).toEqual([
      ["kill", 1500, TEAM_CT],
      ["kill", 1510, TEAM_T],
      ["plant", 2100, 1],
      ["defuse", 2600, 0],
      ["kill", 2700, TEAM_CT],
    ]);
    expect(roundMarks(index, 1).map((mark) => mark.kind)).toEqual(["plant", "kill", "explode"]);
    expect(roundMarks(index, -1)).toEqual([]);
  });

  it("lead to 3 seconds before, not before the round", () => {
    const [first, , plant] = roundMarks(index, 0);
    expect(beforeMark(index, first)).toBe(1500 - 3 * 64);
    expect(beforeMark(index, plant)).toBe(2100 - 3 * 64);
    expect(beforeMark(index, { ...first, tick: 1050 })).toBe(1000);
  });
});

describe("playerPanelsAt", () => {
  const at = (tick: number) => playerPanelsAt(index, tick);

  it("has every player on a side, in one order, on the side of the moment", () => {
    expect(at(1000).map((p) => [p.name, p.side])).toEqual([["p1", TEAM_CT], ["p2", TEAM_T]]);
    // The fourth joins; the third only watches
    expect(at(1800).map((p) => p.name)).toEqual(["p1", "p2", "p4"]);
    expect(at(3000).map((p) => p.side)).toEqual([TEAM_T, TEAM_CT, TEAM_T]);
  });

  it("shows what the frame at or before the tick holds", () => {
    expect(at(1007)[1]).toEqual({
      player: 1, name: "p2", side: TEAM_T, alive: true, health: 100, armor: 87, helmet: true, kit: false, bomb: true, money: 3550,
      weapon: 7, bullets: 30, grenades: [43, 43, 45], kills: 5, deaths: 2, assists: 1,
    });
    expect(at(1400)[1].bomb).toBe(false);
  });

  it("shows a round from its very start with everybody back, though the frames follow the respawn", () => {
    // Dead at the end of the first round, and still so on the second's first two frames, on the side of before
    const late = fill<number | null>(1).map((_, frame) => (frame >= 200 && frame < CHANGE + 2 ? 0 : 1));
    const side = fill(TEAM_CT).map((of, frame) => (frame < CHANGE + 2 ? of : TEAM_T));
    const respawning = new ReplayIndex({ ...replay, kills: [], players: [player(1, side, { alive: late, x: fill(0).map((_, frame) => (frame < CHANGE + 2 ? 0 : 900)) })] });
    expect(playerPanelsAt(respawning, 2999)[0]).toMatchObject({ alive: false, side: TEAM_CT });
    for (const tick of [3000, 3007, 3016]) {
      expect(playerPanelsAt(respawning, tick)[0]).toMatchObject({ alive: true, side: TEAM_T });
      expect(respawning.samplesAt(tick)).toMatchObject([{ team: TEAM_T, x: 900 }]);
      expect(respawning.sideAt(0, tick)).toBe(TEAM_T);
    }
  });

  it("shows a player dead from the very tick of the kill, with the money and the counts only", () => {
    expect(at(1499)[0].alive).toBe(true);
    expect(at(1500)[0]).toMatchObject({ alive: false, health: 0, armor: null, helmet: false, weapon: null, bullets: null, grenades: [], money: 3550, kills: 5 });
  });

  it("has no value where the replay lacks the track", () => {
    const old = new ReplayIndex({ ...replay, grenadeSets: [], players: [player(1, fill(TEAM_CT), { bullets: fill(null), grenades: fill(null), armor: fill(null), helmet: fill(null), kit: fill(null), money: fill(null), kills: fill(null), deaths: fill(null), assists: fill(null) })] });
    expect(playerPanelsAt(old, 1000)[0]).toMatchObject({ alive: true, health: 100, weapon: 7, bullets: null, grenades: [], armor: null, helmet: false, kit: false, money: null, kills: null });
  });
});
