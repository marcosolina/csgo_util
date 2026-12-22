import type { APIRequestContext, APIResponse } from '@playwright/test'
import { gunzipSync } from 'node:zlib'
import { settings } from '../../lib/settings'
import { pollUntil } from '../../lib/wait'

/** The three ways to reach dem-manager's replay endpoint; the answers must be the same on each. */
export type Route = 'direct' | 'gateway' | 'forwarder'

/** The replay endpoint's address for a demo file, by route. */
export function replayUrl(file: string, route: Route = 'direct'): string {
  const s = settings()
  const name = encodeURIComponent(file)
  switch (route) {
    case 'direct':
      return `${s.demManager}/replays/${name}`
    case 'gateway':
      return `${s.gateway}/ixigo-dem-manager/demmanager/replays/${name}`
    case 'forwarder':
      return `${s.ui}/services/ixigo-dem-manager/demmanager/replays/${name}`
  }
}

/** One request to the replay endpoint, whatever it answers. */
export function requestReplay(request: APIRequestContext, file: string, route: Route = 'direct'): Promise<APIResponse> {
  return request.get(replayUrl(file, route), { maxRedirects: 0, failOnStatusCode: false })
}

/** A replay as the endpoint serves it: the gzip bytes and the JSON inside. */
export interface IServedReplay {
  response: APIResponse
  gzip: Buffer
  json: IReplayHead
}

/** The parts of the replay format (parsers/DemoParserCS2/replay/FORMAT.md) the suite reads. */
export interface IReplayHead {
  /** The format's version (2 today). */
  format: number
  demo: { file: string; map: string; addons: string | null; tickRate: number }
  sampleEvery: number
  firstTick: number
  frameCount: number
  rounds: IReplayRound[]
  [key: string]: unknown
}

export interface IReplayRound {
  number: number
  startTick: number
  freezeEndTick: number | null
  endTick: number
  officialEndTick: number | null
  winner: 'CT' | 'T' | null
  /** The score after the round, of the players on each side in it. */
  scoreCT: number | null
  scoreT: number | null
  /** How long the round may last after its freeze time, and each change of it (a hostage taken). */
  timeLimits: { tick: number; seconds: number }[]
}

/**
 * Asks until the endpoint stops answering 202 (being built) or 503 (too many builds waiting), as the
 * page does, then returns the 200's bytes and JSON. Throws on any other answer.
 */
export async function waitForReplay(
  request: APIRequestContext,
  file: string,
  { route = 'direct', timeoutMs = 120_000 }: { route?: Route; timeoutMs?: number } = {},
): Promise<IServedReplay> {
  const response = await pollUntil(
    () => requestReplay(request, file, route),
    (r) => r.status() !== 202 && r.status() !== 503,
    { what: `the replay of ${file}`, timeoutMs },
  )
  if (response.status() !== 200) {
    throw new Error(`the replay of ${file} answered ${response.status()}: ${await response.text()}`)
  }
  const gzip = await response.body()
  const json = JSON.parse(gunzipSync(gzip).toString('utf8')) as IReplayHead
  return { response, gzip, json }
}
