import { readFileSync } from 'fs';
import { join } from 'path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, degrees, type PDFFont, type PDFPage } from 'pdf-lib';

export type CertificatePdfInput = {
  recipientName: string;
  score: number;
  total: number;
  certificateNumber: string;
  issuedAt: Date;
};

// Modern SPbGU × game palette (Figma-style)
const navy = rgb(0.0, 0.12, 0.28);
const navyDeep = rgb(0.02, 0.08, 0.2);
const softBlue = rgb(0.9, 0.93, 0.97);
const purple = rgb(0.55, 0.18, 0.88); // #8C2EE0
const gold = rgb(0.95, 0.7, 0.18); // #F2B22E
const goldDark = rgb(0.72, 0.48, 0.08);
const ink = rgb(0.1, 0.12, 0.2);
const muted = rgb(0.4, 0.43, 0.52);
const paper = rgb(0.995, 0.99, 0.98);
const white = rgb(1, 1, 1);

function loadFont(fileName: string): Uint8Array {
  const candidates = [
    join(process.cwd(), 'api/_lib/fonts', fileName),
    join(__dirname, 'fonts', fileName),
  ];
  for (const path of candidates) {
    try {
      return new Uint8Array(readFileSync(path));
    } catch {
      // try next
    }
  }
  throw new Error(`Не найден шрифт ${fileName}`);
}

function formatRuDate(date: Date): string {
  return date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function drawCentered(
  page: PDFPage,
  font: PDFFont,
  text: string,
  y: number,
  size: number,
  color = ink
) {
  const { width } = page.getSize();
  const tw = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: width / 2 - tw / 2, y, size, font, color });
}

function drawCorner(page: PDFPage, x: number, y: number, flipX: boolean, flipY: boolean) {
  const len = 32;
  const t = 2.4;
  const dx = flipX ? -1 : 1;
  const dy = flipY ? -1 : 1;
  page.drawRectangle({
    x: flipX ? x - len : x,
    y: flipY ? y - t : y,
    width: len,
    height: t,
    color: gold,
  });
  page.drawRectangle({
    x: flipX ? x - t : x,
    y: flipY ? y - len : y,
    width: t,
    height: len,
    color: gold,
  });
  page.drawCircle({
    x: x + dx * 5,
    y: y + dy * 5,
    size: 3.2,
    color: purple,
  });
}

function drawSeal(page: PDFPage, cx: number, cy: number) {
  // Outer gold medallion
  page.drawCircle({ x: cx, y: cy, size: 42, color: gold, borderColor: goldDark, borderWidth: 1.5 });
  page.drawCircle({ x: cx, y: cy, size: 36, color: softBlue, borderColor: navy, borderWidth: 1.2 });
  page.drawCircle({ x: cx, y: cy, size: 30, borderColor: purple, borderWidth: 1.8 });
  // Magnifier
  page.drawCircle({ x: cx - 2, y: cy + 5, size: 12, borderColor: navy, borderWidth: 2.4 });
  page.drawRectangle({
    x: cx + 6,
    y: cy - 14,
    width: 14,
    height: 2.6,
    color: navy,
    rotate: degrees(-42),
  });
  // Ribbon tails
  page.drawRectangle({ x: cx - 14, y: cy - 58, width: 10, height: 22, color: purple, rotate: degrees(12) });
  page.drawRectangle({ x: cx + 4, y: cy - 58, width: 10, height: 22, color: purple, rotate: degrees(-12) });
  page.drawRectangle({ x: cx - 14, y: cy - 58, width: 10, height: 22, color: gold, rotate: degrees(12) });
}

function drawDiamondDivider(page: PDFPage, cy: number) {
  const { width } = page.getSize();
  const mid = width / 2;
  page.drawRectangle({ x: mid - 110, y: cy, width: 90, height: 1.4, color: gold });
  page.drawRectangle({ x: mid + 20, y: cy, width: 90, height: 1.4, color: gold });
  // Diamond
  page.drawRectangle({
    x: mid - 5,
    y: cy - 3.5,
    width: 10,
    height: 10,
    color: gold,
    rotate: degrees(45),
  });
}

export async function buildCertificatePdf(input: CertificatePdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);

  const fontRegular = await pdf.embedFont(loadFont('NotoSans-Regular.ttf'), { subset: true });
  let fontBold = fontRegular;
  try {
    fontBold = await pdf.embedFont(loadFont('NotoSans-Bold.ttf'), { subset: true });
  } catch {
    // Bold optional
  }

  const page = pdf.addPage([842, 595]); // landscape A4
  const { width, height } = page.getSize();

  // Paper
  page.drawRectangle({ x: 0, y: 0, width, height, color: paper });

  // Soft top wash
  page.drawRectangle({ x: 0, y: height - 100, width, height: 100, color: softBlue });

  // Footer bar
  page.drawRectangle({ x: 0, y: 0, width, height: 48, color: navyDeep });

  // Outer navy frame
  page.drawRectangle({
    x: 20,
    y: 56,
    width: width - 40,
    height: height - 76,
    borderColor: navy,
    borderWidth: 2.2,
  });
  // Inner gold frame
  page.drawRectangle({
    x: 30,
    y: 66,
    width: width - 60,
    height: height - 96,
    borderColor: gold,
    borderWidth: 1.3,
  });

  drawCorner(page, 44, height - 44, false, true);
  drawCorner(page, width - 44, height - 44, true, true);
  drawCorner(page, 44, 78, false, false);
  drawCorner(page, width - 44, 78, true, false);

  // Header partners
  drawCentered(page, fontBold, 'СПбГУ  ·  BehaviourTech', height - 52, 11, navy);
  drawCentered(
    page,
    fontRegular,
    'Санкт-Петербургский государственный университет',
    height - 70,
    9,
    muted
  );

  // Brand title
  drawCentered(page, fontBold, 'ЗОЛОТОЙ ДЕТЕКТОР', height - 118, 30, purple);
  drawDiamondDivider(page, height - 136);

  drawCentered(page, fontRegular, 'Сертификат о прохождении образовательной игры', height - 162, 13, ink);
  drawCentered(page, fontRegular, 'по защите от финансового мошенничества', height - 182, 11, muted);

  // Seal
  drawSeal(page, width - 118, height / 2 + 8);

  // Body
  drawCentered(page, fontRegular, 'Настоящим подтверждается, что', height - 220, 12, muted);
  drawCentered(page, fontBold, input.recipientName, height - 268, 30, navy);

  const nameWidth = fontBold.widthOfTextAtSize(input.recipientName, 30);
  page.drawRectangle({
    x: width / 2 - nameWidth / 2 - 10,
    y: height - 280,
    width: nameWidth + 20,
    height: 2,
    color: gold,
  });

  drawCentered(
    page,
    fontRegular,
    'успешно завершил(а) обучение и прошёл(а) финальный тест',
    height - 312,
    12,
    ink
  );

  // Score pill
  const scoreLabel = `${input.score} из ${input.total}`;
  const scoreW = Math.max(fontBold.widthOfTextAtSize(scoreLabel, 13) + 36, 96);
  const scoreX = width / 2 - scoreW / 2;
  const scoreY = height - 358;
  page.drawRectangle({
    x: scoreX,
    y: scoreY,
    width: scoreW,
    height: 28,
    color: white,
    borderColor: purple,
    borderWidth: 1.8,
  });
  drawCentered(page, fontBold, scoreLabel, scoreY + 8, 13, purple);

  drawCentered(page, fontRegular, `Дата выдачи: ${formatRuDate(input.issuedAt)}`, height - 390, 10, muted);
  drawCentered(page, fontRegular, `№ ${input.certificateNumber}`, height - 408, 10, muted);

  // Footer
  drawCentered(
    page,
    fontRegular,
    'СПбГУ  ·  Образовательная игра «Золотой Детектор»  ·  BehaviourTech',
    18,
    9,
    white
  );

  return pdf.save();
}
