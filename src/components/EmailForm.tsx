import { useState } from 'react';
import { sendCertificateEmail } from '../utils/progressSync';
import { useGameStore } from '../store/gameStore';

interface EmailFormProps {
  onSubmit?: (email: string) => void;
}

export function EmailForm({ onSubmit }: EmailFormProps) {
  const { postTestScore, wisdom } = useGameStore();
  const [email, setEmail] = useState('');
  const [isValid, setIsValid] = useState(true);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const validateEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateEmail(email)) {
      setIsValid(false);
      return;
    }

    setIsValid(true);
    setStatus('loading');
    setErrorMessage('');

    const result = await sendCertificateEmail(email, {
      score: postTestScore,
      wisdom,
    });

    if (!result.ok) {
      setStatus('error');
      setErrorMessage(result.error || 'Не удалось отправить. Попробуйте ещё раз.');
      return;
    }

    setStatus('success');
    onSubmit?.(email);
  };

  if (status === 'success') {
    return (
      <div className="glass-card text-center animate-scale-in max-w-2xl mx-auto">
        <div className="text-6xl mb-4">✅</div>
        <h3 className="text-2xl sm:text-3xl font-bold mb-4 break-words">Сертификат отправлен</h3>
        <p className="text-base sm:text-lg break-words word-wrap leading-relaxed mb-4">
          Письмо со сертификатом уйдёт на <strong>{email}</strong>
        </p>
        <p className="text-sm sm:text-base opacity-80 break-words word-wrap mb-4">
          Проверьте папку «Спам», если письма нет в течение нескольких минут.
        </p>
        <button
          type="button"
          className="btn bg-white/20"
          onClick={() => setStatus('idle')}
        >
          Отправить на другой email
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
          Email используется только для отправки сертификата — не для рассылок и не связывается с опросом ниже.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="cert-email" className="block text-base sm:text-lg font-semibold mb-2">
            Email для сертификата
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
          {!isValid && (
            <p className="text-danger text-sm mt-2">Введите корректный email</p>
          )}
          {status === 'error' && (
            <p className="text-danger text-sm mt-2">{errorMessage}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={status === 'loading'}
          className={`w-full px-6 py-3 sm:py-4 text-base sm:text-lg font-semibold rounded-xl transition-all ${
            status === 'loading'
              ? 'bg-white/20 cursor-not-allowed'
              : 'bg-gradient-to-r from-primary to-purple-700 hover:scale-105 active:scale-95'
          }`}
        >
          {status === 'loading'
            ? 'Отправка…'
            : status === 'error'
              ? 'Повторить отправку'
              : 'Отправить сертификат'}
        </button>
      </form>
    </div>
  );
}
