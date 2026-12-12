import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

export async function structuredPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setTitle("Quarterly Report");
  doc.setAuthor("Ada Lovelace");
  doc.setCreationDate(new Date("2024-06-01T00:00:00Z"));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([612, 792]);
  const draw = (text: string, x: number, y: number, size: number, useBold = false) => {
    page.drawText(text, { x, y, size, font: useBold ? bold : font, color: rgb(0, 0, 0) });
  };

  draw("Revenue Summary", 72, 740, 24, true);
  draw("Alpha beta gamma delta.", 72, 700, 12);
  draw("Epsilon zeta eta theta.", 72, 684, 12);
  draw("This paragraph stands alone after a larger gap.", 72, 640, 12);
  draw("Item", 72, 600, 12, true);
  draw("Qty", 240, 600, 12, true);
  draw("Price", 380, 600, 12, true);
  draw("Apples", 72, 580, 12);
  draw("2", 240, 580, 12);
  draw("1.50", 380, 580, 12);
  draw("Pears", 72, 560, 12);
  draw("4", 240, 560, 12);
  draw("2.00", 380, 560, 12);
  draw("- Fresh fruit", 72, 520, 12);
  draw("- Dried fruit", 72, 502, 12);
  return Buffer.from(await doc.save());
}

export async function multiPagePdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage([612, 792]);
  first.drawText("Page one body is long enough.", {
    x: 72,
    y: 720,
    size: 12,
    font,
    color: rgb(0, 0, 0),
  });
  const second = doc.addPage([612, 792]);
  second.drawText("Page two body is different.", {
    x: 72,
    y: 720,
    size: 12,
    font,
    color: rgb(0, 0, 0),
  });
  return Buffer.from(await doc.save());
}

export async function blankPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]);
  return Buffer.from(await doc.save());
}

export async function scannedPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(TINY_PNG);
  const page = doc.addPage([612, 792]);
  page.drawImage(image, { x: 72, y: 200, width: 400, height: 400 });
  return Buffer.from(await doc.save());
}

export async function mixedPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const image = await doc.embedPng(TINY_PNG);
  const digital = doc.addPage([612, 792]);
  digital.drawText("This digital page has enough extracted text.", {
    x: 72,
    y: 720,
    size: 12,
    font,
    color: rgb(0, 0, 0),
  });
  const scanned = doc.addPage([612, 792]);
  scanned.drawImage(image, { x: 72, y: 200, width: 400, height: 400 });
  return Buffer.from(await doc.save());
}

export function corruptedPdf(): Buffer {
  return Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
}
