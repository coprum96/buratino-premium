// Access Control Utilities for Game Monetization

export type AccessStatus = 'free' | 'locked' | 'promo' | 'paid';

export const FULL_ACCESS_PRICE_RUB = 299;
export const FULL_ACCESS_PRICE_LABEL = `${FULL_ACCESS_PRICE_RUB} ₽`;

const ACCESS_STORAGE_KEY = 'gd_access_v1';
const BUYER_ID_KEY = 'gd_buyer_id';
const PENDING_PAYMENT_KEY = 'gd_pending_payment_id';
const PENDING_LEVEL_KEY = 'gd_pending_level';

const PENDING_PROMO_KEY = 'gd_pending_promo';
const PENDING_PAID_KEY = 'gd_pending_paid_bind';

/**
 * Client-side shape check only. Real validation is server-side (Supabase RPC).
 */
export function normalizePromoCode(code: string): string {
  return code.toLowerCase().trim();
}

export function rememberPendingPromo(code: string): void {
  try {
    localStorage.setItem(PENDING_PROMO_KEY, normalizePromoCode(code));
  } catch {
    // ignore
  }
}

export function peekPendingPromo(): string | null {
  try {
    return localStorage.getItem(PENDING_PROMO_KEY);
  } catch {
    return null;
  }
}

export function clearPendingPromo(): void {
  try {
    localStorage.removeItem(PENDING_PROMO_KEY);
  } catch {
    // ignore
  }
}

/** Store verified payment id to re-check before binding paid access to an account. */
export function rememberPendingPaidBind(paymentId: string): void {
  try {
    localStorage.setItem(PENDING_PAID_KEY, paymentId);
  } catch {
    // ignore
  }
}

export function peekPendingPaidBind(): string | null {
  try {
    return localStorage.getItem(PENDING_PAID_KEY);
  } catch {
    return null;
  }
}

export function clearPendingPaidBind(): void {
  try {
    localStorage.removeItem(PENDING_PAID_KEY);
  } catch {
    // ignore
  }
}

/**
 * Проверяет, доступен ли уровень пользователю
 */
export function canAccessLevel(levelId: number, accessStatus: AccessStatus): boolean {
  const FREE_CHAPTERS_COUNT = 3; // Главы с id: 0, 1, 2

  if (levelId < FREE_CHAPTERS_COUNT) {
    return true;
  }

  return accessStatus === 'promo' || accessStatus === 'paid';
}

/**
 * Определяет, нужно ли показывать paywall
 */
export function shouldShowPaywall(levelId: number, accessStatus: AccessStatus): boolean {
  return !canAccessLevel(levelId, accessStatus);
}

export function loadPersistedAccessStatus(): AccessStatus {
  try {
    const raw = localStorage.getItem(ACCESS_STORAGE_KEY);
    if (!raw) return 'free';
    const data = JSON.parse(raw) as { status?: AccessStatus };
    if (data.status === 'promo' || data.status === 'paid') {
      return data.status;
    }
  } catch {
    // ignore
  }
  return 'free';
}

export function persistAccessStatus(status: AccessStatus): void {
  try {
    if (status === 'promo' || status === 'paid') {
      localStorage.setItem(
        ACCESS_STORAGE_KEY,
        JSON.stringify({ status, at: Date.now() })
      );
    } else {
      localStorage.removeItem(ACCESS_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function getOrCreateBuyerId(): string {
  try {
    const existing = localStorage.getItem(BUYER_ID_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `buyer_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(BUYER_ID_KEY, id);
    return id;
  } catch {
    return `buyer_${Date.now()}`;
  }
}

export function rememberPendingPaymentId(paymentId: string): void {
  try {
    localStorage.setItem(PENDING_PAYMENT_KEY, paymentId);
  } catch {
    // ignore
  }
}

export function peekPendingPaymentId(): string | null {
  try {
    return localStorage.getItem(PENDING_PAYMENT_KEY);
  } catch {
    return null;
  }
}

export function clearPendingPaymentId(): void {
  try {
    localStorage.removeItem(PENDING_PAYMENT_KEY);
  } catch {
    // ignore
  }
}

export function persistPendingLevel(level: number | null): void {
  try {
    if (level === null) {
      localStorage.removeItem(PENDING_LEVEL_KEY);
      return;
    }
    localStorage.setItem(PENDING_LEVEL_KEY, String(level));
  } catch {
    // ignore
  }
}

export function loadPendingLevel(): number | null {
  try {
    const raw = localStorage.getItem(PENDING_LEVEL_KEY);
    if (raw === null) return null;
    const level = Number(raw);
    return Number.isFinite(level) ? level : null;
  } catch {
    return null;
  }
}

function paymentApiBase(): string {
  // Same-origin /api on Vercel + Vite dev middleware.
  // Optional override if API is hosted elsewhere.
  const configured = import.meta.env.VITE_PAYMENT_API_URL;
  if (configured) return configured.replace(/\/$/, '');
  return '';
}

/**
 * Creates a YooKassa payment and returns the confirmation URL.
 */
export async function initiatePurchase(): Promise<{
  success: boolean;
  confirmationUrl?: string;
  paymentId?: string;
  error?: string;
}> {
  try {
    const buyerId = getOrCreateBuyerId();
    const returnUrl = `${window.location.origin}/?payment=return`;

    const response = await fetch(`${paymentApiBase()}/api/payment/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnUrl, buyerId }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success || !data.confirmationUrl) {
      return {
        success: false,
        error: data.error || 'Не удалось создать платёж',
      };
    }

    if (data.paymentId) {
      rememberPendingPaymentId(data.paymentId);
    }

    return {
      success: true,
      confirmationUrl: data.confirmationUrl as string,
      paymentId: data.paymentId as string | undefined,
    };
  } catch (error) {
    console.error('Payment error:', error);
    return {
      success: false,
      error: 'Нет связи с сервером оплаты. Попробуйте позже.',
    };
  }
}

/**
 * Verifies a payment with the server (YooKassa source of truth).
 */
export async function verifyPayment(paymentId: string): Promise<{
  success: boolean;
  paid: boolean;
  status?: string;
  error?: string;
}> {
  try {
    const buyerId = getOrCreateBuyerId();
    const response = await fetch(
      `${paymentApiBase()}/api/payment/status?paymentId=${encodeURIComponent(paymentId)}&buyerId=${encodeURIComponent(buyerId)}`
    );
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
      return {
        success: false,
        paid: false,
        error: data.error || 'Не удалось проверить оплату',
      };
    }

    return {
      success: true,
      paid: Boolean(data.paid),
      status: data.status as string | undefined,
    };
  } catch (error) {
    console.error('Payment verify error:', error);
    return {
      success: false,
      paid: false,
      error: 'Нет связи с сервером оплаты',
    };
  }
}
