import { useState } from 'react';
import { requestCertificate, requestMagicLink } from '../utils/progressSync';
import { useGameStore } from '../store/gameStore';

interface EmailFormProps {
  onSubmit?: (email: string) => void;
}

export function EmailForm({ onSubmit }: EmailFormProps) {
  const { postTestScore, userId, userEmail } = useGameStore();
  const [email, setEmail] = useState(userEmail || '');
  const [recipientName, setRecipientName] = useState('');
  const [isValid, setIsValid] = useState(true);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [certificateNumber, setCertificateNumber] = useState<string | null>(null);
  const [linkStatus, setLinkStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const validateEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  const scoreOk = postTestScore >= 8;

  const handleMagicLink = async () => {
    if (!validateEmail(email)) {
      setIsValid(false);
      return;
    }
    setLinkStatus('sending');
    const result = await requestMagicLink(email);
    if (!result.ok) {
      setLinkStatus('error');
      setErrorMessage(result.error || 'Не удалось отправить ссылку');
      setStatus('error');
      return;
    }
    setLinkStatus('sent');
    setErrorMessage('');
    setStatus('idle');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateEmail(email)) {
      setIsValid(false);
      return;
    }

    if (!userId) {
      setStatus('error');
      setErrorMessage('Сначала войдите по magic link — сертификат привязывается к аккаунту.');
      return;
    }

    if (!scoreOk) {
      setStatus('error');
      setErrorMessage(
        `Нужен результат финального теста от 8 из 10. Сейчас: ${postTestScore}/10.`
      );
      return;
    }

    setIsValid(true);
    setStatus('loading');
    setErrorMessage('');

    const result = await requestCertificate({
      email,
      recipientName: recipientName.trim() || undefined,
    });

    if (!result.ok) {
      setStatus('error');
      setErrorMessage(result.error || 'Не удалось отправить. Попробуйте ещё раз.');
      return;
    }

    setCertificateNumber(result.certificateNumber || null);
    setStatus('success');
    onSubmit?.(email);
  };

  if (status === 'success') {
    return (
      <div className="glass-card text-center animate-scale-in max-w-2xl mx-auto">
        <div className="text-6xl mb-4">✅</div>
        <h3 className="text-2xl sm:text-3xl font-bold mb-4 break-words">Сертификат отправлен</h3>
        <p className="text-base sm:text-lg break-words word-wrap leading-relaxed mb-4">
          PDF отправлен на <strong>{email}</strong>
          {certificateNumber ? (
            <>
              <br />
              Номер: <strong>{certificateNumber}</strong>
            </>
          ) : null}
        </p>
        <p className="text-sm sm:text-base opacity-80 break-words word-wrap mb-4">
          Проверьте папку «Спам», если письма нет в течение нескольких минут. Повторный запрос
          пришлёт тот же сертификат, без нового номера.
        </p>
        <button type="button" className="btn bg-white/20" onClick={() => setStatus('idle')}>
          Отправить ещё раз / на другой email
        </button>
      </div>
    );
  }

  return (
    <div className="glass-card max-w-2xl mx-auto animate-slide-in-bottom">
      <div className="text-center mb-6">
        <div className="text-5xl sm:text-6xl mb-4">🏆</div>
        <h3 className="text-2xl sm:text-3xl font-bold mb-3 break-words">Получить сертификат</h3>
        <p className="text-base sm:text-lg opacity-90 break-words word-wrap leading-relaxed">
          PDF генерируется на сервере и уходит только через Resend. Email не связан с анонимным
          опросом ниже.
        </p>
        {!scoreOk && (
          <p className="mt-3 text-sm text-danger">
            Для сертификата нужен финальный тест ≥ 8/10 (сейчас {postTestScore}/10).
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="cert-name" className="block text-base sm:text-lg font-semibold mb-2">
            Имя на сертификате{' '}
            <span className="font-normal opacity-70">(необязательно)</span>
          </label>
          <input
            type="text"
            id="cert-name"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            placeholder="Как указать в PDF"
            maxLength={80}
            className="w-full px-4 py-3 text-base sm:text-lg rounded-xl bg-white/10 border-2 border-white/30 focus:border-primary focus:outline-none transition-all text-white placeholder-white/50"
            disabled={status === 'loading'}
          />
        </div>

        <div>
          <label htmlFor="cert-email" className="block text-base sm:text-lg font-semibold mb-2">
            Email для PDF
          </label>
          <input
            type="email"
            id="cert-email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setIsValid(true);
              if (status === 'error') setStatus('idle');
            }}
            placeholder="example@mail.ru"
            className={`w-full px-4 py-3 text-base sm:text-lg rounded-xl bg-white/10 border-2 ${
              isValid && status !== 'error' ? 'border-white/30' : 'border-danger'
            } focus:border-primary focus:outline-none transition-all text-white placeholder-white/50`}
            required
            disabled={status === 'loading'}
          />
          {!isValid && <p className="text-danger text-sm mt-2">Введите корректный email</p>}
        </div>

        {!userId && (
          <div className="p-3 rounded-xl bg-white/10 border border-white/20 text-left space-y-2">
            <p className="text-sm opacity-90">
              Нужен вход по magic link: результат теста и сертификат проверяются на сервере.
            </p>
            <button
              type="button"
              className="btn bg-white/20 w-full"
              onClick={handleMagicLink}
              disabled={linkStatus === 'sending'}
            >
              {linkStatus === 'sending'
                ? 'Отправляем ссылку…'
                : linkStatus === 'sent'
                  ? 'Ссылка отправлена — откройте письмо'
                  : 'Получить magic link'}
            </button>
          </div>
        )}

        {status === 'error' && <p className="text-danger text-sm">{errorMessage}</p>}

        <button
          type="submit"
          disabled={status === 'loading' || !userId || !scoreOk}
          className={`w-full px-6 py-3 sm:py-4 text-base sm:text-lg font-semibold rounded-xl transition-all ${
            status === 'loading' || !userId || !scoreOk
              ? 'bg-white/20 cursor-not-allowed'
              : 'bg-gradient-to-r from-primary to-purple-700 hover:scale-105 active:scale-95'
          }`}
        >
          {status === 'loading'
            ? 'Генерируем и отправляем PDF…'
            : status === 'error'
              ? 'Повторить отправку'
              : 'Отправить сертификат'}
        </button>
      </form>
    </div>
  );
}
