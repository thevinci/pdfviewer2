import { create } from "zustand";
import type { PageInfo } from "../engine/types";

export type DocStatus = "loading" | "ready" | "error";
export type FitMode = "none" | "width" | "window" | "actual";
export type AnnotationType = "highlight" | "rect" | "pen";
export type SidebarTab = "thumbnails" | "bookmarks" | "search";

export interface Doc {
  id: string;
  name: string;
  size: number;
  blob: Blob;
  pageCount: number;
  pages: PageInfo[];
  status: DocStatus;
  error?: string;
}

export interface Annotation {
  id: string;
  docId: string;
  page: number;
  type: AnnotationType;
  color: string;
  opacity: number;
  x: number;
  y: number;
  width: number;
  height: number;
  points?: number[];
}

export interface Bookmark {
  id: string;
  docId: string;
  page: number;
  title: string;
}

interface ViewerState {
  docs: Record<string, Doc>;
  docOrder: string[];
  activeDocId: string | null;
  currentPages: Record<string, number>;

  zoom: number;
  fitMode: FitMode;
  rotation: number;
  inverted: boolean;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  annotTool: AnnotationType | null;
  annotColor: string;

  annotations: Annotation[];
  bookmarks: Bookmark[];
  navRequest: { page: number; token: number; docId: string } | null;

  openDocument: (doc: Doc) => void;
  setDocReady: (id: string, pageCount: number, pages: PageInfo[]) => void;
  setDocError: (id: string, error: string) => void;
  closeDocument: (id: string) => void;
  closeAllDocuments: () => void;
  setActiveDoc: (id: string) => void;
  setCurrentPage: (id: string, page: number) => void;
  goToPage: (page: number) => void;
  clearNavRequest: () => void;

  setZoom: (zoom: number) => void;
  zoomBy: (factor: number) => void;
  setFitMode: (mode: FitMode) => void;
  setRotation: (rotation: number) => void;
  rotateBy: (deg: number) => void;
  toggleInverted: () => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  setAnnotTool: (tool: AnnotationType | null) => void;
  setAnnotColor: (color: string) => void;

  addAnnotation: (a: Annotation) => void;
  removeAnnotation: (id: string) => void;
  clearAnnotations: (docId: string) => void;
  addBookmark: (b: Bookmark) => void;
  removeBookmark: (id: string) => void;
}

export const useViewerStore = create<ViewerState>()((set, get) => ({
  docs: {},
  docOrder: [],
  activeDocId: null,
  currentPages: {},

  zoom: 1,
  fitMode: "none",
  rotation: 0,
  inverted: false,
  sidebarOpen: true,
  sidebarTab: "thumbnails",
  annotTool: null,
  annotColor: "#ffeb3b",

  annotations: [],
  bookmarks: [],
  navRequest: null,

  openDocument: (doc) =>
    set((s) => ({
      docs: { ...s.docs, [doc.id]: doc },
      docOrder: s.docOrder.includes(doc.id)
        ? s.docOrder
        : [...s.docOrder, doc.id],
      activeDocId: doc.id,
      currentPages: { ...s.currentPages, [doc.id]: 1 },
      navRequest: {
        page: 1,
        token: (s.navRequest?.token ?? 0) + 1,
        docId: doc.id,
      },
    })),

  setDocReady: (id, pageCount, pages) =>
    set((s) => {
      const d = s.docs[id];
      if (!d) return s;
      return {
        docs: { ...s.docs, [id]: { ...d, pageCount, pages, status: "ready" } },
      };
    }),

  setDocError: (id, error) =>
    set((s) => {
      const d = s.docs[id];
      if (!d) return s;
      return { docs: { ...s.docs, [id]: { ...d, status: "error", error } } };
    }),

  closeDocument: (id) =>
    set((s) => {
      const { [id]: _removed, ...rest } = s.docs;
      const docOrder = s.docOrder.filter((x) => x !== id);
      const currentPages = { ...s.currentPages };
      delete currentPages[id];
      const activeDocId =
        s.activeDocId === id
          ? (docOrder[docOrder.length - 1] ?? null)
          : s.activeDocId;
      return {
        docs: rest,
        docOrder,
        currentPages,
        activeDocId,
        annotations: s.annotations.filter((a) => a.docId !== id),
        bookmarks: s.bookmarks.filter((b) => b.docId !== id),
      };
    }),

  closeAllDocuments: () =>
    set({
      docs: {},
      docOrder: [],
      activeDocId: null,
      currentPages: {},
      annotations: [],
      bookmarks: [],
      navRequest: null,
    }),

  setActiveDoc: (id) => set({ activeDocId: id }),

  setCurrentPage: (id, page) =>
    set((s) => {
      if (s.currentPages[id] === page) return s;
      return { currentPages: { ...s.currentPages, [id]: page } };
    }),

  goToPage: (page) => {
    const { activeDocId, docs } = get();
    if (!activeDocId) return;
    const doc = docs[activeDocId];
    if (!doc || doc.pageCount <= 0) return;
    const p = Math.max(1, Math.min(Math.round(page), doc.pageCount));
    set((s) => ({
      currentPages: { ...s.currentPages, [activeDocId]: p },
      navRequest: {
        page: p,
        token: (s.navRequest?.token ?? 0) + 1,
        docId: activeDocId,
      },
    }));
  },

  clearNavRequest: () => set({ navRequest: null }),

  setZoom: (zoom) => set({ zoom: Math.min(8, Math.max(0.05, zoom)) }),
  zoomBy: (factor) =>
    set((s) => ({
      zoom: Math.min(8, Math.max(0.05, s.zoom * factor)),
      fitMode: "none",
    })),
  setFitMode: (mode) => set({ fitMode: mode }),
  setRotation: (rotation) =>
    set({ rotation: (((rotation % 360) + 360) % 360) as 0 | 90 | 180 | 270 }),
  rotateBy: (deg) =>
    set((s) => ({
      rotation: ((((s.rotation + deg) % 360) + 360) % 360) as
        | 0
        | 90
        | 180
        | 270,
    })),
  toggleInverted: () => set((s) => ({ inverted: !s.inverted })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSidebarTab: (tab) => set({ sidebarTab: tab, sidebarOpen: true }),
  setAnnotTool: (tool) => set({ annotTool: tool }),
  setAnnotColor: (color) => set({ annotColor: color }),

  addAnnotation: (a) => set((s) => ({ annotations: [...s.annotations, a] })),
  removeAnnotation: (id) =>
    set((s) => ({ annotations: s.annotations.filter((a) => a.id !== id) })),
  clearAnnotations: (docId) =>
    set((s) => ({
      annotations: s.annotations.filter((a) => a.docId !== docId),
    })),

  addBookmark: (b) => set((s) => ({ bookmarks: [...s.bookmarks, b] })),
  removeBookmark: (id) =>
    set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.id !== id) })),
}));
