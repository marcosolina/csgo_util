import { test, expect } from '../../../fixtures/test'
import { settings } from '../../../lib/settings'

// The Join us page's steps to join the CS2 server (Marco's screenshots and video of 2026-12-19). The video stays a
// button until pressed: the page sends nothing to YouTube by itself, and here the press is answered by the test.
const YOUTUBE = /youtube|ytimg|googlevideo|doubleclick/

test('three steps in order: the console turned on, the password, then connect', async ({ page }) => {
  const outside: string[] = []
  await page.route(YOUTUBE, (route) => {
    outside.push(route.request().url())
    return route.abort() // recorded, and never sent: the suite stays on this PC
  })
  await page.goto(`${settings().ui}/joinus`)
  const steps = page.getByTestId('join-steps')
  const texts = await steps.locator('[data-testid^="join-step-"]').evaluateAll((cards) => cards.map((c) => c.getAttribute('data-testid')))
  expect(texts).toEqual(['join-step-console', 'join-step-password', 'join-step-connect'])
  await expect(page.getByTestId('join-step-console')).toContainText("1. Turn on the game's console (once)")
  await expect(page.getByTestId('join-step-password')).toContainText('2. Open the console and type: password <the password>')
  await expect(page.getByTestId('join-step-connect')).toContainText('3. Then type: connect ixigo.selfip.net and press Enter')

  for (const [step, picture] of [['password', /\/jointheserver\/cs2-1-password\.jpg$/], ['connect', /\/jointheserver\/cs2-2-connect\.jpg$/]] as const) {
    const image = page.getByTestId(`join-step-${step}`).locator('img')
    await expect(image).toHaveAttribute('src', picture)
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth), `${picture} drawn`).toBeGreaterThan(1000)
  }
  await expect(page.getByTestId('join-step-console').getByRole('link', { name: 'Watch it on YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=brTsP8qcIcM')
  await expect(page.getByTestId('join-step-console').locator('iframe')).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(outside, 'nothing sent to YouTube before the video is asked for').toEqual([])
})

test.describe('the video', () => {
  test.use({ allowedProblems: /youtube|ERR_FAILED|ERR_BLOCKED/ })

  test('is the console video, loaded only once Play is pressed', async ({ page }) => {
    await page.route(YOUTUBE, (route) => route.abort()) // the suite stays on this PC
    await page.goto(`${settings().ui}/joinus`)
    await page.getByRole('button', { name: 'Play the video' }).click()
    const frame = page.getByTestId('join-step-console').locator('iframe')
    await expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/brTsP8qcIcM?autoplay=1')
    await expect(frame).toHaveAttribute('allowfullscreen', '')
  })
})
