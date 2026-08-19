import type { OpenResult, RenderRequestOptions, RenderResult } from "./types";

export const MAX_RENDER_PIXELS = 16_000_000;

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<
  number,
  { resolve: (value: unknown) => void; reject: (error: Error) => void }
>();

function ensureWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./pdfium.worker.ts", import.meta.url), {
    type: "module",
  });
  w.onmessage = (e: MessageEvent) => {
    const msg = e.data;
    const p = pending.get(msg.requestId);
    if (!p) return;
    pending.delete(msg.requestId);
    if (msg.ok) p.resolve(msg.result);
    else p.reject(new Error(msg.error ?? "PDF engine error"));
  };
  w.onerror = () => {
    const err = new Error("PDF worker crashed");
    for (const [, p] of pending) p.reject(err);
    pending.clear();
    worker = null;
  };
  worker = w;
  return w;
}

function request<T>(payload: Record<string, unknown>): Promise<T> {
  const w = ensureWorker();
  const requestId = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(requestId, {
      resolve: resolve as (value: unknown) => void,
      reject,
    });
    w.postMessage({ requestId, ...payload });
  });
}

export const engineClient = {
  open(id: string, blob: Blob): Promise<OpenResult> {
    return request<OpenResult>({ type: "open", id, blob });
  },
  render(
    id: string,
    page: number,
    opts: RenderRequestOptions,
  ): Promise<RenderResult> {
    return request<RenderResult>({ type: "render", id, page, opts });
  },
  text(id: string, page: number): Promise<string> {
    return request<string>({ type: "text", id, page });
  },
  close(id: string): Promise<void> {
    return request<void>({ type: "close", id });
  },
  dispose(): Promise<void> {
    return request<void>({ type: "dispose" });
  },
};
