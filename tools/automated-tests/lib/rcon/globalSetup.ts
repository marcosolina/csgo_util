import { RconStandIn } from './standIn'

/**
 * Starts the RCON stand-in for the whole run (lib/rcon/standIn.ts) and returns its stop. When its port is taken
 * (another run of the suite), the run goes on: the specs that send RCON commands check first that rcon-api
 * reaches a stand-in (services/rcon-api/commands.ts) and fail alone if it does not.
 */
export default async function globalSetup(): Promise<() => Promise<void>> {
  try {
    const standIn = await RconStandIn.start()
    return async () => standIn.stop()
  } catch (error) {
    console.warn(`The RCON stand-in did not start: ${(error as Error).message}`)
    return async () => undefined
  }
}
