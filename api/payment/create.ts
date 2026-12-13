import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOptions, readJsonBody, sendError, setCors } from '../_lib/http';
import {
  createRedirectPayment,
  FULL_ACCESS_PRODUCT,
  isYooConfigured,
} from '../_lib/yookassa';

function resolveAllowedReturnUrl(
  requested: string | undefined,
  originHeader: string | undefined,
  refererHeader: string | undefined
): string | null {
  const allowedOrigins = new Set<string>();

  const fromEnv = process.env.PAYMENT_RETURN_ORIGINS;
  if (fromEnv) {
    fromEnv.split(',').map((s) => s.trim()).filter(Boolean).forEach((o) => allowedOrigins.add(o));
  }

  if (originHeader) allowedOrigins.add(originHeader);
  if (refererHeader) {
    try {
      allowedOrigins.add(new URL(refererHeader).origin);
    } catch {
      // ignore
    }
  }

  // Local defaults for Vite
  allowedOrigins.add('http://localhost:5173');
  allowedOrigins.add('http://127.0.0.1:5173');

  const candidate =
    requested ||
    (originHeader ? `${originHeader}/?payment=return` : null);

  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    if (!allowedOrigins.has(url.origin)) return null;
    // Force our payment return marker
    url.searchParams.set('payment', 'return');
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * POST /api/payment/create
 * Creates a YooKassa redirect payment for full game access.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (handleOptions(req, res)) return;

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  if (!isYooConfigured()) {
    return sendError(
      res,
      503,
      'Оплата временно недоступна: ЮKassa не настроена на сервере'
    );
  }

  try {
    const body = readJsonBody<{ returnUrl?: string; buyerId?: string }>(req);
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const referer = typeof req.headers.referer === 'string' ? req.headers.referer : undefined;

    const returnUrl = resolveAllowedReturnUrl(body.returnUrl, origin, referer);
    if (!returnUrl) {
      return sendError(res, 400, 'Недопустимый returnUrl');
    }

    const buyerId =
      typeof body.buyerId === 'string' && body.buyerId.trim()
        ? body.buyerId.trim().slice(0, 64)
        : undefined;

    if (!buyerId) {
      return sendError(res, 400, 'buyerId is required');
    }

    const payment = await createRedirectPayment({
      returnUrl,
      metadata: { buyerId },
    });

    const confirmationUrl = payment.confirmation?.confirmation_url;
    if (!confirmationUrl) {
      return sendError(res, 502, 'ЮKassa не вернула ссылку на оплату');
    }

    return res.status(200).json({
      success: true,
      paymentId: payment.id,
      confirmationUrl,
      amount: FULL_ACCESS_PRODUCT.amount,
      currency: FULL_ACCESS_PRODUCT.currency,
    });
  } catch (error) {
    console.error('[payment/create]', error);
    return sendError(res, 502, 'Не удалось создать платёж');
  }
}
