import type { Locator, Page } from '@playwright/test'
import { installCanvasProbe } from '../lib/probe/canvasProbe'
import type { ICard, IKillLine } from '../lib/panels'
import type { IMapDraw, IRecordedFrame } from '../lib/probe/frame'
import { settings } from '../lib/settings'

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
  /** The switch between a map's floors; not there on a map with one. */
  readonly floors: Locator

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
  }

  /** The page's address for a demo file, with a query string (`?round=7&t=83`) when given. */
  static url(file: string, query = ''): string {
    return `${settings().ui}/replay/${encodeURIComponent(file)}${query}`
  }

  /** Opens the replay of a demo by its address (a deep link), with a query string when given. */
  async goto(file: string, query = ''): Promise<void> {
    await this.page.goto(ReplayPage.url(file, query))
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
