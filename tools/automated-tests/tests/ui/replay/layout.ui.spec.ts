import { test, expect } from '../../../fixtures/test'
import { DEMOS } from '../../../lib/demos'

// The replay page on the screen it is given, the PC's and the phone's (the two ui projects): it fits
// without scrolling, every control is on screen, the canvases are as sharp as the screen, and no
// translation key ever shows instead of its text.
const demo = DEMOS.longInferno

test('the page fits the screen: no scrolling either way, every control on screen', async ({ page, replayPage }) => {
  await replayPage.goto(demo.file)
  await replayPage.ready()
  // Against the screen's own size: on a phone the layout viewport (innerWidth) grows with a page wider
  // than the screen, so it cannot tell.
  const viewport = page.viewportSize()!
  const scroll = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }))
  expect(scroll.width, `the page's width against the screen's ${viewport.width} px`).toBeLessThanOrEqual(viewport.width)
  expect(scroll.height, `the page's height against the screen's ${viewport.height} px`).toBeLessThanOrEqual(viewport.height)

  const controls = [replayPage.play, replayPage.timeline, replayPage.speed(8), replayPage.share, replayPage.rounds.getByRole('button').first(), replayPage.rounds.getByRole('button').last()]
  for (const control of controls) {
    const box = await control.boundingBox()
    expect(box, String(control)).not.toBeNull()
    expect(box!.x, String(control)).toBeGreaterThanOrEqual(0)
    expect(box!.y, String(control)).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width, String(control)).toBeLessThanOrEqual(viewport.width + 0.5)
    expect(box!.y + box!.height, String(control)).toBeLessThanOrEqual(viewport.height + 0.5)
  }
})

test('the canvases hold as many pixels as the screen shows', async ({ page, replayPage }) => {
  await replayPage.goto(demo.file)
  await replayPage.ready()
  const canvases = await page.evaluate(() =>
    ['replay-map', 'replay-players'].map((id) => {
      const canvas = document.querySelector(`[data-testid="${id}"]`) as HTMLCanvasElement
      const box = canvas.getBoundingClientRect()
      return { id, width: canvas.width, height: canvas.height, cssWidth: box.width, cssHeight: box.height, ratio: window.devicePixelRatio }
    }),
  )
  for (const c of canvases) {
    expect(c.width, `${c.id}: backing width`).toBe(Math.round(c.cssWidth * c.ratio))
    expect(c.height, `${c.id}: backing height`).toBe(Math.round(c.cssHeight * c.ratio))
  }
})

test('no translation key shows while the page loads', async ({ page, replayPage }) => {
  // Every text the page shows, read on each animation frame from the first one on.
  await page.addInitScript(() => {
    const seen = new Set<string>()
    ;(window as unknown as { __keysSeen: Set<string> }).__keysSeen = seen
    const look = () => {
      for (const key of document.body?.innerText.match(/\bpage\.[a-zA-Z]+\.[a-zA-Z.]+/g) ?? []) seen.add(key)
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await replayPage.goto(demo.file)
  await replayPage.ready()
  await page.waitForTimeout(500)
  const keys = await page.evaluate(() => [...(window as unknown as { __keysSeen: Set<string> }).__keysSeen])
  expect(keys).toEqual([])
})
