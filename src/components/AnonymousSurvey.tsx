import { useState } from 'react';
import { submitAnonymousSurvey } from '../utils/progressSync';

const AGE_OPTIONS = [
  'Не хочу отвечать',
  'до 18',
  '18–24',
  '25–34',
  '35–44',
  '45–54',
  '55+',
];

const GENDER_OPTIONS = ['Не хочу отвечать', 'Женский', 'Мужской', 'Другой'];

interface AnonymousSurveyProps {
  onDone?: () => void;
}

export function AnonymousSurvey({ onDone }: AnonymousSurveyProps) {
  const [age, setAge] = useState('Не хочу отвечать');
  const [gender, setGender] = useState('Не хочу отвечать');
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');

  const handleSkip = () => {
    onDone?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('saving');
    setError('');

    const result = await submitAnonymousSurvey({ age, gender });
    if (!result.ok) {
      setStatus('error');
      setError(result.error || 'Не удалось сохранить ответ');
      return;
    }

    setStatus('done');
    onDone?.();
  };

  if (status === 'done') {
    return (
      <div className="p-4 bg-success/20 border border-success/40 rounded-xl text-center">
        Спасибо! Ответ сохранён анонимно.
      </div>
    );
  }

  return (
    <div className="glass-card max-w-2xl mx-auto text-left">
      <h3 className="text-2xl font-bold mb-2 text-center">Короткий опрос</h3>
      <p className="text-sm opacity-80 mb-4 text-center leading-relaxed">
        Полностью необязательный. Опрос <strong>анонимный</strong>: ответы хранятся отдельно от email и не
        связываются с сертификатом. Можно пропустить — сертификат всё равно доступен.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block font-semibold mb-2" htmlFor="survey-age">
            Возраст
          </label>
          <select
            id="survey-age"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-white/10 border-2 border-white/30 text-white"
          >
            {AGE_OPTIONS.map((opt) => (
              <option key={opt} value={opt} className="text-black">
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold mb-2" htmlFor="survey-gender">
            Пол
          </label>
          <select
            id="survey-gender"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-white/10 border-2 border-white/30 text-white"
          >
            {GENDER_OPTIONS.map((opt) => (
              <option key={opt} value={opt} className="text-black">
                {opt}
              </option>
            ))}
          </select>
        </div>

        {status === 'error' && <p className="text-danger text-sm">{error}</p>}

        <div className="flex flex-col sm:flex-row gap-3">
          <button type="submit" className="btn btn-secondary flex-1" disabled={status === 'saving'}>
            {status === 'saving' ? 'Сохраняем…' : 'Отправить анонимно'}
          </button>
          <button type="button" className="btn bg-white/20 flex-1" onClick={handleSkip}>
            Пропустить
          </button>
        </div>
      </form>
    </div>
  );
}
