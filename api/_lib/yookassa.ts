/**
 * YooKassa API helpers (server-only).
 * Secret key must never be exposed to the browser.
 */

export const FULL_ACCESS_PRODUCT = {
  id: 'full_access',
  amount: '299.00',
  currency: 'RUB',
  description: 'Полный доступ — Золотой Детектор',
} as const;

export type YooPaymentStatus =
  | 'pending'
  | 'waiting_for_capture'
  | 'succeeded'
  | 'canceled';

export interface YooPayment {
  id: string;
  status: YooPaymentStatus;
  paid: boolean;
  amount: { value: string; currency: string };
  confirmation?: {
    type: string;
    confirmation_url?: string;
    confirmation_token?: string;
  };
  metadata?: Record<string, string>;
  description?: string;
}

function getCredentials() {
  const shopId = process.env.YOOKASSA_SHOP_ID;
  const secretKey = process.env.YOOKASSA_SECRET_KEY;

  if (!shopId || !secretKey) {
    throw new Error('YooKassa is not configured (YOOKASSA_SHOP_ID / YOOKASSA_SECRET_KEY)');
  }

  return { shopId, secretKey };
}

function authHeader(shopId: string, secretKey: string): string {
  const token = Buffer.from(`${shopId}:${secretKey}`).toString('base64');
  return `Basic ${token}`;
}

async function yooFetch(path: string, init: RequestInit & { idempotenceKey?: string } = {}) {
  const { shopId, secretKey } = getCredentials();
  const { idempotenceKey, headers, ...rest } = init;

  const response = await fetch(`https://api.yookassa.ru/v3${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader(shopId, secretKey),
      ...(idempotenceKey ? { 'Idempotence-Key': idempotenceKey } : {}),
      ...(headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      (data && (data.description || data.message)) ||
      `YooKassa error ${response.status}`;
    const error = new Error(message) as Error & { status?: number; details?: unknown };
    error.status = response.status;
    error.details = data;
    throw error;
  }

  return data as YooPayment;
}

export function isYooConfigured(): boolean {
  return Boolean(process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY);
}

export async function createRedirectPayment(params: {
  returnUrl: string;
  metadata?: Record<string, string>;
}): Promise<YooPayment> {
  return yooFetch('/payments', {
    method: 'POST',
    idempotenceKey: crypto.randomUUID(),
    body: JSON.stringify({
      amount: {
        value: FULL_ACCESS_PRODUCT.amount,
        currency: FULL_ACCESS_PRODUCT.currency,
      },
      confirmation: {
        type: 'redirect',
        return_url: params.returnUrl,
      },
      capture: true,
      description: FULL_ACCESS_PRODUCT.description,
      metadata: {
        product: FULL_ACCESS_PRODUCT.id,
        ...(params.metadata || {}),
      },
    }),
  });
}

export async function getPayment(paymentId: string): Promise<YooPayment> {
  return yooFetch(`/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
  });
}

export function isFullAccessPayment(payment: YooPayment): boolean {
  const product = payment.metadata?.product;
  const amountOk = payment.amount?.value === FULL_ACCESS_PRODUCT.amount;
  const currencyOk = payment.amount?.currency === FULL_ACCESS_PRODUCT.currency;
  return (!product || product === FULL_ACCESS_PRODUCT.id) && amountOk && currencyOk;
}
