import { useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { leadStore, isValidEmail, type SavedLead } from '@/lib/leadStore';
import { sentence, type QuizResult } from '@/lib/quiz';
import { inviteLink } from '@/lib/referral';
import PatternCard from '@/components/quiz/PatternCard';
import NextSteps from '@/components/quiz/NextSteps';

interface Props {
  result: QuizResult;
  path: string[];
  referredBy: string | null;
}

const LOCAL_ONLY = import.meta.env.VITE_LEAD_STORE !== 'supabase';

const FullRead = ({ result }: { result: QuizResult }) => (
  <dl className="space-y-5 text-primary-foreground">
    {result.alt && (
      <div>
        <dt className="text-sm text-wine-soft">Another way to see it</dt>
        <dd className="mt-1 text-lg leading-snug">{sentence(result.alt)}</dd>
      </div>
    )}
    <div>
      <dt className="text-sm text-wine-soft">The risk</dt>
      <dd className="mt-1 text-lg leading-snug">{sentence(result.risk)}</dd>
    </div>
    <div>
      <dt className="text-sm text-wine-soft">One thing to try this week</dt>
      <dd className="mt-1 text-lg leading-snug">{sentence(result.helps)}</dd>
    </div>
  </dl>
);

const QuizResultView = ({ result, path, referredBy }: Props) => {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [lead, setLead] = useState<SavedLead | null>(null);
  const [shareNote, setShareNote] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) return setError('Please enter a valid email address.');
    if (!consent) return setError('Please tick the box so we can send you your read.');
    setSaving(true);
    try {
      const saved = await leadStore.save({
        email,
        consent,
        source: 'quiz',
        patternKey: result.patternPath,
        patternName: result.name,
        datingStatus: path[0],
        answers: path,
        referredBy,
        website,
      });
      setLead(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const shareQuiz = async () => {
    const link = lead ? inviteLink(lead.referralCode) : inviteLink('').replace(/\?ref=$/, '');
    try {
      await navigator.clipboard.writeText(link);
      setShareNote('Link copied. Send it to a friend.');
    } catch {
      setShareNote(link);
    }
  };

  return (
    <div className="animate-rise">
      <section
        data-testid="result-card"
        className="rounded-[28px] bg-wine text-primary-foreground grid md:grid-cols-2 overflow-hidden"
      >
        <div className="p-7 sm:p-10 md:p-12">
          <p className="text-sm text-wine-soft">Your dating pattern</p>
          <h1 className="mt-3 font-display text-5xl sm:text-6xl leading-[1.02]">{result.name}</h1>
          <div className="my-6 h-px bg-white/15" />
          <p className="text-lg sm:text-xl leading-relaxed">{sentence(result.primary)}</p>
        </div>

        <div className="p-7 sm:p-10 md:p-12 border-t md:border-t-0 md:border-l border-white/15">
          {lead ? (
            <div aria-live="polite">
              <h2 className="font-display text-3xl">Your full read</h2>
              <div className="mt-6">
                <FullRead result={result} />
              </div>
              {LOCAL_ONLY && (
                <p className="mt-6 text-xs text-wine-soft">
                  Preview build: your email stayed in this browser and nothing was sent.
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <h2 className="font-display text-3xl">Get your full read</h2>
              <p className="mt-3 text-wine-soft leading-relaxed">
                What's driving it, the risk to watch, and one thing to try this week.
              </p>
              <label htmlFor="quiz-email" className="sr-only">Your email</label>
              <input
                id="quiz-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@email.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="mt-6 w-full rounded-full bg-white px-5 h-12 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-wine"
              />
              {/* Hidden from people; bots that fill it in are turned away by the server. */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
                value={website}
                onChange={e => setWebsite(e.target.value)}
              />
              <label htmlFor="quiz-consent" className="mt-4 flex items-start gap-3 text-sm text-wine-soft cursor-pointer">
                <Checkbox
                  id="quiz-consent"
                  checked={consent}
                  onCheckedChange={v => setConsent(v === true)}
                  className="mt-0.5 border-white/60 data-[state=checked]:bg-white data-[state=checked]:text-wine"
                />
                <span>Email me my read and the occasional note from Meant2Bae. I can unsubscribe any time.</span>
              </label>
              {error && <p role="alert" className="mt-3 text-sm text-white font-medium">{error}</p>}
              <button
                type="submit"
                disabled={saving}
                className="mt-5 rounded-full bg-background text-wine px-6 h-12 font-medium hover:bg-white disabled:opacity-70"
              >
                {saving ? 'Sending…' : 'Send my read'}
              </button>
            </form>
          )}
        </div>
      </section>

      <div className="mt-4 flex flex-wrap justify-end gap-4">
        <button onClick={shareQuiz} className="text-sm text-wine min-h-[44px] underline-offset-4 hover:underline">
          Share the quiz with your friends
        </button>
      </div>
      {shareNote && <p className="text-right text-sm text-muted-foreground break-all" aria-live="polite">{shareNote}</p>}

      {lead && (
        <div className="mt-14 grid gap-16">
          <PatternCard result={result} inviteCode={lead.referralCode} />
          <NextSteps />
        </div>
      )}
    </div>
  );
};

export default QuizResultView;
