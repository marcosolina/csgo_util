import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** The local stack's containers whose log a test reads (Compose project `ixigo-local`). */
export type LoggedService = 'dem-manager' | 'event-dispatcher'

/**
 * The lines a container of the local stack logged since a moment (`docker logs --since`, on this PC):
 * what a service does that its answers do not show, such as how many replay builds a request started.
 */
export async function serviceLog(service: LoggedService, since: Date): Promise<string[]> {
  const { stdout, stderr } = await run('docker', ['logs', '--since', since.toISOString(), `ixigo-local-${service}-1`], {
    maxBuffer: 64 * 1024 * 1024,
  })
  return `${stdout}\n${stderr}`.split(/\r?\n/).filter((line) => line !== '')
}
