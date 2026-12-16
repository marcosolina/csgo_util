import { readFileSync } from 'node:fs'
import path from 'node:path'

const SEED = path.resolve(import.meta.dirname, '../../../docker/postgres/init/016-seedBaseData.sql')

/** The users the database is seeded with (`docker/postgres/init/016-seedBaseData.sql`), read from the SQL. */
export function seededUsers(): { steam_id: string; user_name: string }[] {
  const sql = readFileSync(SEED, 'utf8')
  const rows = [...sql.matchAll(/INSERT INTO public\.users \(steam_id, user_name\) VALUES \('(\d+)', '((?:[^']|'')*)'\);/g)]
  return rows.map((m) => ({ steam_id: m[1], user_name: m[2].replaceAll("''", "'") }))
}
