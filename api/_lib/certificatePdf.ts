import { readFileSync } from 'fs';
import { join } from 'path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';

export type CertificatePdfInput = {
  recipientName: string;
  score: number;
  total: number;
  certificateNumber: string;
  issuedAt: Date;
};

function loadFontBytes(): Uint8Array {
  const candidates = [
    join(process.cwd(), 'api/_lib/fonts/NotoSans-Regular.ttf'),
    join(__dirname, 'fonts/NotoSans-Regular.ttf'),
  ];
  for (const path of candidates) {
    try {
      return new Uint8Array(readFileSync(path));
    } catch {
      // try next
    }
  }
  throw new Error('Не найден шрифт NotoSans-Regular.ttf для PDF');
}

function formatRuDate(date: Date): string {
  return date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export async function buildCertificatePdf(input: CertificatePdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(loadFontBytes(), { subset: true });

  const page = pdf.addPage([842, 595]); // landscape A4
  const { width, height } = page.getSize();

  const gold = rgb(0.85, 0.65, 0.15);
  const dark = rgb(0.12, 0.14, 0.22);
  const muted = rgb(0.35, 0.38, 0.48);
  const cream = rgb(0.99, 0.97, 0.92);

  page.drawRectangle({ x: 0, y: 0, width, height, color: cream });
  page.drawRectangle({
    x: 28,
    y: 28,
    width: width - 56,
    height: height - 56,
    borderColor: gold,
    borderWidth: 3,
  });
  page.drawRectangle({
    x: 40,
    y: 40,
    width: width - 80,
    height: height - 80,
    borderColor: gold,
    borderWidth: 1,
  });

  const centerX = width / 2;
  const drawCentered = (text: string, y: number, size: number, color = dark) => {
    const tw = font.widthOfTextAtSize(text, size);
    page.drawText(text, { x: centerX - tw / 2, y, size, font, color });
  };

  drawCentered('ЗОЛОТОЙ ДЕТЕКТОР', height - 110, 28, gold);
  drawCentered('Сертификат о прохождении', height - 155, 20);
  drawCentered('образовательной игры по защите от финансового мошенничества', height - 185, 12, muted);

  drawCentered('Настоящим подтверждается, что', height - 240, 12, muted);
  drawCentered(input.recipientName, height - 285, 26, dark);

  drawCentered(
    `успешно прошёл(а) финальный тест: ${input.score} из ${input.total}`,
    height - 330,
    14
  );
  drawCentered(`Дата выдачи: ${formatRuDate(input.issuedAt)}`, height - 365, 12, muted);
  drawCentered(`Номер сертификата: ${input.certificateNumber}`, height - 395, 12, muted);

  drawCentered('BehaviourTech · при поддержке СПбГУ', 70, 10, muted);

  return pdf.save();
}
