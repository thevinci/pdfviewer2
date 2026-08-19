import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { createEngine } from "clawpdf";

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
for (let i = 1; i <= 20; i++) {
  const page = pdf.addPage([612, 792]);
  page.drawText(`Page ${i}`, {
    x: 50,
    y: 750,
    size: 32,
    font,
    color: rgb(0, 0, 0),
  });
  page.drawRectangle({
    x: 50,
    y: 600,
    width: 200,
    height: 100,
    borderColor: rgb(1, 0, 0),
    borderWidth: 2,
  });
}
const bytes = await pdf.save();

const engine = await createEngine({ maxRenderPixels: 16_000_000 });
const doc = await engine.open(bytes);
console.log("pageCount:", doc.pageCount);
const p1 = doc.page(1);
console.log("page1:", p1.width, p1.height, "rotation:", p1.rotation);

const r = p1.render({ width: 200, background: "white" });
console.log(
  "render width=200 ->",
  r.width,
  "x",
  r.height,
  "rgba bytes:",
  r.rgba.byteLength,
);

const r90 = p1.render({ width: 300, rotate: 90, background: "white" });
console.log("render width=300 rotate=90 ->", r90.width, "x", r90.height);

const t = doc.page(3).text();
console.log("page3 text includes 'Page 3':", t.includes("Page 3"));

doc.destroy();
await engine.destroy();
console.log("SMOKE OK");
