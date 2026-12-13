import type { Plugin, Connect } from 'vite';
import {
  createRedirectPayment,
  FULL_ACCESS_PRODUCT,
  getPayment,
  isFullAccessPayment,
  isYooConfigured,
} from './api/_lib/yookassa';

function readBody(req: Connect.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(
  res: Connect.ServerResponse,
  status: number,
  payload: unknown
) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

/**
 * Local-dev stand-in for Vercel /api/payment/* routes.
 */
export function yookassaApiPlugin(): Plugin {
  return {
    name: 'yookassa-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || '';
        if (!url.startsWith('/api/payment/')) {
          return next();
        }

        try {
          if (url.startsWith('/api/payment/create') && req.method === 'POST') {
            if (!isYooConfigured()) {
              return sendJson(res, 503, {
                success: false,
                error:
                  'Оплата временно недоступна: задайте YOOKASSA_SHOP_ID и YOOKASSA_SECRET_KEY в .env',
              });
            }

            const raw = await readBody(req);
            const body = raw ? JSON.parse(raw) : {};
            const returnUrl =
              body.returnUrl || 'http://localhost:5173/?payment=return';
            const buyerId =
              typeof body.buyerId === 'string' && body.buyerId.trim()
                ? String(body.buyerId).trim().slice(0, 64)
                : '';

            if (!buyerId) {
              return sendJson(res, 400, {
                success: false,
                error: 'buyerId is required',
              });
            }

            const payment = await createRedirectPayment({
              returnUrl,
              metadata: { buyerId },
            });

            const confirmationUrl = payment.confirmation?.confirmation_url;
            if (!confirmationUrl) {
              return sendJson(res, 502, {
                success: false,
                error: 'ЮKassa не вернула ссылку на оплату',
              });
            }

            return sendJson(res, 200, {
              success: true,
              paymentId: payment.id,
              confirmationUrl,
              amount: FULL_ACCESS_PRODUCT.amount,
              currency: FULL_ACCESS_PRODUCT.currency,
            });
          }

          if (url.startsWith('/api/payment/status') && req.method === 'GET') {
            if (!isYooConfigured()) {
              return sendJson(res, 503, {
                success: false,
                error: 'ЮKassa не настроена на сервере',
              });
            }

            const params = new URL(url, 'http://localhost').searchParams;
            const paymentId = params.get('paymentId');
            const buyerId = params.get('buyerId');
            if (!paymentId) {
              return sendJson(res, 400, {
                success: false,
                error: 'paymentId is required',
              });
            }
            if (!buyerId) {
              return sendJson(res, 400, {
                success: false,
                error: 'buyerId is required',
              });
            }

            const payment = await getPayment(paymentId);
            const productOk = isFullAccessPayment(payment);
            const buyerOk = payment.metadata?.buyerId === buyerId;
            const paid =
              payment.status === 'succeeded' &&
              payment.paid === true &&
              productOk &&
              buyerOk;

            return sendJson(res, 200, {
              success: true,
              paymentId: payment.id,
              status: payment.status,
              paid,
              amount: payment.amount,
            });
          }

          if (url.startsWith('/api/payment/webhook') && req.method === 'POST') {
            const raw = await readBody(req);
            console.log('[dev webhook]', raw.slice(0, 500));
            return sendJson(res, 200, { ok: true });
          }

          return sendJson(res, 405, { success: false, error: 'Method not allowed' });
        } catch (error) {
          console.error('[yookassa-api-dev]', error);
          return sendJson(res, 502, {
            success: false,
            error:
              error instanceof Error ? error.message : 'Payment API error',
          });
        }
      });
    },
  };
}
