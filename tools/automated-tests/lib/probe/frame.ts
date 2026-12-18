/**
 * What one recorded redraw of the players canvas shows (lib/probe/canvasProbe.ts records it): the
 * page's drawing told apart by its shapes and its colours, which are the page's own
 * (contents/replay/constants.ts and canvas/draw*.ts). Coordinates are CSS pixels of the canvas.
 */
/** A path's step: move, line, or arc (centre, radius, start and end angles in radians). */
export type PathOp = ['M' | 'L', number, number] | ['A', number, number, number, number, number]

export interface IRecordedOp {
  k: 'fill' | 'stroke' | 'text' | 'img' | 'fillRect'
  style?: string
  lw?: number
  alpha?: number
  dash?: number[]
  path?: PathOp[]
  text?: string
  /** A text's width as the canvas measured it, its font size in pixels, its alignment and baseline. */
  w?: number
  size?: number
  align?: string
  baseline?: string
  x?: number
  y?: number
  d?: string | null
  fill?: string | null
  dx?: number
  dy?: number
  dw?: number
  dh?: number
  /** A picture's own pixels as a grid of cells (the probe's `pixels` on): mean opacity and brightness. */
  grid?: IPixelGrid
}

/**
 * A picture's pixels as n by n cells, row by row: mean opacity (0 to 1), mean brightness of what is covered
 * (0 to 255), the number of near white pixels (a brightness of 245 or more, mostly opaque) and of grey ones
 * (no more than 16 levels between their channels, a brightness from 50 to 140, an opacity of 0.05 or more).
 */
export interface IPixelGrid {
  n: number
  alpha: number[]
  light: number[]
  bright: number[]
  grey: number[]
}

export interface IRecordedFrame {
  tick: number | null
  /** The players canvas's size in device pixels when it was drawn. */
  cw: number
  ch: number
  ops: IRecordedOp[]
  /**
   * The radar picture's draw on the map canvas at the same canvas size (ReplayPage.frameAt adds it):
   * where the frame's game positions land. Null on the walked area.
   */
  map?: IMapDraw | null
}

/** Where the map canvas drew the radar picture, the picture's own size and file, the canvas's size. */
export interface IMapDraw {
  natural: [number, number]
  dx: number
  dy: number
  dw: number
  dh: number
  /** The picture's address (radars/<image>), or null when the probe could not tell. */
  src: string | null
  /** The map canvas's size in device pixels when it drew the picture. */
  cw: number
  ch: number
}

/**
 * A hit's red and a shot's yellow (canvas/drawEvents.ts), as the canvas reads them back: rgba() while they
 * fade, hex at full strength (the moment of the hit or the shot).
 */
const HIT_RED = '#f44336'
const TRACER_YELLOW = '#ffec96'

export type Team = 'CT' | 'T'
/** The teams' colours as the canvas reads them back (CT `#90caf9`, T `orange`). */
const TEAM_OF_STYLE = new Map<string, Team>([
  ['#90caf9', 'CT'],
  ['#ffa500', 'T'],
])

export interface IDot {
  x: number
  y: number
  r: number
  team: Team
  /** The end of the facing line, the stroke in the team's colour drawn from the dot just before it. */
  facing: { x: number; y: number } | null
}

export interface ICross {
  x: number
  y: number
  team: Team
}

export interface IText {
  text: string
  /** Where the page put the text (its anchor, by its alignment and baseline). */
  x: number
  y: number
  /** The box the text covers, from its measured width and its font size. */
  box: { left: number; right: number; top: number; bottom: number }
}

/** The box a text covers, from its anchor, measured width, font size, alignment and baseline. */
function textBox(op: IRecordedOp): IText['box'] {
  const x = op.x ?? 0
  const y = op.y ?? 0
  const w = op.w ?? 0
  const size = op.size ?? 0
  const left = op.align === 'center' ? x - w / 2 : op.align === 'right' || op.align === 'end' ? x - w : x
  const top = op.baseline === 'top' || op.baseline === 'hanging' ? y : op.baseline === 'middle' ? y - size / 2 : op.baseline === 'bottom' ? y - size : y - size * 0.8
  return { left, right: left + w, top, bottom: top + size }
}

export interface IIcon {
  /** The icon's first SVG path, which names it in weapons.json; null for a picture that is no icon. */
  d: string | null
  /** The colour it was filled with. */
  fill: string | null
  dx: number
  dy: number
  dw: number
  dh: number
  /** The opacity it was drawn at, and its pixels when the probe read them. */
  alpha?: number
  grid?: IPixelGrid
}

/** A ray of a flashbang's burst: a triangle filled with a gradient, from its foot's middle to its tip. */
export interface IRay {
  x: number
  y: number
  tipX: number
  tipY: number
}

export interface IFrameContent {
  tick: number | null
  /** The radar picture's draw this frame's positions land on (IRecordedFrame.map). */
  map: IMapDraw | null
  dots: IDot[]
  crosses: ICross[]
  texts: IText[]
  icons: IIcon[]
  /** White rings stroked around a point: headshots. */
  whiteRings: { x: number; y: number; r: number }[]
  /** Red rings around a player hit. */
  hitRings: { x: number; y: number; r: number }[]
  /** Shots: a yellow line from the shooter to the player hit, or along the shot's yaw for a miss. */
  tracers: { x0: number; y0: number; x1: number; y1: number }[]
  /** Kill lines: a line in the killer's team colour (or white) over a black one, attacker to victim. */
  killLines: { x0: number; y0: number; x1: number; y1: number }[]
  /** Arcs stroked short of a full circle: a plant's, a defuse's or the countdown's progress. */
  progressArcs: { x: number; y: number; r: number; fraction: number; style: string; dashed: boolean; lw: number }[]
  /** Discs filled with a gradient: bursts, glows, the explosion. */
  glows: { x: number; y: number; r: number }[]
  /** Pictures drawn that are no icon (the smokes' and fires' layers, sprites of other kinds). */
  layers: IIcon[]
  /** Other discs filled in one colour, with the opacity they were drawn at: a grenade in flight is one in its type's colour, a flashbang's hot core one in near white. */
  discs: { x: number; y: number; r: number; style: string; alpha: number }[]
  /** Every full circle stroked, whatever its colour: an HE burst is one in the HE's colour. */
  rings: { x: number; y: number; r: number; style: string }[]
  /** A flashbang's rays. */
  rays: IRay[]
}

const isArcOnly = (path: PathOp[] | undefined): path is [['A', number, number, number, number, number]] => path?.length === 1 && path[0][0] === 'A'

/** Sorts a redraw's operations into what they draw. */
export function readFrame(frame: IRecordedFrame): IFrameContent {
  const content: IFrameContent = { tick: frame.tick, map: frame.map ?? null, dots: [], crosses: [], texts: [], icons: [], whiteRings: [], hitRings: [], tracers: [], killLines: [], progressArcs: [], glows: [], layers: [], discs: [], rings: [], rays: [] }
  const ops = frame.ops
  ops.forEach((op, i) => {
    const previous = i > 0 ? ops.at(i - 1) : undefined
    if (op.k === 'stroke' && isArcOnly(op.path) && Math.abs(op.path[0][5] - op.path[0][4]) >= Math.PI * 2 - 1e-6) {
      const [, x, y, r] = op.path[0]
      content.rings.push({ x, y, r, style: op.style ?? '' })
    }
    const team = TEAM_OF_STYLE.get(op.style ?? '')
    if (op.k === 'text') content.texts.push({ text: op.text ?? '', x: op.x ?? 0, y: op.y ?? 0, box: textBox(op) })
    else if (op.k === 'img') {
      const picture = { d: op.d ?? null, fill: op.fill ?? null, dx: op.dx ?? 0, dy: op.dy ?? 0, dw: op.dw ?? 0, dh: op.dh ?? 0, alpha: op.alpha, grid: op.grid }
      ;(picture.d ? content.icons : content.layers).push(picture)
    } else if (op.k === 'fill' && (op.style ?? '').includes('Gradient') && isArcOnly(op.path)) {
      const [, x, y, r] = op.path[0]
      content.glows.push({ x, y, r })
    } else if (op.k === 'fill' && (op.style ?? '').includes('Gradient') && op.path?.length === 3 && op.path.every((p) => p[0] !== 'A')) {
      const [a, tip, b] = op.path as ['M' | 'L', number, number][]
      content.rays.push({ x: (a[1] + b[1]) / 2, y: (a[2] + b[2]) / 2, tipX: tip[1], tipY: tip[2] })
    } else if (op.k === 'stroke' && isArcOnly(op.path) && Math.abs(op.path[0][5] - op.path[0][4]) < Math.PI * 2 - 1e-6) {
      const [, x, y, r, start, end] = op.path[0]
      content.progressArcs.push({ x, y, r, fraction: (end - start) / (Math.PI * 2), style: op.style ?? '', dashed: (op.dash ?? []).length > 0, lw: op.lw ?? 0 })
    }
    else if (op.k === 'fill' && team && isArcOnly(op.path)) {
      const [, x, y, r] = op.path[0]
      // The facing line is stroked from the dot's centre in the team's colour just before the dot.
      const line = previous?.k === 'stroke' && previous.style === op.style && previous.path?.length === 2 ? previous.path : null
      const tip = line && line[0][1] === x && line[0][2] === y && line[1][0] === 'L' ? { x: line[1][1], y: line[1][2] } : null
      content.dots.push({ x, y, r, team, facing: tip })
    } else if (op.k === 'fill' && isArcOnly(op.path)) {
      const [, x, y, r] = op.path[0]
      content.discs.push({ x, y, r, style: op.style ?? '', alpha: op.alpha ?? 1 })
    } else if (op.k === 'stroke' && team && op.path?.length === 4 && op.path.every((p) => p[0] !== 'A')) {
      const [a, b] = op.path as ['M' | 'L', number, number][]
      content.crosses.push({ x: (a[1] + b[1]) / 2, y: (a[2] + b[2]) / 2, team })
    } else if (op.k === 'stroke' && op.style === '#ffffff' && isArcOnly(op.path)) {
      const [, x, y, r] = op.path[0]
      content.whiteRings.push({ x, y, r })
    } else if (op.k === 'stroke' && (op.style === HIT_RED || (op.style ?? '').startsWith('rgba(244, 67, 54')) && isArcOnly(op.path)) {
      const [, x, y, r] = op.path[0]
      content.hitRings.push({ x, y, r })
    } else if (op.k === 'stroke' && (op.style === TRACER_YELLOW || (op.style ?? '').startsWith('rgba(255, 236, 150')) && op.path?.length === 2 && op.path[0][0] === 'M' && op.path[1][0] === 'L') {
      content.tracers.push({ x0: op.path[0][1], y0: op.path[0][2], x1: op.path[1][1], y1: op.path[1][2] })
    } else if (
      op.k === 'stroke' &&
      op.path?.length === 2 &&
      op.path[0][0] === 'M' &&
      op.path[1][0] === 'L' &&
      (team !== undefined || op.style === '#ffffff') &&
      previous?.k === 'stroke' &&
      previous.style === '#000000' &&
      previous.path?.length === 2
    ) {
      content.killLines.push({ x0: op.path[0][1], y0: op.path[0][2], x1: op.path[1][1], y1: op.path[1][2] })
    }
  })
  return content
}

/**
 * Where a game position lands on the canvas, from the radar's numbers (radars.json) and where the page
 * drew the picture: the page draws the picture less its outermost ring of pixels, so picture pixel p
 * lands at dx + (p - 1) * dw / (W - 2).
 */
export function radarToCanvas(radar: { pos_x: number; pos_y: number; scale: number }, draw: IMapDraw) {
  const [w, h] = draw.natural
  const kx = draw.dw / (w - 2)
  const ky = draw.dh / (h - 2)
  return (x: number, y: number): [number, number] => {
    const px = (x - radar.pos_x) / radar.scale
    const py = (radar.pos_y - y) / radar.scale
    return [draw.dx + (px - 1) * kx, draw.dy + (py - 1) * ky]
  }
}
