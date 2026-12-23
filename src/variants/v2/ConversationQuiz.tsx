import { useEffect, useRef, useState } from 'react';
import { useQuiz } from '@/lib/useQuiz';
import { COACHING_URL, copyShareLink, readItems, useEmailUnlock } from '@/lib/useEmailUnlock';
import { nextQuestion, sentence } from '@/lib/quiz';
import Wordmark from '@/components/quiz/Wordmark';
import { Honeypot, SomethingWrong, StatusNote } from '@/variants/shared';

/**
 * v2, Conversation: the quiz is a short text thread. Meant2Bae asks, you tap a reply,
 * and the result arrives as the last message. The email is typed into the reply box.
 */

const Bot = ({ children }: { children: React.ReactNode }) => (
  <div className="flex justify-start animate-rise">
    <div className="max-w-[85%] rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[17px] leading-snug text-foreground shadow-sm">
      {children}
    </div>
  </div>
);

const Me = ({ children }: { children: React.ReactNode }) => (
  <div className="flex justify-end animate-rise">
    <div className="max-w-[85%] rounded-[22px] rounded-br-md bg-wine px-4 py-3 text-[17px] leading-snug text-primary-foreground">
      {children}
    </div>
  </div>
);

const ConversationQuiz = () => {
  const quiz = useQuiz({ scrollOnChange: false });
  const [started, setStarted] = useState(false);
  const unlock = useEmailUnlock(quiz.result, quiz.path, 'v2');
  const [shareNote, setShareNote] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [quiz.path.length, started, unlock.unlocked, unlock.saved]);

  const restart = () => {
    quiz.restart();
    unlock.reset();
    setShareNote('');
    setStarted(false);
  };

  // Rebuild the thread from the answers so far.
  const history: { q: string; a: string }[] = [];
  for (let i = 0; i < quiz.path.length; i++) {
    const q = nextQuestion(quiz.path.slice(0, i));
    const a = q?.options.find(o => o.value === quiz.path[i]);
    if (q && a) history.push({ q: q.text, a: a.label });
  }

  const result = quiz.result;
  const finished = started && !quiz.question;

  return (
    <main className="min-h-screen bg-background flex flex-col">
      <header className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border">
        <div className="mx-auto max-w-xl px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="h-9 w-9 rounded-full bg-wine text-primary-foreground grid place-items-center font-display">
              M
            </span>
            <div className="leading-tight">
              <Wordmark className="text-lg" />
              <p className="text-xs text-muted-foreground">Pattern check</p>
            </div>
          </div>
          {started && (
            <button onClick={restart} className="text-sm text-muted-foreground hover:text-foreground min-h-[44px]">
              Start over
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 mx-auto w-full max-w-xl px-5 py-6 space-y-3" aria-live="polite">
        <Bot>Things keep ending the same way? Let's work out why.</Bot>
        <Bot>Four quick questions. Tap a reply.</Bot>

        {started && (
          <>
            <Me>Okay, let's go</Me>
            {history.map((h, i) => (
              <div key={i} className="space-y-3">
                <Bot>{h.q}</Bot>
                <Me>{h.a}</Me>
              </div>
            ))}
            {quiz.question && <Bot>{quiz.question.text}</Bot>}
          </>
        )}

        {finished && result && (
          <div data-testid="result" className="space-y-3">
            <Bot>Here's what I'm seeing.</Bot>
            <div className="flex justify-start animate-rise">
              <div className="max-w-[90%] rounded-[22px] rounded-bl-md bg-wine-deep px-5 py-5 text-primary-foreground">
                <p className="text-xs uppercase tracking-wide text-wine-soft">Your dating pattern</p>
                <h1 className="mt-1 font-display text-3xl leading-tight">{result.name}</h1>
                <p className="mt-3 text-[17px] leading-snug">{sentence(result.primary)}</p>
              </div>
            </div>
            {!unlock.unlocked && <Bot>Want the rest? Drop your email below and I'll show you the risk to watch and one thing to try.</Bot>}
            {unlock.unlocked && (
              <>
                <Me>{unlock.email.trim()}</Me>
                {readItems(result).map(item => (
                  <Bot key={item.label}>
                    <span className="block text-xs uppercase tracking-wide text-muted-foreground">{item.label}</span>
                    {item.text}
                  </Bot>
                ))}
                <Bot>
                  If you'd like help with it,{' '}
                  <a href={COACHING_URL} target="_blank" rel="noopener noreferrer" className="text-crimson underline underline-offset-4">
                    a Meant2Bae coach can work through it with you
                  </a>
                  .
                </Bot>
                <div className="pt-1 text-center">
                  <StatusNote saving={unlock.saving} saved={unlock.saved} sent={unlock.sent} note={unlock.note} className="text-xs text-muted-foreground" />
                </div>
                <div className="text-center">
                  <button
                    onClick={async () => setShareNote(await copyShareLink('v2'))}
                    className="text-sm text-wine underline-offset-4 hover:underline min-h-[44px]"
                  >
                    Share the quiz
                  </button>
                  {shareNote && <p className="text-xs text-muted-foreground break-all">{shareNote}</p>}
                </div>
              </>
            )}
          </div>
        )}

        {finished && !result && <SomethingWrong onRestart={restart} />}
        <div ref={endRef} />
      </div>

      {/* Reply area: chips while asking, an email box once the result is in. Gone once the read is shown. */}
      {!(finished && (unlock.unlocked || !result)) && (
      <div className="sticky bottom-0 bg-background/95 backdrop-blur border-t border-border">
        <div className="mx-auto max-w-xl px-5 py-4">
          {!started && (
            <div className="flex flex-wrap gap-2 justify-end">
              <button onClick={() => setStarted(true)} className="rounded-full bg-wine text-primary-foreground px-5 min-h-[44px]">
                Okay, let's go
              </button>
            </div>
          )}
          {started && quiz.question && (
            <div className="flex flex-wrap gap-2 justify-end" role="group" aria-label="Replies">
              {quiz.path.length > 0 && (
                <button onClick={quiz.back} className="rounded-full px-4 min-h-[44px] text-sm text-muted-foreground mr-auto">
                  Undo
                </button>
              )}
              {quiz.question.options.map(o => (
                <button
                  key={o.value}
                  onClick={() => quiz.answer(o.value)}
                  className="rounded-full border border-wine/40 text-wine px-4 min-h-[44px] text-[15px] hover:bg-wine hover:text-primary-foreground"
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          {finished && result && !unlock.unlocked && (
            <form onSubmit={unlock.submit} noValidate>
              <div className="flex gap-2">
                <label htmlFor="v2-email" className="sr-only">Your email</label>
                <input
                  id="v2-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="Your email"
                  value={unlock.email}
                  onChange={e => unlock.setEmail(e.target.value)}
                  className="flex-1 min-w-0 rounded-full border border-border bg-white px-4 h-11 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-wine"
                />
                <button type="submit" className="rounded-full bg-wine text-primary-foreground px-5 h-11 shrink-0">
                  Send
                </button>
              </div>
              <Honeypot value={unlock.website} onChange={unlock.setWebsite} />
              {unlock.error && <p role="alert" className="mt-2 text-sm text-crimson">{unlock.error}</p>}
              <p className="mt-2 text-xs text-muted-foreground">Used only to send you this read.</p>
            </form>
          )}
        </div>
      </div>
      )}
    </main>
  );
};

export default ConversationQuiz;
