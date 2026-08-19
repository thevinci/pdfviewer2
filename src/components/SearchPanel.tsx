import { useEffect, useRef, useState } from "react";
import { useViewerStore } from "../store/viewerStore";
import { engineClient } from "../engine/engineClient";

export default function SearchPanel() {
  const activeDocId = useViewerStore((s) => s.activeDocId);
  const docs = useViewerStore((s) => s.docs);
  const goToPage = useViewerStore((s) => s.goToPage);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ page: number; snippet: string }[]>(
    [],
  );
  const [busy, setBusy] = useState(false);
  const cacheRef = useRef<Map<string, string>>(new Map());

  const doc = activeDocId ? docs[activeDocId] : null;

  useEffect(() => {
    cacheRef.current.clear();
    setResults([]);
    setQuery("");
  }, [activeDocId]);

  const run = async () => {
    if (!doc || !query.trim() || doc.status !== "ready") return;
    setBusy(true);
    setResults([]);
    const q = query.toLowerCase();
    const found: { page: number; snippet: string }[] = [];
    const pageCount = doc.pageCount;
    let cursor = 1;

    const worker = async () => {
      while (cursor <= pageCount) {
        const page = cursor++;
        try {
          const key = `${doc.id}:${page}`;
          let text = cacheRef.current.get(key);
          if (text === undefined) {
            text = await engineClient.text(doc.id, page);
            cacheRef.current.set(key, text);
          }
          const idx = text.toLowerCase().indexOf(q);
          if (idx >= 0) {
            const start = Math.max(0, idx - 40);
            found.push({ page, snippet: text.slice(start, idx + 120) });
          }
        } catch {
          // skip pages that fail to extract
        }
      }
    };

    const CONCURRENCY = 8;
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    found.sort((a, b) => a.page - b.page);
    setResults(found);
    setBusy(false);
  };

  return (
    <div className="panel">
      <input
        type="search"
        placeholder="Search document…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && run()}
      />
      <button
        className="btn"
        onClick={run}
        disabled={busy}
        style={{ marginTop: 8 }}
      >
        {busy ? "Searching…" : "Search"}
      </button>
      <div style={{ marginTop: 12 }}>
        {!busy && results.length > 0 && (
          <div>
            <div className="hint" style={{ marginBottom: 8 }}>
              {results.length} result{results.length > 1 ? "s" : ""}
            </div>
            {results.map((r) => (
              <button
                key={r.page}
                className="list-item"
                onClick={() => goToPage(r.page)}
              >
                <span style={{ flexShrink: 0, color: "var(--accent)" }}>
                  {r.page}
                </span>
                <span
                  style={{
                    flex: 1,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {r.snippet}
                </span>
              </button>
            ))}
          </div>
        )}
        {!busy && query && results.length === 0 && (
          <div className="hint">No results</div>
        )}
      </div>
    </div>
  );
}
