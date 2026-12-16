import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** What event-dispatcher posts to a listener (`DispatchedEventMessage`). */
export interface IDispatchedEvent {
  /** UTC, as Jackson writes a LocalDateTime: [year, month, day, hour, minute, second, nanoseconds]. */
  eventTime: number[]
  eventType: string
}

/**
 * A listener for event-dispatcher's events, run by the test on this PC: an HTTP server on 127.0.0.1
 * that answers 200 and keeps what it was sent. The containers reach it as `host.docker.internal`.
 */
export class EventSink {
  private constructor(
    private readonly server: Server,
    /** The events received so far, by path. */
    readonly received: { path: string; event: IDispatchedEvent }[],
  ) {}

  /** Starts a sink on a free port. */
  static async start(): Promise<EventSink> {
    const received: { path: string; event: IDispatchedEvent }[] = []
    const server = createServer((request, response) => {
      const chunks: Buffer[] = []
      request.on('data', (chunk: Buffer) => chunks.push(chunk))
      request.on('end', () => {
        try {
          received.push({ path: request.url ?? '', event: JSON.parse(Buffer.concat(chunks).toString('utf8')) as IDispatchedEvent })
        } catch {
          // Not an event: kept out of `received`, still answered.
        }
        response.writeHead(200).end()
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return new EventSink(server, received)
  }

  /** The address a container uses to reach this sink, with a path that names the test. */
  url(path: string): string {
    const { port } = this.server.address() as AddressInfo
    return `http://host.docker.internal:${port}/${path.replace(/^\/+/, '')}`
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => this.server.close(() => resolve()))
  }
}
