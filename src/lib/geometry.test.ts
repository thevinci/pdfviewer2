import { describe, expect, it } from "vitest";
import type { PageInfo } from "../engine/types";
import {
  buildLayout,
  computeFitZoom,
  detectCurrentPage,
  effectiveSize,
  visibleRange,
} from "./geometry";

const pages: PageInfo[] = [
  { width: 100, height: 200, rotation: 0 },
  { width: 100, height: 300, rotation: 0 },
  { width: 200, height: 100, rotation: 90 },
];

describe("geometry", () => {
  it("computes effective size with rotation", () => {
    expect(effectiveSize(pages[0], 0)).toEqual({ width: 100, height: 200 });
    expect(effectiveSize(pages[0], 90)).toEqual({ width: 200, height: 100 });
    // embedded rotation of 90 swaps dimensions
    expect(effectiveSize(pages[2], 0)).toEqual({ width: 100, height: 200 });
  });

  it("detects the current page from scroll position", () => {
    const layout = buildLayout(pages, 1, 0, 0, 0);
    // tops: 0, 200, 500; heights: 200, 300, 100
    expect(detectCurrentPage(layout, 0)).toBe(1);
    expect(detectCurrentPage(layout, 199)).toBe(1);
    expect(detectCurrentPage(layout, 200)).toBe(2);
    expect(detectCurrentPage(layout, 499)).toBe(2);
    expect(detectCurrentPage(layout, 500)).toBe(3);
  });

  it("computes the visible range", () => {
    const layout = buildLayout(pages, 1, 0, 0, 0);
    const r = visibleRange(layout, 190, 300, 0);
    expect(r.start).toBe(0);
    expect(r.end).toBeGreaterThanOrEqual(1);
  });

  it("computes fit zoom", () => {
    expect(
      computeFitZoom("width", 532, 800, { width: 500, height: 700 }),
    ).toBeCloseTo(1);
  });
});
