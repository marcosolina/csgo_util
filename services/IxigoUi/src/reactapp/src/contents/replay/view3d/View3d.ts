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
import { IMapFloor } from "../floors/mapFloors";
import { bombStateAt } from "../playback/bombState";
import { grenadeMomentAt } from "../playback/grenadeMoment";
import { momentAt } from "../playback/moment";
import { IPlayerSample, ReplayIndex } from "../playback/replayIndex";
import { MAN_TOP } from "./bodies";
import { cameraFor, ICamera, IHold, IWorld, Vector } from "./camera";
import { fireOf, puffsOf } from "./effects3d";
import { feetOf, groundHeights, heightAt, IHeights, onPicture, surfaceOf } from "./ground";
import { pushedUp } from "./labels";
import { Levels } from "./levels";
import { IMan, IMoment3d, Scene } from "./Scene";
import { worldOf } from "./world";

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
}

/** What was drawn last, for the automated tests: they cannot read it from the graphics card */
export interface IDrawn3d {
  camera: ICamera;
  moment: IMoment3d;
  /** The players the living men of the moment are, in their order: indexes into the replay's players */
  living: number[];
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
/** A name this far above its player, in CSS pixels, is tied to them by a line */
const TIED_FROM = 10;

/**
 * The 3D view of a replay (IX-102): on its WebGL canvas the map, the little men, the outlines, the smokes and the fires;
 * over it, on the players' canvas, the names and what the flat view draws there too, by the same functions.
 */
export class View3d {
  readonly world: IWorld;
  drawn: IDrawn3d | null = null;
  private readonly scene: Scene;
  private readonly grids: IHeights[];
  private readonly levels: Levels;
  /** The index of the main floor */
  private readonly main: number;
  /** How far up each player's name is */
  private readonly ups = new Map<number, number>();

  /** Throws where there can be no 3D view: no WebGL2, or no ground on the map's picture */
  constructor(gl: WebGL2RenderingContext, private readonly index: ReplayIndex, { radar, floors, pictures, mesh }: IView3dInputs) {
    this.grids = groundHeights(mesh.areas, radar, floors);
    if (this.grids.length === 0) throw new Error("3D view: no ground on the map's picture");
    this.grids.forEach((grid, i) => {
      const pixels = pictureUnder(grid, pictures[i], radar);
      if (pixels) onPicture(grid, pixels);
    });
    this.main = Math.max(0, floors.findIndex((floor) => floor.number === 0));
    this.levels = new Levels(index.replay, radar, floors, this.grids);
    const lifts = this.grids.map((_, floor) => this.levels.liftOf(floor));
    const feet = this.grids.map(feetOf);
    this.world = worldOf(this.grids, feet, lifts, this.main);
    this.scene = new Scene(gl);
    this.scene.setGround(
      this.grids.map((grid, i) => ({ surface: surfaceOf(grid, feet[i]), picture: pictures[i], lift: lifts[i] })),
      { left: radar.pos_x, top: radar.pos_y, width: radar.width * radar.scale, height: radar.height * radar.scale }
    );
    for (const team of [TEAM_T, TEAM_CT]) {
      const chalk = chalkPicture(team, CHALK_PIXELS);
      if (chalk) this.scene.setOutline(team, chalk);
    }
  }

  /**
   * Draws a moment, held so; `change` goes from 0, the flat map, to 1. Returns whether the names are still on their way:
   * then the next frame has something to draw even if nothing else moves.
   */
  draw(ctx: CanvasRenderingContext2D, hold: IHold, change: number, frame: IFrame): boolean {
    const { index } = this;
    const { tick, playing, speed, canvas, icons } = frame;
    const tickRate = index.replay.demo.tickRate;
    const camera = cameraFor(this.world, canvas, hold, change, frame.flat);
    const shots = momentAt(index, tick, speed, playing);
    const grenades = grenadeMomentAt(index, tick, speed, playing);
    const bomb = bombStateAt(index, tick);
    const samples = index.samplesAt(tick);

    const playersFrame = index.playersFrameAt(tick);
    const lifts = new Map(samples.map((sample) => [sample.index, this.levels.playerLift(sample.index, playersFrame) * change]));
    const living = samples.map((sample) => this.manAt(camera, canvas, sample, this.groundZ(sample) + (lifts.get(sample.index) ?? 0)));
    const fallen = index.deathsAt(tick).map((death) => {
      const z = this.groundZ(death);
      const floor = this.levels.playerFloor(death.index, death.tick);
      lifts.set(death.index, this.levels.liftOf(floor) * change);
      // On the ground, also when they were killed in a jump
      const man = this.manAt(camera, canvas, death, (this.levels.groundUnder(floor, death.x, death.y, z) ?? z) + this.levels.liftOf(floor) * change);
      return { ...man, dead: (tick - death.tick) / tickRate, team: death.team };
    });
    const sources = { tickRate, shapes: frame.shapes, pictures: frame.pictures, levels: this.levels, grids: this.grids, apart: change, tick };
    const fires = [...grenades.scorches.map((effect) => fireOf(effect, true, sources)), ...grenades.fires.map((effect) => fireOf(effect, false, sources))].flatMap((fire) => fire ?? []);
    const moment: IMoment3d = {
      men: [...fallen, ...living],
      outlines: fallen.map(({ at, size, yaw, team, dead }) => ({ at, size: size * OUTLINE_SIDE, yaw, team, ink: Math.min(1, Math.max(0, dead / CHALK_SECONDS - 1)) })),
      decals: fires.map((fire) => fire.decal),
      flames: fires.flatMap((fire) => fire.flames),
      puffs: grenades.smokes.flatMap((effect) => puffsOf(effect, sources)),
      seconds: tick / tickRate,
    };
    // What stands on the map is there after the first quarter of the change: from straight above it is little to see
    this.scene.draw(camera, moment, change, Math.min(1, change * 4));
    frame.pictures.sweep();
    this.drawn = { camera, moment, living: samples.map((sample) => sample.index), labels: [] };

    const projection = this.projection(camera, canvas, change, tick, lifts);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBombOnMap(ctx, bomb, icons, projection, canvas);
    drawGrenadeFlights(ctx, grenades, projection, canvas);
    drawShotsAndKills(ctx, shots, projection, canvas);
    const areGliding = this.drawNames(ctx, camera, samples, living, shots.shooting, frame);
    drawHits(ctx, shots, projection, canvas);
    drawBurstsAndBlinded(ctx, grenades, samples, projection, canvas);
    drawBombOnPlayers(ctx, bomb, samples, icons, projection, canvas);
    return areGliding;
  }

  dispose() {
    this.scene.dispose();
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
  private projection(camera: ICamera, canvas: ICanvasSize, change: number, tick: number, lifts: Map<number, number>): IProjection {
    const bomb = this.levels.bombLift(tick) * change;
    const liftOf = (at: IMapPoint, of?: IOwner): number => {
      if (of === "bomb") return bomb;
      if (of && "grenade" in of) return this.levels.grenadeLift(of.grenade, tick) * change;
      return (of && lifts.get(of.player)) ?? this.levels.liftAt(at.x, at.y, this.groundZ(at)) * change;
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
      return [{ ...labelOf(ctx, sample, canvas, headX, shooting), player: sample.index, headX, y: headY - 4, height, opacity: 1 }];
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
