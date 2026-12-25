import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { IRadar } from "../../../services/radars";
import { drawBombOnMap, drawBombOnPlayers } from "../canvas/drawBomb";
import { chalkPicture } from "../canvas/drawDeath";
import { EffectPictures } from "../canvas/drawEffects";
import { drawHits, drawShotsAndKills } from "../canvas/drawEvents";
import { drawBurstsAndBlinded, drawGrenadeFlights } from "../canvas/drawGrenades";
import { drawLabels, labelHeight, labelOf, setLabelFont } from "../canvas/drawPlayers";
import { FloorShapes } from "../canvas/floorShapes";
import { ICanvasSize, IMapPoint, IOwner, IProjection } from "../canvas/projection";
import { WeaponIcons } from "../canvas/weaponIcons";
import { INavMesh } from "../floor/navMesh";
import { FloorMark, IFloorMarks, ONE_FLOOR } from "../floors/FloorView";
import { IMapFloor } from "../floors/mapFloors";
import { bombStateAt } from "../playback/bombState";
import { grenadeMomentAt, IEffect } from "../playback/grenadeMoment";
import { momentAt } from "../playback/moment";
import { IPlayerSample, ReplayIndex } from "../playback/replayIndex";
import { MAN_TOP } from "./bodies";
import { cameraFor, ICamera, IHold, IWorld, Vector } from "./camera";
import { fireOf, puffsOf } from "./effects3d";
import { feetOf, groundHeights, heightAt, IHeights, onPicture, surfaceOf } from "./ground";
import { pushedUp } from "./labels";
import { IRealMap, slices } from "../../../services/real-maps";
import { IEyes, PlayerEyes } from "../playback/playerEyes";
import { PERSON } from "./bodies";
import { Levels } from "./levels";
import { drawOverEyes, smokeBefore, whiteOf } from "./real/drawEyes";
import { eyesCamera } from "./real/eyesCamera";
import { cutFloors, placesBeen } from "./real/cutFloors";
import { isUnder, ITops, Overhead, topAt } from "./real/Overhead";
import { IFromAbove, RealMap } from "./real/RealMap";
import { RealPrograms } from "./real/RealPrograms";
import { StillMap } from "./real/StillMap";
import { IMan, IMoment3d, Scene } from "./Scene";
import { worldBetween, worldOf } from "./world";

/** What a map needs for its 3D view: its picture and the heights of its ground */
export interface IView3dInputs {
  radar: IRadar;
  /** The map's floors, from the lowest up, and the picture of each; on a map with one floor none, and its picture */
  floors: IMapFloor[];
  pictures: (HTMLImageElement | ImageData)[];
  mesh: INavMesh;
}

/** What the page shows at the moment */
export interface IFrame {
  tick: number;
  playing: boolean;
  speed: number;
  canvas: ICanvasSize;
  /** The flat map's projection: the change of view starts and ends there */
  flat: IProjection;
  icons: WeaponIcons | null;
  shapes: FloorShapes;
  pictures: EffectPictures;
  /** Seconds of real time since the last frame: the names glide to their places */
  since: number;
  /** The player the person has chosen, by their index; null for nobody */
  chosen: number | null;
  /** How the floors of the real map are shown */
  floors: IFloorsShown;
}

/** How the person wants the floors of the real map: one open, or all of them pulled apart */
export interface IFloorsShown {
  areApart: boolean;
  /** Open where the chosen player is */
  isFollowing: boolean;
  /** Open at this one, by its number, while following nobody */
  floor: number;
}

/** What was drawn last, for the automated tests: they cannot read it from the graphics card */
export interface IDrawn3d {
  camera: ICamera;
  moment: IMoment3d;
  /** The players the living men of the moment are, in their order: indexes into the replay's players */
  living: number[];
  /** The real map is drawn, open at the floor of this number; or its floors are apart (null). Not set while the ground is drawn instead. `isWhole`: with all its pictures */
  real?: { open: number | null; isWhole: boolean };
  /** How high the real map is drawn at a place, as straight from above, read from the graphics card: for the tests alone, since it takes a while */
  topAt?: (x: number, y: number) => number;
  /** Where each of their names was drawn: the middle of its foot, its width and its height with the weapon */
  labels: { player: number; x: number; y: number; width: number; height: number }[];
}

/** A little man's height, in CSS pixels (Marco, 2026-12-22): smaller where the canvas is, but never under the first */
const MAN = { least: 20, most: 27, fullSizeFrom: 640 };
/** Zoomed in he does not shrink under his own size: his height at the least, in game units */
const MAN_UNITS = 60;
/** Above the ground, in game units, so that a slope does not hide his ring */
const OVER_GROUND = 3;
/** A chalk outline's side, in a man's heights */
const OUTLINE_SIDE = 2.3;
/** The chalk comes after a man has fallen, and takes this long; in seconds */
const CHALK_SECONDS = 0.45;
/** The chalk's picture, in pixels */
const CHALK_PIXELS = 256;
const COLOURS: Record<number, [number, number, number]> = { [TEAM_T]: [0.93, 0.62, 0.16], [TEAM_CT]: [0.3, 0.62, 0.95] };
/** The names go this share of the way to their places in a second, times itself: there in about a quarter of one */
const LABEL_GLIDE = 12;
/** The real map is cut this high over the ground, in game units: over the heads, under the ceilings */
const CUT = 110;
/** The floors come together, or go apart, in so many seconds */
const PULL_SECONDS = 0.5;
/** How much is seen of what burns or smokes on a floor over the open one, and of the names there */
const OVER_OPEN = 0.25;
const NAME_ELSEWHERE = 0.5;
/** A smoke as high as the game's: nobody standing sees over it */
const SMOKE_HEIGHT_REAL = 175;
/** A name this far above its player, in CSS pixels, is tied to them by a line */
const TIED_FROM = 10;

/**
 * The 3D view of a replay (IX-102): on its WebGL canvas the map, the little men, the outlines, the smokes and the fires;
 * over it, on the players' canvas, the names and what the flat view draws there too, by the same functions.
 */
export class View3d {
  drawn: IDrawn3d | null = null;
  private readonly scene: Scene;
  private readonly inputs: Pick<IView3dInputs, "radar" | "floors" | "mesh">;
  private readonly grids: IHeights[];
  private readonly levels: Levels;
  /** The index of the main floor */
  private readonly main: number;
  /** How far up each player's name is */
  private readonly ups = new Map<number, number>();
  /** The map with its floors together, and apart; and how far apart they are now, from 0 to 1: always, on the ground */
  private readonly together: IWorld;
  private readonly apart: IWorld;
  private pulled = 1;
  private real: RealMap | null = null;
  private programs: RealPrograms | null = null;
  private readonly still: StillMap;
  private overhead: Overhead | null = null;
  /** Who is hidden under each open floor, worked out once with what is drawn of it */
  private readonly hidden = new WeakMap<ITops, Int8Array[]>();
  private isDisposed = false;
  private readonly eyes: PlayerEyes;
  /** The index of the floor that is open */
  private open: number;

  /** Throws where there can be no 3D view: no WebGL2, or no ground on the map's picture */
  constructor(private readonly gl: WebGL2RenderingContext, private readonly index: ReplayIndex, { radar, floors, pictures, mesh }: IView3dInputs) {
    this.grids = groundHeights(mesh.areas, radar, floors);
    if (this.grids.length === 0) throw new Error("3D view: no ground on the map's picture");
    this.inputs = { radar, floors, mesh };
    this.eyes = new PlayerEyes(index);
    this.grids.forEach((grid, i) => {
      const pixels = pictureUnder(grid, pictures[i], radar);
      if (pixels) onPicture(grid, pixels);
    });
    this.main = Math.max(0, floors.findIndex((floor) => floor.number === 0));
    this.levels = new Levels(index.replay, radar, floors, this.grids);
    const lifts = this.grids.map((_, floor) => this.levels.liftOf(floor));
    const feet = this.grids.map(feetOf);
    this.open = this.main;
    this.apart = worldOf(this.grids, feet, lifts, this.main);
    this.together = this.grids.length > 1 ? worldOf(this.grids, feet, lifts.map(() => 0), this.main) : this.apart;
    this.scene = new Scene(gl);
    this.still = new StillMap(gl);
    this.scene.setGround(
      this.grids.map((grid, i) => ({ surface: surfaceOf(grid, feet[i]), picture: pictures[i], lift: lifts[i] })),
      { left: radar.pos_x, top: radar.pos_y, width: radar.width * radar.scale, height: radar.height * radar.scale }
    );
    for (const team of [TEAM_T, TEAM_CT]) {
      const chalk = chalkPicture(team, CHALK_PIXELS);
      if (chalk) this.scene.setOutline(team, chalk);
    }
  }

  /** The map as it is held now */
  get world(): IWorld {
    return this.pulled >= 1 ? this.apart : worldBetween(this.together, this.apart, this.pulled);
  }

  get hasReal(): boolean {
    return this.real !== null;
  }

  /** The number of the floor that is open; null with the floors apart, or without the real map */
  get openFloor(): number | null {
    return this.real && this.pulled < 1 ? this.inputs.floors[this.open]?.number ?? 0 : null;
  }

  /** Another one when the real map's walls would be drawn otherwise from the same place; 0 without them */
  get realVersion(): number {
    return this.real?.version ?? 0;
  }

  /** The real map is there with all its pictures */
  get isRealWhole(): boolean {
    return this.real?.isWhole ?? false;
  }

  /** Has the graphics card get ready to draw a real map, while its files still come */
  prepareReal() {
    this.programs = this.programs ?? new RealPrograms(this.gl);
  }

  /**
   * Has the map's real walls drawn in place of the ground: as soon as their shape and light are on the graphics card
   * (`onShown`), their pictures as they come. False when the view was given up meanwhile. `isWaitedFor`: the person looks at
   * the 3D view, so the work may take more of each frame.
   */
  async setReal(map: IRealMap, isWaitedFor: () => boolean, { onStep, onShown }: { onStep?: (share: number) => void; onShown?: () => void } = {}): Promise<boolean> {
    if (this.isDisposed) {
      map.stop();
      return false;
    }
    this.prepareReal();
    const real = new RealMap(this.gl, map, this.programs as RealPrograms);
    const { radar, floors, mesh } = this.inputs;
    const { replay } = this.index;
    let isThere = false;
    let hasFailed = false;
    try {
      real.setFloors(cutFloors(mesh.areas, radar, floors, placesBeen(replay.players, replay.frameCount), map.head.box));
      isThere = await real.load(() => !this.isDisposed && !hasFailed, slices(() => (isWaitedFor() ? 2 : 1)), {
        onStep,
        onShown: () => {
          this.real = real;
          this.overhead = new Overhead(this.gl, real);
          onShown?.();
        },
      });
    } catch (error) {
      // The other pictures still on their way are let go of as well
      hasFailed = true;
      throw error;
    } finally {
      if (!isThere) {
        this.real = null;
        real.dispose();
      }
    }
    return isThere;
  }

  /** Brings the floors together or apart, by so many seconds; whether they are on their way */
  pull(seconds: number, { areApart }: IFloorsShown): boolean {
    const goal = this.real && this.grids.length > 1 && !areApart ? 0 : 1;
    if (this.pulled === goal) return false;
    const step = seconds / PULL_SECONDS;
    this.pulled = goal > this.pulled ? Math.min(1, this.pulled + step) : Math.max(0, this.pulled - step);
    return true;
  }

  /**
   * Draws a moment, held so; `change` goes from 0, the flat map, to 1. Returns whether the names are still on their way:
   * then the next frame has something to draw even if nothing else moves.
   */
  draw(ctx: CanvasRenderingContext2D, hold: IHold, change: number, frame: IFrame): boolean {
    const { index } = this;
    const { tick, playing, speed, canvas, icons } = frame;
    const tickRate = index.replay.demo.tickRate;
    const { world, real } = this;
    const camera = cameraFor(world, canvas, hold, change, frame.flat);
    this.open = this.openAt(tick, frame);
    // How far each floor is from its own height
    const apart = change * this.pulled;
    const marks = this.marksAt(tick);
    const shots = momentAt(index, tick, speed, playing);
    const grenades = grenadeMomentAt(index, tick, speed, playing);
    const bomb = bombStateAt(index, tick);
    const samples = index.samplesAt(tick);

    const playersFrame = index.playersFrameAt(tick);
    const lifts = new Map(samples.map((sample) => [sample.index, this.levels.playerLift(sample.index, playersFrame) * apart]));
    const living = samples.map((sample) => ({
      ...this.manAt(camera, canvas, sample, this.groundZ(sample) + (lifts.get(sample.index) ?? 0)),
      isElsewhere: marks.player(sample.index) !== 0,
      isChosen: sample.index === frame.chosen,
    }));
    const fallen = index.deathsAt(tick).map((death) => {
      const z = this.groundZ(death);
      const floor = this.levels.playerFloor(death.index, death.tick);
      lifts.set(death.index, this.levels.liftOf(floor) * apart);
      // On the ground, also when they were killed in a jump
      const man = this.manAt(camera, canvas, death, (this.levels.groundUnder(floor, death.x, death.y, z) ?? z) + this.levels.liftOf(floor) * apart);
      return { ...man, dead: (tick - death.tick) / tickRate, team: death.team };
    });
    const sources = { tickRate, shapes: frame.shapes, pictures: frame.pictures, levels: this.levels, grids: this.grids, apart, tick };
    const seenOf = (effect: IEffect) => (this.levels.grenadeFloor(effect.grenade, tick) > this.open && marks !== ONE_FLOOR ? OVER_OPEN : 1);
    const burning = (effect: IEffect, ended: boolean) => {
      const fire = fireOf(effect, ended, sources);
      const seen = seenOf(effect);
      return fire ? [{ decal: { ...fire.decal, opacity: fire.decal.opacity * seen }, flames: fire.flames.map((flame) => ({ ...flame, opacity: flame.opacity * seen })) }] : [];
    };
    const fires = [...grenades.scorches.flatMap((effect) => burning(effect, true)), ...grenades.fires.flatMap((effect) => burning(effect, false))];
    const moment: IMoment3d = {
      men: [...fallen, ...living],
      outlines: fallen.map(({ at, size, yaw, team, dead }) => ({ at, size: size * OUTLINE_SIDE, yaw, team, ink: Math.min(1, Math.max(0, dead / CHALK_SECONDS - 1)) })),
      decals: fires.map((fire) => fire.decal),
      flames: fires.flatMap((fire) => fire.flames),
      puffs: grenades.smokes.flatMap((effect) => puffsOf(effect, sources).map((puff) => ({ ...puff, opacity: puff.opacity * seenOf(effect) }))),
      seconds: tick / tickRate,
    };
    // What stands on the map is there after the first quarter of the change: from straight above it is little to see
    const above: IFromAbove = { cut: CUT, open: this.open, lifts: apart > 0 && this.grids.length > 1 ? this.grids.map((_, floor) => this.levels.liftOf(floor) * apart) : null };
    const drawMap =
      real &&
      (() => {
        const seconds = tick / tickRate;
        const key = [...Array.from(camera.matrix), above.open, ...(above.lifts ?? []), real.version].join();
        this.still.draw({ key, waves: real.hasWater ? seconds : null }, () => real.draw(camera.matrix, camera.position, seconds, above));
      });
    this.scene.draw(camera, moment, apart, Math.min(1, change * 4), drawMap ?? undefined);
    frame.pictures.sweep();
    this.drawn = { camera, moment, living: samples.map((sample) => sample.index), labels: [], ...(real ? { real: { open: this.openFloor, isWhole: real.isWhole }, topAt: this.topsOf(above) } : {}) };

    const projection = this.projection(camera, canvas, apart, tick, lifts);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBombOnMap(ctx, bomb, icons, projection, canvas, marks);
    drawGrenadeFlights(ctx, grenades, projection, canvas, marks);
    drawShotsAndKills(ctx, shots, projection, canvas, marks);
    const areGliding = this.drawNames(ctx, camera, samples, living, shots.shooting, frame);
    drawHits(ctx, shots, projection, canvas, marks);
    drawBurstsAndBlinded(ctx, grenades, samples, projection, canvas, marks);
    drawBombOnPlayers(ctx, bomb, samples, icons, projection, canvas, marks);
    return areGliding;
  }

  /**
   * Draws what a player sees, `target` as large as it is in pixels, through the lower left corner of this view's own
   * canvas; before draw, which draws over it. Null without the real map, or for somebody not in the game.
   */
  drawEyes(target: HTMLCanvasElement, player: number, { tick, playing, speed, shapes, pictures }: Pick<IFrame, "tick" | "playing" | "speed" | "shapes" | "pictures">): IEyes | null {
    const { real, index, gl } = this;
    const ctx = real && target.getContext("2d");
    const eyes = ctx ? this.eyes.at(player, tick) : null;
    if (!real || !ctx || !eyes) return null;
    const { tickRate } = index.replay.demo;
    // Killed, a player goes on seeing the moment before
    const at = eyes.isAlive ? tick : (index.deathsAt(tick).find((d) => d.index === player)?.tick ?? tick) - 1;
    const size = { width: Math.min(target.width, gl.drawingBufferWidth), height: Math.min(target.height, gl.drawingBufferHeight) };
    const camera = eyesCamera(eyes, size);
    const grenades = grenadeMomentAt(index, at, speed, playing);
    const sources = { tickRate, shapes, pictures, levels: this.levels, grids: this.grids, apart: 0, tick: at, smokeHeight: SMOKE_HEIGHT_REAL };
    const fires = [...grenades.scorches.map((effect) => fireOf(effect, true, sources)), ...grenades.fires.map((effect) => fireOf(effect, false, sources))].flatMap((fire) => fire ?? []);
    const smokes = grenades.smokes.flatMap((effect) => puffsOf(effect, sources));
    const person = ({ x, y, z, yaw, team }: { x: number; y: number; z: number | null; yaw: number; team: number }, crouch: number): IMan => ({
      at: [x, y, z ?? eyes.z],
      size: PERSON * (1 - 0.025 * crouch),
      yaw: (yaw * Math.PI) / 180,
      colour: COLOURS[team],
    });
    const frame = Math.floor(index.playersFrameAt(at));
    const deaths = index.deathsAt(at);
    const moment: IMoment3d = {
      men: [
        ...deaths.map((death) => ({ ...person(death, 0), dead: (at - death.tick) / tickRate })),
        ...index.samplesAt(at).filter((sample) => sample.index !== player).map((sample) => person(sample, index.replay.players[sample.index].crouch?.[frame] ?? 0)),
      ],
      outlines: deaths.map((death) => ({ at: [death.x, death.y, death.z ?? eyes.z], size: 80, yaw: (death.yaw * Math.PI) / 180, team: death.team, ink: Math.min(1, Math.max(0, (at - death.tick) / tickRate / CHALK_SECONDS - 1)) })),
      decals: fires.map((fire) => fire.decal),
      flames: fires.flatMap((fire) => fire.flames),
      // A grenade in the air is a small dark ball
      puffs: [...smokes, ...grenades.flights.flatMap(({ at: { x, y, z } }) => (z === null || Math.hypot(x - eyes.x, y - eyes.y, z - eyes.z) < 30 ? [] : [{ at: [x, y, z] as Vector, radius: 3.5, light: 0.25, opacity: 1 }]))],
      seconds: at / tickRate,
    };
    this.scene.drawEyes(camera, moment, size, () => real.draw(camera.matrix, camera.position, at / tickRate, null));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(gl.canvas, 0, gl.drawingBufferHeight - size.height, size.width, size.height, 0, 0, target.width, target.height);
    const blinded = grenades.blinded.filter((b) => b.player === player).reduce((most, b) => Math.max(most, b.left), 0);
    drawOverEyes(ctx, eyes, { smoke: smokeBefore(eyes, smokes), white: whiteOf(blinded) }, target.width, target.height);
    return eyes;
  }

  dispose() {
    this.isDisposed = true;
    this.real?.dispose();
    this.programs?.dispose();
    this.still.dispose();
    this.scene.dispose();
  }

  /** The index of the floor to open: the chosen player's while following, or the one asked for */
  private openAt(tick: number, { chosen, floors: { isFollowing, floor } }: IFrame): number {
    if (isFollowing && chosen !== null) return this.levels.playerFloor(chosen, this.playersTick(tick));
    const asked = this.inputs.floors.findIndex((f) => f.number === floor);
    return asked >= 0 ? asked : this.main;
  }

  /** Who and what is over the open floor, or hidden under it; on the ground, or with the floors apart, everything is on its own */
  private marksAt(tick: number): IFloorMarks {
    if (!this.overhead || this.pulled > 0.5 || this.grids.length < 2) return ONE_FLOOR;
    const tops = this.overhead.at(this.open, { cut: CUT, open: this.open, lifts: null });
    // Under what is shown of the open floor they are not in sight; beside it, as in the street under a roof, they are
    const markOf = (floor: number, x: number, y: number, z: number): FloorMark => (floor > this.open ? 1 : floor < this.open && isUnder(tops, x, y, this.levels.groundOf(floor, x, y, z)) ? -1 : 0);
    let hidden = this.hidden.get(tops);
    if (!hidden) this.hidden.set(tops, (hidden = this.levels.hiddenUnder(this.open, (x, y, ground) => isUnder(tops, x, y, ground))));
    const tracks = hidden;
    const point = (x: number, y: number, z: number | null) => (z === null ? 0 : markOf(this.levels.floorAt(x, y, z), x, y, z));
    const now = this.playersTick(tick);
    const frame = Math.floor(this.index.playersFrameAt(tick));
    const player = (index: number): FloorMark => {
      const floor = this.levels.playerFloor(index, now);
      return floor > this.open ? 1 : floor < this.open && tracks[index]?.[frame] === 1 ? -1 : 0;
    };
    return { player, point, air: point };
  }

  /** For the tests: the map as it was drawn last, looked at from straight above when they ask */
  private topsOf(above: IFromAbove): (x: number, y: number) => number {
    let tops: ReturnType<Overhead["drawn"]> | null = null;
    return (x, y) => topAt((tops ??= (this.overhead as Overhead).drawn(above)), x, y);
  }

  /** The tick to look for the players' floors at: as a round starts they are not back in it yet, but where the last one left them */
  private playersTick(tick: number): number {
    return this.index.tickOfFrame(Math.floor(this.index.playersFrameAt(tick)));
  }

  private manAt(camera: ICamera, canvas: ICanvasSize, { x, y, yaw, team }: { x: number; y: number; yaw: number; team: number }, z: number): IMan {
    const at: Vector = [x, y, z + OVER_GROUND];
    return { at, size: this.sizeAt(camera, canvas, at), yaw: (yaw * Math.PI) / 180, colour: COLOURS[team] };
  }

  /** A man's height at a place, in game units: about as many pixels wherever he stands */
  private sizeAt(camera: ICamera, canvas: ICanvasSize, [x, y, z]: Vector): number {
    const pixels = Math.min(MAN.most, Math.max(MAN.least, (MAN.most * Math.min(canvas.width, canvas.height)) / MAN.fullSizeFrom));
    return Math.max(MAN_UNITS, pixels / camera.pixelsPerUnit(camera.toScreen(x, y, z)[2]));
  }

  /** A point's height, or the ground's when the demo does not say it */
  private groundZ({ x, y, z }: IMapPoint): number {
    if (z !== null && z !== undefined) return z;
    const ground = [this.grids[this.main], ...this.grids].map((grid) => heightAt(grid, x, y)).find((h) => !Number.isNaN(h));
    return ground ?? this.world.z;
  }

  /** For the flat view's functions, which draw over this one: where a point is, on its floor pulled apart; `lifts`: how far each of the round's players is moved */
  private projection(camera: ICamera, canvas: ICanvasSize, apart: number, tick: number, lifts: Map<number, number>): IProjection {
    const bomb = this.levels.bombLift(tick) * apart;
    const liftOf = (at: IMapPoint, of?: IOwner): number => {
      if (of === "bomb") return bomb;
      if (of && "grenade" in of) return this.levels.grenadeLift(of.grenade, tick) * apart;
      return (of && lifts.get(of.player)) ?? this.levels.liftAt(at.x, at.y, this.groundZ(at)) * apart;
    };
    const screen = (at: IMapPoint, of?: IOwner, z = this.groundZ(at)) => camera.toScreen(at.x, at.y, z + liftOf(at, of));
    const place = ([x, y]: Vector): [number, number] => [x, y];
    return {
      toCanvas: (x, y, z, of) => place(screen({ x, y, z }, of)),
      pixelsPerUnit: camera.pixelsPerUnit(camera.toScreen(this.world.x, this.world.y, this.world.z)[2]),
      three: {
        toBody: (at, of) => {
          const z = this.groundZ(at) + liftOf(at, of);
          return place(camera.toScreen(at.x, at.y, z + this.sizeAt(camera, canvas, [at.x, at.y, z]) / 2));
        },
        toGround: (at, of) => {
          const z = this.groundZ(at);
          const floor = of && of !== "bomb" && "grenade" in of ? this.levels.grenadeFloor(of.grenade, tick) : this.levels.floorAt(at.x, at.y, z);
          const ground = this.levels.groundUnder(floor, at.x, at.y, z);
          return ground === null ? null : place(screen(at, of, ground));
        },
        scaleAt: (at, of) => camera.pixelsPerUnit(screen(at, of)[2]),
      },
    };
  }

  /** Each living player's name and weapon over his head, moved up where they would cover each other's */
  private drawNames(ctx: CanvasRenderingContext2D, camera: ICamera, samples: IPlayerSample[], living: IMan[], shooting: Map<number, number>, { canvas, icons, since }: IFrame): boolean {
    const height = labelHeight(canvas);
    setLabelFont(ctx, canvas);
    const names = samples.flatMap((sample, i) => {
      const { at, size } = living[i];
      const [headX, headY] = camera.toScreen(at[0], at[1], at[2] + size * MAN_TOP);
      // Zoomed in, who is outside the canvas has no name at its edge either
      if (headX < 0 || headX > canvas.width || headY < 0 || headY > canvas.height) return [];
      return [{ ...labelOf(ctx, sample, canvas, headX, shooting), player: sample.index, headX, y: headY - 4, height, opacity: living[i].isElsewhere ? NAME_ELSEWHERE : 1 }];
    });
    let areGliding = false;
    const share = Math.min(1, since * LABEL_GLIDE);
    const wanted = pushedUp(names);
    const placed = names.map((name, i) => {
      const before = this.ups.get(name.player) ?? wanted[i];
      const isThere = Math.abs(wanted[i] - before) < 0.5;
      const up = isThere ? wanted[i] : before + (wanted[i] - before) * share;
      if (!isThere) areGliding = true;
      this.ups.set(name.player, up);
      return { ...name, y: name.y - up, up };
    });
    // On its way to its place a name can meet another: out of its way at once
    pushedUp(placed).forEach((more, i) => {
      placed[i].y -= more;
      placed[i].up += more;
    });
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 1;
    for (const name of placed) {
      if (name.up < TIED_FROM) continue;
      ctx.beginPath();
      ctx.moveTo(name.headX, name.y + name.up + 2);
      ctx.lineTo(name.x, name.y + 1);
      ctx.stroke();
    }
    drawLabels(ctx, placed, canvas, icons);
    if (this.drawn) this.drawn.labels = placed.map(({ player, x, y, width }) => ({ player, x, y, width, height }));
    return areGliding;
  }
}

/** The part of a map's picture a grid covers, a pixel for each of its squares, RGBA; null where the browser gives no canvas */
const pictureUnder = (grid: IHeights, picture: HTMLImageElement | ImageData, radar: IRadar): Uint8ClampedArray | null => {
  const canvasOf = (width: number, height: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext("2d");
  };
  const ctx = canvasOf(grid.columns, grid.rows);
  if (!ctx) return null;
  let source: CanvasImageSource;
  let [width, height] = [0, 0];
  if (picture instanceof ImageData) {
    const whole = canvasOf(picture.width, picture.height);
    if (!whole) return null;
    whole.putImageData(picture, 0, 0);
    source = whole.canvas;
    [width, height] = [picture.width, picture.height];
  } else {
    source = picture;
    [width, height] = [picture.naturalWidth, picture.naturalHeight];
  }
  const [across, down] = [width / (radar.width * radar.scale), height / (radar.height * radar.scale)];
  ctx.drawImage(source, (grid.left - radar.pos_x) * across, (radar.pos_y - grid.top) * down, grid.columns * grid.square * across, grid.rows * grid.square * down, 0, 0, grid.columns, grid.rows);
  return ctx.getImageData(0, 0, grid.columns, grid.rows).data;
};
