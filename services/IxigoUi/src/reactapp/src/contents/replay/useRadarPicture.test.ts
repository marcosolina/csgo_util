import { act, renderHook } from "@testing-library/react";
import { IRadar, RADARS_BASE_PATH } from "../../services/radars";
import { IRadarPicture, useRadarPicture } from "./useRadarPicture";

/** The pictures the hook asked for, in order; the test says when each loads or fails */
const images: FakeImage[] = [];

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  src = "";
  constructor() {
    images.push(this);
  }
}

const radarOf = (image: string): IRadar => ({ image, pos_x: -1512, pos_y: 1585, scale: 3.091, width: 1024, height: 1024, source: "workshop" });
const CHALICE = radarOf("de_chalice.png");
const MIRAGE = radarOf("de_mirage.png");

/** Renders the hook and keeps what every render returned, not only the last one */
const renderPicture = (radar: IRadar | null) => {
  const renders: IRadarPicture[] = [];
  const view = renderHook(
    ({ radar: shown }: { radar: IRadar | null }) => {
      const picture = useRadarPicture(shown);
      renders.push(picture);
      return picture;
    },
    { initialProps: { radar } }
  );
  return { ...view, renders };
};

const realImage = window.Image;
beforeEach(() => {
  images.length = 0;
  window.Image = FakeImage as unknown as typeof Image;
});
afterEach(() => {
  window.Image = realImage;
});

describe("useRadarPicture", () => {
  it("is done at once without a radar, and asks for no picture", () => {
    const { result } = renderPicture(null);
    expect(result.current).toEqual({ image: null, done: true });
    expect(images).toHaveLength(0);
  });

  it("is not done in any render of a radar that comes later, until its picture loads", () => {
    const { result, rerender, renders } = renderPicture(null);
    renders.length = 0;
    rerender({ radar: CHALICE });
    expect(renders.length).toBeGreaterThan(0);
    expect(renders.every((picture) => !picture.done && picture.image === null)).toBe(true);
    expect(images).toHaveLength(1);
    expect(images[0].src).toBe(`${RADARS_BASE_PATH}/de_chalice.png`);

    act(() => images[0].onload?.());
    expect(result.current).toEqual({ image: images[0], done: true });
  });

  it("is done without a picture when the picture fails", () => {
    const { result } = renderPicture(CHALICE);
    expect(result.current.done).toBe(false);
    act(() => images[0].onerror?.());
    expect(result.current).toEqual({ image: null, done: true });
  });

  it("ignores the picture of a radar it no longer shows", () => {
    const { result, rerender } = renderPicture(CHALICE);
    rerender({ radar: MIRAGE });
    act(() => images[0].onload?.());
    expect(result.current).toEqual({ image: null, done: false });
    act(() => images[1].onload?.());
    expect(result.current).toEqual({ image: images[1], done: true });
  });
});
