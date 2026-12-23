import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'
import { settings } from '../../../lib/settings'
import type { ReplayPage } from '../../../pages/ReplayPage'
import { waitForReplay } from '../../../services/dem-manager/replays'

// The Share dialog (IX-048): Share pauses the replay and offers two links, the replay's and the
// moment's (exactly the tick shown since iteration 14, IX-103), each with Copy (the
// Clipboard API, else the older copy command, as on plain http) and, where the browser has its own
// share panel, Share. The browser's share panel and plain http are stood in for by init scripts: the
// suite runs on localhost, a secure page.
const demo = DEMOS.quickInferno
const replayAddress = `${settings().ui}/replay/${demo.file}`

/** Opens the replay at an address as a tab not shown: it does not play, so the tick is the address's. */
const openUnplayed = async (replayPage: ReplayPage, query: string) => {
  await replayPage.page.addInitScript(() => {
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true })
  })
  await replayPage.goto(demo.file, query)
  return replayPage.ready()
}

const allowClipboard = async (replayPage: ReplayPage) => {
  await replayPage.page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(settings().ui).origin })
}

const clipboard = (replayPage: ReplayPage) => replayPage.page.evaluate(() => navigator.clipboard.readText())

test('Share pauses the replay and opens the dialog', async ({ replayPage }) => {
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await expect.poll(async () => (await replayPage.hook())?.playing).toBe(true)

  await replayPage.share.click()

  await expect(replayPage.shareDialog).toBeVisible()
  expect((await replayPage.hook())?.playing, 'paused, so the map shows the moment shared').toBe(false)
})

test("the replay's link, and the moment's, at the tick shown", async ({ request, replayPage }) => {
  const replay = (await waitForReplay(request, demo.file)).json
  await openUnplayed(replayPage, '?round=2&t=30')

  await replayPage.share.click()

  await expect(replayPage.shareLink('replay')).toHaveValue(replayAddress)
  await expect(replayPage.shareLink('moment')).toHaveValue(`${replayAddress}?round=2&t=30`)
  // The moment's label names its round and its time as the page's clock shows it there
  await expect(replayPage.shareDialog).toContainText('This moment: round 2 from')
  expect(replay.rounds.length).toBeGreaterThan(2)
})

// The warmup (round 1 from its start) is in the Jest tests (share/shareLinks.test.ts): every replay of
// the named demos starts at its match's start, so none has a warmup to share from.
test("a moment within a round's first seconds, and between two whole ones, is kept as it is", async ({ replayPage }) => {
  await openUnplayed(replayPage, '?round=3&t=3.5')
  await replayPage.share.click()
  await expect(replayPage.shareLink('moment')).toHaveValue(`${replayAddress}?round=3&t=3.5`)
})

test("the moment's link opens the replay within a tick of that moment, wherever it is in the round", async ({ request, replayPage }) => {
  test.setTimeout(90_000)
  const replay = (await waitForReplay(request, demo.file)).json
  const { startTick } = replay.rounds[1]
  const end = replay.rounds[1].officialEndTick ?? replay.rounds[2].startTick
  for (const tick of [startTick, startTick + 1, startTick + 777, startTick + 1921, end - 1]) {
    await openUnplayed(replayPage, '?round=2')
    await replayPage.pauseAt(tick)
    await replayPage.share.click()
    const link = await replayPage.shareLink('moment').inputValue()

    await replayPage.page.goto('about:blank')
    await replayPage.page.goto(link)
    const state = await replayPage.ready()

    expect(state.round, `tick ${tick}`).toBe(2)
    expect(Math.abs(state.tick - tick), `tick ${tick}: ticks away`).toBeLessThan(1)
  }
})

test('Copy puts each link on the clipboard, and says so', async ({ replayPage }) => {
  await allowClipboard(replayPage)
  await openUnplayed(replayPage, '?round=2&t=30')
  await replayPage.share.click()

  await replayPage.shareCopy('replay').click()
  await expect(replayPage.shareCopy('replay')).toHaveText('Copied')
  expect(await clipboard(replayPage)).toBe(replayAddress)

  await replayPage.shareCopy('moment').click()
  expect(await clipboard(replayPage)).toBe(`${replayAddress}?round=2&t=30`)
  await expect(replayPage.shareCopy('replay'), 'back to Copy after 2 seconds').toHaveText('Copy', { timeout: 4_000 })
})

test('Copy works on a page that is not secure, with the older copy command', async ({ replayPage }) => {
  await allowClipboard(replayPage)
  // As on plain http: the page is not a secure context, so the Clipboard API is not to be used
  await replayPage.page.addInitScript(() => {
    Object.defineProperty(window, 'isSecureContext', { get: () => false, configurable: true })
    const original = document.execCommand.bind(document)
    const used: string[] = []
    ;(window as unknown as { __copyCommands: string[] }).__copyCommands = used
    document.execCommand = (command: string, ...rest: [boolean?, string?]) => {
      used.push(command)
      return original(command, ...rest)
    }
  })
  await openUnplayed(replayPage, '?round=2&t=30')
  await replayPage.share.click()

  await replayPage.shareCopy('moment').click()

  await expect(replayPage.shareCopy('moment')).toHaveText('Copied')
  expect(await replayPage.page.evaluate(() => (window as unknown as { __copyCommands: string[] }).__copyCommands)).toEqual(['copy'])
  expect(await clipboard(replayPage)).toBe(`${replayAddress}?round=2&t=30`)
})

test("no Share button where the browser has no share panel", async ({ replayPage }) => {
  await replayPage.page.addInitScript(() => {
    delete (Navigator.prototype as { share?: unknown }).share
  })
  await openUnplayed(replayPage, '?round=2')
  await replayPage.share.click()
  await expect(replayPage.shareCopy('replay')).toBeVisible()
  await expect(replayPage.shareSend('replay')).toHaveCount(0)
  await expect(replayPage.shareSend('moment')).toHaveCount(0)
})

test("Share opens the browser's share panel with the link, where it has one", async ({ replayPage }) => {
  await replayPage.page.addInitScript(() => {
    ;(Navigator.prototype as { share?: unknown }).share = async (data: ShareData) => {
      ;(window as unknown as { __shared: ShareData[] }).__shared = [...((window as unknown as { __shared?: ShareData[] }).__shared ?? []), data]
    }
  })
  await openUnplayed(replayPage, '?round=2&t=30')
  await replayPage.share.click()

  await replayPage.shareSend('moment').click()

  await expect
    .poll(() => replayPage.page.evaluate(() => (window as unknown as { __shared?: ShareData[] }).__shared?.map((d) => d.url)))
    .toEqual([`${replayAddress}?round=2&t=30`])
})

test('Escape, a click outside and Close each close the dialog', async ({ replayPage }) => {
  await openUnplayed(replayPage, '?round=2')
  for (const close of ['Escape', 'outside', 'Close'] as const) {
    await replayPage.share.click()
    await expect(replayPage.shareDialog, close).toBeVisible()
    if (close === 'Escape') await replayPage.page.keyboard.press('Escape')
    else if (close === 'outside') await replayPage.page.mouse.click(5, 5)
    else await replayPage.page.getByTestId('replay-share-close').click()
    await expect(replayPage.shareDialog, close).toBeHidden()
  }
})

test("the space bar in the dialog presses its buttons and leaves the replay paused", async ({ replayPage }) => {
  await allowClipboard(replayPage)
  await openUnplayed(replayPage, '?round=2&t=30')
  await replayPage.share.click()
  await expect(replayPage.shareDialog).toBeVisible()

  await replayPage.page.keyboard.press('Space')
  expect((await replayPage.hook())?.playing, 'the space bar on the dialog itself').toBe(false)

  await replayPage.shareCopy('moment').focus()
  await replayPage.page.keyboard.press('Space')
  await expect(replayPage.shareCopy('moment')).toHaveText('Copied')
  expect(await clipboard(replayPage)).toBe(`${replayAddress}?round=2&t=30`)
  expect((await replayPage.hook())?.playing, 'the space bar on Copy').toBe(false)
})
