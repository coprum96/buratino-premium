import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOptions, sendError, setCors } from '../_lib/http';
import {
  getPayment,
  isFullAccessPayment,
  isYooConfigured,
} from '../_lib/yookassa';

/**
 * GET /api/payment/status?paymentId=...&buyerId=...
 * Verifies payment with YooKassa and returns whether full access should unlock.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (handleOptions(req, res)) return;

  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed');
  }

  if (!isYooConfigured()) {
    return sendError(res, 503, 'ЮKassa не настроена на сервере');
  }

  const paymentId = typeof req.query.paymentId === 'string' ? req.query.paymentId : '';
  const buyerId = typeof req.query.buyerId === 'string' ? req.query.buyerId : '';

  if (!paymentId || paymentId.length > 80) {
    return sendError(res, 400, 'paymentId is required');
  }
  if (!buyerId || buyerId.length > 64) {
    return sendError(res, 400, 'buyerId is required');
  }

  try {
    const payment = await getPayment(paymentId);
    const productOk = isFullAccessPayment(payment);
    const buyerOk = payment.metadata?.buyerId === buyerId;
    const paid =
      payment.status === 'succeeded' &&
      payment.paid === true &&
      productOk &&
      buyerOk;

    return res.status(200).json({
      success: true,
      paymentId: payment.id,
      status: payment.status,
      paid,
      amount: payment.amount,
    });
  } catch (error) {
    console.error('[payment/status]', error);
    return sendError(res, 502, 'Не удалось проверить платёж');
  }
}
