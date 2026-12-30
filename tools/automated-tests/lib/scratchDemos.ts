import { randomBytes, randomInt } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { IDemo } from './demos'
import { settings } from './settings'

/**
 * Demo files the suite makes itself, in night folders of its own inside the local stack's demo folder
 * (beside the named demos): dem-manager files a demo under the date in its name, so a 2099 or 2098 name keeps
 * them apart from every real night. The files stay until the teardown removes the folders once every
 * test has run (tests/setup/cleanup.teardown.ts): a file or a folder that goes while dem-manager walks
 * the demo folder cuts its list of files short, for the tests that list it at the same moment. The one
 * exception is a file whose first bytes are no demo header: while it is there, dem-manager's list of
 * files stops at it (its CS2 check throws), so its test removes it at once. The setup removes what a
 * run that crashed left.
 */
export const SCRATCH_NIGHTS = {
  /** Copies of real demos, put straight into the folder. */
  copies: '2099-12-31',
  /** Demos uploaded through dem-manager (the game-night journey). */
  uploads: '2099-12-30',
  /** Files that are no demo, or a broken one. */
  bad: '2098-01-01',
  /**
   * A night only in names, never a folder the suite writes: a copy in `copies` named for this night is
   * a demo filed under another night than its name.
   */
  misfiled: '2099-12-29',
} as const

export type ScratchNight = (typeof SCRATCH_NIGHTS)[keyof typeof SCRATCH_NIGHTS]

/**
 * A demo name dem-manager files under the night, used by no other test nor run: dem-manager remembers
 * built replays (until a restart) and failed builds (10 minutes) by the file's name alone, so a name
 * used again would get an earlier test's answer. A token of 10 random hex digits after the map makes it
 * new; dem-manager reads only the date, the time and the map from a name (its tokens 1 to 3), so the
 * token changes nothing it reads. A real time of day, since a parse reads the match's time from the name.
 */
export function scratchName(night: ScratchNight, map: string): string {
  const hhmm = `${String(randomInt(0, 24)).padStart(2, '0')}${String(randomInt(0, 60)).padStart(2, '0')}`
  return `auto-${night.replaceAll('-', '')}-${hhmm}-${map}-${randomBytes(5).toString('hex')}-Counter-Strike_2.dem`
}

function folderOf(night: ScratchNight): string {
  return path.join(settings().demFolder, night)
}

/** Where a file of a scratch night is on this PC. */
export const scratchFile = (night: ScratchNight, name: string): string => path.join(folderOf(night), name)

/** The bytes of one of the named demos, read from the local copy. */
export async function readDemo(demo: IDemo): Promise<Buffer> {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- a named demo under the local demo folder
  return readFile(path.join(settings().demFolder, demo.night, demo.file))
}

/**
 * Writes a file straight into a scratch night, as if copied there by hand; never over a file already
 * there (it throws instead).
 */
export async function writeScratchDemo(night: ScratchNight, name: string, bytes: Uint8Array): Promise<void> {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- the suite's own scratch night
  await mkdir(folderOf(night), { recursive: true })
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- the suite's own scratch night
  await writeFile(path.join(folderOf(night), name), bytes, { flag: 'wx' })
}

/** Removes a file of a scratch night at once (the folder stays until the teardown). */
export async function removeScratchDemo(night: ScratchNight, name: string): Promise<void> {
  await rm(path.join(folderOf(night), name), { force: true })
}

/** Removes every scratch night's folder with whatever is left in it; the suite's own folders only. */
export async function removeScratchNights(): Promise<string[]> {
  const removed: string[] = []
  for (const night of Object.values(SCRATCH_NIGHTS)) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- the suite's own scratch night
    const left = await readdir(folderOf(night)).catch(() => null)
    if (left === null) continue
    await rm(folderOf(night), { recursive: true, force: true })
    removed.push(`${night} (${left.length} files left by a test)`)
  }
  return removed
}
