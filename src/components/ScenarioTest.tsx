import { useState, useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore';
import { scenarioTest } from '../data/gameData';
import { createParticleBurst } from '../utils/particles';
import { sessionAnalytics } from '../utils/sessionAnalytics';
import { FaArrowRight, FaCheckCircle, FaTimesCircle } from 'react-icons/fa';

export function ScenarioTest() {
  const { addWisdom } = useGameStore();
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [answers, setAnswers] = useState<
    Array<{ questionIndex: number; selectedAnswer: number; correctAnswer: number; isCorrect: boolean }>
  >([]);
  const finalized = useRef(false);

  const scenario = scenarioTest[currentQuestion];

  const goNext = () => {
    setSelectedAnswer(null);
    if (currentQuestion < scenarioTest.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
    } else {
      setShowResult(true);
    }
  };

  const handleAnswer = (answerIndex: number) => {
    if (selectedAnswer !== null) return;

    const isCorrect = answerIndex === scenario.correct;
    setSelectedAnswer(answerIndex);

    setAnswers([
      ...answers,
      {
        questionIndex: currentQuestion,
        selectedAnswer: answerIndex,
        correctAnswer: scenario.correct,
        isCorrect,
      },
    ]);

    if (isCorrect) {
      setCorrectAnswers(correctAnswers + 1);
      addWisdom(scenario.reward);
      createParticleBurst('✨', 5);
    }
  };

  const handleComplete = () => {
    useGameStore.getState().nextLevel();
  };

  useEffect(() => {
    if (!showResult || finalized.current) return;
    finalized.current = true;

    let bonus = 20;
    if (correctAnswers >= 8) bonus = 60;
    else if (correctAnswers >= 6) bonus = 40;

    addWisdom(bonus);
    sessionAnalytics.trackTestResult('scenario', correctAnswers, scenarioTest.length, answers);
  }, [showResult, correctAnswers, answers, addWisdom]);

  if (showResult) {
    const percentage = Math.round((correctAnswers / scenarioTest.length) * 100);
    const level =
      correctAnswers >= 8
        ? '🏆 Эксперт Детектора'
        : correctAnswers >= 6
          ? '🎯 Опытный детектив'
          : '📚 Ученик';

    return (
      <div className="min-h-screen pt-28 pb-10 flex items-center justify-center">
        <div className="container max-w-2xl mx-auto px-5">
          <div className="glass-card text-center animate-scale-in">
            <h2 className="text-4xl font-bold mb-6">Результаты теста</h2>
            <div className="text-7xl mb-6">📊</div>
            <p className="text-3xl mb-4">
              Правильных ответов: {correctAnswers} из {scenarioTest.length}
            </p>
            <p className="text-2xl mb-6">{percentage}%</p>

            <div className="text-2xl p-4 bg-primary/30 rounded-xl mb-8">{level}</div>

            <button className="btn btn-primary" onClick={handleComplete}>
              Продолжить
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-28 pb-10">
      <div className="container max-w-3xl mx-auto px-5">
        <div className="glass-card animate-scale-in">
          <h2 className="text-3xl font-bold mb-5">УРОВЕНЬ 2: Определи ловушку!</h2>
          <p className="text-lg mb-6 opacity-80">
            Ситуация {currentQuestion + 1} из {scenarioTest.length}
          </p>

          <p className="text-xl mb-8 leading-relaxed">{scenario.text}</p>

          <div className="space-y-4">
            {[
              { index: 0, label: 'Финансовая пирамида/Обман', icon: '🚩' },
              { index: 1, label: 'Легальное предложение', icon: '✅' },
            ].map((opt) => {
              const showStatus = selectedAnswer !== null;
              const isSelected = selectedAnswer === opt.index;
              const isCorrect = opt.index === scenario.correct;
              let bg = 'bg-white/15';
              if (showStatus) {
                if (isSelected && isCorrect) bg = 'bg-success/30 border-success';
                else if (isSelected && !isCorrect) bg = 'bg-danger/30 border-danger';
                else if (isCorrect) bg = 'bg-success/20 border-success';
              }

              return (
                <button
                  key={opt.index}
                  className={`w-full p-5 text-lg text-left flex items-center gap-3 backdrop-blur-lg border-2 border-white/30 rounded-xl transition-all ${bg} ${
                    selectedAnswer === null ? 'hover:bg-white/25 hover:scale-105' : ''
                  }`}
                  onClick={() => handleAnswer(opt.index)}
                  disabled={selectedAnswer !== null}
                >
                  <span className="text-3xl">{opt.icon}</span>
                  <span className="flex-1">{opt.label}</span>
                  {showStatus && isCorrect && <FaCheckCircle className="text-success text-2xl" />}
                  {showStatus && isSelected && !isCorrect && <FaTimesCircle className="text-danger text-2xl" />}
                </button>
              );
            })}
          </div>

          {selectedAnswer !== null && (
            <button
              className="btn btn-primary w-full mt-6 flex items-center justify-center gap-2"
              onClick={goNext}
            >
              <FaArrowRight />
              Дальше
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
