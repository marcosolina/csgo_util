/* eslint-disable security/detect-non-literal-fs-filename -- the local stack's folder of real maps, and in it one map's */
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { test, expect } from '../../../../fixtures/test'
import { DEMOS } from '../../../../lib/demos'
import { readDemo, scratchName, SCRATCH_NIGHTS } from '../../../../lib/scratchDemos'
import { settings } from '../../../../lib/settings'
import { removeFromQueue, uploadDemFile } from '../../../../services/dem-manager/files'
import { REAL_MAPS } from '../../../../services/dem-manager/realMaps'

// A demo that arrives has its map's real walls made without anybody asking (IX-129), once. The waiting while people play,
// or while server-helper is away, and a map made again after an update of it are dem-manager's own tests (RealMapsImpTest):
// the local stack has no game server for people to be on.

/** The smallest of the maps that the suite's demos are of, and that no other test looks at: a minute's work */
const demo = DEMOS.lakeOld
const NAME = REAL_MAPS.arriving

/** What a made map holds, and not the bytes of its pictures, which another system's libraries pack a little differently */
async function contentsOf(folder: string) {
  const head = JSON.parse(await readFile(path.join(folder, 'map.json'), 'utf8')) as { stamp: string; vertices: number; indices: number; materials: unknown[]; pictures: unknown[] }
  return { stamp: head.stamp, vertices: head.vertices, indices: head.indices, materials: head.materials.length, pictures: head.pictures.length }
}

test('a demo that arrives has its map made without anybody asking, once', async ({ request }) => {
  test.setTimeout(12 * 60_000)
  const folder = path.join(settings().mapsFolder, NAME)
  const made = path.join(folder, 'made.json')
  // The setup has made it. Not asked for here: dem-manager compares a map that is asked for with the game's, and would make it for that
  expect(existsSync(made), `${NAME} is there`).toBe(true)
  // Set aside, and put back if anything goes wrong
  const aside = `${folder}.${randomBytes(4).toString('hex')}.aside`
  await rename(folder, aside)
  try {
    const before = await contentsOf(aside)
    const bytes = await readDemo(demo)
    const arrive = async () => {
      const name = scratchName(SCRATCH_NIGHTS.uploads, demo.map)
      expect((await uploadDemFile(request, name, bytes)).status()).toBe(201)
      // Its game is not to be in the statistics that other tests read
      await removeFromQueue(request, name)
    }
    await arrive()
    await expect.poll(() => existsSync(`${folder}.wanted`), { message: 'in the queue', timeout: 60_000 }).toBe(true)
    // Only the folder is looked at: dem-manager is asked nothing about the map
    await expect.poll(() => existsSync(made), { message: `${NAME} made after its demo arrived`, timeout: 10 * 60_000, intervals: [2000] }).toBe(true)
    expect(await contentsOf(folder)).toEqual(before)
    // After a start dem-manager first compares every map asked for with the game's, ten seconds each: the demo's turn comes after them
    await expect.poll(() => existsSync(`${folder}.wanted`), { message: 'off the queue', timeout: 5 * 60_000, intervals: [2000] }).toBe(false)
    const writtenAt = async () => (await stat(made)).mtimeMs
    const first = await writtenAt()
    await arrive()
    await new Promise((resolve) => setTimeout(resolve, 15_000))
    expect(await writtenAt(), 'not made again for the next demo').toBe(first)
    expect(existsSync(`${folder}.wanted`), 'nor waiting to be').toBe(false)
  } finally {
    if (existsSync(made)) await rm(aside, { recursive: true, force: true })
    else {
      await rm(folder, { recursive: true, force: true })
      await rename(aside, folder)
    }
  }
})
