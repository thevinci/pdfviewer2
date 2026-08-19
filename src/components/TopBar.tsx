import { useViewerStore } from "../store/viewerStore";
import { engineClient } from "../engine/engineClient";

interface Props {
  onOpen: () => void;
}

export default function TopBar({ onOpen }: Props) {
  const sidebarOpen = useViewerStore((s) => s.sidebarOpen);
  const docOrder = useViewerStore((s) => s.docOrder);
  const setSidebarOpen = useViewerStore((s) => s.setSidebarOpen);
  const closeAllDocuments = useViewerStore((s) => s.closeAllDocuments);

  const closeAll = () => {
    const ids = [...docOrder];
    closeAllDocuments();
    for (const id of ids) {
      engineClient.close(id).catch(() => {});
    }
  };

  return (
    <div className="topbar">
      <span className="title">PDF Viewer</span>
      <button className="btn" onClick={onOpen}>
        Open PDF
      </button>
      <button className="btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
        {sidebarOpen ? "Hide Sidebar" : "Show Sidebar"}
      </button>
      {docOrder.length > 0 && (
        <button className="btn" onClick={closeAll}>
          Close All
        </button>
      )}
    </div>
  );
}
