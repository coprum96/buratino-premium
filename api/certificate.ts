import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resend } from 'resend';
import { buildCertificatePdf } from './_lib/certificatePdf';
import { handleOptions, readJsonBody, sendError, setCors } from './_lib/http';
import { extractBearer, requireUser } from './_lib/supabaseAdmin';

const PASS_THRESHOLD = 8;
const TOTAL_QUESTIONS = 10;

type CertificateRow = {
  id: string;
  user_id: string;
  recipient_name: string;
  score: number;
  certificate_number: string;
  issued_at: string;
};

function makeCertificateNumber(userId: string): string {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const short = userId.replace(/-/g, '').slice(0, 8).toUpperCase();
  return `GD-${day}-${short}`;
}

function readPostScore(progress: {
  post_test_score?: number | null;
  test_results?: Record<string, unknown> | null;
}): number {
  const fromColumn = Number(progress.post_test_score ?? 0);
  const tr = progress.test_results || {};
  const post = (tr.post || tr.postTest || tr.final) as
    | { score?: number; total?: number }
    | number
    | undefined;

  let fromJson = 0;
  if (typeof post === 'number') fromJson = post;
  else if (post && typeof post.score === 'number') fromJson = post.score;

  return Math.max(fromColumn, fromJson);
}

async function sendPdfEmail(opts: {
  to: string;
  recipientName: string;
  certificateNumber: string;
  pdfBytes: Uint8Array;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from =
    process.env.RESEND_FROM_EMAIL ||
    process.env.RESEND_FROM ||
    'Золотой Детектор <behecon.spbu@spbu.ru>';
  if (!apiKey) {
    throw Object.assign(
      new Error('Отправка почты не настроена (RESEND_API_KEY)'),
      { status: 503 }
    );
  }

  const resend = new Resend(apiKey);

  const { error } = await resend.emails.send({
    from,
    replyTo: 'behecon.spbu@spbu.ru',
    to: opts.to,
    subject: 'Сертификат «Золотой Детектор»',
    html: `
      <p>Здравствуйте${opts.recipientName ? `, ${opts.recipientName}` : ''}!</p>
      <p>Во вложении — ваш сертификат о прохождении игры «Золотой Детектор».</p>
      <p>Номер: <strong>${opts.certificateNumber}</strong></p>
      <p>Письмо отправлено от BehaviourTech / СПбГУ (behecon.spbu@spbu.ru).</p>
    `,
    attachments: [
      {
        filename: `golden-detector-${opts.certificateNumber}.pdf`,
        content: Buffer.from(opts.pdfBytes),
      },
    ],
  });

  if (error) {
    throw Object.assign(new Error(error.message || 'Resend не отправил письмо'), {
      status: 502,
    });
  }
}

/**
 * POST /api/certificate
 * Body: { email: string, recipientName?: string }
 * Header: Authorization: Bearer <supabase access token>
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (handleOptions(req, res)) return;

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const token = extractBearer(req.headers.authorization);
    if (!token) {
      return sendError(res, 401, 'Войдите по email, чтобы получить сертификат');
    }

    const body = readJsonBody<{ email?: string; recipientName?: string }>(req);
    const email = (body.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendError(res, 400, 'Укажите корректный email для отправки PDF');
    }

    const { supabase, user } = await requireUser(token);

    const { data: progress, error: progressError } = await supabase
      .from('progress')
      .select('post_test_score, test_results')
      .eq('user_id', user.id)
      .maybeSingle();

    if (progressError) {
      return sendError(res, 500, progressError.message);
    }

    const score = progress ? readPostScore(progress) : 0;
    if (score < PASS_THRESHOLD) {
      return sendError(
        res,
        403,
        `Сертификат доступен при результате финального теста от ${PASS_THRESHOLD} из ${TOTAL_QUESTIONS}. Сейчас: ${score}/${TOTAL_QUESTIONS}.`
      );
    }

    const { data: existing, error: existingError } = await supabase
      .from('certificates')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (existingError) {
      return sendError(res, 500, existingError.message);
    }

    let certificate = existing as CertificateRow | null;
    const requestedName = (body.recipientName || '').trim();

    if (!certificate) {
      const recipientName =
        requestedName ||
        user.user_metadata?.full_name ||
        user.email?.split('@')[0] ||
        'Участник';
      const certificateNumber = makeCertificateNumber(user.id);

      const { data: inserted, error: insertError } = await supabase
        .from('certificates')
        .insert({
          user_id: user.id,
          recipient_name: recipientName,
          score,
          certificate_number: certificateNumber,
        })
        .select('*')
        .single();

      if (insertError) {
        // Race: another request inserted first
        if (insertError.code === '23505') {
          const { data: again } = await supabase
            .from('certificates')
            .select('*')
            .eq('user_id', user.id)
            .maybeSingle();
          certificate = again as CertificateRow | null;
        } else {
          return sendError(res, 500, insertError.message);
        }
      } else {
        certificate = inserted as CertificateRow;
      }
    }

    if (!certificate) {
      return sendError(res, 500, 'Не удалось создать или найти сертификат');
    }

    const pdfBytes = await buildCertificatePdf({
      recipientName: certificate.recipient_name,
      score: certificate.score,
      total: TOTAL_QUESTIONS,
      certificateNumber: certificate.certificate_number,
      issuedAt: new Date(certificate.issued_at),
    });

    await sendPdfEmail({
      to: email,
      recipientName: certificate.recipient_name,
      certificateNumber: certificate.certificate_number,
      pdfBytes,
    });

    setCors(res);
    return res.status(200).json({
      success: true,
      reused: Boolean(existing),
      certificateNumber: certificate.certificate_number,
      score: certificate.score,
      issuedAt: certificate.issued_at,
      recipientName: certificate.recipient_name,
    });
  } catch (error) {
    const err = error as Error & { status?: number };
    console.error('[certificate]', err);
    return sendError(res, err.status || 500, err.message || 'Ошибка выдачи сертификата');
  }
}
