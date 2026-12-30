import { createHmac } from 'node:crypto'
import type { Page } from '@playwright/test'
import { securityKeys, settings } from './settings'

/** The header our programs recognise each other by (ServiceSignature.java in libs/IxigoLibrary) */
export const SIGNATURE = 'X-Ixigo-Signature'

/** The headers of a call signed as our own programs sign theirs, `secondsAgo` before now */
export function signed(secondsAgo = 0, keys = securityKeys()): Record<string, string> {
  const at = Math.floor(Date.now() / 1000) - secondsAgo
  return { [SIGNATURE]: [at, ...keys.map((key) => createHmac('sha256', key).update(`ixigo-service:${at}`).digest('hex'))].join('.') }
}

/** Nobody's Steam account, which docker/local/.env puts in the group (the local stack has no Discord bot to ask) */
export const MEMBER = '76561190000000001'
/** Nobody's either, and not in the group */
export const STRANGER = '76561190000000002'

const SESSION_COOKIE = 'ixigo-session'
const base64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

/**
 * The cookie of somebody signed in with this Steam account, made as the site makes it (SiteSession.java), since the suite
 * signs in on no real Steam account. The way through Steam has JUnit tests of its own (SignedInTest, SteamSignInTest).
 */
export function sessionOf(steamId: string, { secondsOld = 0, key = securityKeys()[0] } = {}): string {
  const now = Math.floor(Date.now() / 1000) - secondsOld
  const text = `${base64({ typ: 'JWT', alg: 'HS256' })}.${base64({ iss: 'ixigo-ui', sub: steamId, iat: now, exp: now + 30 * 24 * 3600 })}`
  const sessionKey = createHmac('sha256', key).update('ixigo-ui-session').digest()
  return `${text}.${createHmac('sha256', sessionKey).update(text).digest('base64url')}`
}

/** The header of a call made by a browser where this account is signed in */
export const as = (steamId: string): Record<string, string> => ({ cookie: `${SESSION_COOKIE}=${sessionOf(steamId)}` })

/** Signs this page's browser in, before or after it opens */
export async function signIn(page: Page, steamId = MEMBER): Promise<void> {
  const { hostname } = new URL(settings().ui)
  await page.context().addCookies([{ name: SESSION_COOKIE, value: sessionOf(steamId), domain: hostname, path: '/ixigoui', httpOnly: true, sameSite: 'Lax' }])
}
