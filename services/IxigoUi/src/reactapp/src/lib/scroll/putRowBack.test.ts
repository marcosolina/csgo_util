import { putRowBack, screenPlaceOf } from "./putRowBack";

const rowAt = (top: number, height: number): Element => {
  const row = document.createElement("div");
  row.getBoundingClientRect = () => ({ top, height } as DOMRect);
  return row;
};

describe("putRowBack", () => {
  const scrollBy = jest.fn();
  /** Leaves with a row 50 px high at `top` of a window, comes back to another one with the row at 1200 */
  const comeBack = (top: number, windowHeight: number, nowHeight = windowHeight) => {
    window.innerHeight = windowHeight;
    const left = screenPlaceOf(rowAt(top, 50));
    window.innerHeight = nowHeight;
    putRowBack(rowAt(1200, 50), left);
    return 1200 - scrollBy.mock.calls[0][1];
  };
  beforeEach(() => {
    scrollBy.mockReset();
    window.scrollBy = scrollBy;
  });

  it("puts the row where it was, wherever it is now", () => {
    expect(comeBack(300, 390)).toBe(300);
    expect(scrollBy).toHaveBeenCalledTimes(1);
    expect(scrollBy).toHaveBeenCalledWith(0, 900);
  });

  it.each([-49, -20, 341, 360, 380, 389])("leaves a row cut by the window's edge as it was, at %d of 390", (top) => {
    expect(comeBack(top, 390)).toBe(top);
  });

  it("puts a row whose place is below a shorter window whole at its lower edge", () => {
    expect(comeBack(600, 844, 390)).toBe(340);
    // There by a few pixels only: whole too
    expect(comeBack(380, 844, 390)).toBe(340);
  });

  it("leaves a row whose place a shorter window still has", () => {
    expect(comeBack(300, 844, 390)).toBe(300);
    scrollBy.mockReset();
    expect(comeBack(-20, 844, 390)).toBe(-20);
  });

  it("puts the row where it was in a taller window", () => {
    expect(comeBack(380, 390, 844)).toBe(380);
  });
});
