import type { PageInfo } from "../engine/types";

export const ACTUAL_ZOOM = 4 / 3;
export const PAGE_GAP = 16;
export const PAGE_PAD = 16;
export const THUMB_GAP = 12;
export const THUMB_PAD = 12;

export interface Size {
  width: number;
  height: number;
}

export interface Layout {
  widths: number[];
  heights: number[];
  tops: number[];
  total: number;
}

export function mod360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function effectiveSize(page: PageInfo, rotation: number): Size {
  const total = mod360(page.rotation + rotation);
  if (total === 90 || total === 270) {
    return { width: page.height, height: page.width };
  }
  return { width: page.width, height: page.height };
}

export function maxEffectiveSize(pages: PageInfo[], rotation: number): Size {
  let w = 1;
  let h = 1;
  for (const p of pages) {
    const s = effectiveSize(p, rotation);
    if (s.width > w) w = s.width;
    if (s.height > h) h = s.height;
  }
  return { width: w, height: h };
}

export function buildLayout(
  pages: PageInfo[],
  zoom: number,
  rotation: number,
  gap = PAGE_GAP,
  pad = PAGE_PAD,
): Layout {
  const n = pages.length;
  const widths = new Array<number>(n);
  const heights = new Array<number>(n);
  const tops = new Array<number>(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const s = effectiveSize(pages[i], rotation);
    widths[i] = s.width * zoom;
    heights[i] = s.height * zoom;
    sum += heights[i];
    tops[i] = i === 0 ? pad : tops[i - 1] + heights[i - 1] + gap;
  }
  const total = sum + Math.max(0, n - 1) * gap + pad * 2;
  return { widths, heights, tops, total };
}

export function buildThumbLayout(
  pages: PageInfo[],
  rotation: number,
  thumbWidth: number,
  gap = THUMB_GAP,
  pad = THUMB_PAD,
): Layout {
  const n = pages.length;
  const widths = new Array<number>(n).fill(thumbWidth);
  const heights = new Array<number>(n);
  const tops = new Array<number>(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const s = effectiveSize(pages[i], rotation);
    const h = (thumbWidth * s.height) / s.width;
    heights[i] = h;
    sum += h;
    tops[i] = i === 0 ? pad : tops[i - 1] + heights[i - 1] + gap;
  }
  const total = sum + Math.max(0, n - 1) * gap + pad * 2;
  return { widths, heights, tops, total };
}

function firstIndexWhere(
  layout: Layout,
  pred: (index: number) => boolean,
): number {
  const n = layout.heights.length;
  if (n === 0) return 0;
  let lo = 0;
  let hi = n - 1;
  let ans = n - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (pred(mid)) {
      ans = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return ans;
}

function lastIndexWhere(
  layout: Layout,
  pred: (index: number) => boolean,
): number {
  const n = layout.heights.length;
  if (n === 0) return -1;
  let lo = 0;
  let hi = n - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (pred(mid)) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

export function visibleRange(
  layout: Layout,
  scrollTop: number,
  viewportHeight: number,
  buffer = 3,
): { start: number; end: number } {
  const n = layout.heights.length;
  if (n === 0) return { start: 0, end: -1 };
  const first = firstIndexWhere(
    layout,
    (i) => layout.tops[i] + layout.heights[i] > scrollTop,
  );
  const last = lastIndexWhere(
    layout,
    (i) => layout.tops[i] < scrollTop + viewportHeight,
  );
  return {
    start: Math.max(0, first - buffer),
    end: Math.min(n - 1, last + buffer),
  };
}

export function detectCurrentPage(layout: Layout, scrollTop: number): number {
  const n = layout.heights.length;
  if (n === 0) return 1;
  const idx = firstIndexWhere(
    layout,
    (i) => layout.tops[i] + layout.heights[i] > scrollTop,
  );
  return Math.max(1, Math.min(n, idx + 1));
}

export function scrollTopForPage(
  layout: Layout,
  page: number,
  pad = PAGE_PAD,
): number {
  const idx = Math.max(0, Math.min(layout.tops.length - 1, page - 1));
  return Math.max(0, layout.tops[idx] - pad);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function computeFitZoom(
  mode: "width" | "window" | "actual",
  containerW: number,
  containerH: number,
  page: Size,
): number {
  if (mode === "actual") return ACTUAL_ZOOM;
  const availW = containerW - 32;
  const availH = containerH - 32;
  if (availW <= 0 || availH <= 0) return 1;
  if (mode === "width") return clamp(availW / page.width, 0.05, 8);
  return clamp(Math.min(availW / page.width, availH / page.height), 0.05, 8);
}

export function maxRenderWidth(eff: Size, budgetPixels: number): number {
  const aspect = eff.height / eff.width;
  return Math.sqrt(budgetPixels * (1 / aspect));
}

export function rotatePointToDisplay(
  x: number,
  y: number,
  page: PageInfo,
  rotation: number,
): { x: number; y: number } {
  const total = mod360(page.rotation + rotation);
  const W = page.width;
  const H = page.height;
  if (total === 90) return { x: H - y, y: x };
  if (total === 180) return { x: W - x, y: H - y };
  if (total === 270) return { x: y, y: W - x };
  return { x, y };
}

export function rotatePointFromDisplay(
  x: number,
  y: number,
  page: PageInfo,
  rotation: number,
): { x: number; y: number } {
  const total = mod360(page.rotation + rotation);
  const W = page.width;
  const H = page.height;
  if (total === 90) return { x: y, y: H - x };
  if (total === 180) return { x: W - x, y: H - y };
  if (total === 270) return { x: W - y, y: x };
  return { x, y };
}

export function rectToDisplay(
  x: number,
  y: number,
  w: number,
  h: number,
  page: PageInfo,
  rotation: number,
): { x: number; y: number; width: number; height: number } {
  const p1 = rotatePointToDisplay(x, y, page, rotation);
  const p2 = rotatePointToDisplay(x + w, y + h, page, rotation);
  return {
    x: Math.min(p1.x, p2.x),
    y: Math.min(p1.y, p2.y),
    width: Math.abs(p1.x - p2.x),
    height: Math.abs(p1.y - p2.y),
  };
}
