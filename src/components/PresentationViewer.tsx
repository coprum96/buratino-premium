import { useState } from 'react';

interface Slide {
  title: string;
  content: string;
  image?: string;
  redFlags?: string[];
}

interface PresentationViewerProps {
  slides: Slide[];
  onClose: () => void;
}

export function PresentationViewer({ slides, onClose }: PresentationViewerProps) {
  const [currentSlide, setCurrentSlide] = useState(0);

  const nextSlide = () => {
    if (currentSlide < slides.length - 1) {
      setCurrentSlide(currentSlide + 1);
    }
  };

  const prevSlide = () => {
    if (currentSlide > 0) {
      setCurrentSlide(currentSlide - 1);
    }
  };

  const slide = slides[currentSlide];

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm animate-fade-in">
      {/* Full-viewport shell so nav never leaves the screen */}
      <div className="absolute inset-0 flex flex-col p-2 sm:p-3" style={{ maxHeight: '100dvh' }}>
        <div
          className="glass-card !p-0 flex flex-col flex-1 min-h-0 overflow-hidden relative animate-scale-in hover:!translate-y-0"
          style={{ maxHeight: '100%' }}
        >
          <button
            onClick={onClose}
            className="absolute top-2 right-2 sm:top-3 sm:right-3 w-10 h-10 flex items-center justify-center bg-white/20 hover:bg-danger/40 rounded-full z-20"
            aria-label="Закрыть"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="shrink-0 px-3 pt-3 pb-2 pr-12 text-center border-b border-white/10">
            <div className="text-2xl sm:text-3xl mb-1">📊</div>
            <h2 className="text-base sm:text-xl font-bold break-words leading-tight">
              Бизнес-презентация Карабаса-Барабаса
            </h2>
          </div>

          <div
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            <div key={currentSlide} className="bg-white/5 rounded-xl p-3 sm:p-4">
              <h3 className="text-lg sm:text-2xl font-bold mb-2 sm:mb-3 text-center break-words bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent">
                {slide.title}
              </h3>

              {slide.image && (
                <div className="mb-2 sm:mb-3 flex justify-center">
                  <img
                    src={`/img/${slide.image}`}
                    alt={slide.title}
                    className="max-w-full h-auto rounded-lg max-h-[120px] sm:max-h-[160px] object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
              )}

              <div className="text-sm sm:text-base leading-relaxed break-words text-center whitespace-pre-line">
                {slide.content}
              </div>

              {slide.redFlags && slide.redFlags.length > 0 && (
                <div className="mt-3 p-3 bg-danger/20 border-2 border-danger/40 rounded-lg text-left">
                  <div className="text-sm font-bold mb-1 text-danger-light">
                    🚩 Что здесь подозрительно?
                  </div>
                  <ul className="space-y-1 text-xs sm:text-sm">
                    {slide.redFlags.map((flag, index) => (
                      <li key={index} className="break-words">
                        • {flag}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Always visible footer inside the viewport */}
          <div className="shrink-0 px-3 py-2.5 border-t border-white/15 flex items-center justify-between gap-2 bg-black/20">
            <button
              type="button"
              onClick={prevSlide}
              disabled={currentSlide === 0}
              className={`px-3 sm:px-5 py-2.5 text-sm font-semibold rounded-lg ${
                currentSlide === 0
                  ? 'bg-white/10 text-white/30 cursor-not-allowed'
                  : 'bg-white/20 hover:bg-white/30'
              }`}
            >
              ← Назад
            </button>

            <div className="text-xs sm:text-sm font-semibold whitespace-nowrap opacity-90">
              {currentSlide + 1} / {slides.length}
            </div>

            <button
              type="button"
              onClick={currentSlide === slides.length - 1 ? onClose : nextSlide}
              className="px-3 sm:px-5 py-2.5 text-sm font-semibold rounded-lg bg-gradient-to-r from-primary to-purple-700"
            >
              {currentSlide === slides.length - 1 ? 'Закрыть' : 'Далее →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
