import { createServer as createHttpServer, type Server as HttpServer } from 'node:http'
import { createServer as createTcpServer, type Server as TcpServer, type Socket } from 'node:net'

/**
 * A stand-in for the CS2 server's RCON, run by the suite on this PC for the whole run (playwright.config.ts
 * starts it before the projects), so that rcon-api's commands reach no game server. The local stack's rcon-api
 * is pointed at it by docker/local/.env (env.example: host.docker.internal, this port and this password); the
 * setup stops the run before any command is sent when it is pointed elsewhere.
 *
 * It answers as a CS2 server was measured to (tracking/research/IX-082-cs2-rcon.md): one AUTH_RESPONSE to a
 * login, with id -1 for a wrong password; one RESPONSE_VALUE per command however long; one packet with the
 * body 00 01 to the empty terminator. A few commands of its own make it behave otherwise:
 *
 * - `echo <text>`: answers `<text>` and a line break, as CS2 does;
 * - `status`: a status in CS2's layout, two players and a bot;
 * - `ixigo_players`: our plugin's list (plugins/IxigoPlugin), as it was measured on a CS2 server: STAND_IN.players, whom no
 *   statistics know, with a line of the game among them;
 * - `ixigo_move <T's Steam IDs> [<CT's>]`: how many of STAND_IN.players our plugin would move: with one list whoever plays,
 *   with two who is in one of them, never a spectator;
 * - `cvarlist`: a few cvars in CS2's layout, `rcon_password` (its own password, as CS2 prints it) and `sv_password`
 *   (STAND_IN.joinPassword) among them;
 * - `standin_long <n>`: `n` characters of text in one packet;
 * - `standin_utf8`: text beyond ASCII;
 * - `standin_split <a>|<b>`: the answer in two packets, and the terminator answered as older servers do (an
 *   empty copy, then 00 01);
 * - `standin_silent`: never answers;
 * - `standin_close`: half a packet, then closes the connection;
 * - anything else: an empty answer, as CS2 gives a command that prints nothing.
 *
 * What it received is listed at `http://127.0.0.1:<control port>/received`, for the tests running in other
 * processes: each login's password and each command, in order.
 */
export const STAND_IN = {
  /** The port rcon-api reaches as host.docker.internal: IXIGO_RCON_PORT in docker/local/env.example. */
  port: 27115,
  /** Where the tests read what it received, on this PC only. */
  controlPort: 27116,
  /** IXIGO_RCON_PASSW in docker/local/env.example: a local test value, nothing secret. */
  password: 'local-stand-in',
  /** The join password its `cvarlist` prints, made up, as CS2 prints the players' one (sv_password). */
  joinPassword: 'stand-in-join',
  /** Its players, made up: a name with everything in it that could go wrong on the way. */
  players: [
    { steam_id: '76561190000000001', team: 'T', user_name: 'Stand-in 50% "One" password:' },
    { steam_id: '76561190000000002', team: 'CT', user_name: 'Stand-in Zoë' },
    { steam_id: '76561190000000003', team: 'SPECTATOR', user_name: 'Stand-in Three' },
  ],
} as const

export interface IReceived {
  /** Milliseconds since the epoch. */
  at: number
  /** The connection's number, counted from 1: a login and the command after it share it. */
  connection: number
  kind: 'login' | 'command' | 'terminator'
  /** The password of a login, the text of a command, empty for a terminator. */
  body: string
}

const TYPE_RESPONSE_VALUE = 0
const TYPE_AUTH_RESPONSE = 2
const TYPE_EXECCOMMAND = 2
const TYPE_AUTH = 3
const KEPT = 5_000

/** An RCON packet: size (not counting itself), id, type, the body and two null bytes, little endian. */
export function rconPacket(id: number, type: number, body: Buffer | string): Buffer {
  const bytes = typeof body === 'string' ? Buffer.from(body, 'utf8') : body
  const packet = Buffer.alloc(14 + bytes.length)
  packet.writeInt32LE(10 + bytes.length, 0)
  packet.writeInt32LE(id, 4)
  packet.writeInt32LE(type, 8)
  bytes.copy(packet, 12)
  return packet
}

const STATUS = [
  'Server:  Running [0.0.0.0:27015]',
  'Client:  Disconnected',
  '----- Status -----',
  '@ Current  :  game',
  'source   : console',
  'hostname : IxiGo stand-in',
  'spawn    : 1',
  'version  : 1.42.0.2/14202 10955 insecure  public',
  'udp/ip   : 0.0.0.0:27015',
  'os/type  : Linux dedicated',
  'players  : 2 humans, 1 bots (0 max) (not hibernating) (unreserved)',
  '---------spawngroups----',
  'loaded spawngroup(  1)  : SV:  [1: de_dust2 | main lump | mapload]',
  '---------players--------',
  '  id     time ping loss      state   rate adr name',
  '   2    12:01   21    0     active 786432 127.0.0.1:27005 \'Stand-in One\'',
  '   3    11:40   35    0     active 786432 127.0.0.1:27006 \'Stand-in Two\'',
  '   4      BOT    0    0     active      0 \'Bot\'',
  '#end',
  '',
].join('\n')

export class RconStandIn {
  private readonly received: IReceived[] = []
  private connections = 0

  private constructor(
    private readonly tcp: TcpServer,
    private readonly http: HttpServer,
  ) {}

  /** Starts the stand-in and its control endpoint on this PC's loopback, the containers' host.docker.internal. */
  static async start(port: number = STAND_IN.port, controlPort: number = STAND_IN.controlPort): Promise<RconStandIn> {
    const tcp = createTcpServer()
    const http = createHttpServer()
    const standIn = new RconStandIn(tcp, http)
    tcp.on('connection', (socket) => standIn.serve(socket))
    http.on('request', (request, response) => {
      if (request.method === 'GET' && request.url === '/received') {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(standIn.received))
      } else {
        response.writeHead(404).end()
      }
    })
    await listen(tcp, port, 'the RCON stand-in')
    await listen(http, controlPort, "the RCON stand-in's control endpoint")
    return standIn
  }

  async stop(): Promise<void> {
    await Promise.all([new Promise<void>((resolve) => this.tcp.close(() => resolve())), new Promise<void>((resolve) => this.http.close(() => resolve()))])
  }

  private keep(entry: IReceived): void {
    this.received.push(entry)
    if (this.received.length > KEPT) this.received.splice(0, this.received.length - KEPT)
  }

  private serve(socket: Socket): void {
    const connection = ++this.connections
    let pending = Buffer.alloc(0)
    let loggedIn = false
    let silent = false
    let olderServer = false
    socket.on('error', () => undefined)
    socket.on('data', (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk])
      while (pending.length >= 4) {
        const size = pending.readInt32LE(0)
        if (size < 10 || size > 4096) {
          socket.destroy() // as CS2 treats an oversized packet: not an answer
          return
        }
        if (pending.length < 4 + size) return
        const id = pending.readInt32LE(4)
        const type = pending.readInt32LE(8)
        const raw = pending.subarray(12, 4 + size)
        pending = pending.subarray(4 + size)
        const end = raw.indexOf(0)
        const body = raw.subarray(0, end < 0 ? raw.length : end).toString('utf8')
        if (silent) continue

        if (!loggedIn) {
          if (type !== TYPE_AUTH) {
            socket.destroy()
            return
          }
          this.keep({ at: Date.now(), connection, kind: 'login', body })
          const accepted = body === STAND_IN.password
          socket.write(rconPacket(accepted ? id : -1, TYPE_AUTH_RESPONSE, ''))
          loggedIn = accepted
          continue
        }

        if (type === TYPE_RESPONSE_VALUE) {
          this.keep({ at: Date.now(), connection, kind: 'terminator', body: '' })
          if (olderServer) socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, ''))
          socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, Buffer.from([0, 1])))
          continue
        }
        if (type !== TYPE_EXECCOMMAND) {
          socket.destroy()
          return
        }

        this.keep({ at: Date.now(), connection, kind: 'command', body })
        const [name, ...rest] = body.split(' ')
        const argument = rest.join(' ')
        switch (name) {
          case 'echo':
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, `${argument}\n`))
            break
          case 'status':
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, STATUS))
            break
          case 'ixigo_players':
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, playersAnswer(STAND_IN.players)))
            break
          case 'ixigo_move':
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, moveAnswer(argument)))
            break
          case 'cvarlist':
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, cvarlist()))
            break
          case 'standin_long':
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, longText(Number(argument) || 0)))
            break
          case 'standin_utf8':
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, "Zoë's ✓ 日本語\n"))
            break
          case 'standin_split': {
            const [first, second] = argument.split('|')
            olderServer = true
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, first ?? ''))
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, second ?? ''))
            break
          }
          case 'standin_silent':
            silent = true
            break
          case 'standin_close': {
            const whole = rconPacket(id, TYPE_RESPONSE_VALUE, 'an answer cut short by the server')
            socket.end(whole.subarray(0, whole.length / 2))
            return
          }
          default:
            socket.write(rconPacket(id, TYPE_RESPONSE_VALUE, ''))
        }
      }
    })
  }
}

/** What our plugin answers to `ixigo_players`: how many, then a line of JSON each, nothing but ASCII in it and none of `%:=` in a name. */
export function playersAnswer(players: ReadonlyArray<{ steam_id: string; team: string; user_name: string }>): string {
  const json = (text: string): string => JSON.stringify(text).replace(/[^\x20-\x7e]|[%:=]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
  const lines = players.map((player) => `{"steam_id":${json(player.steam_id)},"team":${json(player.team)},"user_name":${json(player.user_name)}}`)
  return [`ixigo_players ${players.length}`, ...lines.slice(0, 1), '[Server] a line of the game', ...lines.slice(1), ''].join('\n')
}

/** What our plugin answers to `ixigo_move`, a line of the game before it, for the stand-in's own players. */
function moveAnswer(argument: string): string {
  const lists = (argument.match(/"[^"]*"|\S+/g) ?? []).map((list) => list.replace(/"/g, '').split(','))
  const moved = STAND_IN.players.filter((player) => player.team !== 'SPECTATOR' && (lists.length < 2 || lists.some((list) => list.includes(player.steam_id))))
  return `[Server] a line of the game\nixigo_move ${moved.length}\n`
}

/** A few cvars as CS2's cvarlist prints them, the passwords' values in clear, as CS2 gives them. */
function cvarlist(): string {
  return [
    'cvar list',
    '--------------',
    `rcon_password                            : ${STAND_IN.password} : norecord, release, server_cant_query : remote console password.`,
    'sv_cheats                                : false            : notify, rep, release : Allow cheats on server',
    `sv_password                              : ${STAND_IN.joinPassword} : prot, nf, norecord, release : Server password for entry into multiplayer games`,
    '--------------',
    '  3 total convars/concommands',
    '',
  ].join('\n')
}

/** `length` characters of lines in the layout of CS2's cvarlist. */
export function longText(length: number): string {
  const line = 'standin_cvar                                   : 0        : sv, cheat     : a stand-in line\n'
  return line.repeat(Math.ceil(length / line.length)).slice(0, length)
}

function listen(server: TcpServer | HttpServer, port: number, what: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) =>
      reject(new Error(error.code === 'EADDRINUSE' ? `${what} cannot listen on port ${port}: another run of the suite, or another program, holds it` : `${what}: ${error.message}`)),
    )
    server.listen(port, '127.0.0.1', () => resolve())
  })
}
