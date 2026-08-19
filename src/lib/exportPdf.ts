import { PDFDocument, rgb } from "pdf-lib";
import type { Annotation } from "../store/viewerStore";

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return [1, 1, 1];
  return [
    parseInt(m[1], 16) / 255,
    parseInt(m[2], 16) / 255,
    parseInt(m[3], 16) / 255,
  ];
}

export async function exportAnnotatedPdf(
  blob: Blob,
  annotations: Annotation[],
): Promise<Uint8Array> {
  const bytes = await blob.arrayBuffer();
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });

  for (const ann of annotations) {
    const page = pdf.getPage(ann.page - 1);
    if (!page) continue;
    const pageH = page.getHeight();
    const toPdfY = (y: number, h: number) => pageH - y - h;
    const [r, g, b] = hexToRgb(ann.color);
    const color = rgb(r, g, b);

    if (ann.type === "pen" && ann.points && ann.points.length >= 4) {
      for (let i = 2; i < ann.points.length; i += 2) {
        page.drawLine({
          start: { x: ann.points[i - 2], y: toPdfY(ann.points[i - 1], 0) },
          end: { x: ann.points[i], y: toPdfY(ann.points[i + 1], 0) },
          thickness: 2,
          color,
          opacity: ann.opacity,
        });
      }
    } else if (ann.type === "highlight") {
      page.drawRectangle({
        x: ann.x,
        y: toPdfY(ann.y, ann.height),
        width: ann.width,
        height: ann.height,
        color,
        opacity: ann.opacity,
      });
    } else if (ann.type === "rect") {
      page.drawRectangle({
        x: ann.x,
        y: toPdfY(ann.y, ann.height),
        width: ann.width,
        height: ann.height,
        borderColor: color,
        borderWidth: 2,
      });
    }
  }

  return pdf.save();
}
