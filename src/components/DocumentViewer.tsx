import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useViewerStore } from "../store/viewerStore";
import { useContainerSize } from "../hooks/useContainerSize";
import PageCanvas from "./PageCanvas";
import AnnotationOverlay from "./AnnotationOverlay";
import {
  buildLayout,
  computeFitZoom,
  detectCurrentPage,
  maxEffectiveSize,
  scrollTopForPage,
  visibleRange,
} from "../lib/geometry";

const BUFFER = 3;

export default function DocumentViewer() {
  const container = useContainerSize<HTMLDivElement>();
  const containerRef = container.ref;
  const [scrollTop, setScrollTop] = useState(0);

  const docs = useViewerStore((s) => s.docs);
  const activeDocId = useViewerStore((s) => s.activeDocId);
  const currentPages = useViewerStore((s) => s.currentPages);
  const zoom = useViewerStore((s) => s.zoom);
  const fitMode = useViewerStore((s) => s.fitMode);
  const rotation = useViewerStore((s) => s.rotation);
  const inverted = useViewerStore((s) => s.inverted);
  const navRequest = useViewerStore((s) => s.navRequest);
  const setZoom = useViewerStore((s) => s.setZoom);

  const doc = activeDocId ? docs[activeDocId] : null;
  const ready = doc?.status === "ready";
  const pages = doc?.pages ?? [];

  const layoutRef = useRef<ReturnType<typeof buildLayout> | null>(null);
  const programmaticRef = useRef(false);
  const smoothTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const anchorRef = useRef<{ page: number; ratio: number } | null>(null);

  const maxPage = useMemo(
    () => maxEffectiveSize(pages, rotation),
    [pages, rotation],
  );

  const scheduleClearProgrammatic = useCallback(
    (delay: number) => {
      if (smoothTimerRef.current) window.clearTimeout(smoothTimerRef.current);
      smoothTimerRef.current = window.setTimeout(() => {
        programmaticRef.current = false;
        // Reconcile the current page with the actual scroll position, so the
        // active thumbnail stays correct if the user interrupts a smooth scroll.
        const el = containerRef.current;
        const l = layoutRef.current;
        if (el && l) {
          const page = detectCurrentPage(l, el.scrollTop);
          const state = useViewerStore.getState();
          if (
            state.activeDocId &&
            state.currentPages[state.activeDocId] !== page
          ) {
            state.setCurrentPage(state.activeDocId, page);
          }
        }
      }, delay);
    },
    [containerRef],
  );

  // Keep the latest layout available to scroll handlers without re-binding.
  const layout = useMemo(
    () => buildLayout(pages, zoom, rotation),
    [pages, zoom, rotation],
  );
  layoutRef.current = layout;

  // Fit modes recompute the effective zoom. Skip until the container has a
  // real size, otherwise a freshly mounted viewer would compute fit zoom with
  // a 0x0 container and clobber the stored zoom.
  useEffect(() => {
    if (!ready || fitMode === "none" || pages.length === 0) return;
    if (container.size.width === 0 || container.size.height === 0) return;
    const fitZoom = computeFitZoom(
      fitMode,
      container.size.width,
      container.size.height,
      maxPage,
    );
    if (Math.abs(fitZoom - zoom) > 0.001) setZoom(fitZoom);
  }, [
    ready,
    fitMode,
    container.size.width,
    container.size.height,
    maxPage,
    zoom,
    setZoom,
    pages.length,
  ]);

  // Scroll to the remembered page once the document is ready. Runs in the
  // layout phase so the position is restored before paint and before any
  // passive effects (fit zoom, resize observer) can disturb the scroll offset.
  useLayoutEffect(() => {
    if (!ready || layout.tops.length === 0) return;
    const el = containerRef.current;
    if (!el) return;
    const target = (activeDocId && currentPages[activeDocId]) || 1;
    const top = scrollTopForPage(layout, target);
    programmaticRef.current = true;
    el.scrollTop = top;
    setScrollTop(top);
    scheduleClearProgrammatic(50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, layout.tops.length]);

  // Keep the same page anchored when zoom/rotation changes.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || !anchorRef.current || pages.length === 0) return;
    const l = buildLayout(pages, zoom, rotation);
    const anchor = anchorRef.current;
    const idx = Math.max(0, Math.min(l.tops.length - 1, anchor.page - 1));
    const top = l.tops[idx] + anchor.ratio * (l.heights[idx] || 1);
    programmaticRef.current = true;
    el.scrollTop = top;
    scheduleClearProgrammatic(50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, rotation, pages]);

  const onScroll = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const el = containerRef.current;
      if (!el) return;
      const st = el.scrollTop;
      setScrollTop(st);
      const l = layoutRef.current;
      if (!l) return;

      const page = detectCurrentPage(l, st);
      const idx = page - 1;
      const ratio = Math.max(
        0,
        Math.min(1, (st - l.tops[idx]) / (l.heights[idx] || 1)),
      );
      anchorRef.current = { page, ratio };

      if (programmaticRef.current) {
        scheduleClearProgrammatic(150);
      } else {
        const state = useViewerStore.getState();
        if (
          state.activeDocId &&
          state.currentPages[state.activeDocId] !== page
        ) {
          state.setCurrentPage(state.activeDocId, page);
        }
      }
    });
  }, [containerRef, scheduleClearProgrammatic]);

  // Navigate in response to goToPage (thumbnails, bookmarks, search).
  useEffect(() => {
    if (!navRequest || navRequest.docId !== activeDocId) return;
    // Consume the request immediately so a stale request is never re-applied
    // when this document remounts (e.g. after switching back to its tab).
    useViewerStore.getState().clearNavRequest();

    const el = containerRef.current;
    const l = layoutRef.current;
    if (!el || !l || l.tops.length === 0) return;
    const top = scrollTopForPage(l, navRequest.page);
    const dist = Math.abs(top - el.scrollTop);
    programmaticRef.current = true;
    el.scrollTo({
      top,
      behavior: dist > el.clientHeight * 3 ? "auto" : "smooth",
    });
    scheduleClearProgrammatic(dist > el.clientHeight * 3 ? 50 : 400);
  }, [navRequest, activeDocId, scheduleClearProgrammatic]);

  // Ctrl/Cmd + wheel to zoom.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      useViewerStore.getState().zoomBy(factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [containerRef, doc?.id]);

  // Cleanup timers.
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (smoothTimerRef.current) window.clearTimeout(smoothTimerRef.current);
    };
  }, []);

  const range =
    doc?.status === "ready"
      ? visibleRange(layout, scrollTop, container.size.height, BUFFER)
      : { start: 0, end: -1 };
  const items: number[] = [];
  for (let i = range.start; i <= range.end; i++) items.push(i);

  return (
    <div ref={containerRef} className="viewer-scroll" onScroll={onScroll}>
      {doc?.status === "ready" ? (
        <div className="viewer-sizer" style={{ height: layout.total }}>
          {items.map((idx) => {
            const pageNumber = idx + 1;
            return (
              <div
                key={pageNumber}
                className="page-wrapper"
                style={{
                  top: layout.tops[idx],
                  height: layout.heights[idx],
                }}
              >
                <div
                  className="page-box"
                  style={{
                    width: layout.widths[idx],
                    height: layout.heights[idx],
                    filter: inverted ? "invert(1)" : undefined,
                  }}
                >
                  <PageCanvas
                    docId={doc.id}
                    pageNumber={pageNumber}
                    page={pages[idx]}
                    zoom={zoom}
                    rotation={rotation}
                  />
                  <AnnotationOverlay
                    docId={doc.id}
                    pageNumber={pageNumber}
                    page={pages[idx]}
                    rotation={rotation}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="viewer-overlay">
          {doc?.status === "loading" ? (
            <>
              <div className="spinner" />
              <span>Loading {doc.name}…</span>
            </>
          ) : doc?.status === "error" ? (
            <>
              <span>Failed to open {doc.name}</span>
              <span className="hint">{doc.error}</span>
            </>
          ) : (
            <span>No document open</span>
          )}
        </div>
      )}
    </div>
  );
}
