import { useEffect, useState } from 'react';
import { FaCheckCircle, FaTimesCircle } from 'react-icons/fa';
import { useGameStore, bootstrapAuthSession } from './store/gameStore';
import { StartScreen } from './components/StartScreen';
import { ChapterMap } from './components/ChapterMap';
import { DialogueScene } from './components/DialogueScene';
import { QuizScreen } from './components/QuizScreen';
import { ScenarioTest } from './components/ScenarioTest';
import { PostTest } from './components/PostTest';
import { EndingScreen } from './components/EndingScreen';
import { StatsBar } from './components/StatsBar';
import { MaterialsPanel } from './components/MaterialsPanel';
import { Paywall } from './components/Paywall';
import { DataExportPanel } from './components/DataExportPanel';
import type { AccessStatus } from './utils/accessControl';
import {
  clearPendingPaidBind,
  clearPendingPaymentId,
  clearPendingPromo,
  peekPendingPaidBind,
  peekPendingPaymentId,
  peekPendingPromo,
  rememberPendingPaidBind,
  verifyPayment,
} from './utils/accessControl';

type PaymentBanner =
  | { kind: 'verifying' }
  | { kind: 'success' }
  | { kind: 'pending' }
  | { kind: 'error'; message: string }
  | null;

function App() {
  const { phase, setAccessStatus, continueFromPaywall, hydrateAccessStatus, userId } =
    useGameStore();
  const [showDataPanel, setShowDataPanel] = useState(false);
  const [paymentBanner, setPaymentBanner] = useState<PaymentBanner>(null);
  const [authBanner, setAuthBanner] = useState<string | null>(null);
  const isDev = import.meta.env.DEV;
  const showDevPanel = import.meta.env.VITE_SHOW_DEV_PANEL === 'true';
  const canShowDataPanel = isDev || showDevPanel;

  useEffect(() => {
    document.body.style.minHeight = '100vh';
    hydrateAccessStatus();
    void bootstrapAuthSession();

    const url = new URL(window.location.href);
    if (url.searchParams.get('auth') === 'magic') {
      setAuthBanner('Вход выполнен. Синхронизируем прогресс…');
      window.history.replaceState({}, '', window.location.pathname);
      setTimeout(() => setAuthBanner(null), 2500);
    }
  }, [hydrateAccessStatus]);

  // After magic-link login: redeem pending promo / bind paid access
  useEffect(() => {
    if (!userId) return;

    void (async () => {
      const pending = peekPendingPromo();
      if (pending) {
        const result = await useGameStore.getState().activatePromoCode(pending);
        if (result.success) {
          clearPendingPromo();
          setAuthBanner('Промокод активирован и привязан к аккаунту');
          setTimeout(() => setAuthBanner(null), 3000);
        }
      }

      const pendingPaymentId = peekPendingPaidBind();
      if (pendingPaymentId) {
        const paidCheck = await verifyPayment(pendingPaymentId);
        if (paidCheck.success && paidCheck.paid) {
          useGameStore.getState().setAccessStatus('paid');
          clearPendingPaidBind();
          setAuthBanner('Покупка привязана к аккаунту');
          setTimeout(() => setAuthBanner(null), 3000);
        } else {
          clearPendingPaidBind();
        }
      }
    })();
  }, [userId]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const isReturn = url.searchParams.get('payment') === 'return';
    const paymentIdFromQuery = url.searchParams.get('payment_id');
    const paymentId =
      paymentIdFromQuery || (isReturn ? peekPendingPaymentId() : null);

    if (!paymentId && !isReturn) return;

    window.history.replaceState({}, '', window.location.pathname);

    if (!paymentId) {
      if (isReturn) {
        setPaymentBanner({
          kind: 'error',
          message: 'Не найден идентификатор платежа. Если вы оплатили — напишите в поддержку.',
        });
      }
      return;
    }

    let cancelled = false;

    (async () => {
      setPaymentBanner({ kind: 'verifying' });
      useGameStore.setState({ phase: 'paywall' });

      const result = await verifyPayment(paymentId);
      if (cancelled) return;

      if (result.success && result.paid) {
        clearPendingPaymentId();
        setAccessStatus('paid');
        // Keep paymentId so login can re-verify before binding paid to the account
        rememberPendingPaidBind(paymentId);
        setPaymentBanner({ kind: 'success' });
        setTimeout(() => {
          if (cancelled) return;
          setPaymentBanner(null);
          continueFromPaywall();
          if (!useGameStore.getState().userId) {
            setAuthBanner(
              'Оплата прошла. Чтобы восстановить доступ на другом устройстве — войдите по email на старте'
            );
            setTimeout(() => setAuthBanner(null), 6000);
          }
        }, 1800);
        return;
      }

      if (result.success && !result.paid) {
        setPaymentBanner({ kind: 'pending' });
        return;
      }

      setPaymentBanner({
        kind: 'error',
        message: result.error || 'Не удалось подтвердить оплату',
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [setAccessStatus, continueFromPaywall]);

  useEffect(() => {
    if (!canShowDataPanel) {
      return;
    }

    const handleKeyPress = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setShowDataPanel((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [canShowDataPanel]);

  useEffect(() => {
    const timer = setInterval(() => {
      useGameStore.setState((state) => ({
        victimCount: state.victimCount + 1,
      }));
    }, 2500);

    return () => clearInterval(timer);
  }, []);

  const handleAccessGranted = (status: AccessStatus) => {
    setAccessStatus(status);
    continueFromPaywall();
  };

  const handlePaywallClose = () => {
    useGameStore.setState({ phase: 'chapterMap', pendingLevel: null });
    setPaymentBanner(null);
  };

  return (
    <>
      <div className="gradient-bg" />

      {phase !== 'landing' && phase !== 'ending' && phase !== 'paywall' && <StatsBar />}

      {phase !== 'paywall' && <MaterialsPanel />}

      {showDataPanel && canShowDataPanel && (
        <DataExportPanel onClose={() => setShowDataPanel(false)} />
      )}

      {authBanner && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-black/80 text-white text-sm shadow-lg">
          {authBanner}
        </div>
      )}

      {paymentBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/50">
          <div className="glass-card max-w-md w-full text-center animate-scale-in">
            {paymentBanner.kind === 'verifying' && (
              <>
                <div className="w-12 h-12 mx-auto mb-4 border-4 border-white/30 border-t-white rounded-full animate-spin" />
                <h2 className="text-2xl font-bold mb-2">Проверяем оплату…</h2>
                <p className="opacity-80">Это займёт пару секунд</p>
              </>
            )}
            {paymentBanner.kind === 'success' && (
              <>
                <FaCheckCircle className="text-5xl text-success mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">Оплата прошла!</h2>
                <p className="opacity-80">Открываем полный доступ</p>
              </>
            )}
            {paymentBanner.kind === 'pending' && (
              <>
                <h2 className="text-2xl font-bold mb-2">Платёж ещё обрабатывается</h2>
                <p className="opacity-80 mb-4">
                  Если списание прошло, обновите страницу через минуту или напишите нам.
                </p>
                <button className="btn btn-secondary" onClick={handlePaywallClose}>
                  К карте глав
                </button>
              </>
            )}
            {paymentBanner.kind === 'error' && (
              <>
                <FaTimesCircle className="text-5xl text-danger mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">Не удалось подтвердить</h2>
                <p className="opacity-80 mb-4">{paymentBanner.message}</p>
                <button className="btn btn-secondary" onClick={handlePaywallClose}>
                  Закрыть
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="relative z-10">
        {phase === 'landing' && <StartScreen />}
        {phase === 'chapterMap' && <ChapterMap />}
        {phase === 'dialogue' && <DialogueScene />}
        {phase === 'quiz' && <QuizScreen />}
        {phase === 'scenarioTest' && <ScenarioTest />}
        {phase === 'postTest' && <PostTest />}
        {phase === 'ending' && <EndingScreen />}
        {phase === 'paywall' && (
          <Paywall onAccessGranted={handleAccessGranted} onClose={handlePaywallClose} />
        )}
      </div>
    </>
  );
}

export default App;
