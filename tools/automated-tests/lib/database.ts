import pg from 'pg'
import { settings } from './settings'

/** The local stack's databases (docker/postgres/init). */
export type Database = 'demfiles' | 'discordbot' | 'event_dispatcher'

/** Runs one read on a database of the local stack's Postgres, and returns its rows. */
export async function query<T extends object>(database: Database, sql: string, params: unknown[] = []): Promise<T[]> {
  const { host, port, user, password } = settings().database
  const client = new pg.Client({ host, port, user, password, database })
  await client.connect()
  try {
    return (await client.query<T>(sql, params)).rows
  } finally {
    await client.end()
  }
}

/**
 * Runs statements on a database of the local stack's Postgres in one transaction (all or none), and
 * returns how many rows each changed.
 */
export async function inTransaction(database: Database, statements: [string, unknown[]][]): Promise<number[]> {
  const { host, port, user, password } = settings().database
  const client = new pg.Client({ host, port, user, password, database })
  await client.connect()
  try {
    await client.query('BEGIN')
    const counts: number[] = []
    for (const [sql, params] of statements) counts.push((await client.query(sql, params)).rowCount ?? 0)
    await client.query('COMMIT')
    return counts
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    await client.end()
  }
}
