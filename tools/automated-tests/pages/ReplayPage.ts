import type { Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { installCanvasProbe } from '../lib/probe/canvasProbe'
import type { ICard, IKillLine } from '../lib/panels'
import type { IMapDraw, IRecordedFrame } from '../lib/probe/frame'
import { settings } from '../lib/settings'
import type { IStanding, IThreeDrawn } from '../lib/three'

/** A box in game units. */
export interface IWorldBox {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

/** The note over a map drawn as the walked area (`data-note`), by its text's key. */
export type ReplayNote = 'walkedArea' | 'radarLoading' | 'radarMismatch'

/** A round as the page's hook tells it: its timeline, from its start to the next round's first tick. */
export interface IHookRound {
  number: number
  startTick: number
  endTick: number
}

/**
 * What the page's test hook (`window.__ixigoReplay`, contents/replay/playback/testHook.ts) tells,
 * read at one moment.
 */
export interface IReplayHookState {
  file: string
  firstTick: number
  lastTick: number
  /** The radars.json entry drawn, null for the walked area. */
  radar: string | null
  note: ReplayNote | null
  rounds: IHookRound[]
  tick: number
  /** The round shown, 0 before the first. */
  round: number
  playing: boolean
  speed: number
}

/** A mark over the timeline. */
export interface IMarkShown {
  kind: 'kill' | 'plant' | 'defuse' | 'explode'
  tick: number
  /** Where its middle is along the timeline's rail, from 0 to 1. */
  share: number
  colour: string
  text: string | null
}

/** Where the chosen player's eyes were when their picture was drawn. */
export interface IEyesDrawn {
  player: number
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  fov: number
  isAlive: boolean
}

/** The hook as the page defines it; only used inside page.evaluate. */
interface IPageHook {
  file: string
  firstTick: number
  lastTick: number
  radar: string | null
  note: ReplayNote | null
  rounds: IHookRound[]
  tick(): number
  round(): number
  playing(): boolean
  speed(): number
  seek(tick: number): void
  play(): void
  pause(): void
}

/**
 * The replay page, `/replay/<demo file>` (services/IxigoUi/src/reactapp/src/contents/replay/): the
 * steps to reach it and the locators the tests assert on, by the page's own test ids.
 */
export class ReplayPage {
  readonly page: Page
  /** Waiting for the page's texts. */
  readonly textsLoading: Locator
  /** Asking for the replay. */
  readonly loading: Locator
  /** dem-manager is building the replay (202). */
  readonly building: Locator
  readonly title: Locator
  /** The box holding the map and players canvases. */
  readonly canvas: Locator
  /** The map's canvas (the radar or the walked area), under the players'. */
  readonly map: Locator
  readonly players: Locator
  readonly play: Locator
  readonly roundLabel: Locator
  readonly clock: Locator
  /** The timeline's slider input; its `aria-valuenow` is the tick shown. */
  readonly timeline: Locator
  readonly rounds: Locator
  /** The score with the clock between, in the header, or over the map on a phone held sideways. */
  readonly scoreboard: Locator
  readonly scoreT: Locator
  readonly scoreCT: Locator
  /** The players' cards, and each side's panel of them. */
  readonly cards: Locator
  readonly terrorists: Locator
  readonly counterTerrorists: Locator
  readonly killFeed: Locator
  /** The marks over the timeline, and the one where the freeze time ends. */
  readonly marks: Locator
  readonly freezeEndMark: Locator
  /** On a phone held sideways, what the column shows below its controls. */
  readonly showPlayers: Locator
  readonly showRounds: Locator
  /** The note shown over a map drawn as the walked area. */
  readonly walkedAreaNote: Locator
  /** Share, beside the speeds, and the dialog it opens. */
  readonly share: Locator
  readonly shareDialog: Locator
  /** The switch between a map's floors; not there on a map with one, nor in the 3D view. */
  readonly floors: Locator
  /** The button from the flat map to the 3D view and back, and the 3D view's canvas. */
  readonly viewSwitch: Locator
  readonly three: Locator
  /** The 3D view's word while it waits for the map's real walls (IX-130), and how their floors are shown. */
  readonly realNote: Locator
  readonly follow: Locator
  readonly apart: Locator
  /** The picture of what the chosen player sees (IX-020). */
  readonly eyes: Locator
  /** The real maps are there for this page: off unless a test asks, since they change what the 3D view shows. */
  private hasRealMaps = false

  constructor(page: Page) {
    this.page = page
    this.textsLoading = page.getByTestId('replay-texts-loading')
    this.loading = page.getByTestId('replay-loading')
    this.building = page.getByTestId('replay-building')
    this.title = page.getByTestId('replay-title')
    this.canvas = page.getByTestId('replay-canvas')
    this.map = page.getByTestId('replay-map')
    this.players = page.getByTestId('replay-players')
    this.play = page.getByTestId('replay-play')
    this.roundLabel = page.getByTestId('replay-round-label')
    this.clock = page.getByTestId('replay-clock')
    this.timeline = page.getByTestId('replay-timeline').locator('input')
    this.rounds = page.getByTestId('replay-rounds')
    this.scoreboard = page.getByTestId('replay-scoreboard')
    this.scoreT = page.getByTestId('replay-score-t')
    this.scoreCT = page.getByTestId('replay-score-ct')
    this.cards = page.getByTestId('player-card')
    this.terrorists = page.getByTestId('replay-team-t')
    this.counterTerrorists = page.getByTestId('replay-team-ct')
    this.killFeed = page.getByTestId('replay-kill-feed')
    this.marks = page.getByTestId('replay-marks')
    this.freezeEndMark = page.getByTestId('mark-freeze-end')
    this.showPlayers = page.getByTestId('replay-show-players')
    this.showRounds = page.getByTestId('replay-show-rounds')
    this.walkedAreaNote = page.getByTestId('replay-walked-area')
    this.share = page.getByTestId('replay-share')
    this.shareDialog = page.getByTestId('replay-share-dialog')
    this.floors = page.getByTestId('replay-floors')
    this.viewSwitch = page.getByTestId('replay-view')
    this.three = page.getByTestId('replay-3d')
    this.realNote = page.getByTestId('replay-real-note')
    this.follow = page.getByTestId('replay-floors-follow')
    this.apart = page.getByTestId('replay-floors-apart')
    this.eyes = page.getByTestId('replay-eyes')
  }

  /** The page's address for a demo file, with a query string (`?round=7&t=83`) when given. */
  static url(file: string, query = ''): string {
    return `${settings().ui}/replay/${encodeURIComponent(file)}${query}`
  }

  /** Opens the replay of a demo by its address (a deep link), with a query string when given. */
  async goto(file: string, query = ''): Promise<void> {
    if (!this.hasRealMaps) {
      // As dem-manager would say of a map it cannot make, without an error in the browser's console
      await this.page.route(/\/demmanager\/real-maps\//, (route) => route.fulfill({ json: { state: 'READY', stamp: null, step: null } }))
    }
    await this.page.goto(ReplayPage.url(file, query))
  }

  /** Lets this page have the maps' real walls; before goto. */
  useRealMaps(): void {
    this.hasRealMaps = true
  }

  /** Waits until the 3D view draws the real map with all its pictures (it is shown before they have all come), its floors come together, and returns what it drew. */
  async realShown(): Promise<IThreeDrawn> {
    await this.page.waitForFunction(() => (window as unknown as { __ixigoReplay3d?: () => { real?: { isWhole: boolean } } | null }).__ixigoReplay3d?.()?.real?.isWhole === true, undefined, { timeout: 90_000 })
    await this.page.waitForTimeout(700)
    return (await this.threeDrawn())!
  }

  /** The chosen player's eyes as their picture was drawn last; null without one. */
  async eyesDrawn(): Promise<IEyesDrawn | null> {
    return this.page.evaluate(() => (window as unknown as { __ixigoReplayEyes?: () => IEyesDrawn | null }).__ixigoReplayEyes?.() ?? null)
  }

  /** The error state shown, by its test id `replay-error-<state>`. */
  error(state: string): Locator {
    return this.page.getByTestId(`replay-error-${state}`)
  }

  /** The hook's state now, or null while no replay is shown. */
  async hook(): Promise<IReplayHookState | null> {
    return this.page.evaluate(() => {
      const hook = (window as unknown as { __ixigoReplay?: IPageHook }).__ixigoReplay
      if (!hook) return null
      return {
        file: hook.file,
        firstTick: hook.firstTick,
        lastTick: hook.lastTick,
        radar: hook.radar,
        note: hook.note,
        rounds: hook.rounds,
        tick: hook.tick(),
        round: hook.round(),
        playing: hook.playing(),
        speed: hook.speed(),
      }
    })
  }

  /** Waits until the page shows a replay, and returns the hook's state then. */
  async ready(): Promise<IReplayHookState> {
    await this.page.waitForFunction(() => '__ixigoReplay' in window, undefined, { timeout: 30_000 })
    const state = await this.hook()
    if (!state) throw new Error('the replay went away')
    return state
  }

  /** Pauses and shows a tick, as the controls do. */
  async pauseAt(tick: number): Promise<void> {
    await this.page.evaluate((t) => {
      const hook = (window as unknown as { __ixigoReplay?: IPageHook }).__ixigoReplay
      if (!hook) throw new Error('no replay shown')
      hook.pause()
      hook.seek(t)
    }, tick)
  }

  /** Records what the page draws from its next load on (lib/probe/canvasProbe.ts); before goto. */
  async recordDrawing(): Promise<void> {
    await this.page.addInitScript(installCanvasProbe)
  }

  /** Notes when the page first shows a player's name, from its next load on (firstNameAt); before goto. */
  async recordFirstName(): Promise<void> {
    await this.page.addInitScript(() => {
      const noted = window as unknown as { __firstNameAt?: number }
      const draw = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        if (this.canvas.dataset.testid === 'replay-players' && !noted.__firstNameAt) requestAnimationFrame(() => (noted.__firstNameAt ??= Date.now()))
        draw.apply(this, args)
      }
    })
  }

  /** When the first name was on the screen, as Date.now() gives it: the players are shown. */
  async firstNameAt(): Promise<number> {
    const at = await this.page.waitForFunction(() => (window as unknown as { __firstNameAt?: number }).__firstNameAt, undefined, { timeout: 30_000 })
    return (await at.jsonValue()) as number
  }

  /**
   * Pauses at a tick and returns the redraw that shows it, as recorded by the probe, with the radar
   * picture's draw its positions land on: the redraw at the canvas's current size (a resize makes the
   * page draw again) and, on a radar, the picture drawn at that size.
   */
  async frameAt(tick: number): Promise<IRecordedFrame> {
    await this.pauseAt(tick)
    try {
      const frame = await this.page.waitForFunction(
        (t) => {
          const probe = (window as unknown as { __probe: { frames: IRecordedFrame[]; map: IMapDraw[] } }).__probe
          const players = document.querySelector('[data-testid="replay-players"]') as HTMLCanvasElement | null
          const map = document.querySelector('[data-testid="replay-map"]') as HTMLCanvasElement | null
          const last = probe.frames.at(-1)
          if (!last || !players || !map || last.tick !== t || last.cw !== players.width || last.ch !== players.height) return null
          const draw = probe.map.at(-1)
          const current = draw && draw.cw === map.width && draw.ch === map.height ? draw : null
          const radar = (window as unknown as { __ixigoReplay?: { radar: string | null } }).__ixigoReplay?.radar ?? null
          if (radar !== null && current === null) return null
          return { ...last, map: current }
        },
        tick,
        { timeout: 10_000, polling: 'raf' },
      )
      return (await frame.jsonValue()) as IRecordedFrame
    } catch (error) {
      throw new Error(`no redraw at tick ${tick} at the canvas's current size`, { cause: error })
    }
  }

  /**
   * The radar picture drawn on the map canvas at its current size: waits for the first draw after the
   * page opened or the canvas changed size. Only for a replay drawn on a radar.
   */
  async mapDraw(): Promise<IMapDraw> {
    try {
      const draw = await this.page.waitForFunction(
        () => {
          const probe = (window as unknown as { __probe: { map: IMapDraw[] } }).__probe
          const map = document.querySelector('[data-testid="replay-map"]') as HTMLCanvasElement | null
          const last = probe.map.at(-1)
          return last && map && last.cw === map.width && last.ch === map.height ? last : null
        },
        undefined,
        { timeout: 15_000, polling: 'raf' },
      )
      return (await draw.jsonValue()) as IMapDraw
    } catch (error) {
      throw new Error('no radar picture drawn on the map canvas at its current size', { cause: error })
    }
  }

  /**
   * The part of the map the page fitted the radar to, in game units (the map canvas's `data-view`), or
   * null without one (the walked area, or nothing to fit).
   */
  async view(): Promise<IWorldBox | null> {
    const value = await this.map.getAttribute('data-view')
    if (!value) return null
    const [minX, maxX, minY, maxY] = value.split(',').map(Number)
    return { minX, maxX, minY, maxY }
  }

  /** The switch's button for a floor, by its number (0 is the main one). */
  floor(number: number): Locator {
    return this.page.getByTestId(`replay-floor-${number}`)
  }

  /**
   * How high the real map is drawn at places of the map, looked at from straight above: the page draws it as it drew it
   * last, its floors apart too, and reads it back from the graphics card. Lower than anything where nothing is drawn.
   */
  async topsAt(places: [number, number][]): Promise<number[]> {
    return this.page.evaluate((all) => {
      const drawn = (window as unknown as { __ixigoReplay3d(): { topAt(x: number, y: number): number } }).__ixigoReplay3d()
      return all.map(([x, y]) => drawn.topAt(x, y))
    }, places)
  }

  /** The 3D canvas alone, as it is on the screen: without the names over it and the buttons and the picture in its corners. */
  async mapPicture(): Promise<PNG> {
    const hidden = await this.page.addStyleTag({ content: '[data-testid="replay-players"], [data-testid="replay-view"], [data-testid="replay-eyes"], [data-testid="replay-floors"] { opacity: 0 !important }' })
    try {
      await this.page.mouse.move(5, 5)
      // The map at rest is laid on the canvas from what is kept of it, and the names' glide is over
      await this.page.waitForTimeout(400)
      return PNG.sync.read(await this.page.getByTestId('replay-canvas').screenshot())
    } finally {
      await hidden.evaluate((element) => (element as HTMLElement).remove())
    }
  }

  /** What the 3D view drew last, or null while the flat map is shown. */
  async threeDrawn(): Promise<IThreeDrawn | null> {
    return this.page.evaluate(() => {
      type Drawn = {
        camera: { matrix: Float32Array }
        hold: { turn: number; tilt: number; zoom: number }
        change: number
        living: number[]
        real?: { open: number | null }
        moment: {
          men: (IStanding & { dead?: number; isElsewhere?: boolean; isChosen?: boolean })[]
          outlines: (IStanding & { team: number; ink: number })[]
          decals: { lift: number; squares(): Float32Array }[]
          puffs: { at: [number, number, number]; radius: number; opacity: number }[]
          flames: { at: [number, number, number]; height: number; opacity: number }[]
          seconds: number
        }
      }
      const drawn = (window as unknown as { __ixigoReplay3d?: () => Drawn | null }).__ixigoReplay3d?.()
      if (!drawn) return null
      const { men, outlines, decals, puffs, flames, seconds } = drawn.moment
      const standing = ({ at, size, yaw }: IStanding): IStanding => ({ at, size, yaw })
      /** The middle of what its squares cover: x, y, z and two more numbers for each corner */
      const middleOf = ({ lift, squares }: Drawn['moment']['decals'][number]): [number, number, number] => {
        const corners = squares()
        const middle = (axis: number) => {
          const values = corners.filter((_, i) => i % 5 === axis)
          return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
        }
        return [middle(0), middle(1), middle(2) + lift]
      }
      const alive = men.filter((man) => man.dead === undefined)
      return {
        matrix: [...drawn.camera.matrix],
        turn: drawn.hold.turn,
        tilt: drawn.hold.tilt,
        zoom: drawn.hold.zoom,
        change: drawn.change,
        seconds,
        ...(drawn.real ? { real: drawn.real } : {}),
        living: alive.map((man, i) => ({ ...standing(man), player: drawn.living.at(i)!, isElsewhere: man.isElsewhere === true, isChosen: man.isChosen === true })),
        fallen: men.flatMap((man) => (man.dead === undefined ? [] : [{ ...standing(man), dead: man.dead }])),
        outlines: outlines.map((outline) => ({ ...standing(outline), team: outline.team, ink: outline.ink })),
        decals: decals.map(middleOf),
        puffs: puffs.map(({ at, radius, opacity }) => ({ at, radius, opacity })),
        flames: flames.map(({ at, height, opacity }) => ({ at, height, opacity })),
      }
    })
  }

  /** Waits until the 3D view is there, the change from the flat map over, and returns what it drew. */
  async threeShown(): Promise<IThreeDrawn> {
    await this.page.waitForFunction(() => (window as unknown as { __ixigoReplay3d?: () => { change: number } | null }).__ixigoReplay3d?.()?.change === 1, undefined, { timeout: 20_000 })
    return (await this.threeDrawn())!
  }

  /** Waits until the flat map is back. */
  async flatShown(): Promise<void> {
    await this.page.waitForFunction(() => (window as unknown as { __ixigoReplay3d?: () => unknown }).__ixigoReplay3d?.() === null, undefined, { timeout: 10_000 })
  }

  /**
   * Pauses at a tick in the 3D view and returns what stands on its map and what is drawn over it, once the names have
   * come to rest.
   */
  async threeAt(tick: number, tickRate: number): Promise<{ drawn: IThreeDrawn; frame: IRecordedFrame }> {
    await this.pauseAt(tick)
    // In one go in the page: waitForFunction does not wait for an answer that itself takes a few frames
    const isAtRest = await this.page.evaluate(
      async (seconds) => {
        const drawn = () => (window as unknown as { __ixigoReplay3d?: () => { moment: { seconds: number }; labels: unknown } | null }).__ixigoReplay3d?.()
        let before = ''
        let same = 0
        for (const until = performance.now() + 15_000; same < 5 && performance.now() < until; ) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
          const shown = drawn()
          const now = shown && Math.abs(shown.moment.seconds - seconds) < 1e-6 ? JSON.stringify(shown.labels) : ''
          same = now !== '' && now === before ? same + 1 : 0
          before = now
        }
        return same === 5
      },
      tick / tickRate,
    )
    if (!isAtRest) throw new Error(`the 3D view did not come to rest at tick ${tick}`)
    const frame = await this.page.evaluate(() => (window as unknown as { __probe: { frames: IRecordedFrame[] } }).__probe.frames.at(-1)!)
    return { drawn: (await this.threeDrawn())!, frame }
  }

  /** The colour of the map's canvas at points given in its CSS pixels: red, green, blue. */
  async mapColours(points: [number, number][]): Promise<number[][]> {
    return this.map.evaluate((canvas, at) => {
      const { width, height } = canvas.getBoundingClientRect()
      const element = canvas as HTMLCanvasElement
      const pixels = element.getContext('2d')!.getImageData(0, 0, element.width, element.height)
      return at.map(([x, y]) => {
        const i = (Math.floor((y * element.height) / height) * element.width + Math.floor((x * element.width) / width)) * 4
        return [...pixels.data.slice(i, i + 3)]
      })
    }, points)
  }

  /** The canvas's size in CSS pixels. */
  async canvasSize(): Promise<{ width: number; height: number }> {
    const box = await this.players.boundingBox()
    if (!box) throw new Error('no players canvas')
    return { width: box.width, height: box.height }
  }

  /** A player's card, by their index in the replay. */
  card(player: number): Locator {
    return this.page.locator(`[data-testid="player-card"][data-player="${player}"]`)
  }

  /** Every player's card as the page shows it, all read at one moment: the Terrorists', then the Counter-Terrorists'. */
  async cardsShown(): Promise<ICard[]> {
    return this.page.evaluate(() => {
      const number = (text: string | null | undefined) => (text == null ? null : Number(text.replace(/[^\d-]/g, '') || NaN))
      return (['t', 'ct'] as const).flatMap((side) =>
        [...document.querySelectorAll<HTMLElement>(`[data-testid="replay-team-${side}"] [data-testid="player-card"]`)].map((card) => {
          const part = (name: string) => card.querySelector<HTMLElement>(`[data-testid="card-${name}"]`)
          const icons = (name: string) => [...(part(name)?.querySelectorAll('[data-testid="weapon-icon"]') ?? [])].map((icon) => icon.querySelector('path')?.getAttribute('d') ?? '')
          const counted = (name: string) => number(part(name)?.querySelector('b')?.textContent)
          const bar = part('health-bar')
          const background = /([\d.]+)%/.exec(card.style.background)
          const alive = card.dataset.alive === 'true'
          const armor = part('armor')
          return {
            player: Number(card.dataset.player),
            panel: side === 't' ? ('T' as const) : ('CT' as const),
            name: part('name')?.textContent ?? null,
            alive,
            dimmed: Number(getComputedStyle(card).opacity) < 0.9,
            edge: getComputedStyle(card).borderLeftColor,
            health: number(part('health')?.textContent),
            filled: !alive ? null : bar ? Math.round((100 * bar.getBoundingClientRect().width) / bar.parentElement!.getBoundingClientRect().width) : background ? Number(background[1]) : null,
            armor: armor?.getAttribute('aria-label') ?? null,
            armorPoints: armor?.textContent ? number(armor.textContent) : null,
            weapon: icons('weapon')[0] ?? null,
            bullets: number(part('bullets')?.textContent),
            grenades: icons('grenades'),
            kit: part('kit') !== null,
            bomb: part('bomb') !== null,
            money: part('money')?.textContent ?? null,
            kills: counted('kills'),
            deaths: counted('deaths'),
            assists: counted('assists'),
          }
        }),
      )
    })
  }

  /** The kill feed's lines as the page shows them, from the top. */
  async feedShown(): Promise<IKillLine[]> {
    return this.page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-testid="replay-kill-feed"] [data-testid="kill-line"]')].map((line) => {
        const part = (name: string) => line.querySelector<HTMLElement>(`[data-testid="kill-${name}"]`)
        const colour = (name: string) => (part(name) ? getComputedStyle(part(name)!).color : null)
        return {
          tick: Number(line.dataset.tick),
          attacker: part('attacker')?.textContent ?? null,
          assister: part('assister')?.textContent ?? null,
          victim: part('victim')?.textContent ?? '',
          colours: [colour('attacker'), colour('assister'), colour('victim')],
          weapon: line.querySelector('[data-testid="weapon-icon"] path')?.getAttribute('d') ?? (line.querySelector('[data-testid="icon-deaths"]') ? 'skull' : 'no icon'),
          flags: ['headshot', 'wallbang', 'smoke'].filter((flag) => part(flag)?.querySelector(`[data-testid="icon-${flag}"]`)),
        }
      }),
    )
  }

  /** The marks over the timeline as the page shows them, from the left. */
  async marksShown(): Promise<IMarkShown[]> {
    return this.page.evaluate(() => {
      const rail = document.querySelector('[data-testid="replay-timeline"]')!.getBoundingClientRect()
      return [...document.querySelectorAll<HTMLElement>('[data-testid="replay-marks"] [data-tick]')].map((mark) => {
        const box = mark.getBoundingClientRect()
        return {
          kind: mark.dataset.testid!.replace('mark-', '') as IMarkShown['kind'],
          tick: Number(mark.dataset.tick),
          share: (box.left + box.width / 2 - rail.left) / rail.width,
          colour: getComputedStyle(mark).color,
          text: mark.getAttribute('aria-label'),
        }
      })
    })
  }

  /** In the Share dialog, a link's field, its Copy button and its Share button: `replay` or `moment`. */
  shareLink(key: 'replay' | 'moment'): Locator {
    return this.page.getByTestId(`share-link-${key}`)
  }

  shareCopy(key: 'replay' | 'moment'): Locator {
    return this.page.getByTestId(`share-copy-${key}`)
  }

  shareSend(key: 'replay' | 'moment'): Locator {
    return this.page.getByTestId(`share-send-${key}`)
  }

  /** A speed button, by its factor (0.5, 1, 2, 4, 8). */
  speed(factor: number): Locator {
    return this.page.getByTestId(`replay-speed-${factor}`)
  }
}
