import { readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * The game's HUD icons the page draws (services/IxigoUi/src/reactapp/public/weapons/weapons.json), read
 * from the working tree: an icon is told apart by its first path.
 */
const WEAPONS = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../../../services/IxigoUi/src/reactapp/public/weapons/weapons.json'), 'utf8'),
) as { items: Record<string, string>; icons: Record<string, { paths: { d: string }[] }> }

const names = new Map(Object.entries(WEAPONS.items))
const icons = new Map(Object.entries(WEAPONS.icons))

/** The C4's item definition index. */
export const C4_ITEM = 49

/** The icon weapons.json gives for a weapon's name in the game's files (ak47, molotov, ...). */
export const iconOfName = (name: string): string | undefined => icons.get(name)?.paths[0].d

/** The icon weapons.json gives for an item definition index, as the replay stores a weapon. */
export const iconOfItem = (item: number): string | undefined => iconOfName(names.get(String(item)) ?? '')
