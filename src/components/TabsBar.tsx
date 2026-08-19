import type { MouseEvent } from "react";
import { useViewerStore } from "../store/viewerStore";
import { engineClient } from "../engine/engineClient";

export default function TabsBar() {
  const docs = useViewerStore((s) => s.docs);
  const docOrder = useViewerStore((s) => s.docOrder);
  const activeDocId = useViewerStore((s) => s.activeDocId);
  const setActiveDoc = useViewerStore((s) => s.setActiveDoc);
  const closeDocument = useViewerStore((s) => s.closeDocument);

  const close = (id: string) => (e: MouseEvent) => {
    e.stopPropagation();
    closeDocument(id);
    engineClient.close(id).catch(() => {});
  };

  return (
    <div className="tabs">
      {docOrder.map((id) => {
        const d = docs[id];
        return (
          <button
            key={id}
            className={`tab ${activeDocId === id ? "active" : ""}`}
            onClick={() => setActiveDoc(id)}
            title={d.name}
          >
            <span>{d.name}</span>
            <span className="close" onClick={close(id)}>
              ×
            </span>
          </button>
        );
      })}
    </div>
  );
}
