import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Heart } from 'lucide-react';
import { getResult, nextQuestion, totalQuestions } from '@/lib/quiz';
import { captureReferral } from '@/lib/referral';
import QuizResultView from '@/components/quiz/QuizResult';

const Quiz = () => {
  const [path, setPath] = useState<string[]>([]);
  const [referredBy, setReferredBy] = useState<string | null>(null);

  useEffect(() => {
    setReferredBy(captureReferral());
  }, []);

  const question = nextQuestion(path);
  const result = useMemo(() => getResult(path), [path]);
  const total = totalQuestions(path);
  const step = Math.min(path.length + 1, total);

  const answer = (value: string) => setPath(p => [...p, value]);
  const back = () => setPath(p => p.slice(0, -1));
  const restart = () => setPath([]);

  return (
    <div className="min-h-screen bg-gradient-hero">
      <div className="max-w-xl mx-auto px-5 py-6 md:py-10">
        <header className="flex items-center justify-between mb-8">
          <Link to="/" className="flex items-center gap-2 text-foreground no-underline">
            <span className="w-9 h-9 rounded-xl bg-gradient-chat-user flex items-center justify-center shadow-soft">
              <Heart className="w-4 h-4 text-primary-foreground" />
            </span>
            <span className="font-body font-semibold">Kindred Compass</span>
          </Link>
          <span className="text-xs font-body text-muted-foreground">by Meant2Bae</span>
        </header>

        <AnimatePresence mode="wait">
          {question ? (
            <motion.section
              key={`q-${path.length}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
              aria-live="polite"
            >
              <p className="text-sm font-body font-medium text-muted-foreground">
                Question {step} of {total}
              </p>
              <div
                className="h-1.5 rounded-full bg-secondary overflow-hidden mt-2"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={path.length}
              >
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${(path.length / total) * 100}%` }}
                />
              </div>

              <h1 className="font-display text-3xl md:text-4xl font-bold text-foreground leading-tight mt-6 mb-6">
                {question.text}
              </h1>

              <div className="grid gap-3">
                {question.options.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => answer(opt.value)}
                    className="text-left font-body text-base px-5 py-4 min-h-[52px] rounded-2xl border border-primary/15 bg-card hover:border-primary/50 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors shadow-card"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {path.length > 0 && (
                <button
                  onClick={back}
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-body font-medium text-primary min-h-[44px]"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
              )}
            </motion.section>
          ) : result ? (
            <motion.section
              key="result"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <QuizResultView result={result} path={path} referredBy={referredBy} onRestart={restart} />
            </motion.section>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Quiz;
