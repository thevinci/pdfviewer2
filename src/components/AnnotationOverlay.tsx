import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useViewerStore } from "../store/viewerStore";
import type { Annotation, AnnotationType } from "../store/viewerStore";
import type { PageInfo } from "../engine/types";
import {
  effectiveSize,
  rectToDisplay,
  rotatePointFromDisplay,
  rotatePointToDisplay,
} from "../lib/geometry";

interface Props {
  docId: string;
  pageNumber: number;
  page: PageInfo;
  rotation: number;
}

interface Draft {
  type: AnnotationType;
  startX: number;
  startY: number;
  x: number;
  y: number;
  width: number;
  height: number;
  points: number[];
}

export default function AnnotationOverlay({
  docId,
  pageNumber,
  page,
  rotation,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const annotations = useViewerStore((s) => s.annotations);
  const annotTool = useViewerStore((s) => s.annotTool);
  const annotColor = useViewerStore((s) => s.annotColor);
  const addAnnotation = useViewerStore((s) => s.addAnnotation);
  const removeAnnotation = useViewerStore((s) => s.removeAnnotation);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const eff = effectiveSize(page, rotation);
  const pageAnns = annotations.filter(
    (a) => a.docId === docId && a.page === pageNumber,
  );
  const active = annotTool !== null;

  const toDisplayCoords = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * eff.width,
        y: ((clientY - rect.top) / rect.height) * eff.height,
      };
    },
    [eff.width, eff.height],
  );

  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        removeAnnotation(selectedId);
        setSelectedId(null);
      } else if (e.key === "Escape") {
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, removeAnnotation]);

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const display = toDisplayCoords(e.clientX, e.clientY);

    if (!annotTool) {
      for (let i = pageAnns.length - 1; i >= 0; i--) {
        const a = pageAnns[i];
        const r = rectToDisplay(a.x, a.y, a.width, a.height, page, rotation);
        if (
          display.x >= r.x &&
          display.x <= r.x + r.width &&
          display.y >= r.y &&
          display.y <= r.y + r.height
        ) {
          setSelectedId(a.id);
          return;
        }
      }
      setSelectedId(null);
      return;
    }

    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    if (annotTool === "pen") {
      setDraft({
        type: "pen",
        startX: display.x,
        startY: display.y,
        x: display.x,
        y: display.y,
        width: 0,
        height: 0,
        points: [display.x, display.y],
      });
    } else {
      setDraft({
        type: annotTool,
        startX: display.x,
        startY: display.y,
        x: display.x,
        y: display.y,
        width: 0,
        height: 0,
        points: [],
      });
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (pointerIdRef.current !== e.pointerId || !draft) return;
    const display = toDisplayCoords(e.clientX, e.clientY);
    if (draft.type === "pen") {
      setDraft({ ...draft, points: [...draft.points, display.x, display.y] });
    } else {
      const x = Math.min(draft.startX, display.x);
      const y = Math.min(draft.startY, display.y);
      setDraft({
        ...draft,
        x,
        y,
        width: Math.abs(display.x - draft.startX),
        height: Math.abs(display.y - draft.startY),
      });
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (pointerIdRef.current !== e.pointerId || !draft) return;
    pointerIdRef.current = null;
    const fin = draft;
    setDraft(null);

    if (fin.type === "pen") {
      if (fin.points.length < 4) return;
      const unrot: number[] = [];
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < fin.points.length; i += 2) {
        const p = rotatePointFromDisplay(
          fin.points[i],
          fin.points[i + 1],
          page,
          rotation,
        );
        unrot.push(p.x, p.y);
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      addAnnotation({
        id: crypto.randomUUID(),
        docId,
        page: pageNumber,
        type: "pen",
        color: annotColor,
        opacity: 1,
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
        points: unrot,
      });
      return;
    }

    if (fin.width < 2 || fin.height < 2) return;
    const tl = rotatePointFromDisplay(fin.x, fin.y, page, rotation);
    const br = rotatePointFromDisplay(
      fin.x + fin.width,
      fin.y + fin.height,
      page,
      rotation,
    );
    const x = Math.min(tl.x, br.x);
    const y = Math.min(tl.y, br.y);
    const width = Math.abs(tl.x - br.x);
    const height = Math.abs(tl.y - br.y);
    addAnnotation({
      id: crypto.randomUUID(),
      docId,
      page: pageNumber,
      type: fin.type,
      color: annotColor,
      opacity: fin.type === "highlight" ? 0.4 : 1,
      x,
      y,
      width,
      height,
    });
  };

  const renderPen = (a: Annotation) => {
    if (!a.points || a.points.length < 4) return null;
    const pts: string[] = [];
    for (let i = 0; i < a.points.length; i += 2) {
      const p = rotatePointToDisplay(
        a.points[i],
        a.points[i + 1],
        page,
        rotation,
      );
      pts.push(`${p.x},${p.y}`);
    }
    return (
      <polyline
        key={a.id}
        points={pts.join(" ")}
        fill="none"
        stroke={a.color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={a.opacity}
      />
    );
  };

  const renderRect = (a: Annotation, selected: boolean) => {
    const r = rectToDisplay(a.x, a.y, a.width, a.height, page, rotation);
    if (a.type === "highlight") {
      return (
        <rect
          key={a.id}
          x={r.x}
          y={r.y}
          width={r.width}
          height={r.height}
          fill={a.color}
          opacity={a.opacity}
          stroke={selected ? "#3b82f6" : "none"}
          strokeWidth={selected ? 1.5 : 0}
        />
      );
    }
    return (
      <rect
        key={a.id}
        x={r.x}
        y={r.y}
        width={r.width}
        height={r.height}
        fill="none"
        stroke={selected ? "#3b82f6" : a.color}
        strokeWidth={selected ? 2 : 1.5}
      />
    );
  };

  let draftEl: React.ReactNode = null;
  if (draft) {
    if (draft.type === "pen") {
      const pts: string[] = [];
      for (let i = 0; i < draft.points.length; i += 2) {
        pts.push(`${draft.points[i]},${draft.points[i + 1]}`);
      }
      draftEl = (
        <polyline
          points={pts.join(" ")}
          fill="none"
          stroke={annotColor}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={1}
        />
      );
    } else if (draft.type === "highlight") {
      draftEl = (
        <rect
          x={draft.x}
          y={draft.y}
          width={draft.width}
          height={draft.height}
          fill={annotColor}
          opacity={0.4}
        />
      );
    } else {
      draftEl = (
        <rect
          x={draft.x}
          y={draft.y}
          width={draft.width}
          height={draft.height}
          fill="none"
          stroke={annotColor}
          strokeWidth={1.5}
        />
      );
    }
  }

  return (
    <svg
      ref={svgRef}
      className="annotation-svg"
      viewBox={`0 0 ${eff.width} ${eff.height}`}
      style={{
        cursor: active ? "crosshair" : undefined,
        touchAction: active ? "none" : "auto",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {pageAnns.map((a) =>
        a.type === "pen" ? renderPen(a) : renderRect(a, selectedId === a.id),
      )}
      {draftEl}
    </svg>
  );
}
