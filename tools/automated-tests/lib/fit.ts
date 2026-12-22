import { expect } from '@playwright/test'
import type { ReplayPage } from '../pages/ReplayPage'
import { radarToCanvas, type IFrameContent } from './probe/frame'
import { livingAt, type IReplay } from './replay'

/** The UI's radars.json: where each map's picture lies in game units. */
export type Radars = Record<string, { pos_x: number; pos_y: number; scale: number }>

/**
 * Where the part of the map the page fitted (the map canvas's `data-view`) is drawn, in CSS pixels: that
 * area projected through the radar picture's draw. Waits for the draw at the canvas's current size.
 */
export async function fittedArea(replayPage: ReplayPage, radars: Radars, map: string) {
  const radar = new Map(Object.entries(radars)).get(map)
  if (!radar) throw new Error(`no radar for ${map} in radars.json`)
  const draw = await replayPage.mapDraw()
  // The box read after the draw at the canvas's current size, so the two belong together
  const box = await replayPage.canvasSize()
  const toCanvas = radarToCanvas(radar, draw)
  const view = (await replayPage.view())!
  const [left, top] = toCanvas(view.minX, view.maxY)
  const [right, bottom] = toCanvas(view.maxX, view.minY)
  return { box, left, top, right, bottom }
}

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
