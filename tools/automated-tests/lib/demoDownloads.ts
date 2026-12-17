import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as NodeReadableStream } from 'node:stream/web'
import type { IDemo } from './demos'
import { settings } from './settings'

/**
 * The named demos (lib/demos.ts) come from the live dem-manager: the setup downloads each one the local
 * stack's demo folder lacks, into its night, and nothing else ever leaves this PC. The folder is in
 * Windows' temporary folder by default (`${TEMP}/ixigo-demfiles`), emptied by `local-stack.ps1 down` and,
 * when nobody does that, by Windows itself; the next run downloads again what is gone (about a gigabyte,
 * a minute and a half at the 14 MB/s the gateway gives).
 */
export interface IDownloaded {
  demo: IDemo
  bytes: number
  seconds: number
}

/** Where the demos come from and go to; the settings' by default (a unit test gives its own). */
export interface IDownloadPlaces {
  /** dem-manager's address, whose `/files/<name>` gives a demo. */
  source: string
  /** The demo folder, one subfolder per night. */
  folder: string
}

function placesOf(places?: IDownloadPlaces): IDownloadPlaces {
  return places ?? { source: settings().demSource, folder: settings().demFolder }
}

/** Where a named demo sits in the demo folder: its night's subfolder. */
export function localDemoPath(demo: IDemo, places?: IDownloadPlaces): string {
  return path.join(placesOf(places).folder, demo.night, demo.file)
}

async function isThere(file: string): Promise<boolean> {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- a named demo under the local demo folder
  const info = await stat(file).catch(() => null)
  return info !== null && info.isFile() && info.size > 0
}

/**
 * Downloads one named demo from `demSource` into its night. The bytes go to `<name>.part` first, which
 * dem-manager neither lists nor parses (it takes names ending in .dem), and the file takes its name
 * only once it holds every byte the answer announced: a download cut short never looks like a demo.
 * The answer must say its length (the gateway does; the UI's forwarder streams without one).
 */
export async function downloadDemo(demo: IDemo, places?: IDownloadPlaces): Promise<IDownloaded> {
  const target = localDemoPath(demo, places)
  const part = `${target}.part`
  const url = `${placesOf(places).source}/files/${encodeURIComponent(demo.file)}`
  const started = performance.now()
  const response = await fetch(url, { signal: AbortSignal.timeout(10 * 60_000) })
  if (!response.ok || response.body === null) {
    throw new Error(`GET ${url} answered ${response.status}: dem-manager does not give ${demo.file}`)
  }
  const length = response.headers.get('content-length')
  const expected = length === null ? NaN : Number(length)
  if (!Number.isSafeInteger(expected) || expected <= 0) {
    await response.body.cancel()
    throw new Error(`GET ${url} gave no length (Content-Length: ${length}): a download could not be checked whole`)
  }
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- a night of the local demo folder
  await mkdir(path.dirname(target), { recursive: true })
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- the download's own file in the local demo folder
    await pipeline(Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>), createWriteStream(part))
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- the download's own file in the local demo folder
    const { size } = await stat(part)
    if (size !== expected) throw new Error(`${demo.file}: ${size} of the ${expected} bytes announced arrived`)
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- the download's own file in the local demo folder
    await rename(part, target)
    return { demo, bytes: size, seconds: (performance.now() - started) / 1000 }
  } catch (error) {
    await rm(part, { force: true })
    throw error
  }
}

/** Downloads, one after the other, the named demos the local folder lacks; returns what it downloaded. */
export async function downloadMissingDemos(demos: readonly IDemo[], places?: IDownloadPlaces): Promise<IDownloaded[]> {
  const downloaded: IDownloaded[] = []
  for (const demo of demos) {
    if (!(await isThere(localDemoPath(demo, places)))) downloaded.push(await downloadDemo(demo, places))
  }
  return downloaded
}
