import { IReplay, IReplayPlayer } from "../../../services/dem-manager";
import { PlayerEyes } from "./playerEyes";
import { ReplayIndex } from "./replayIndex";

const FRAMES = 5;
const every = (value: number) => new Array(FRAMES).fill(value);
const player = (more: Partial<IReplayPlayer> = {}): IReplayPlayer =>
  ({ id: 1, name: "one", x: [0, 80, 160, 240, 320], y: every(0), z: every(10), yaw: [170, -170, -170, -170, -170], pitch: every(0), alive: every(1), team: every(2), health: every(100), weapon: every(7), ...more }) as IReplayPlayer;
/** Five frames, 8 ticks apart, from tick 1000, in one round that began long before */
const eyesOf = (players: IReplayPlayer[], more: Partial<IReplay> = {}) =>
  new PlayerEyes(new ReplayIndex({ demo: { tickRate: 64 }, sampleEvery: 8, aimEvery: 2, firstTick: 1000, frameCount: FRAMES, rounds: [{ number: 1, startTick: 900, endTick: 2000, officialEndTick: null }], players, kills: [], ...more } as unknown as IReplay));

describe("what a player sees", () => {
  it("is from their eyes, between two frames, lower as they crouch and nearer through a scope", () => {
    const eyes = eyesOf([player({ crouch: [0, 0, 10, 10, 10], fov: [null, null, 40, 40, null] })]);
    expect(eyes.at(0, 1004)).toMatchObject({ x: 35, y: 0, z: 74, fov: 90, isAlive: true });
    // Steady from the second frame on, and half way down
    expect(eyes.at(0, 1012)).toMatchObject({ x: 120, z: 65 });
    expect(eyes.at(0, 1016)).toMatchObject({ x: 160, z: 56, fov: 40 });
  });

  it("follows the replay's own looks, 32 a second, over half a turn too", () => {
    // 170 degrees, then 5 more every two ticks: past 180 it goes on
    const eyes = eyesOf([player({ aimYaw: [1700, ...new Array(16).fill(50)], aimPitch: [-20, 0, 10, ...new Array(14).fill(0)] })]);
    expect(eyes.at(0, 1000)).toMatchObject({ yaw: 170, pitch: -2 });
    expect(eyes.at(0, 1003)).toMatchObject({ yaw: 177.5, pitch: -1.5 });
    expect(eyes.at(0, 1008)?.yaw).toBe(190);
  });

  it("goes the short way round with the frames' looks, of an older replay", () => {
    expect(eyesOf([player()]).at(0, 1004)?.yaw).toBe(180);
  });

  it("stays at what a killed player saw last", () => {
    const kills = [{ tick: 1012, attacker: null, victim: 0, x: 120, y: 0, z: 10 }];
    const eyes = eyesOf([player({ alive: [1, 1, 0, 0, 0] })], { kills } as never);
    expect(eyes.at(0, 1010)?.isAlive).toBe(true);
    const last = eyes.at(0, 1030);
    expect(last).toMatchObject({ isAlive: false });
    expect(last).toEqual({ ...eyes.at(0, 1011), isAlive: false });
  });

  it("goes on with a player who is killed by the game as they change sides, and is back at once", () => {
    const kills = [{ tick: 1004, attacker: null, victim: 0, x: 40, y: 0, z: 10 }];
    const eyes = eyesOf([player()], { kills } as never);
    expect([eyes.at(0, 1006)?.isAlive, eyes.at(0, 1010)?.isAlive]).toEqual([false, true]);
    expect(eyes.at(0, 1016)).toMatchObject({ x: 160, isAlive: true });
  });

  it("looks as a round starts the way the player stands when they are back in it", () => {
    const rounds = [
      { number: 1, startTick: 900, endTick: 1005, officialEndTick: null },
      { number: 2, startTick: 1008, endTick: 2000, officialEndTick: null },
    ];
    // 90 degrees until they respawn at tick 1016, then 270
    const eyes = eyesOf([player({ x: [0, 0, 5000, 5000, 5000], aimYaw: [900, ...new Array(7).fill(0), 1800, ...new Array(8).fill(0)], aimPitch: new Array(17).fill(0) })], { rounds } as never);
    const first = eyes.at(0, 1008);
    expect(first?.x).toBe(5000);
    expect(first?.yaw).toBe(270);
    expect(eyes.at(0, 1004)?.yaw).toBe(90);
  });

  it("does not fly to where a player respawns, and is nothing for one who is not there", () => {
    const eyes = eyesOf([player({ x: [0, 0, 5000, 5000, 5000] }), player({ x: every(null as never) })]);
    expect(eyes.at(0, 1012)?.x).toBe(0);
    expect(eyes.at(0, 1016)?.x).toBe(5000);
    expect([eyes.at(1, 1004), eyes.at(7, 1004)]).toEqual([null, null]);
  });
});
