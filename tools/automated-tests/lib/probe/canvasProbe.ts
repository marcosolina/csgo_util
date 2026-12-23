/**
 * The drawing probe: an init script (`page.addInitScript(installCanvasProbe)`) that records what the
 * replay page draws, so a test checks the drawing itself rather than the page's insides. It runs in
 * the page, before the page's own code, so it is self-contained: nothing outside this function.
 *
 * - The players canvas (`replay-players`): every redraw, from the `clearRect` that starts it, with
 *   its fills and strokes (each with its path), its texts (with their measured width, font size,
 *   alignment and baseline) and its pictures (a weapon icon's sprite is told by the SVG path its Path2D
 *   was made from), the tick the page's hook showed then and the canvas's size in device pixels. With
 *   `window.__probe.pixels` set, each picture that is no icon (a smoke's or fire's) also gets a summary
 *   of its own pixels: a grid of GRID by GRID cells, each with its mean opacity, the mean brightness
 *   of what it covers, how many of its pixels are near white (BRIGHT or more, mostly opaque: brighter
 *   than any flame, so a fire's sparks) and how many are grey (a fire's thin smoke: no colour to speak
 *   of, neither dark nor light, at least faintly there), read from the picture before it is drawn, so
 *   nothing drawn around it counts. A death's outline is a picture the page makes once (`replay-body`)
 *   and turns into place: it is recorded as the strokes it was made of, where they land on the canvas.
 * - The map canvas (`replay-map`): every picture drawn on it, with where it landed, the size of the
 *   radar picture behind it (the page draws the picture less its outermost ring of pixels) and the
 *   canvas's size then.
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
    grid?: { n: number; alpha: number[]; light: number[]; bright: number[]; grey: number[] }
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
    cw: number
    ch: number
  }
  const probe = { frames: [] as IFrame[], keep: 4, current: null as IFrame | null, map: [] as IMapDraw[], errors: [] as string[], pixels: false }
  const GRID = 24
  const BRIGHT = 245
  /** The picture's source rectangle as GRID by GRID cells: mean opacity (0 to 1) and mean brightness (0 to 255) of what is covered */
  /* eslint-disable security/detect-object-injection -- numeric indexes into arrays of its own, computed below */
  const gridOf = (source: HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number) => {
    const data = source.getContext('2d')?.getImageData(sx, sy, sw, sh).data
    const alpha = new Array<number>(GRID * GRID).fill(0)
    const light = new Array<number>(GRID * GRID).fill(0)
    const count = new Array<number>(GRID * GRID).fill(0)
    const bright = new Array<number>(GRID * GRID).fill(0)
    const grey = new Array<number>(GRID * GRID).fill(0)
    if (!data) return { n: GRID, alpha, light, bright, grey }
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4
        const cell = Math.min(GRID - 1, Math.floor((y * GRID) / sh)) * GRID + Math.min(GRID - 1, Math.floor((x * GRID) / sw))
        const a = data[i + 3] / 255
        count[cell] += 1
        alpha[cell] += a
        const luminance = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
        light[cell] += a * luminance
        if (a >= 0.5 && luminance >= BRIGHT) bright[cell] += 1
        const colour = Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2])
        if (a >= 0.05 && colour <= 16 && luminance >= 50 && luminance <= 140) grey[cell] += 1
      }
    }
    for (let c = 0; c < GRID * GRID; c++) {
      light[c] = alpha[c] > 0 ? light[c] / alpha[c] : 0
      alpha[c] = count[c] > 0 ? alpha[c] / count[c] : 0
    }
    return { n: GRID, alpha, light, bright, grey }
  }
  /* eslint-enable security/detect-object-injection */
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
  const onBody = (ctx: CanvasRenderingContext2D) => testIdOf(ctx) === 'replay-body'
  const hasPath = (ctx: CanvasRenderingContext2D) => onPlayers(ctx) || onBody(ctx)
  /** The strokes a body's picture was made of, on its own pixels */
  const bodyStrokes = new WeakMap<object, { style: string; path: PathOp[] }[]>()
  /** A path's points moved by `to`, its circles' radii with them */
  const moved = (path: PathOp[], to: (x: number, y: number) => [number, number]): PathOp[] =>
    path.map((op) => {
      const [x, y] = to(op[1], op[2])
      if (op[0] !== 'A') return [op[0], x, y]
      const [ex, ey] = to(op[1] + op[3], op[2])
      return ['A', x, y, Math.hypot(ex - x, ey - y), op[4], op[5]]
    })
  const push = (op: IOp) => probe.current?.ops.push(op)

  before('clearRect', (ctx) => {
    if (!onPlayers(ctx)) return
    const frame: IFrame = { tick: hookTick(), cw: ctx.canvas.width, ch: ctx.canvas.height, ops: [] }
    probe.current = frame
    probe.frames.push(frame)
    if (probe.frames.length > probe.keep) probe.frames.shift()
  })
  before('beginPath', (ctx) => paths.set(ctx, []))
  before('moveTo', (ctx, a) => hasPath(ctx) && paths.get(ctx)?.push(['M', a[0] as number, a[1] as number]))
  before('lineTo', (ctx, a) => hasPath(ctx) && paths.get(ctx)?.push(['L', a[0] as number, a[1] as number]))
  before('arc', (ctx, a) => hasPath(ctx) && paths.get(ctx)?.push(['A', a[0] as number, a[1] as number, a[2] as number, a[3] as number, a[4] as number]))
  before('fill', (ctx, a) => {
    if (onPlayers(ctx)) {
      push({ k: 'fill', style: String(ctx.fillStyle), alpha: ctx.globalAlpha, path: [...(paths.get(ctx) ?? [])] })
    } else if (a[0] instanceof OriginalPath2D && !spriteSvg.has(ctx.canvas)) {
      const d = svgOf.get(a[0])
      if (d) spriteSvg.set(ctx.canvas, { d, fill: String(ctx.fillStyle) })
    }
  })
  before('stroke', (ctx) => {
    const path = paths.get(ctx) ?? []
    if (onPlayers(ctx)) push({ k: 'stroke', style: String(ctx.strokeStyle), lw: ctx.lineWidth, alpha: ctx.globalAlpha, dash: ctx.getLineDash(), path: [...path] })
    if (!onBody(ctx)) return
    const { a, b, c, d, e, f } = ctx.getTransform()
    const strokes = bodyStrokes.get(ctx.canvas) ?? []
    strokes.push({ style: String(ctx.strokeStyle), path: moved(path, (x, y) => [a * x + c * y + e, b * x + d * y + f]) })
    bodyStrokes.set(ctx.canvas, strokes)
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
    if (id === 'replay-map') {
      // The page copies the picture less its outer ring into a canvas first (two pixels smaller), or
      // draws the picture with a source rectangle that leaves the ring out.
      const natural: [number, number] =
        source instanceof HTMLCanvasElement ? [source.width + 2, source.height + 2] : [source.naturalWidth, source.naturalHeight]
      probe.map.push({ natural, dx, dy, dw: dw ?? source.width, dh: dh ?? source.height, cw: ctx.canvas.width, ch: ctx.canvas.height })
      return
    }
    const sprite = spriteSvg.get(source)
    if (!onPlayers(ctx)) return
    const body = bodyStrokes.get(source)
    if (body) {
      const { a: ma, b: mb, c: mc, d: md, e: me, f: mf } = ctx.getTransform()
      const ratio = window.devicePixelRatio || 1
      const toCanvas = (px: number, py: number): [number, number] => {
        const [x, y] = [dx + (px * dw) / source.width, dy + (py * dh) / source.height]
        return [(ma * x + mc * y + me) / ratio, (mb * x + md * y + mf) / ratio]
      }
      for (const { style, path } of body) push({ k: 'stroke', style, alpha: ctx.globalAlpha, dash: [], path: moved(path, toCanvas) })
      return
    }
    const op: IOp = { k: 'img', d: sprite?.d ?? null, fill: sprite?.fill ?? null, alpha: ctx.globalAlpha, dx, dy, dw: dw ?? source.width, dh: dh ?? source.height }
    if (probe.pixels && !sprite && source instanceof HTMLCanvasElement) {
      const [sx, sy, sw, sh] = (a.length >= 9 ? a.slice(1, 5) : [0, 0, source.width, source.height]) as number[]
      op.grid = gridOf(source, Math.round(sx), Math.round(sy), Math.round(sw), Math.round(sh))
    }
    push(op)
  })
}
