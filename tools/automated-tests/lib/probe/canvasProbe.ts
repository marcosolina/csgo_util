/**
 * The drawing probe: an init script (`page.addInitScript(installCanvasProbe)`) that records what the
 * replay page draws, so a test checks the drawing itself rather than the page's insides. It runs in
 * the page, before the page's own code, so it is self-contained: nothing outside this function.
 *
 * - The players canvas (`replay-players`): every redraw, from the `clearRect` that starts it, with
 *   its fills and strokes (each with its path), its texts (with their measured width, font size,
 *   alignment and baseline) and its pictures (a weapon icon's sprite is told by the SVG path its Path2D
 *   was made from), the tick the page's hook showed then and the canvas's size in device pixels.
 * - The map canvas (`replay-map`): every picture drawn on it, with where it landed, the size of the
 *   radar picture behind it (the page draws the picture less its outermost ring of pixels), the file it
 *   came from and the canvas's size then.
 */
export function installCanvasProbe(): void {
  type PathOp = ['M' | 'L', number, number] | ['A', number, number, number, number, number]
  interface IOp {
    k: 'fill' | 'stroke' | 'text' | 'img' | 'fillRect'
    style?: string
    lw?: number
    alpha?: number
    dash?: number[]
    path?: PathOp[]
    text?: string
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
  }
  interface IFrame {
    tick: number | null
    cw: number
    ch: number
    ops: IOp[]
  }
  interface IMapDraw {
    natural: [number, number]
    dx: number
    dy: number
    dw: number
    dh: number
    src: string | null
    cw: number
    ch: number
  }
  const probe = { frames: [] as IFrame[], keep: 4, current: null as IFrame | null, map: [] as IMapDraw[], errors: [] as string[] }
  ;(window as unknown as { __probe: typeof probe }).__probe = probe

  const hookTick = (): number | null => {
    const hook = (window as unknown as { __ixigoReplay?: { tick(): number } }).__ixigoReplay
    return hook ? hook.tick() : null
  }
  const testIdOf = (ctx: CanvasRenderingContext2D) =>
    ctx.canvas instanceof HTMLCanvasElement ? ctx.canvas.getAttribute('data-testid') : null

  // A weapon icon is filled from Path2D objects into a sprite canvas, then copied onto the players
  // canvas: remember each sprite's first SVG path, which names the icon in weapons.json.
  const OriginalPath2D = window.Path2D
  const svgOf = new WeakMap<Path2D, string>()
  class RecordedPath2D extends OriginalPath2D {
    constructor(d?: string | Path2D) {
      super(d as string)
      if (typeof d === 'string') svgOf.set(this, d)
    }
  }
  window.Path2D = RecordedPath2D as typeof Path2D
  const spriteSvg = new WeakMap<object, { d: string; fill: string }>()
  const sourceOf = new WeakMap<object, string>()

  const paths = new WeakMap<CanvasRenderingContext2D, PathOp[]>()
  const P = CanvasRenderingContext2D.prototype
  const before = <K extends keyof CanvasRenderingContext2D>(name: K, record: (ctx: CanvasRenderingContext2D, args: unknown[]) => void) => {
    // eslint-disable-next-line security/detect-object-injection -- one of the context's own method names, from the calls below
    const original = P[name] as unknown as (...args: unknown[]) => unknown
    ;(P as unknown as Record<string, unknown>)[name as string] = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      try {
        record(this, args)
      } catch (error) {
        probe.errors.push(String(error))
      }
      return original.apply(this, args)
    }
  }
  const onPlayers = (ctx: CanvasRenderingContext2D) => testIdOf(ctx) === 'replay-players'
  const push = (op: IOp) => probe.current?.ops.push(op)

  before('clearRect', (ctx) => {
    if (!onPlayers(ctx)) return
    const frame: IFrame = { tick: hookTick(), cw: ctx.canvas.width, ch: ctx.canvas.height, ops: [] }
    probe.current = frame
    probe.frames.push(frame)
    if (probe.frames.length > probe.keep) probe.frames.shift()
  })
  before('beginPath', (ctx) => paths.set(ctx, []))
  before('moveTo', (ctx, a) => onPlayers(ctx) && paths.get(ctx)?.push(['M', a[0] as number, a[1] as number]))
  before('lineTo', (ctx, a) => onPlayers(ctx) && paths.get(ctx)?.push(['L', a[0] as number, a[1] as number]))
  before('arc', (ctx, a) => onPlayers(ctx) && paths.get(ctx)?.push(['A', a[0] as number, a[1] as number, a[2] as number, a[3] as number, a[4] as number]))
  before('fill', (ctx, a) => {
    if (onPlayers(ctx)) {
      push({ k: 'fill', style: String(ctx.fillStyle), alpha: ctx.globalAlpha, path: [...(paths.get(ctx) ?? [])] })
    } else if (a[0] instanceof OriginalPath2D && !spriteSvg.has(ctx.canvas)) {
      const d = svgOf.get(a[0])
      if (d) spriteSvg.set(ctx.canvas, { d, fill: String(ctx.fillStyle) })
    }
  })
  before('stroke', (ctx) => {
    if (onPlayers(ctx)) push({ k: 'stroke', style: String(ctx.strokeStyle), lw: ctx.lineWidth, alpha: ctx.globalAlpha, dash: ctx.getLineDash(), path: [...(paths.get(ctx) ?? [])] })
  })
  before('fillRect', (ctx, a) => {
    if (onPlayers(ctx)) push({ k: 'fillRect', style: String(ctx.fillStyle), x: a[0] as number, y: a[1] as number, dw: a[2] as number, dh: a[3] as number })
  })
  before('fillText', (ctx, a) => {
    if (!onPlayers(ctx)) return
    const size = Number.parseFloat(ctx.font.split(' ').find((part) => part.endsWith('px')) ?? '0')
    const w = ctx.measureText(String(a[0])).width
    push({ k: 'text', text: String(a[0]), x: a[1] as number, y: a[2] as number, w, size, align: ctx.textAlign, baseline: ctx.textBaseline })
  })
  before('drawImage', (ctx, a) => {
    const [dx, dy, dw, dh] = (a.length >= 9 ? a.slice(5, 9) : a.slice(1, 5)) as number[]
    const source = a[0] as HTMLImageElement | HTMLCanvasElement
    const id = testIdOf(ctx)
    if (id === null && source instanceof HTMLImageElement) {
      // A picture copied into a canvas of the page's own (the radar less its ring): remember its file.
      sourceOf.set(ctx.canvas, source.src)
      return
    }
    if (id === 'replay-map') {
      // The page copies the picture less its outer ring into a canvas first (two pixels smaller), or
      // draws the picture with a source rectangle that leaves the ring out.
      const natural: [number, number] =
        source instanceof HTMLCanvasElement ? [source.width + 2, source.height + 2] : [source.naturalWidth, source.naturalHeight]
      const src = source instanceof HTMLImageElement ? source.src : (sourceOf.get(source) ?? null)
      probe.map.push({ natural, dx, dy, dw: dw ?? source.width, dh: dh ?? source.height, src, cw: ctx.canvas.width, ch: ctx.canvas.height })
      return
    }
    const sprite = spriteSvg.get(source)
    if (onPlayers(ctx)) push({ k: 'img', d: sprite?.d ?? null, fill: sprite?.fill ?? null, dx, dy, dw: dw ?? source.width, dh: dh ?? source.height })
  })
}
