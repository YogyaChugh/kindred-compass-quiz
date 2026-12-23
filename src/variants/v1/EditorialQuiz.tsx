import { useState } from 'react';
import { useQuiz } from '@/lib/useQuiz';
import { COACHING_URL, copyShareLink, readItems, useEmailUnlock } from '@/lib/useEmailUnlock';
import { sentence } from '@/lib/quiz';
import Wordmark from '@/components/quiz/Wordmark';
import { Honeypot, SomethingWrong, StatusNote } from '@/variants/shared';

/**
 * v1, Editorial: paper, one big serif line per screen, answers as plain numbered lines.
 * The result reads like a magazine page, with the pattern as a pull quote.
 */
const EditorialQuiz = () => {
  const quiz = useQuiz();
  const [started, setStarted] = useState(false);
  const unlock = useEmailUnlock(quiz.result, quiz.path, 'v1');
  const [shareNote, setShareNote] = useState('');

  const restart = () => {
    quiz.restart();
    unlock.reset();
    setShareNote('');
    setStarted(false);
  };

  if (!started) {
    return (
      <main className="min-h-screen bg-background flex flex-col">
        <header className="px-6 sm:px-10 py-6">
          <Wordmark className="text-xl" />
        </header>
        <section className="flex-1 flex flex-col justify-center px-6 sm:px-10 pb-24 max-w-4xl">
          <h1 className="font-display text-[2.75rem] sm:text-7xl leading-[1.02] text-wine animate-rise">
            Why does it keep ending the same way?
          </h1>
          <button
            onClick={() => setStarted(true)}
            className="mt-10 self-start text-lg text-crimson border-b border-crimson/40 hover:border-crimson pb-1 min-h-[44px]"
          >
            Find your pattern <span aria-hidden="true">→</span>
          </button>
          <p className="mt-4 text-sm text-muted-foreground">Four questions. About a minute.</p>
        </section>
      </main>
    );
  }

  if (quiz.question) {
    const q = quiz.question;
    return (
      <main className="min-h-screen bg-background">
        <div className="mx-auto max-w-3xl px-6 sm:px-10">
          <header className="py-6 flex items-center justify-between text-sm text-muted-foreground">
            <button
              onClick={() => (quiz.path.length ? quiz.back() : setStarted(false))}
              className="min-h-[44px] hover:text-foreground"
            >
              <span aria-hidden="true">←</span> Back
            </button>
            <span>
              {quiz.step} / {quiz.total}
            </span>
          </header>
          <div className="h-px bg-border">
            <div className="h-px bg-crimson" style={{ width: `${((quiz.step - 1) / quiz.total) * 100}%` }} />
          </div>
          <section key={quiz.path.length} className="py-12 sm:py-20 animate-rise" aria-label={q.text}>
            <h1 className="font-display text-4xl sm:text-5xl leading-[1.08] text-foreground">{q.text}</h1>
            <ol className="mt-10 border-t border-border">
              {q.options.map((o, i) => (
                <li key={o.value} className="border-b border-border">
                  <button
                    onClick={() => quiz.answer(o.value)}
                    className="group w-full text-left py-5 flex items-baseline gap-5 min-h-[56px]"
                  >
                    <span aria-hidden="true" className="text-xs tabular-nums text-muted-foreground w-5">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="text-lg sm:text-xl text-foreground group-hover:text-wine">{o.label}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </main>
    );
  }

  const result = quiz.result;
  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-6 sm:px-10">
        <header className="py-6 flex items-center justify-between">
          <Wordmark className="text-xl" />
          <button onClick={restart} className="text-sm text-muted-foreground hover:text-foreground min-h-[44px]">
            Start over
          </button>
        </header>
        {result ? (
          <article data-testid="result" className="py-10 sm:py-16 animate-rise">
            <p className="text-sm tracking-wide uppercase text-muted-foreground">Your dating pattern</p>
            <h1 className="mt-3 font-display text-5xl sm:text-7xl leading-[1] text-wine">{result.name}</h1>
            <blockquote className="mt-10 relative pl-8 sm:pl-10">
              <span aria-hidden="true" className="absolute left-0 -top-3 font-display text-6xl leading-none text-crimson">
                “
              </span>
              <p className="font-display text-2xl sm:text-3xl leading-snug text-foreground">{sentence(result.primary)}</p>
            </blockquote>

            {unlock.unlocked ? (
              <div className="mt-14" aria-live="polite">
                <ol className="space-y-8">
                  {readItems(result).map((item, i) => (
                    <li key={item.label} className="grid grid-cols-[2rem_1fr] gap-3">
                      <span aria-hidden="true" className="font-display text-2xl text-crimson">{i + 1}</span>
                      <div>
                        <h2 className="text-sm uppercase tracking-wide text-muted-foreground">{item.label}</h2>
                        <p className="mt-1 text-xl leading-snug">{item.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-8">
                  <StatusNote saving={unlock.saving} saved={unlock.saved} sent={unlock.sent} note={unlock.note} />
                </div>
                <p className="mt-12 text-lg">
                  Want to work on it with someone?{' '}
                  <a href={COACHING_URL} target="_blank" rel="noopener noreferrer" className="text-crimson underline underline-offset-4">
                    Talk to a Meant2Bae coach
                  </a>
                </p>
              </div>
            ) : (
              <form onSubmit={unlock.submit} noValidate className="mt-14 max-w-md">
                <h2 className="font-display text-2xl">Read the rest</h2>
                <p className="mt-2 text-muted-foreground">The risk to watch, and one thing to try this week.</p>
                <div className="mt-6 flex items-end gap-3 border-b border-foreground/40 focus-within:border-wine">
                  <label htmlFor="v1-email" className="sr-only">Your email</label>
                  <input
                    id="v1-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="Your email"
                    value={unlock.email}
                    onChange={e => unlock.setEmail(e.target.value)}
                    className="flex-1 min-w-0 bg-transparent py-3 text-lg placeholder:text-muted-foreground focus:outline-none"
                  />
                  <button type="submit" className="py-3 text-crimson font-medium min-h-[44px] shrink-0">
                    Continue <span aria-hidden="true">→</span>
                  </button>
                </div>
                <Honeypot value={unlock.website} onChange={unlock.setWebsite} />
                {unlock.error && <p role="alert" className="mt-3 text-sm text-crimson">{unlock.error}</p>}
                <p className="mt-3 text-xs text-muted-foreground">Used only to send you this read.</p>
              </form>
            )}

            <div className="mt-16 pt-6 border-t border-border">
              <button
                onClick={async () => setShareNote(await copyShareLink('v1'))}
                className="text-sm text-wine underline-offset-4 hover:underline min-h-[44px]"
              >
                Share the quiz
              </button>
              {shareNote && <p className="text-sm text-muted-foreground break-all" aria-live="polite">{shareNote}</p>}
            </div>
          </article>
        ) : (
          <SomethingWrong onRestart={restart} />
        )}
      </div>
    </main>
  );
};

export default EditorialQuiz;
