import { useState } from 'react';

interface MicroscopeViewProps {
  title: string;
  smallPrintText: string;
  dangerousTerms?: { term: string; explanation: string }[];
  onClose: () => void;
}

function splitIntoClauses(text: string): string[] {
  return text
    .split(/\n\s*\n|\n(?=\d+\.)/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function MicroscopeView({ title, smallPrintText, dangerousTerms = [], onClose }: MicroscopeViewProps) {
  const [isZoomed, setIsZoomed] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState<number | null>(null);

  const clauses = splitIntoClauses(smallPrintText);

  const renderClause = (clause: string, clauseIndex: number) => {
    if (dangerousTerms.length === 0) {
      return (
        <p key={clauseIndex} className="mb-4 last:mb-0 whitespace-pre-wrap">
          {clause}
        </p>
      );
    }

    // Build segments with clickable term buttons
    type Seg = { type: 'text'; value: string } | { type: 'term'; value: string; index: number };
    const segments: Seg[] = [{ type: 'text', value: clause }];

    dangerousTerms.forEach((item, termIndex) => {
      const next: Seg[] = [];
      const pattern = item.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(pattern, 'gi');

      segments.forEach((seg) => {
        if (seg.type !== 'text') {
          next.push(seg);
          return;
        }

        let last = 0;
        let match: RegExpExecArray | null;
        const text = seg.value;
        regex.lastIndex = 0;

        while ((match = regex.exec(text)) !== null) {
          if (match.index > last) {
            next.push({ type: 'text', value: text.slice(last, match.index) });
          }
          next.push({ type: 'term', value: match[0], index: termIndex });
          last = match.index + match[0].length;
        }

        if (last < text.length) {
          next.push({ type: 'text', value: text.slice(last) });
        }
      });

      segments.length = 0;
      segments.push(...next);
    });

    return (
      <div
        key={clauseIndex}
        className="mb-4 last:mb-0 p-3 sm:p-4 rounded-lg bg-black/10 border border-white/10"
      >
        <p className="whitespace-pre-wrap leading-relaxed">
          {segments.map((seg, i) =>
            seg.type === 'text' ? (
              <span key={i}>{seg.value}</span>
            ) : (
              <button
                key={i}
                type="button"
                className="inline mx-0.5 px-1.5 py-0.5 rounded bg-danger/30 border border-dashed border-danger text-inherit font-semibold underline-offset-2 hover:bg-danger/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-danger focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
                aria-pressed={selectedTerm === seg.index}
                aria-label={`Пояснить термин: ${seg.value}`}
                onClick={() => setSelectedTerm(selectedTerm === seg.index ? null : seg.index)}
              >
                {seg.value}
              </button>
            )
          )}
        </p>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm animate-fade-in p-4">
      <div className="container max-w-4xl mx-auto">
        <div className="glass-card animate-scale-in relative max-h-[90vh] overflow-y-auto">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center bg-white/20 hover:bg-danger/40 rounded-full transition-all hover:scale-110 active:scale-95 z-10"
            aria-label="Закрыть"
          >
            <svg className="w-6 h-6 sm:w-7 sm:h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="text-center mb-6 pr-12">
            <div className="text-5xl sm:text-7xl mb-4 animate-pulse">🔬</div>
            <h2 className="text-xl sm:text-3xl font-bold text-shadow break-words mb-2">{title}</h2>
            <p className="text-xs sm:text-sm opacity-70">
              Документ разбит на пункты. Нажимайте на выделенные термины — это кнопки с пояснениями.
            </p>
          </div>

          <div className="flex justify-center mb-6">
            <button
              onClick={() => setIsZoomed(!isZoomed)}
              className="px-4 sm:px-6 py-2 sm:py-3 text-sm sm:text-base font-semibold rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
            >
              {isZoomed ? 'Уменьшить' : 'Увеличить'}
            </button>
          </div>

          {dangerousTerms.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2 justify-center">
              {dangerousTerms.map((item, index) => (
                <button
                  key={index}
                  type="button"
                  className={`px-3 py-1.5 text-xs sm:text-sm rounded-lg border-2 transition-all ${
                    selectedTerm === index
                      ? 'bg-danger text-white border-danger'
                      : 'bg-danger/20 border-danger/50 hover:bg-danger/40'
                  }`}
                  aria-pressed={selectedTerm === index}
                  onClick={() => setSelectedTerm(selectedTerm === index ? null : index)}
                >
                  {item.term.length > 40 ? `${item.term.slice(0, 40)}…` : item.term}
                </button>
              ))}
            </div>
          )}

          <div className="bg-white/5 rounded-xl p-4 sm:p-6 mb-6 border-2 border-white/10 relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-yellow-100/5 to-orange-100/5 pointer-events-none" />
            <div
              className={`relative transition-all duration-500 ${
                isZoomed ? 'text-base sm:text-xl' : 'text-xs sm:text-sm'
              } break-words`}
              style={{ fontFamily: 'monospace' }}
            >
              {clauses.map((clause, index) => renderClause(clause, index))}
            </div>
          </div>

          {selectedTerm !== null && dangerousTerms[selectedTerm] && (
            <div
              className="mb-6 p-4 sm:p-5 bg-danger/20 border-2 border-danger/40 rounded-xl animate-slide-in-bottom"
              role="status"
              aria-live="polite"
            >
              <div className="text-lg sm:text-xl font-bold mb-2 text-danger-light">
                ⚠️ «{dangerousTerms[selectedTerm].term}»
              </div>
              <p className="text-sm sm:text-base break-words word-wrap leading-relaxed">
                {dangerousTerms[selectedTerm].explanation}
              </p>
            </div>
          )}

          <div className="p-4 sm:p-5 bg-primary/20 border-2 border-primary/40 rounded-xl">
            <div className="text-base sm:text-lg font-bold mb-2">💡 Совет:</div>
            <p className="text-xs sm:text-base break-words word-wrap leading-relaxed">
              Всегда читайте мелкий шрифт ПОЛНОСТЬЮ перед подписанием любого документа. Если что-то непонятно —
              спрашивайте. Если не дают времени прочитать — это красный флаг!
            </p>
          </div>

          <div className="flex justify-center mt-6">
            <button
              onClick={onClose}
              className="px-6 sm:px-8 py-3 sm:py-4 text-base sm:text-lg font-semibold rounded-xl bg-gradient-to-r from-primary to-purple-700 hover:scale-105 active:scale-95 transition-all"
            >
              Понятно, закрыть
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
