import { writeFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const out = process.argv[2] ?? "/tmp/test.pdf";
const count = Number(process.argv[3] ?? 60);

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

for (let i = 1; i <= count; i++) {
  const page = pdf.addPage([612, 792]);
  page.drawText(`Page ${i}`, {
    x: 50,
    y: 740,
    size: 40,
    font: bold,
    color: rgb(0.1, 0.1, 0.9),
  });
  page.drawText(`This is the content of page ${i}.`, {
    x: 50,
    y: 700,
    size: 16,
    font,
    color: rgb(0, 0, 0),
  });
  page.drawRectangle({
    x: 50,
    y: 600,
    width: 200,
    height: 120,
    borderColor: rgb(0.8, 0.1, 0.1),
    borderWidth: 2,
  });
  page.drawLine({
    start: { x: 50, y: 560 },
    end: { x: 450, y: 560 },
    thickness: 3,
    color: rgb(0.1, 0.6, 0.1),
  });
}

await writeFile(out, await pdf.save());
console.log(`wrote ${count} pages to ${out}`);
