import { useState } from 'react';
import { Lock, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { leadStore, isValidEmail, type SavedLead } from '@/lib/leadStore';
import { sentence, type QuizResult } from '@/lib/quiz';
import PatternCard from '@/components/quiz/PatternCard';
import Waitlist from '@/components/quiz/Waitlist';

interface Props {
  result: QuizResult;
  path: string[];
  referredBy: string | null;
  onRestart: () => void;
}

const FullRead = ({ result }: { result: QuizResult }) => (
  <dl className="font-body text-foreground/90 space-y-3">
    {result.alt && (
      <div>
        <dt className="font-semibold text-foreground">Another way to see it</dt>
        <dd>{sentence(result.alt)}</dd>
      </div>
    )}
    <div>
      <dt className="font-semibold text-foreground">The risk</dt>
      <dd>{sentence(result.risk)}</dd>
    </div>
    <div>
      <dt className="font-semibold text-foreground">One thing to try</dt>
      <dd>{sentence(result.helps)}</dd>
    </div>
  </dl>
);

const QuizResultView = ({ result, path, referredBy, onRestart }: Props) => {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [lead, setLead] = useState<SavedLead | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) return setError('Please enter a valid email address.');
    if (!consent) return setError('Please tick the box so we can email you your read.');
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

  return (
    <div>
      <p className="text-sm font-body font-semibold text-muted-foreground">Your dating pattern</p>
      <h1 className="font-display text-5xl font-bold text-primary leading-none mt-2 mb-4">{result.name}</h1>
      <p className="font-body text-lg text-foreground leading-relaxed">{sentence(result.primary)}</p>

      <div className="relative mt-6 rounded-2xl bg-card border border-border/60 p-5 shadow-card">
        {lead ? (
          <FullRead result={result} />
        ) : (
          <>
            <div aria-hidden className="blur-sm select-none pointer-events-none">
              <FullRead result={result} />
            </div>
            <div className="absolute inset-0 flex items-center justify-center gap-2 font-body font-semibold text-foreground">
              <Lock className="w-4 h-4" /> Your full read is ready
            </div>
          </>
        )}
      </div>

      {!lead ? (
        <form onSubmit={submit} className="mt-6 grid gap-3" noValidate>
          <label htmlFor="quiz-email" className="font-body text-sm font-medium text-foreground">
            Where should we send your full read?
          </label>
          <Input
            id="quiz-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="h-12 rounded-xl text-base font-body bg-card"
          />
          <label htmlFor="quiz-consent" className="flex items-start gap-3 font-body text-sm text-muted-foreground cursor-pointer">
            <Checkbox
              id="quiz-consent"
              checked={consent}
              onCheckedChange={v => setConsent(v === true)}
              className="mt-0.5"
            />
            <span>Email me my read and occasional Meant2Bae updates. I can unsubscribe any time.</span>
          </label>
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
          {error && <p role="alert" className="font-body text-sm text-destructive">{error}</p>}
          <Button
            type="submit"
            disabled={saving}
            className="rounded-full h-12 text-base font-body font-semibold shadow-soft"
          >
            {saving ? 'Unlocking…' : 'Unlock my full read'}
          </Button>
          <p className="font-body text-xs text-muted-foreground">
            We keep your email and quiz answers so we can send your read.
          </p>
        </form>
      ) : (
        <div className="mt-10 grid gap-10">
          <PatternCard result={result} />
          <Waitlist lead={lead} />
        </div>
      )}

      <button
        onClick={onRestart}
        className="mt-8 inline-flex items-center gap-1.5 text-sm font-body font-medium text-primary min-h-[44px]"
      >
        <RotateCcw className="w-4 h-4" /> Take it again
      </button>
    </div>
  );
};

export default QuizResultView;
