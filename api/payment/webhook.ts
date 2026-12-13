import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readJsonBody, sendError, setCors } from '../_lib/http';
import { getPayment, isFullAccessPayment, isYooConfigured } from '../_lib/yookassa';

/**
 * POST /api/payment/webhook
 * YooKassa notification endpoint.
 * We re-fetch the payment from the API (do not trust the payload alone).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);

  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  if (!isYooConfigured()) {
    return sendError(res, 503, 'ЮKassa не настроена');
  }

  try {
    const body = readJsonBody<{
      event?: string;
      object?: { id?: string };
    }>(req);

    const paymentId = body.object?.id;
    if (!paymentId) {
      return sendError(res, 400, 'Invalid notification');
    }

    const payment = await getPayment(paymentId);
    const unlocked =
      body.event === 'payment.succeeded' &&
      payment.status === 'succeeded' &&
      payment.paid &&
      isFullAccessPayment(payment);

    // Unlock is applied client-side via /api/payment/status on return.
    // Webhook is the source of truth for logging / future DB writes.
    console.log('[payment/webhook]', {
      event: body.event,
      paymentId,
      status: payment.status,
      unlocked,
      buyerId: payment.metadata?.buyerId,
    });

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('[payment/webhook]', error);
    // YooKassa retries on non-2xx; return 200 after logging to avoid poison loops
    // only when payload is malformed. On API errors, return 500 for retry.
    return sendError(res, 500, 'Webhook processing failed');
  }
}
