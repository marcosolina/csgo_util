import { IWeaponIcon, IWeapons } from "../../../services/weapons";

/** How far the icon's outline reaches past its paths, in CSS pixels: half its stroke */
export const ICON_OUTLINE = 1;
/** Room around a sprite for the outline, in CSS pixels */
const PAD = 2;
/** Sprites kept; a resize or a new device pixel ratio makes new ones, so the oldest are dropped */
const MAX_SPRITES = 300;

/** An icon ready for the canvas: its size in its own units and its paths */
interface IPreparedIcon {
  w: number;
  h: number;
  paths: Array<{ path: Path2D; rule: CanvasFillRule; opacity: number }>;
}

/**
 * The weapon icons by item definition index. Each icon is drawn once per colour, size and pixel
 * density into a small sprite (the traced icons have up to 2,000 path commands, too many to fill again
 * for every player on every frame on a phone), then copied onto the canvas. An index the file does not
 * know (a weapon added by a later game update) has no icon.
 */
export class WeaponIcons {
  private readonly prepared = new Map<string, IPreparedIcon | null>();
  private readonly sprites = new Map<string, HTMLCanvasElement | null>();

  constructor(private readonly weapons: IWeapons) {}

  /**
   * Draws the icon of the item fitted in a box of `width` by `height` CSS pixels whose bottom centre is
   * (`centreX`, `bottom`): a dark outline, so it reads on pale and dark floors alike, then the fill.
   * Returns false when the item has no icon.
   */
  draw(ctx: CanvasRenderingContext2D, item: number | null, centreX: number, bottom: number, width: number, height: number, fill: string): boolean {
    try {
      return this.drawIcon(ctx, item, centreX, bottom, width, height, fill);
    } catch {
      // Whatever a hand-edited icons file holds, a broken icon is no icon: the players are still drawn
      return false;
    }
  }

  private drawIcon(ctx: CanvasRenderingContext2D, item: number | null, centreX: number, bottom: number, width: number, height: number, fill: string): boolean {
    const name = item === null ? null : this.iconName(item);
    const icon = name === null ? null : this.icon(name);
    if (name === null || !icon) return false;
    const scale = Math.min(width / icon.w, height / icon.h);
    const ratio = window.devicePixelRatio || 1;
    const sprite = this.sprite(name, icon, fill, scale, ratio);
    if (!sprite) return false;
    // Copied pixel for pixel onto the screen's pixel grid: a copy at a fraction of a pixel, or stretched
    // to a fraction, would be resampled and come out soft (the canvas is scaled by the pixel ratio)
    const snap = (cssPixels: number) => Math.round(cssPixels * ratio) / ratio;
    const left = snap(centreX - (icon.w * scale) / 2 - PAD);
    const top = snap(bottom - icon.h * scale - PAD);
    try {
      ctx.drawImage(sprite, left, top, sprite.width / ratio, sprite.height / ratio);
    } catch {
      return false;
    }
    return true;
  }

  private iconName(item: number): string | null {
    const name = this.weapons.items[String(item)];
    return name && this.weapons.icons[name] ? name : null;
  }

  private icon(name: string): IPreparedIcon | null {
    if (!this.prepared.has(name)) {
      let icon: IPreparedIcon | null = null;
      try {
        icon = prepare(this.weapons.icons[name]);
      } catch {
        // An icon the file describes in another shape: no icon, never a broken draw loop
        icon = null;
      }
      this.prepared.set(name, icon);
    }
    return this.prepared.get(name) ?? null;
  }

  private sprite(name: string, icon: IPreparedIcon, fill: string, scale: number, ratio: number): HTMLCanvasElement | null {
    const key = `${name}|${fill}|${scale.toFixed(3)}|${ratio}`;
    if (this.sprites.has(key)) return this.sprites.get(key) ?? null;
    if (this.sprites.size >= MAX_SPRITES) this.sprites.clear();
    const width = Math.ceil((icon.w * scale + 2 * PAD) * ratio);
    const height = Math.ceil((icon.h * scale + 2 * PAD) * ratio);
    // An icon of an absurd size (a hand-edited file) gives no sprite rather than an empty one
    if (!(scale > 0) || !Number.isFinite(scale) || !(width >= 1 && width <= 4096) || !(height >= 1 && height <= 4096)) {
      this.sprites.set(key, null);
      return null;
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      this.sprites.set(key, null);
      return null;
    }
    ctx.scale(ratio, ratio);
    ctx.translate(PAD, PAD);
    ctx.scale(scale, scale);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
    // 2 CSS pixels, whatever the scale
    ctx.lineWidth = (2 * ICON_OUTLINE) / scale;
    for (const p of icon.paths) {
      ctx.globalAlpha = p.opacity;
      ctx.stroke(p.path);
    }
    ctx.fillStyle = fill;
    for (const p of icon.paths) {
      ctx.globalAlpha = p.opacity;
      ctx.fill(p.path, p.rule);
    }
    this.sprites.set(key, canvas);
    return canvas;
  }
}

/** A path's opacity from 0 to 1; anything else in the file counts as 1 */
export function alpha(opacity: unknown): number {
  return typeof opacity === "number" && Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 1;
}

/** Whether the file describes an icon that can be drawn: a size, and paths */
export const isUsableIcon = (icon: IWeaponIcon | undefined): icon is IWeaponIcon => {
  const size = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0.01 && value <= 10000;
  return !!icon && size(icon.w) && size(icon.h) && Array.isArray(icon.paths) && icon.paths.every((p) => p && typeof p.d === "string");
};

function prepare(icon: IWeaponIcon): IPreparedIcon | null {
  if (typeof Path2D === "undefined" || !isUsableIcon(icon)) return null;
  return {
    w: icon.w,
    h: icon.h,
    paths: icon.paths.map((p) => ({ path: new Path2D(p.d), rule: p.evenodd === true ? "evenodd" : "nonzero", opacity: alpha(p.opacity) })),
  };
}
