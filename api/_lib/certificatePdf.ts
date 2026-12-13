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

// Palette: SPbGU academic blue + game purple/gold
const spbguBlue = rgb(0.0, 0.2, 0.45);
const spbguBlueSoft = rgb(0.85, 0.9, 0.96);
const gamePurple = rgb(0.58, 0.2, 0.92); // #9333EA
const gameGold = rgb(0.96, 0.62, 0.04); // #F59E0B
const goldDark = rgb(0.72, 0.45, 0.05);
const ink = rgb(0.12, 0.14, 0.22);
const muted = rgb(0.35, 0.38, 0.48);
const paper = rgb(0.99, 0.98, 0.96);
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

function drawCornerOrnament(page: PDFPage, x: number, y: number, flipX: boolean, flipY: boolean) {
  const len = 28;
  const thick = 2.2;
  const dx = flipX ? -1 : 1;
  const dy = flipY ? -1 : 1;
  page.drawRectangle({
    x: flipX ? x - len : x,
    y: flipY ? y - thick : y,
    width: len,
    height: thick,
    color: gameGold,
  });
  page.drawRectangle({
    x: flipX ? x - thick : x,
    y: flipY ? y - len : y,
    width: thick,
    height: len,
    color: gameGold,
  });
  page.drawCircle({
    x: x + dx * 4,
    y: y + dy * 4,
    size: 2.5,
    color: gamePurple,
  });
}

function drawDetectorSeal(page: PDFPage, cx: number, cy: number) {
  page.drawCircle({ x: cx, y: cy, size: 38, color: spbguBlueSoft, borderColor: gameGold, borderWidth: 2.5 });
  page.drawCircle({ x: cx, y: cy, size: 30, borderColor: gamePurple, borderWidth: 1.5 });
  // Magnifying-glass stylized mark
  page.drawCircle({ x: cx - 3, y: cy + 4, size: 11, borderColor: goldDark, borderWidth: 2.2 });
  page.drawRectangle({
    x: cx + 4,
    y: cy - 14,
    width: 12,
    height: 2.4,
    color: goldDark,
    rotate: degrees(-40),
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

  // Paper + soft university wash at top
  page.drawRectangle({ x: 0, y: 0, width, height, color: paper });
  page.drawRectangle({ x: 0, y: height - 90, width, height: 90, color: spbguBlueSoft });
  page.drawRectangle({ x: 0, y: 0, width, height: 52, color: spbguBlue });

  // Outer academic frame
  page.drawRectangle({
    x: 22,
    y: 22,
    width: width - 44,
    height: height - 44,
    borderColor: spbguBlue,
    borderWidth: 2.5,
  });
  // Inner gold game frame
  page.drawRectangle({
    x: 34,
    y: 34,
    width: width - 68,
    height: height - 68,
    borderColor: gameGold,
    borderWidth: 1.5,
  });

  // Corner ornaments
  drawCornerOrnament(page, 48, height - 48, false, true);
  drawCornerOrnament(page, width - 48, height - 48, true, true);
  drawCornerOrnament(page, 48, 48, false, false);
  drawCornerOrnament(page, width - 48, 48, true, false);

  // Header — SPbGU
  drawCentered(page, fontBold, 'САНКТ-ПЕТЕРБУРГСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ', height - 58, 11, spbguBlue);
  drawCentered(page, fontRegular, 'при поддержке образовательных инициатив BehaviourTech', height - 76, 9, muted);

  // Accent line
  page.drawRectangle({
    x: width / 2 - 120,
    y: height - 92,
    width: 240,
    height: 2,
    color: gameGold,
  });

  // Game brand
  drawCentered(page, fontBold, 'ЗОЛОТОЙ ДЕТЕКТОР', height - 125, 26, gamePurple);
  drawCentered(page, fontRegular, 'Сертификат о прохождении образовательной игры', height - 152, 14, ink);
  drawCentered(
    page,
    fontRegular,
    'по защите от финансового мошенничества',
    height - 172,
    12,
    muted
  );

  // Seal
  drawDetectorSeal(page, width - 110, height / 2 + 10);

  // Body
  drawCentered(page, fontRegular, 'Настоящим подтверждается, что', height - 220, 12, muted);
  drawCentered(page, fontBold, input.recipientName, height - 265, 28, spbguBlue);

  // Underline under name
  const nameWidth = fontBold.widthOfTextAtSize(input.recipientName, 28);
  page.drawRectangle({
    x: width / 2 - nameWidth / 2 - 8,
    y: height - 278,
    width: nameWidth + 16,
    height: 1.5,
    color: gameGold,
  });

  drawCentered(
    page,
    fontRegular,
    'успешно завершил(а) обучение и прошёл(а) финальный тест',
    height - 310,
    12,
    ink
  );

  // Score badge
  const scoreLabel = `Результат: ${input.score} из ${input.total}`;
  const scoreW = fontBold.widthOfTextAtSize(scoreLabel, 14) + 28;
  page.drawRectangle({
    x: width / 2 - scoreW / 2,
    y: height - 355,
    width: scoreW,
    height: 28,
    color: white,
    borderColor: gamePurple,
    borderWidth: 1.5,
  });
  drawCentered(page, fontBold, scoreLabel, height - 346, 14, gamePurple);

  drawCentered(page, fontRegular, `Дата выдачи: ${formatRuDate(input.issuedAt)}`, height - 385, 11, muted);
  drawCentered(page, fontRegular, `Номер сертификата: ${input.certificateNumber}`, height - 405, 11, muted);

  // Footer bar text
  drawCentered(
    page,
    fontRegular,
    'СПбГУ  ·  BehaviourTech  ·  Золотой Детектор',
    28,
    9,
    white
  );

  return pdf.save();
}
