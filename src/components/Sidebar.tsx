import { useViewerStore } from "../store/viewerStore";
import ThumbnailsPanel from "./ThumbnailsPanel";
import BookmarksPanel from "./BookmarksPanel";
import SearchPanel from "./SearchPanel";

export default function Sidebar() {
  const sidebarOpen = useViewerStore((s) => s.sidebarOpen);
  const sidebarTab = useViewerStore((s) => s.sidebarTab);
  const setSidebarTab = useViewerStore((s) => s.setSidebarTab);

  if (!sidebarOpen) return null;

  return (
    <div className="sidebar">
      <div className="sidebar-tabs">
        <button
          className={`sidebar-tab ${sidebarTab === "thumbnails" ? "active" : ""}`}
          onClick={() => setSidebarTab("thumbnails")}
        >
          Thumbnails
        </button>
        <button
          className={`sidebar-tab ${sidebarTab === "bookmarks" ? "active" : ""}`}
          onClick={() => setSidebarTab("bookmarks")}
        >
          Bookmarks
        </button>
        <button
          className={`sidebar-tab ${sidebarTab === "search" ? "active" : ""}`}
          onClick={() => setSidebarTab("search")}
        >
          Search
        </button>
      </div>
      <div className="sidebar-body">
        {sidebarTab === "thumbnails" && <ThumbnailsPanel />}
        {sidebarTab === "bookmarks" && <BookmarksPanel />}
        {sidebarTab === "search" && <SearchPanel />}
      </div>
    </div>
  );
}
