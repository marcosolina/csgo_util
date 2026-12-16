/** Options of {@link pollUntil}. */
export interface IPollOptions {
  /** What is being waited for, for the error message. */
  what: string
  timeoutMs: number
  intervalMs?: number
}

/**
 * Calls `read` until `done` accepts its value, and returns that value; throws with the last value
 * seen once the time is up. For state outside the page (a replay being built, a queue being parsed),
 * where Playwright's own `expect.poll` would hide the value that never came.
 */
export async function pollUntil<T>(read: () => Promise<T>, done: (value: T) => boolean, options: IPollOptions): Promise<T> {
  const { what, timeoutMs, intervalMs = 1_500 } = options
  const deadline = Date.now() + timeoutMs
  let last: T | undefined
  for (;;) {
    last = await read()
    if (done(last)) return last
    if (Date.now() + intervalMs > deadline) {
      throw new Error(`${what}: not done after ${Math.round(timeoutMs / 1000)} s (last: ${describe(last)})`)
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
}

function describe(value: unknown): string {
  try {
    const text = JSON.stringify(value)
    return text.length > 300 ? `${text.slice(0, 300)}...` : text
  } catch {
    return String(value)
  }
}
