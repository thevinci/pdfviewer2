import { useEffect, useRef } from "react";
import type { PageInfo } from "../engine/types";
import { engineClient, MAX_RENDER_PIXELS } from "../engine/engineClient";
import { effectiveSize, maxRenderWidth } from "../lib/geometry";

interface Props {
  docId: string;
  pageNumber: number;
  page: PageInfo;
  zoom: number;
  rotation: number;
}

export default function PageCanvas({
  docId,
  pageNumber,
  page,
  zoom,
  rotation,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const genRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gen = ++genRef.current;
    let cancelled = false;

    const dpr = window.devicePixelRatio || 1;
    const eff = effectiveSize(page, rotation);
    const maxW = maxRenderWidth(eff, MAX_RENDER_PIXELS);
    const desiredW = eff.width * zoom * dpr;
    const width = Math.max(1, Math.round(Math.min(desiredW, maxW)));

    engineClient
      .render(docId, pageNumber, {
        width,
        rotate: (rotation % 360) as 0 | 90 | 180 | 270,
        background: "white",
      })
      .then((res) => {
        if (cancelled || gen !== genRef.current) return;
        canvas.width = res.width;
        canvas.height = res.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const data = new Uint8ClampedArray(res.rgba);
          ctx.putImageData(new ImageData(data, res.width, res.height), 0, 0);
        }
      })
      .catch(() => {
        // ignore stale or failed renders
      });

    return () => {
      cancelled = true;
    };
  }, [docId, pageNumber, page, zoom, rotation]);

  return <canvas ref={canvasRef} className="page-canvas" />;
}
