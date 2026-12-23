import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuiz } from '@/lib/useQuiz';
import { COACHING_URL, copyShareLink, readItems, useEmailUnlock } from '@/lib/useEmailUnlock';
import { sentence } from '@/lib/quiz';
import { Honeypot, SomethingWrong, StatusNote } from '@/variants/shared';

/**
 * v3, Card: one centred question at a time with same-size answer tiles, and the result
 * shown as a single card you tap to read. The rest of the read sits under the card.
 * Colours follow the design before the versions: warm paper page, white answer tiles,
 * a deep wine card, crimson wordmark and the handwritten accent line.
 */
const CardQuiz = () => {
  const quiz = useQuiz();
  const [started, setStarted] = useState(false);
  const [turned, setTurned] = useState(false);
  const unlock = useEmailUnlock(quiz.result, quiz.path, 'v3');
  const [shareNote, setShareNote] = useState('');

  const restart = () => {
    quiz.restart();
    unlock.reset();
    setTurned(false);
    setShareNote('');
    setStarted(false);
  };

  const mark = (
    <Link to="/" aria-label="Kindred Compass by Meant2Bae, start" className="font-display text-2xl text-crimson tracking-tight">
      Meant2Bae
    </Link>
  );

  if (!started) {
    return (
      <main className="min-h-screen bg-background text-foreground flex flex-col">
        <header className="px-6 py-6 text-center">{mark}</header>
        <section className="flex-1 flex flex-col items-center justify-center text-center px-6 pb-20">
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
        <div className="mx-auto max-w-2xl px-6">
          <header className="py-6 flex items-center justify-between">
            <button
              onClick={() => (quiz.path.length ? quiz.back() : setStarted(false))}
              className="text-sm text-muted-foreground hover:text-foreground min-h-[44px]"
            >
              Back
            </button>
            <div className="flex gap-2" aria-label={`Question ${quiz.step} of ${quiz.total}`} role="img">
              {Array.from({ length: quiz.total }, (_, i) => (
                <span key={i} className={`h-2 w-2 rounded-full ${i < quiz.step ? 'bg-wine' : 'bg-wine/20'}`} />
              ))}
            </div>
            <span className="w-10" />
          </header>
          <section key={quiz.path.length} className="py-10 sm:py-16 animate-rise" aria-label={q.text}>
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
      <div className="mx-auto max-w-md px-6">
        <header className="py-6 flex items-center justify-between">
          {mark}
          <button onClick={restart} className="text-sm text-muted-foreground hover:text-foreground min-h-[44px]">
            Start over
          </button>
        </header>
        {result ? (
          <div data-testid="result" className="pb-16">
            <button
              onClick={() => setTurned(t => !t)}
              aria-label={turned ? 'Show the pattern name again' : 'Read what your pattern means'}
              key={turned ? 'back' : 'front'}
              className="animate-rise mt-4 w-full aspect-[3/4] rounded-[28px] bg-wine text-primary-foreground p-8 flex flex-col text-left shadow-soft"
            >
              <span className="text-xs uppercase tracking-[0.2em] text-wine-soft">Your dating pattern</span>
              {turned ? (
                <span className="mt-auto mb-auto font-display text-3xl leading-snug">{sentence(result.primary)}</span>
              ) : (
                <>
                  <span aria-hidden="true" className="mt-auto font-display text-8xl leading-none text-wine-soft">
                    {result.name.replace(/^The\s+/, '').charAt(0)}
                  </span>
                  <span className="mt-4 font-display text-4xl leading-tight">{result.name}</span>
                </>
              )}
              <span className="mt-6 text-sm text-wine-soft">{turned ? 'Tap to see the name again' : 'Tap to read what it means'}</span>
            </button>
            {/* Screen readers get the line whichever side is up. */}
            {!turned && <p className="sr-only">{sentence(result.primary)}</p>}

            {unlock.unlocked ? (
              <div className="mt-10 space-y-6" aria-live="polite">
                {readItems(result).map(item => (
                  <div key={item.label}>
                    <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{item.label}</h2>
                    <p className="mt-1 text-xl leading-snug text-foreground">{item.text}</p>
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
              <form onSubmit={unlock.submit} noValidate className="mt-10">
                <h2 className="font-display text-2xl text-wine">See the rest of your read</h2>
                <label htmlFor="v3-email" className="sr-only">Your email</label>
                <input
                  id="v3-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="Your email"
                  value={unlock.email}
                  onChange={e => unlock.setEmail(e.target.value)}
                  className="mt-4 w-full rounded-full bg-white border border-input px-5 h-12 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-wine"
                />
                <Honeypot value={unlock.website} onChange={unlock.setWebsite} />
                {unlock.error && <p role="alert" className="mt-2 text-sm font-medium text-crimson">{unlock.error}</p>}
                <button type="submit" className="mt-3 w-full rounded-full bg-wine text-primary-foreground h-12 font-medium hover:bg-wine-deep">
                  Show me
                </button>
                <p className="mt-3 text-xs text-muted-foreground text-center">Used only to send you this read.</p>
              </form>
            )}

            <div className="mt-10 text-center">
              <button
                onClick={async () => setShareNote(await copyShareLink('v3'))}
                className="text-sm text-wine underline-offset-4 hover:underline min-h-[44px]"
              >
                Share the quiz
              </button>
              {shareNote && <p className="text-sm text-muted-foreground break-all">{shareNote}</p>}
            </div>
          </div>
        ) : (
          <SomethingWrong onRestart={restart} />
        )}
      </div>
    </main>
  );
};

export default CardQuiz;
