import { removeScratchDemo, scratchName, writeScratchDemo, type ScratchNight } from '../lib/scratchDemos'

/**
 * Writes a file into a scratch night under a fresh demo name, and returns the name. `removeAfter`
 * removes it when the test ends, for a file dem-manager cannot list (no demo header). `namedFor` puts
 * another night in the name than the folder's (SCRATCH_NIGHTS.misfiled).
 */
export type ScratchDemoWriter = (
  night: ScratchNight,
  map: string,
  bytes: Uint8Array,
  options?: { removeAfter?: boolean; namedFor?: ScratchNight },
) => Promise<string>

export interface IDemFileFixtures {
  /**
   * Puts files straight into the suite's scratch nights (lib/scratchDemos.ts), each under a fresh name.
   * They stay until the teardown removes the scratch nights: a file removed while dem-manager lists the
   * demo folder would cut that list short for another test.
   */
  scratchDemo: ScratchDemoWriter
}

export const demFileFixtures = {
  // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's dependencies from this pattern; it has none
  scratchDemo: async ({}, use: (writer: ScratchDemoWriter) => Promise<void>) => {
    const toRemove: [ScratchNight, string][] = []
    await use(async (night, map, bytes, options) => {
      const name = scratchName(options?.namedFor ?? night, map)
      if (options?.removeAfter) toRemove.push([night, name])
      await writeScratchDemo(night, name, bytes)
      return name
    })
    for (const [night, name] of toRemove) await removeScratchDemo(night, name)
  },
}
