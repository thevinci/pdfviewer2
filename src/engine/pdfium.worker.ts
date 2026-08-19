import { createEngine } from "clawpdf/browser";
import type { PdfDocument, PdfEngine } from "clawpdf/browser";
import type { OpenResult, PageInfo, RenderRequestOptions } from "./types";

const MAX_RENDER_PIXELS = 16_000_000;

const ctx = self as unknown as {
  postMessage: (message: unknown) => void;
  onmessage: ((event: MessageEvent) => void) | null;
};

let engine: PdfEngine | null = null;
let enginePromise: Promise<PdfEngine> | null = null;
let openQueue: Promise<void> = Promise.resolve();
const docs = new Map<string, PdfDocument>();

function getEngine(): Promise<PdfEngine> {
  if (engine) return Promise.resolve(engine);
  if (!enginePromise) {
    enginePromise = createEngine({ maxRenderPixels: MAX_RENDER_PIXELS })
      .then((eng) => {
        engine = eng;
        enginePromise = null;
        return eng;
      })
      .catch((err) => {
        enginePromise = null;
        throw err;
      });
  }
  return enginePromise;
}

/** Opens documents one at a time so PDFium is never asked to parse many
 *  documents concurrently (which can exhaust memory or race its internals). */
function enqueueOpen(msg: Message): Promise<OpenResult> {
  const task = openQueue.then(async (): Promise<OpenResult> => {
    const eng = await getEngine();
    const doc = await eng.open(msg.blob as Blob);
    docs.set(msg.id as string, doc);
    const pages: PageInfo[] = [];
    for (let i = 1; i <= doc.pageCount; i++) {
      const p = doc.page(i);
      pages.push({
        width: p.width,
        height: p.height,
        rotation: p.rotation,
      });
    }
    return { pageCount: doc.pageCount, pages };
  });
  openQueue = task.then(
    () => {},
    () => {},
  );
  return task;
}

function respond(
  requestId: number,
  ok: boolean,
  result?: unknown,
  error?: string,
) {
  ctx.postMessage({ requestId, ok, result, error });
}

interface Message {
  requestId: number;
  type: string;
  id?: string;
  blob?: Blob;
  page?: number;
  opts?: RenderRequestOptions;
}

ctx.onmessage = async (event: MessageEvent) => {
  const msg = event.data as Message;
  try {
    switch (msg.type) {
      case "open": {
        const result = await enqueueOpen(msg);
        respond(msg.requestId, true, result);
        break;
      }
      case "render": {
        const doc = docs.get(msg.id as string);
        if (!doc) throw new Error("Document not open");
        const res = doc.page(msg.page as number).render(msg.opts);
        respond(msg.requestId, true, res);
        break;
      }
      case "text": {
        const doc = docs.get(msg.id as string);
        if (!doc) throw new Error("Document not open");
        respond(msg.requestId, true, doc.page(msg.page as number).text());
        break;
      }
      case "close": {
        const doc = docs.get(msg.id as string);
        if (doc) {
          doc.destroy();
          docs.delete(msg.id as string);
        }
        respond(msg.requestId, true);
        break;
      }
      case "dispose": {
        for (const d of docs.values()) {
          try {
            d.destroy();
          } catch {
            // ignore
          }
        }
        docs.clear();
        if (engine) {
          try {
            await engine.destroy();
          } catch {
            // ignore
          }
          engine = null;
          enginePromise = null;
        }
        respond(msg.requestId, true);
        break;
      }
      default:
        respond(msg.requestId, false, undefined, "Unknown request type");
    }
  } catch (err) {
    respond(
      msg.requestId,
      false,
      undefined,
      err instanceof Error ? err.message : String(err),
    );
  }
};
