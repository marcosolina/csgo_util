import { expect } from '@playwright/test'
import type { IFrameContent } from './probe/frame'
import { livingAt, type IReplay } from './replay'

/** The box of every living player's position over the whole game, in canvas pixels. */
export function areaOfPlay(replay: IReplay, toCanvas: (x: number, y: number) => [number, number]) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (let f = 0; f < replay.frameCount; f += 4) {
    for (const p of livingAt(replay, f)) {
      const [x, y] = toCanvas(p.x, p.y)
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
  }
  return { left, right, top, bottom }
}

/** Nothing of a player cut: dots, names and icons inside the canvas. */
export function expectNothingCut(content: IFrameContent, size: { width: number; height: number }, where: string) {
  for (const d of content.dots) {
    expect(d.x - d.r, `${where}: a dot past the left edge`).toBeGreaterThanOrEqual(-0.5)
    expect(d.x + d.r, `${where}: a dot past the right edge`).toBeLessThanOrEqual(size.width + 0.5)
    expect(d.y - d.r, `${where}: a dot past the top`).toBeGreaterThanOrEqual(-0.5)
    expect(d.y + d.r, `${where}: a dot past the bottom`).toBeLessThanOrEqual(size.height + 0.5)
  }
  for (const icon of content.icons) {
    expect(icon.dy, `${where}: an icon past the top`).toBeGreaterThanOrEqual(-1)
    expect(icon.dx, `${where}: an icon past the left edge`).toBeGreaterThanOrEqual(-1)
    expect(icon.dx + icon.dw, `${where}: an icon past the right edge`).toBeLessThanOrEqual(size.width + 1)
  }
  // A name by the box it covers: its measured width and its font size, as the page drew it.
  for (const text of content.texts) {
    expect(text.box.left, `${where}: "${text.text}" past the left edge`).toBeGreaterThanOrEqual(-0.5)
    expect(text.box.right, `${where}: "${text.text}" past the right edge`).toBeLessThanOrEqual(size.width + 0.5)
    expect(text.box.top, `${where}: "${text.text}" past the top`).toBeGreaterThanOrEqual(-0.5)
    expect(text.box.bottom, `${where}: "${text.text}" past the bottom`).toBeLessThanOrEqual(size.height + 0.5)
  }
}
