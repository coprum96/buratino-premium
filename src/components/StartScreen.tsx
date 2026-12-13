import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { FaPlay, FaUniversity, FaRedo, FaEnvelope } from 'react-icons/fa';
import { sessionAnalytics } from '../utils/sessionAnalytics';
import { hasLocalProgress } from '../utils/localProgress';
import { requestMagicLink } from '../utils/progressSync';

export function StartScreen() {
  const { setPhase, incrementCitizensCount, hydrateLocalProgress, resetGame } = useGameStore();
  const [hasSave] = useState(() => hasLocalProgress());
  const [confirmReset, setConfirmReset] = useState(false);
  const [showContinueDevice, setShowContinueDevice] = useState(false);
  const [email, setEmail] = useState('');
  const [linkStatus, setLinkStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [linkError, setLinkError] = useState('');

  const startFresh = () => {
    sessionAnalytics.startSession();
    incrementCitizensCount();
    setPhase('chapterMap');
  };

  const handleContinue = () => {
    hydrateLocalProgress();
    sessionAnalytics.startSession();
    setPhase('chapterMap');
  };

  const handleStartOver = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    resetGame();
    sessionAnalytics.startSession();
    incrementCitizensCount();
    setPhase('chapterMap');
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkStatus('sending');
    setLinkError('');
    const result = await requestMagicLink(email);
    if (!result.ok) {
      setLinkStatus('error');
      setLinkError(result.error || 'Не удалось отправить');
      return;
    }
    setLinkStatus('sent');
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 sm:px-6">
      <div className="container max-w-5xl mx-auto text-center">
        <div className="mb-6 sm:mb-8 p-3 sm:p-4 bg-blue-500/20 backdrop-blur-lg rounded-2xl border-2 border-blue-400/50 max-w-2xl mx-auto">
          <div className="flex items-center justify-center gap-2 sm:gap-3 text-sm sm:text-base md:text-lg">
            <FaUniversity className="text-blue-300 text-xl sm:text-2xl" />
            <span className="font-semibold text-blue-100">
              BehaviourTech разработан при поддержке СПбГУ
            </span>
          </div>
        </div>

        <div className="mb-10 sm:mb-12 relative">
          <div className="absolute inset-0 blur-[100px] bg-gradient-to-r from-yellow-400/40 via-orange-400/40 to-purple-400/40 rounded-full animate-pulse"></div>
          <img
            src="/img/character_buratino_happy.png"
            alt="Buratino"
            className="w-64 h-auto sm:w-72 md:w-80 lg:w-96 xl:w-[28rem] 2xl:w-[32rem] mx-auto rounded-3xl shadow-2xl animate-float relative z-10 hover:scale-105 transition-transform duration-500"
            style={{ filter: 'drop-shadow(0 0 40px rgba(251, 191, 36, 0.6))' }}
            onError={(e) => (e.currentTarget.style.display = 'none')}
          />
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold mb-3 sm:mb-4 text-shadow-glow animate-float px-2 flex items-center justify-center gap-3 sm:gap-4">
          <img
            src="/favicon.svg"
            alt=""
            className="w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14 drop-shadow-lg"
            aria-hidden="true"
          />
          Золотой Детектор
        </h1>

        <p className="text-lg sm:text-xl md:text-2xl mb-8 sm:mb-10 md:mb-12 opacity-90 px-4">
          Защита от финансового мошенничества
        </p>

        <p className="text-sm sm:text-base md:text-lg mb-8 sm:mb-10 opacity-90 max-w-2xl mx-auto px-4 leading-relaxed">
          Присоединяйся к приключению Буратино! Научись распознавать финансовое мошенничество и защищать свои
          деньги. Первые 3 главы бесплатно.
        </p>

        {hasSave ? (
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center mb-6">
            <button
              className="btn btn-primary text-xl sm:text-2xl px-10 py-4 flex items-center gap-3 shadow-2xl"
              onClick={handleContinue}
            >
              <FaPlay />
              Продолжить
            </button>
            <button
              className="btn bg-white/20 text-lg px-8 py-3 flex items-center gap-2"
              onClick={handleStartOver}
            >
              <FaRedo />
              {confirmReset ? 'Точно начать заново?' : 'Начать заново'}
            </button>
          </div>
        ) : (
          <button
            className="btn btn-primary text-xl sm:text-2xl md:text-3xl px-10 sm:px-12 md:px-16 py-4 sm:py-5 md:py-6 flex items-center gap-3 sm:gap-4 mx-auto shadow-2xl hover:scale-110 transition-all duration-300"
            onClick={startFresh}
          >
            <FaPlay className="text-2xl sm:text-3xl" />
            Начать приключение
          </button>
        )}

        {confirmReset && (
          <p className="text-sm opacity-80 mt-2">Локальный прогресс глав будет сброшен. Купленный доступ сохранится.</p>
        )}

        <div className="mt-10 max-w-md mx-auto">
          <button
            className="text-sm underline opacity-80 hover:opacity-100 flex items-center gap-2 mx-auto"
            onClick={() => setShowContinueDevice((v) => !v)}
          >
            <FaEnvelope />
            Продолжить на другом устройстве
          </button>

          {showContinueDevice && (
            <form onSubmit={handleMagicLink} className="mt-4 p-4 bg-white/10 rounded-xl text-left space-y-3">
              <p className="text-sm opacity-90">
                Введите email — пришлём magic link без пароля. После входа подтянем прогресс и доступ из
                Supabase.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="w-full px-4 py-3 rounded-xl bg-white/10 border-2 border-white/30 focus:border-primary focus:outline-none"
              />
              {linkError && <p className="text-danger text-sm">{linkError}</p>}
              {linkStatus === 'sent' && (
                <p className="text-success text-sm">Письмо отправлено. Откройте ссылку на этом устройстве.</p>
              )}
              <button type="submit" className="btn btn-secondary w-full" disabled={linkStatus === 'sending'}>
                {linkStatus === 'sending' ? 'Отправляем…' : 'Получить ссылку'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
