import { useState } from "react";
import { useViewerStore } from "../store/viewerStore";

export default function BookmarksPanel() {
  const bookmarks = useViewerStore((s) => s.bookmarks);
  const activeDocId = useViewerStore((s) => s.activeDocId);
  const currentPages = useViewerStore((s) => s.currentPages);
  const addBookmark = useViewerStore((s) => s.addBookmark);
  const removeBookmark = useViewerStore((s) => s.removeBookmark);
  const goToPage = useViewerStore((s) => s.goToPage);
  const [title, setTitle] = useState("");

  const currentPage = (activeDocId && currentPages[activeDocId]) || 1;
  const docBookmarks = bookmarks.filter((b) => b.docId === activeDocId);

  const add = () => {
    if (!activeDocId) return;
    addBookmark({
      id: crypto.randomUUID(),
      docId: activeDocId,
      page: currentPage,
      title: title.trim() || `Page ${currentPage}`,
    });
    setTitle("");
  };

  return (
    <div className="panel">
      <input
        type="text"
        placeholder="Bookmark title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && add()}
      />
      <button className="btn" onClick={add} style={{ marginTop: 8 }}>
        Add bookmark for page {currentPage}
      </button>
      <div style={{ marginTop: 12 }}>
        {docBookmarks.length === 0 && (
          <div className="hint">No bookmarks yet.</div>
        )}
        {docBookmarks.map((b) => (
          <button
            key={b.id}
            className="list-item"
            onClick={() => goToPage(b.page)}
          >
            <span style={{ flex: 1 }}>{b.title}</span>
            <span className="hint">p. {b.page}</span>
            <span
              onClick={(e) => {
                e.stopPropagation();
                removeBookmark(b.id);
              }}
              style={{ color: "var(--danger)" }}
            >
              ×
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
