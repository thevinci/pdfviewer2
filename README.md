# PDF Viewer 2

A high-performance, zero-footprint PDF viewer that renders large documents (1000+ pages, 200 MB+) smoothly in the browser. It is built from scratch around a **PDFium WebAssembly engine running in a Web Worker**, with **virtualized page and thumbnail rendering**, real-time scroll tracking, and a bug-free navigation model.

Unlike the earlier `pdfviewer` prototype (which used Mozilla `pdfjs-dist` and mounted every page in the DOM), this project keeps only the visible pages mounted and offloads all rasterization to a worker thread.

---

## Table of Contents

- [Why this architecture](#why-this-architecture)
- [Feature overview](#feature-overview)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Rendering engine](#rendering-engine)
  - [Why PDFium WASM instead of pdf.js](#why-pdfium-wasm-instead-of-pdfjs)
  - [Worker protocol](#worker-protocol)
  - [Engine client](#engine-client)
- [Rendering pipeline](#rendering-pipeline)
  - [Document lifecycle](#document-lifecycle)
  - [Virtualization](#virtualization)
  - [Scroll tracking](#scroll-tracking)
  - [Scroll anchoring](#scroll-anchoring)
  - [Navigation model](#navigation-model)
- [Geometry math](#geometry-math)
- [State management](#state-management)
- [Annotations](#annotations)
- [Search](#search)
- [Export](#export)
- [Configuration details](#configuration-details)
- [Scripts and utilities](#scripts-and-utilities)
- [Testing](#testing)
- [Performance characteristics](#performance-characteristics)
- [Known limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)
- [License notes](#license-notes)

---

## Why this architecture

Large PDFs have three classic failure modes:

1. **Too much DOM** — rendering a `<canvas>` or page wrapper for every page creates thousands of nodes and crushes layout/paint.
2. **Main-thread rasterization** — PDF page rendering is CPU-heavy; doing it on the main thread freezes scrolling.
3. **Layout shift / wrong scroll math** — using placeholder dimensions (e.g. fixed 612×792) means scroll offsets are wrong until pages render, causing jumps.

This project solves all three:

- **Virtualized windowing** — only the visible pages (plus a small buffer) are mounted, for both the main viewer and the thumbnails.
- **Worker-based rendering** — all PDFium rasterization and text extraction happens off the main thread.
- **Precomputed geometry** — every page's CSS size and absolute offset is computed up front from page metadata, so scroll height and positions are exact from the first frame.

---

## Feature overview

- **PDF viewing** — arbitrary page count and file size, rendered page-by-page on demand.
- **Seamless scrolling** — passive, `requestAnimationFrame`-batched scroll handling with binary-search page lookup.
- **Thumbnails sidebar** — virtualized thumbnails, active-page highlight, auto-scroll into view, click-to-navigate.
- **Zoom & fit** — zoom in/out, fit width, fit window, 100% (actual size), with Ctrl/Cmd + wheel zoom.
- **Rotate & invert** — 90° rotation steps and color inversion, both preserving scroll position.
- **Multi-document tabs** — open/switch/close several PDFs; per-document page position is preserved across tab switches.
- **Annotations** — highlight, rectangle, and freehand pen overlays with correct scaling/rotation.
- **Bookmarks** — named page bookmarks per document.
- **Text search** — full-document search via PDFium text extraction.
- **Export** — flattens annotations into a new PDF using `pdf-lib`.

---

## Tech stack

| Layer      | Choice                                                  |
| ---------- | ------------------------------------------------------- |
| UI         | React 18 (function components + hooks)                  |
| Language   | TypeScript (strict)                                     |
| Build      | Vite 5                                                  |
| State      | Zustand 4                                               |
| PDF engine | `clawpdf` (PDFium WASM, `clawpdf/browser` entry)        |
| PDF export | `pdf-lib`                                               |
| Tests      | Vitest                                                  |
| Styling    | Plain CSS (no Tailwind — keeps the build surface small) |

---

## Getting started

Requirements: **Node.js 22+** (the `clawpdf` package requires it for its Node/CLI usage; the browser bundle runs in any modern browser).

```bash
cd pdfviewer2
npm install
npm run dev        # start the Vite dev server
```

Other commands:

```bash
npm run build      # type-check (tsc --noEmit) + production bundle
npm run preview    # serve the production build locally
npm run test       # run unit tests (Vitest)
```

> Note: `npm install` may print an `allow-scripts` warning about `esbuild`'s
> postinstall script. If your environment blocks install scripts, approve it
> (`npm approve-scripts esbuild`) or verify `esbuild` is functional before
> building.

---

## Project structure

```
pdfviewer2/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   └── test.pdf                  # 60-page generated sample for manual testing
├── scripts/
│   ├── make-test-pdf.mjs         # generate synthetic multi-page PDFs
│   └── smoke.mjs                 # Node smoke test for the clawpdf engine
└── src/
    ├── main.tsx                  # entry; exposes store in dev mode
    ├── App.tsx                   # file input + layout shell
    ├── index.css                 # all styling
    ├── engine/
    │   ├── types.ts              # shared worker/engine types
    │   ├── pdfium.worker.ts      # PDFium worker (open/render/text/close)
    │   └── engineClient.ts       # main-thread client for the worker
    ├── store/
    │   └── viewerStore.ts        # Zustand store (docs, prefs, annotations)
    ├── lib/
    │   ├── geometry.ts           # pure layout/zoom/rotation math
    │   ├── geometry.test.ts      # unit tests for geometry
    │   └── exportPdf.ts          # annotated PDF export
    ├── hooks/
    │   └── useContainerSize.ts   # ResizeObserver container measurement
    └── components/
        ├── TopBar.tsx
        ├── TabsBar.tsx
        ├── Toolbar.tsx
        ├── Sidebar.tsx
        ├── DocumentViewer.tsx    # virtualized main viewer
        ├── PageCanvas.tsx        # single rendered page
        ├── ThumbnailsPanel.tsx   # virtualized thumbnail list
        ├── ThumbCanvas.tsx       # single rendered thumbnail
        ├── AnnotationOverlay.tsx # SVG annotation layer
        ├── BookmarksPanel.tsx
        └── SearchPanel.tsx
```

---

## Rendering engine

### Why PDFium WASM instead of pdf.js

`clawpdf` vendors Google PDFium compiled to WebAssembly. Compared to Mozilla pdf.js:

- **Raw RGBA output** — `page.render()` returns an `{ width, height, rgba }` bitmap directly, which is trivial to blit into a `<canvas>`.
- **Native rasterizer** — PDFium is the same engine Chrome uses; rendering is fast and highly faithful.
- **Deterministic sizing** — the `width` render option sets the exact output width and derives height from the page aspect ratio, which removes ambiguity in layout math.

Trade-offs:

- The WASM binary is ~5 MB (served once, cached).
- Text extraction exists, but a selectable/highlightable text layer is not built in (see [Known limitations](#known-limitations)).
- The package is ESM-only; the browser build needs `worker.format: "es"` in Vite.

The engine used is `clawpdf/browser`:

```ts
import { createEngine } from "clawpdf/browser";
```

Key API (as used here):

```ts
const engine = await createEngine({ maxRenderPixels: 16_000_000 });
const doc = await engine.open(blob); // Blob | Uint8Array | ArrayBuffer | URL
doc.pageCount; // number
const page = doc.page(n); // 1-based, synchronous
page.width; // PDF points
page.height; // PDF points
page.rotation; // 0 | 90 | 180 | 270
page.text(); // string, synchronous
page.render({ width, rotate, background }); // { width, height, rgba }, synchronous
doc.destroy(); // synchronous
await engine.destroy(); // async
```

> `page.render()` and `page.text()` are **synchronous** inside the worker. This is
> exactly why they must never run on the main thread — the worker absorbs the CPU
> cost while the UI stays responsive.

### Worker protocol

The worker (`src/engine/pdfium.worker.ts`) owns a single reused `PdfEngine` and a
`Map<docId, PdfDocument>`. It receives request objects and replies with
`{ requestId, ok, result | error }`.

| Request type | Payload              | Result                                                |
| ------------ | -------------------- | ----------------------------------------------------- |
| `open`       | `{ id, blob }`       | `{ pageCount, pages: [{ width, height, rotation }] }` |
| `render`     | `{ id, page, opts }` | `{ width, height, rgba }`                             |
| `text`       | `{ id, page }`       | `string`                                              |
| `close`      | `{ id }`             | `void`                                                |
| `dispose`    | —                    | `void`                                                |

Notes:

- The input `Blob` is passed by reference through `postMessage` (structured
  clone), so the file bytes are never copied onto the main thread's JS heap.
- Render results are copied out of the worker (no transfer of the WASM heap),
  which avoids any risk of detaching PDFium's internal memory.
- `maxRenderPixels` caps the number of pixels per render and prevents runaway
  memory use at extreme zoom.

### Engine client

`src/engine/engineClient.ts` is a thin main-thread wrapper around the worker:

```ts
export const engineClient = {
  open(id, blob): Promise<OpenResult>;
  render(id, page, opts): Promise<RenderResult>;
  text(id, page): Promise<string>;
  close(id): Promise<void>;
  dispose(): Promise<void>;
};
```

It correlates requests by an incrementing id and resolves/rejects promises on
worker replies. On worker crash it rejects all in-flight requests and lazily
recreates the worker on the next call.

---

## Rendering pipeline

### Document lifecycle

1. `App.tsx` receives a `File` from the `<input type="file">` and creates a
   `Doc` in the store with `status: "loading"`. It keeps the `File` object but
   does **not** call `arrayBuffer()` — no full copy is held in React state.
2. `engineClient.open(id, file)` sends the `Blob` to the worker, which opens it
   with PDFium and returns the page count plus per-page metadata (width, height,
   embedded rotation) without rendering anything.
3. On success the store marks the doc `ready`; on failure it stores an error
   message (corrupt file, unsupported security handler, etc.).

### Virtualization

`lib/geometry.ts` builds a `Layout` from page metadata at the current zoom and
rotation:

```ts
{
  widths:  number[];   // CSS width per page
  heights: number[];   // CSS height per page
  tops:    number[];   // absolute top offset per page
  total:   number;     // total scroll height
}
```

`DocumentViewer` renders:

- A single scroll container.
- One sizer `<div>` whose `height` equals `layout.total`.
- Absolutely positioned page wrappers only for the **visible window**
  (`visibleRange(layout, scrollTop, viewportHeight, buffer)`), computed with
  binary search in `O(log n)`.

The same pattern is used for thumbnails (`buildThumbLayout`), with a fixed
thumbnail width and heights derived from each page's aspect ratio.

### Scroll tracking

`DocumentViewer.onScroll` is passive and `requestAnimationFrame`-batched. On each
frame it:

1. Reads `scrollTop`.
2. Updates the virtual window (which pages to mount).
3. Calls `detectCurrentPage(layout, scrollTop)` — the first page whose bottom
   edge is below `scrollTop` — to derive the current page.
4. Records a scroll anchor `{ page, ratio }` for zoom/rotate restoration.
5. Writes the current page to the store (unless a programmatic scroll is in
   progress).

### Scroll anchoring

When zoom or rotation changes, `useLayoutEffect` rebuilds the layout and restores
`scrollTop` so the same page (and the same relative position within it) stays
under the cursor:

```ts
scrollTop =
  newLayout.tops[anchor.page - 1] +
  anchor.ratio * newLayout.heights[anchor.page - 1];
```

Running this in the layout phase (before paint) prevents any visible jump.

### Navigation model

`goToPage(page)` is the single entry point for all programmatic navigation
(thumbnail click, bookmark click, search result, prev/next):

1. Clamps `page` to `[1, pageCount]`.
2. Sets `currentPages[activeDocId] = page`.
3. Emits a `navRequest { page, token, docId }`.

`DocumentViewer` consumes a `navRequest` only if `navRequest.docId === activeDocId`,
scrolls to the target (smooth for short distances, instant for long ones), and
**immediately clears the request**. Scoping by `docId` and consuming immediately
prevents a stale navigation from being re-applied when a document is remounted
(e.g. after switching back to its tab).

During programmatic scrolling a `programmaticRef` suppresses the normal
scroll→currentPage sync so intermediate pages don't flicker; a settle timer then
reconciles the current page with the final scroll position.

---

## Geometry math

`lib/geometry.ts` contains pure, unit-tested functions:

| Function                                             | Purpose                                                  |
| ---------------------------------------------------- | -------------------------------------------------------- |
| `mod360(deg)`                                        | Normalize angles to `[0, 360)`.                          |
| `effectiveSize(page, rotation)`                      | Page CSS size after embedded + user rotation.            |
| `maxEffectiveSize(pages, rotation)`                  | Largest effective page across a doc (for fit-to-window). |
| `buildLayout(pages, zoom, rotation, gap, pad)`       | Offsets/heights/total for the viewer.                    |
| `buildThumbLayout(pages, rotation, thumbWidth)`      | Offsets/heights for thumbnails.                          |
| `visibleRange(layout, scrollTop, viewportH, buffer)` | Virtual window via binary search.                        |
| `detectCurrentPage(layout, scrollTop)`               | Topmost visible page.                                    |
| `scrollTopForPage(layout, page)`                     | Exact scroll offset for a page.                          |
| `computeFitZoom(mode, w, h, page)`                   | Fit width / window / actual zoom.                        |
| `maxRenderWidth(eff, budgetPixels)`                  | Max render width under the pixel budget.                 |
| `rotatePointToDisplay` / `rotatePointFromDisplay`    | Coordinate transforms for rotation.                      |
| `rectToDisplay(x, y, w, h, page, rotation)`          | Rotate a rect into display space.                        |

`ACTUAL_ZOOM` is `96/72` (≈ 1.333), i.e. one PDF point rendered at one CSS pixel
at 96 DPI.

---

## State management

The Zustand store (`src/store/viewerStore.ts`) holds:

- `docs` — `Record<docId, Doc>` with the original `Blob`, page metadata, and
  `loading | ready | error` status.
- `docOrder` / `activeDocId` — tab order and selection.
- `currentPages` — per-document current page (used for tab-switch restoration).
- `zoom`, `fitMode`, `rotation`, `inverted` — view preferences.
- `sidebarOpen`, `sidebarTab` — left panel state.
- `annotTool`, `annotColor` — active annotation tool and color.
- `annotations`, `bookmarks` — per-document data.
- `navRequest` — `{ page, token, docId }` navigation intent.

Actions include `openDocument`, `setDocReady`, `setDocError`, `closeDocument`,
`setActiveDoc`, `setCurrentPage`, `goToPage`, `clearNavRequest`, zoom/fit/rotate
helpers, and annotation/bookmark CRUD.

`main.tsx` exposes the store as `window.__viewerStore` in dev mode for debugging.

---

## Annotations

Annotations are stored in **unrotated PDF point coordinates** (top-left origin).

- The SVG overlay uses `viewBox="0 0 effW effH"`, where `effW × effH` is the
  page's effective (rotated) point size, so annotation coordinates scale
  automatically with zoom.
- `rotatePointToDisplay` / `rotatePointFromDisplay` convert between unrotated
  page space and the rotated display space, so annotations stay aligned when the
  page is rotated.
- Supported tools: `highlight` (translucent fill), `rect` (outline), `pen`
  (freehand polyline).
- Click selects an annotation; `Delete`/`Backspace` removes it; `Escape`
  deselects.

Annotation hit-testing and rendering live in `AnnotationOverlay.tsx`, which is
only mounted for pages currently in the virtual window.

---

## Search

`SearchPanel.tsx` searches the active document using PDFium's synchronous
`page.text()`:

- Runs a concurrency pool of 8 page extractors.
- Caches extracted text per page keyed by `docId:page`, so repeat searches are
  fast.
- Returns `{ page, snippet }` results; clicking one calls `goToPage`.

Note: scanned/image-only PDFs have no text layer, so searches return no results
for them.

---

## Export

`lib/exportPdf.ts` loads the original `Blob` with `pdf-lib`, then flattens
annotations:

- `highlight` → filled rectangle with opacity.
- `rect` → bordered rectangle.
- `pen` → line segments between consecutive points.

Annotation Y coordinates are converted from top-left SVG space to PDF's
bottom-left origin: `yPdf = pageHeight - y - h`.

Export is triggered from the toolbar and downloads `<name>-annotated.pdf`.

---

## Configuration details

### `vite.config.ts`

```ts
export default defineConfig({
  plugins: [react()],
  build: { target: "esnext" },
  optimizeDeps: { exclude: ["clawpdf"] },
  worker: { format: "es" },
});
```

- `build.target: "esnext"` — preserves modern syntax the PDFium ESM build relies
  on.
- `optimizeDeps.exclude: ["clawpdf"]` — prevents Vite from pre-bundling the
  WASM-heavy package in dev.
- `worker.format: "es"` — required; the worker bundle code-splits, which is not
  supported by the default IIFE worker format.

### `tsconfig.json`

- `target: "ES2022"`, `lib: ["ES2022", "DOM", "DOM.Iterable"]`
- `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `strict: true`
- `noEmit: true`, `skipLibCheck: true`
- `types: ["vite/client"]`

The worker file uses `self` cast to a minimal shape to avoid `WebWorker`/`DOM`
lib conflicts.

---

## Scripts and utilities

### `scripts/make-test-pdf.mjs`

Generates a synthetic multi-page PDF with pdf-lib for performance testing:

```bash
node scripts/make-test-pdf.mjs /tmp/test.pdf 1000
```

Default output is `/tmp/test.pdf`, default page count 60.

### `scripts/smoke.mjs`

Smoke-tests the clawpdf engine in Node (no browser needed):

```bash
node scripts/smoke.mjs
```

It generates a 20-page PDF, opens it with PDFium, verifies page count and page
size, renders at a fixed width (with and without rotation), and checks text
extraction.

---

## Testing

```bash
npx vitest run
```

Current coverage: `lib/geometry.test.ts` verifies effective-size rotation,
current-page detection at page boundaries, visible-range computation, and fit
zoom math.

Manual verification checklist (used during development):

1. Open a large PDF (hundreds/thousands of pages) and confirm the page count.
2. Confirm only a small number of canvases are mounted regardless of document
   size.
3. Scroll quickly — thumbnails and the page indicator track correctly, no blank
   jank, no console errors.
4. Click a thumbnail — it highlights and the viewer scrolls to exactly that page.
5. Zoom in/out, fit width/window/100%, rotate, invert — position is preserved.
6. Switch between several open documents — each restores its own page.
7. Search a text PDF — results appear and navigate correctly.
8. Export an annotated PDF and open the result.

---

## Performance characteristics

- **DOM size is constant** with respect to document length: the main viewer keeps
  `viewport pages + 2 × buffer` mounted, and thumbnails keep their own small
  window.
- **Rasterization is off the main thread.** Scroll handling is passive and
  rAF-batched; page lookup is binary search.
- **Pixel budget** — `MAX_RENDER_PIXELS = 16_000_000` caps the bitmap size per
  render. `maxRenderWidth` clamps the requested width at extreme zoom so PDFium
  never allocates an oversized bitmap.
- **Memory** — only the original `Blob` (held by the `File`) and per-page
  metadata live on the main thread. Rendered bitmaps are transient canvas
  backings for mounted pages. Closing a document disposes its PDFium document.
- **DPR-aware crispness** — renders request `width = effW × zoom × devicePixelRatio`
  (clamped by the pixel budget), so pages are sharp on HiDPI displays.

Observed during development with a 772-page / 6 MB test PDF: ~7 canvases mounted
at any time, smooth rapid wheel scrolling, and no page-tracking errors.

---

## Known limitations

- **No selectable text layer.** Search extracts text, but there is no hover/hit
  text layer or in-page highlight.
- **Annotations are in-memory only.** They persist for the session and can be
  flattened on export, but are not saved/loaded from disk or a server.
- **No server persistence.** Documents are opened from local files only.
- **Not yet implemented:** rubber-band zoom, undo/redo, signatures, attachments,
  and split view (these buttons are intentionally absent rather than broken).
- **Search cost** scales with page count on first search of a given document;
  results are cached per page afterward.
- The PDFium WASM binary is ~5 MB and is downloaded once, then cached by the
  browser.

---

## Troubleshooting

**Build fails with `Invalid value "iife" for option "output.format"`**

The worker format must be `es`. Ensure `worker: { format: "es" }` is present in
`vite.config.ts`.

**Build warnings about `node:zlib`, `node:fs/promises`, `node:url`, `node:module` being externalized**

These are expected. `clawpdf` guards its Node-only imports behind dynamic
`import()` calls that are never executed in the browser, so the warnings are
harmless.

**`esbuild` postinstall blocked / `vite` fails to start**

Approve the install script (`npm approve-scripts esbuild`) or reinstall with
script execution allowed, then verify with `node -e "console.log(require('esbuild').version)"`.

**Search returns "No results" on a document that clearly has text**

The document is likely image-based (scanned) and has no extractable text layer.
This is a property of the PDF, not the viewer.

**Pages appear blank after scrolling very fast**

Renders are asynchronous and stale responses are intentionally dropped. Wait a
moment for the visible window to settle; on a normally-paced scroll the buffer
pages are pre-rendered before they enter the viewport.

---

## License notes

This project's own code has no explicit license header. The PDFium WASM runtime
shipped by `clawpdf` carries upstream BSD-style and Apache-2.0 notices — see
`clawpdf`'s `THIRD_PARTY_NOTICES.md` (available from its repository).
