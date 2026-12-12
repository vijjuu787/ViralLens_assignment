import { describe, expect, it } from "vitest";
import { changePage, changeZoom, clampPage, MAX_ZOOM, MIN_ZOOM } from "@/lib/pdf-navigation";

describe("pdf page navigation", () => {
  it("clamps the page to the document", () => {
    expect(clampPage(0, 4)).toBe(1);
    expect(clampPage(2.9, 4)).toBe(2);
    expect(clampPage(9, 4)).toBe(4);
  });

  it("moves one page at a time and stops at the ends", () => {
    expect(changePage(1, 3, -1)).toBe(1);
    expect(changePage(1, 3, 1)).toBe(2);
    expect(changePage(3, 3, 1)).toBe(3);
  });

  it("keeps zoom inside the allowed range", () => {
    expect(changeZoom(1, 0.2)).toBe(1.2);
    expect(changeZoom(MIN_ZOOM, -0.2)).toBe(MIN_ZOOM);
    expect(changeZoom(MAX_ZOOM, 0.2)).toBe(MAX_ZOOM);
  });
});
