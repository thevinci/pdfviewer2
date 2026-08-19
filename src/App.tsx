import { useCallback, useEffect, useRef } from "react";
import { useViewerStore } from "./store/viewerStore";
import type { Doc } from "./store/viewerStore";
import { engineClient } from "./engine/engineClient";
import TopBar from "./components/TopBar";
import TabsBar from "./components/TabsBar";
import Toolbar from "./components/Toolbar";
import Sidebar from "./components/Sidebar";
import DocumentViewer from "./components/DocumentViewer";

export default function App() {
  const docOrder = useViewerStore((s) => s.docOrder);
  const activeDocId = useViewerStore((s) => s.activeDocId);
  const openDocument = useViewerStore((s) => s.openDocument);
  const setDocReady = useViewerStore((s) => s.setDocReady);
  const setDocError = useViewerStore((s) => s.setDocError);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onUnload = () => {
      engineClient.dispose().catch(() => {});
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);

  const onSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = "";
      const pending: { file: File; id: string }[] = [];
      for (const file of files) {
        const id = crypto.randomUUID();
        const doc: Doc = {
          id,
          name: file.name,
          size: file.size,
          blob: file,
          pageCount: 0,
          pages: [],
          status: "loading",
        };
        openDocument(doc);
        pending.push({ file, id });
      }
      // Open the active document (the last one selected) first so its tab is
      // usable immediately; the worker opens documents one at a time anyway.
      for (const { file, id } of pending.reverse()) {
        engineClient
          .open(id, file)
          .then((res) => setDocReady(id, res.pageCount, res.pages))
          .catch((err) =>
            setDocError(
              id,
              err instanceof Error ? err.message : "Failed to open document",
            ),
          );
      }
    },
    [openDocument, setDocReady, setDocError],
  );

  const hasDocs = docOrder.length > 0;

  return (
    <div className="app">
      <TopBar onOpen={() => fileRef.current?.click()} />
      {hasDocs && <TabsBar />}
      {hasDocs && <Toolbar />}
      <div className="main">
        {hasDocs && <Sidebar />}
        {activeDocId ? (
          <DocumentViewer key={activeDocId} />
        ) : (
          <div className="center-screen">
            <div className="dropzone" onClick={() => fileRef.current?.click()}>
              <div style={{ fontSize: 18, marginBottom: 8 }}>
                Drop PDFs here or click to browse
              </div>
              <div className="hint">
                Large files are rendered on demand, page by page
              </div>
            </div>
          </div>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={onSelect}
        hidden
      />
    </div>
  );
}
