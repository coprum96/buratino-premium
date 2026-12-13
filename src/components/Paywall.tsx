import { useState } from 'react';
import { FaLock, FaGift, FaCreditCard, FaCheckCircle, FaTimesCircle, FaEnvelope } from 'react-icons/fa';
import {
  FULL_ACCESS_PRICE_LABEL,
  initiatePurchase,
  rememberPendingPromo,
  clearPendingPromo,
} from '../utils/accessControl';
import { requestMagicLink } from '../utils/progressSync';
import { useGameStore } from '../store/gameStore';

interface PaywallProps {
  onClose?: () => void;
  onAccessGranted: (status: 'promo' | 'paid') => void;
}

export function Paywall({ onClose, onAccessGranted }: PaywallProps) {
  const userId = useGameStore((s) => s.userId);
  const [promoCode, setPromoCode] = useState('');
  const [promoError, setPromoError] = useState('');
  const [promoSuccess, setPromoSuccess] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState('');
  const [needsEmail, setNeedsEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [emailStatus, setEmailStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [emailError, setEmailError] = useState('');

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!promoCode.trim()) {
      setPromoError('Введите промокод');
      return;
    }

    setIsActivating(true);
    setPromoError('');

    const result = await useGameStore.getState().activatePromoCode(promoCode);
    setIsActivating(false);

    if (result.success) {
      clearPendingPromo();
      setPromoSuccess(true);
      setTimeout(() => onAccessGranted('promo'), 1600);
      return;
    }

    if (/авторизац|войдите|email/i.test(result.error || '')) {
      rememberPendingPromo(promoCode);
      setNeedsEmail(true);
      setPromoError('Чтобы привязать промокод к аккаунту, введите email — пришлём ссылку для входа.');
      return;
    }

    setPromoError(result.error || 'Неверный промокод');
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setEmailError('Введите email');
      return;
    }

    if (promoCode.trim()) {
      rememberPendingPromo(promoCode);
    }
    setEmailStatus('sending');
    setEmailError('');

    const result = await requestMagicLink(email);
    if (!result.ok) {
      setEmailStatus('error');
      setEmailError(result.error || 'Не удалось отправить ссылку');
      return;
    }

    setEmailStatus('sent');
  };

  const handlePurchase = async () => {
    setIsPurchasing(true);
    setPurchaseError('');

    try {
      const result = await initiatePurchase();

      if (result.success && result.confirmationUrl) {
        window.location.href = result.confirmationUrl;
        return;
      }

      setPurchaseError(
        result.error ||
          'Оплата пока настраивается. Можно открыть доступ промокодом BURATINO или вернуться позже.'
      );
    } catch (error) {
      console.error('Purchase error:', error);
      setPurchaseError('Произошла ошибка. Попробуйте позже или используйте промокод.');
    } finally {
      setIsPurchasing(false);
    }
  };

  if (promoSuccess) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-8">
        <div className="container max-w-2xl mx-auto">
          <div className="glass-card text-center animate-scale-in">
            <div className="text-8xl mb-6 animate-bounce">
              <FaCheckCircle className="text-success mx-auto" />
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold mb-4 text-success">Промокод активирован!</h1>
            <p className="text-xl sm:text-2xl mb-6 opacity-90">
              Все 8 глав разблокированы. Доступ привязан к аккаунту.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 bg-gradient-to-br from-primary via-secondary to-accent">
      <div className="container max-w-3xl mx-auto">
        <div className="glass-card animate-scale-in">
          <div className="text-center mb-8">
            <div className="text-6xl sm:text-7xl mb-4">
              <FaLock className="text-secondary mx-auto animate-float" />
            </div>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-4">Открыть остальные главы</h1>
            <p className="text-lg sm:text-xl opacity-90 max-w-2xl mx-auto">
              <strong>3 главы бесплатно</strong>. Остальные <strong>5 глав</strong> открываются покупкой или
              промокодом.
            </p>
          </div>

          <div className="mb-8 p-6 bg-white/10 rounded-xl">
            <h3 className="text-2xl font-bold mb-4 text-center">Что входит в полный доступ:</h3>
            <ul className="space-y-3 text-base sm:text-lg">
              <li className="flex items-start gap-3">
                <FaCheckCircle className="text-success flex-shrink-0 mt-1" />
                <span>Все 8 глав, мини-игры и финальный тест</span>
              </li>
              <li className="flex items-start gap-3">
                <FaCheckCircle className="text-success flex-shrink-0 mt-1" />
                <span>Сертификат после прохождения</span>
              </li>
              <li className="flex items-start gap-3">
                <FaCheckCircle className="text-success flex-shrink-0 mt-1" />
                <span>Восстановление доступа на другом устройстве через email</span>
              </li>
            </ul>
          </div>

          <div className="mb-8">
            <button
              onClick={handlePurchase}
              disabled={isPurchasing}
              className="btn btn-primary w-full text-xl sm:text-2xl py-4 sm:py-5 flex items-center justify-center gap-3"
            >
              <FaCreditCard className="text-2xl" />
              {isPurchasing ? 'Переход к оплате...' : `Купить доступ — ${FULL_ACCESS_PRICE_LABEL}`}
            </button>
            <p className="text-center mt-3 text-sm opacity-70">
              Кнопка ведёт на реальную оплату (ЮKassa). Если касса ещё не отвечает — используйте промокод.
            </p>
            {purchaseError && (
              <div className="mt-3 flex items-center justify-center gap-2 text-danger text-sm sm:text-base">
                <FaTimesCircle />
                <span>{purchaseError}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 mb-8">
            <div className="flex-1 h-px bg-white/30"></div>
            <span className="text-sm opacity-70">или</span>
            <div className="flex-1 h-px bg-white/30"></div>
          </div>

          <div className="mb-6">
            <h3 className="text-xl font-bold mb-4 text-center flex items-center justify-center gap-2">
              <FaGift className="text-secondary" />
              Промокод
            </h3>

            <form onSubmit={handlePromoSubmit} className="space-y-4">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => {
                  setPromoCode(e.target.value);
                  setPromoError('');
                }}
                placeholder="Например, BURATINO"
                disabled={isActivating}
                className="w-full px-4 py-3 sm:px-5 sm:py-4 text-lg bg-white/10 border-2 border-white/30 rounded-xl 
                         focus:border-secondary focus:outline-none transition-all
                         disabled:opacity-50 disabled:cursor-not-allowed
                         placeholder:text-white/50"
                autoComplete="off"
              />

              {promoError && (
                <div className="flex items-center gap-2 text-danger text-sm sm:text-base">
                  <FaTimesCircle />
                  <span>{promoError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isActivating || !promoCode.trim()}
                className="btn btn-secondary w-full text-lg sm:text-xl py-3 sm:py-4 disabled:opacity-50"
              >
                {isActivating ? 'Проверка на сервере...' : 'Активировать промокод'}
              </button>
            </form>

            <p className="text-center mt-4 text-sm opacity-70">
              Код проверяется на сервере (регистр не важен) и привязывается к аккаунту.
              {userId ? ' Вы уже вошли — активация сохранится.' : ''}
            </p>
          </div>

          {(needsEmail || !userId) && (
            <div className="mb-6 p-4 bg-white/10 rounded-xl border border-white/20">
              <h4 className="font-bold mb-2 flex items-center gap-2">
                <FaEnvelope />
                Вход по email (без пароля)
              </h4>
              <p className="text-sm opacity-80 mb-3">
                Нужен, чтобы промокод и покупка восстанавливались на другом устройстве.
              </p>
              <form onSubmit={handleMagicLink} className="space-y-3">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@email.com"
                  className="w-full px-4 py-3 text-base bg-white/10 border-2 border-white/30 rounded-xl focus:border-secondary focus:outline-none"
                />
                {emailError && <p className="text-danger text-sm">{emailError}</p>}
                {emailStatus === 'sent' && (
                  <p className="text-success text-sm">
                    Ссылка отправлена. Откройте письмо и вернитесь в игру — промокод активируется автоматически.
                  </p>
                )}
                <button
                  type="submit"
                  disabled={emailStatus === 'sending'}
                  className="btn bg-white/20 w-full disabled:opacity-50"
                >
                  {emailStatus === 'sending' ? 'Отправляем…' : 'Получить magic link'}
                </button>
              </form>
            </div>
          )}

          {onClose && (
            <div className="text-center mt-6">
              <button
                onClick={onClose}
                className="text-white/70 hover:text-white transition-colors text-sm underline"
              >
                ← Вернуться к карте глав (бесплатные 1–3 остаются доступны)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
