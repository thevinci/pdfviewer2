import { useViewerStore } from "../store/viewerStore";
import type { AnnotationType, FitMode } from "../store/viewerStore";
import { exportAnnotatedPdf } from "../lib/exportPdf";

export default function Toolbar() {
  const zoom = useViewerStore((s) => s.zoom);
  const fitMode = useViewerStore((s) => s.fitMode);
  const inverted = useViewerStore((s) => s.inverted);
  const annotTool = useViewerStore((s) => s.annotTool);
  const annotColor = useViewerStore((s) => s.annotColor);
  const activeDocId = useViewerStore((s) => s.activeDocId);
  const docs = useViewerStore((s) => s.docs);
  const annotations = useViewerStore((s) => s.annotations);
  const currentPages = useViewerStore((s) => s.currentPages);

  const currentPage = (activeDocId && currentPages[activeDocId]) || 1;
  const totalPages = (activeDocId && docs[activeDocId]?.pageCount) || 0;

  const zoomBy = useViewerStore((s) => s.zoomBy);
  const setFitMode = useViewerStore((s) => s.setFitMode);
  const rotateBy = useViewerStore((s) => s.rotateBy);
  const toggleInverted = useViewerStore((s) => s.toggleInverted);
  const setAnnotTool = useViewerStore((s) => s.setAnnotTool);
  const setAnnotColor = useViewerStore((s) => s.setAnnotColor);
  const clearAnnotations = useViewerStore((s) => s.clearAnnotations);

  const fit = (m: FitMode) => setFitMode(fitMode === m ? "none" : m);

  const annotTools: { id: AnnotationType; label: string }[] = [
    { id: "highlight", label: "Highlight" },
    { id: "rect", label: "Rectangle" },
    { id: "pen", label: "Pen" },
  ];

  const exportDoc = async () => {
    if (!activeDocId) return;
    const doc = docs[activeDocId];
    if (!doc || doc.status !== "ready") return;
    try {
      const bytes = await exportAnnotatedPdf(
        doc.blob,
        annotations.filter((a) => a.docId === activeDocId),
      );
      const blob = new Blob([bytes as unknown as BlobPart], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.name.replace(/\.pdf$/i, "") + "-annotated.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error("Export failed:", err);
      alert("Export failed: " + (err instanceof Error ? err.message : err));
    }
  };

  return (
    <div className="toolbar">
      <button className="btn" onClick={() => zoomBy(1 / 1.25)}>
        −
      </button>
      <span className="zoom-value">{Math.round(zoom * 100)}%</span>
      <button className="btn" onClick={() => zoomBy(1.25)}>
        +
      </button>

      <span className="sep" />
      <button
        className={`btn ${fitMode === "width" ? "active" : ""}`}
        onClick={() => fit("width")}
      >
        Fit Width
      </button>
      <button
        className={`btn ${fitMode === "window" ? "active" : ""}`}
        onClick={() => fit("window")}
      >
        Fit Window
      </button>
      <button
        className={`btn ${fitMode === "actual" ? "active" : ""}`}
        onClick={() => fit("actual")}
      >
        100%
      </button>

      <span className="sep" />
      <button className="btn" onClick={() => rotateBy(-90)}>
        Rotate ↺
      </button>
      <button className="btn" onClick={() => rotateBy(90)}>
        Rotate ↻
      </button>
      <button
        className={`btn ${inverted ? "active" : ""}`}
        onClick={toggleInverted}
      >
        Invert
      </button>

      <span className="sep" />
      <button
        className={`btn ${annotTool === null ? "active" : ""}`}
        onClick={() => setAnnotTool(null)}
      >
        Select
      </button>
      {annotTools.map((t) => (
        <button
          key={t.id}
          className={`btn ${annotTool === t.id ? "active" : ""}`}
          onClick={() => setAnnotTool(t.id)}
        >
          {t.label}
        </button>
      ))}
      <input
        type="color"
        className="color-input"
        value={annotColor}
        onChange={(e) => setAnnotColor(e.target.value)}
        title="Annotation color"
      />
      <button
        className="btn"
        onClick={() => activeDocId && clearAnnotations(activeDocId)}
      >
        Clear
      </button>

      <span className="sep" />
      <button className="btn" onClick={exportDoc}>
        Export
      </button>

      <span className="sep" />
      <span className="page-indicator">
        Page {currentPage} / {totalPages}
      </span>
    </div>
  );
}
