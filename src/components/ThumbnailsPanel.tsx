import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useViewerStore } from "../store/viewerStore";
import { buildThumbLayout, visibleRange } from "../lib/geometry";
import ThumbCanvas from "./ThumbCanvas";

const THUMB_WIDTH = 140;

export default function ThumbnailsPanel() {
  const docs = useViewerStore((s) => s.docs);
  const activeDocId = useViewerStore((s) => s.activeDocId);
  const currentPages = useViewerStore((s) => s.currentPages);
  const rotation = useViewerStore((s) => s.rotation);
  const goToPage = useViewerStore((s) => s.goToPage);

  const scrollRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(0);

  const doc = activeDocId ? docs[activeDocId] : null;
  const pages = doc?.pages ?? [];
  const currentPage = (activeDocId && currentPages[activeDocId]) || 1;

  const layout = useMemo(
    () =>
      pages.length ? buildThumbLayout(pages, rotation, THUMB_WIDTH) : null,
    [pages, rotation],
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => setViewH(el.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc?.id]);

  // Keep the active thumbnail visible when the current page changes.
  useEffect(() => {
    if (!layout) return;
    const el = scrollRef.current;
    if (!el) return;
    const top = layout.tops[currentPage - 1];
    const bottom = top + layout.heights[currentPage - 1];
    const st = el.scrollTop;
    const vh = el.clientHeight;
    if (top < st) el.scrollTo({ top: Math.max(0, top - 8) });
    else if (bottom > st + vh) el.scrollTo({ top: bottom - vh + 8 });
  }, [currentPage, layout]);

  const onScroll = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (scrollRef.current) setScrollTop(scrollRef.current.scrollTop);
    });
  }, []);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const range = layout
    ? visibleRange(layout, scrollTop, viewH, 2)
    : { start: 0, end: -1 };
  const items: number[] = [];
  for (let i = range.start; i <= range.end; i++) items.push(i);

  return (
    <div ref={scrollRef} className="thumbs-scroll" onScroll={onScroll}>
      {doc && layout ? (
        <div className="thumbs-sizer" style={{ height: layout.total }}>
          {items.map((idx) => {
            const pageNumber = idx + 1;
            const active = pageNumber === currentPage;
            return (
              <div
                key={pageNumber}
                className={`thumb-item ${active ? "active" : ""}`}
                style={{
                  top: layout.tops[idx],
                  height: layout.heights[idx],
                }}
                onClick={() => goToPage(pageNumber)}
              >
                <div
                  className="thumb-box"
                  style={{
                    width: layout.widths[idx],
                    height: layout.heights[idx],
                  }}
                >
                  <ThumbCanvas
                    docId={doc.id}
                    pageNumber={pageNumber}
                    page={pages[idx]}
                    rotation={rotation}
                    thumbWidth={THUMB_WIDTH}
                  />
                  <span className="thumb-label">{pageNumber}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="panel hint">No pages</div>
      )}
    </div>
  );
}
