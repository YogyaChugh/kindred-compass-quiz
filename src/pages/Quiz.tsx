import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getResult, nextQuestion, totalQuestions } from '@/lib/quiz';
import { captureReferral } from '@/lib/referral';
import QuizResultView from '@/components/quiz/QuizResult';
import QuestionCard from '@/components/quiz/QuestionCard';
import QuizTopBar from '@/components/quiz/QuizTopBar';
import Wordmark from '@/components/quiz/Wordmark';

/**
 * The quiz is the landing page. Each screen renders straight from `path`. There are
 * no exit animations or fade-ins on purpose: a screen that waits on an animation to
 * appear can stay hidden if the animation never runs, and that showed as a blank page
 * under the header at the end of the quiz.
 */
const Quiz = () => {
  const [path, setPath] = useState<string[]>([]);
  const [referredBy, setReferredBy] = useState<string | null>(null);
  const { search } = useLocation();

  useEffect(() => {
    setReferredBy(captureReferral(search));
  }, [search]);

  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, [path.length]);

  const question = nextQuestion(path);
  const result = useMemo(() => getResult(path), [path]);
  const total = totalQuestions(path);

  const answer = (value: string) => setPath(p => [...p, value]);
  const back = () => setPath(p => p.slice(0, -1));
  const restart = () => setPath([]);

  if (path.length === 0 && question) {
    return (
      <main className="min-h-screen bg-background">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <header className="py-6">
            <Wordmark />
          </header>
          <div className="grid gap-12 py-8 md:grid-cols-[1.1fr_1fr] md:items-center md:py-16">
            <div className="animate-rise">
              <h1 className="font-display text-5xl sm:text-6xl md:text-7xl leading-[1.02] text-wine">
                What's your dating pattern?
              </h1>
              <p className="mt-6 text-lg sm:text-xl text-foreground/80 max-w-md leading-relaxed">
                A one-minute check on why things keep ending the same way.
              </p>
              <p className="mt-4 font-hand text-2xl text-crimson">No judgment, just clarity.</p>
              <p className="mt-6 text-sm text-muted-foreground">Pick an answer to begin. 4 questions, about a minute.</p>
            </div>
            <QuestionCard question={question} onAnswer={answer} variant="stacked" />
          </div>
          <footer className="border-t border-border py-6 text-sm text-muted-foreground flex flex-wrap gap-x-6 gap-y-2 justify-between">
            <Link to="/chat" className="text-wine underline underline-offset-4 decoration-wine/30 hover:decoration-wine">
              Rather talk it through? Chat with the pattern checker
            </Link>
            <span>Kindred Compass by Meant2Bae</span>
          </footer>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-5xl px-5 sm:px-8 py-6">
        {question ? (
          <>
            <QuizTopBar step={path.length + 1} total={total} onBack={back} />
            <div className="py-10 md:py-20" key={path.length}>
              <QuestionCard question={question} onAnswer={answer} />
            </div>
          </>
        ) : result ? (
          <>
            <header className="flex items-center justify-between">
              <Wordmark className="text-xl" />
              <button onClick={restart} className="text-sm text-muted-foreground hover:text-foreground min-h-[44px]">
                Take it again
              </button>
            </header>
            <div className="py-8 md:py-14">
              <QuizResultView result={result} path={path} referredBy={referredBy} />
            </div>
          </>
        ) : (
          <div className="py-24 text-center animate-rise" role="alert">
            <h1 className="font-display text-4xl text-wine">Something went wrong with that answer.</h1>
            <p className="mt-4 text-muted-foreground">Your answers weren't saved. It takes about a minute to start again.</p>
            <button onClick={restart} className="mt-8 rounded-full bg-wine px-7 py-3 text-primary-foreground min-h-[48px]">
              Start again
            </button>
          </div>
        )}
      </div>
    </main>
  );
};

export default Quiz;
