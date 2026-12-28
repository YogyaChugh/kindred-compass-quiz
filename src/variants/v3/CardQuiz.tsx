import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuiz } from '@/lib/useQuiz';
import { COACHING_URL, copyShareLink, readItems, useEmailUnlock } from '@/lib/useEmailUnlock';
import { sentence } from '@/lib/quiz';
import { Honeypot, SomethingWrong, StatusNote } from '@/variants/shared';

/**
 * v3, Card: one centred question at a time with same-size answer tiles, and the result on
 * a single wine card. Colours follow the design before the versions: warm paper page,
 * white answer tiles, deep wine card, the handwritten accent line. The Meant2Bae logo sits
 * top left as on meant2bae.com; everything else is centred.
 */

const Logo = () => (
  <header className="px-6 sm:px-10 py-5">
    <Link to="/v3" aria-label="Meant2Bae, start the quiz" className="inline-block">
      <img src="/meant2bae-logo.png" alt="Meant2Bae" width={127} height={20} className="h-5 w-auto sm:h-6" />
    </Link>
  </header>
);

const CardQuiz = () => {
  const quiz = useQuiz();
  const [started, setStarted] = useState(false);
  const unlock = useEmailUnlock(quiz.result, quiz.path, 'v3');
  const [shareNote, setShareNote] = useState('');

  const restart = () => {
    quiz.restart();
    unlock.reset();
    setShareNote('');
    setStarted(false);
  };

  if (!started) {
    return (
      <main className="min-h-screen bg-background text-foreground flex flex-col">
        <Logo />
        <section className="flex-1 flex flex-col items-center justify-center text-center px-6 pb-24">
          <h1 className="font-display text-5xl sm:text-6xl leading-[1.05] max-w-xl text-wine animate-rise">
            Your dating pattern, in four taps.
          </h1>
          <p className="mt-5 font-hand text-2xl text-crimson">No judgment, just clarity.</p>
          <button
            onClick={() => setStarted(true)}
            className="mt-10 rounded-full bg-wine text-primary-foreground px-9 min-h-[52px] text-lg font-medium shadow-soft hover:bg-wine-deep"
          >
            Find my pattern
          </button>
        </section>
      </main>
    );
  }

  if (quiz.question) {
    const q = quiz.question;
    return (
      <main className="min-h-screen bg-background text-foreground">
        <Logo />
        <div className="mx-auto max-w-xl px-6">
          <div className="flex items-center justify-between">
            <button
              onClick={() => (quiz.path.length ? quiz.back() : setStarted(false))}
              className="text-sm text-muted-foreground hover:text-foreground min-h-[44px] w-14 text-left"
            >
              Back
            </button>
            <div className="flex gap-2" aria-label={`Question ${quiz.step} of ${quiz.total}`} role="img">
              {Array.from({ length: quiz.total }, (_, i) => (
                <span key={i} className={`h-2 w-2 rounded-full ${i < quiz.step ? 'bg-wine' : 'bg-wine/20'}`} />
              ))}
            </div>
            <span className="w-14" />
          </div>
          <section key={quiz.path.length} className="pt-8 pb-16 sm:pt-12 animate-rise" aria-label={q.text}>
            <h1 className="font-display text-4xl sm:text-5xl leading-[1.1] text-center text-wine">{q.text}</h1>
            {/* One column, one height: every answer tile is the same size on every question. */}
            <div className="mt-10 grid gap-3">
              {q.options.map(o => (
                <button
                  key={o.value}
                  onClick={() => quiz.answer(o.value)}
                  className="flex items-center rounded-2xl bg-white shadow-card px-5 py-3 text-left text-base sm:text-lg leading-snug text-foreground min-h-[84px] hover:bg-wine hover:text-primary-foreground active:bg-wine active:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wine focus-visible:ring-offset-2 focus-visible:ring-offset-background transition-colors"
                >
                  {o.label}
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>
    );
  }

  const result = quiz.result;
  return (
    <main className="min-h-screen bg-background text-foreground">
      <Logo />
      <div className="mx-auto max-w-md px-6 pb-16">
        {result ? (
          <div data-testid="result">
            <section className="animate-rise mt-2 rounded-[28px] bg-wine text-primary-foreground px-7 py-9 text-center shadow-soft">
              <p className="text-xs uppercase tracking-[0.2em] text-wine-soft">Your dating pattern</p>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl leading-tight">{result.name}</h1>
              <p className="mt-5 text-lg leading-relaxed">{sentence(result.primary)}</p>
            </section>

            {unlock.unlocked ? (
              <div className="mt-10 space-y-7 text-center" aria-live="polite">
                {readItems(result).map(item => (
                  <div key={item.label}>
                    <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{item.label}</h2>
                    <p className="mt-2 text-xl leading-snug text-foreground">{item.text}</p>
                  </div>
                ))}
                <StatusNote saving={unlock.saving} saved={unlock.saved} sent={unlock.sent} note={unlock.note} className="text-muted-foreground" />
                <a
                  href={COACHING_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-full bg-wine text-primary-foreground px-6 min-h-[48px] font-medium hover:bg-wine-deep"
                >
                  Talk to a coach
                </a>
              </div>
            ) : (
              <form onSubmit={unlock.submit} noValidate className="mt-10 text-center">
                <h2 className="font-display text-3xl text-wine">See the rest of your read</h2>
                <p className="mt-2 text-muted-foreground">The risk to watch, and one thing to try this week.</p>
                <label htmlFor="v3-email" className="sr-only">Your email</label>
                <input
                  id="v3-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="Your email"
                  value={unlock.email}
                  onChange={e => unlock.setEmail(e.target.value)}
                  className="mt-6 w-full rounded-full bg-white border border-input px-5 h-14 text-base text-foreground placeholder:text-muted-foreground shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-wine"
                />
                <Honeypot value={unlock.website} onChange={unlock.setWebsite} />
                {unlock.error && <p role="alert" className="mt-2 text-sm font-medium text-crimson">{unlock.error}</p>}
                <button
                  type="submit"
                  className="mt-3 w-full rounded-full bg-wine text-primary-foreground h-14 text-lg font-medium shadow-soft hover:bg-wine-deep"
                >
                  Show me
                </button>
                <p className="mt-3 text-xs text-muted-foreground">Used only to send you this read.</p>
              </form>
            )}

            <div className="mt-12 flex items-center justify-between text-sm">
              <button onClick={restart} className="text-muted-foreground hover:text-foreground hover:underline underline-offset-4 min-h-[44px]">
                Take it again
              </button>
              <button
                onClick={async () => setShareNote(await copyShareLink('v3'))}
                className="text-wine hover:underline underline-offset-4 min-h-[44px]"
              >
                Share the quiz
              </button>
            </div>
            {shareNote && <p className="text-right text-xs text-muted-foreground break-all">{shareNote}</p>}
          </div>
        ) : (
          <SomethingWrong onRestart={restart} />
        )}
      </div>
    </main>
  );
};

export default CardQuiz;
