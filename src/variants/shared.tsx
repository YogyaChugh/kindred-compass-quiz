/** Small pieces every design shares. */

/** Hidden from people; bots that fill it in are turned away by the server. */
export const Honeypot = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <input
    type="text"
    name="website"
    tabIndex={-1}
    autoComplete="off"
    aria-hidden="true"
    className="hidden"
    value={value}
    onChange={e => onChange(e.target.value)}
  />
);

/** Says plainly whether the email was kept. */
export const StatusNote = ({
  saving,
  saved,
  sent = false,
  note,
  className = 'text-muted-foreground',
}: {
  saving: boolean;
  saved: boolean | null;
  sent?: boolean;
  note: string;
  className?: string;
}) => {
  if (saving) return <p className={`text-sm ${className}`}>Saving your email…</p>;
  if (sent) return <p className={`text-sm ${className}`}>We've emailed you a copy.</p>;
  if (saved) return <p className={`text-sm ${className}`}>Got it. Your email is saved.</p>;
  if (note) return <p role="status" className={`text-sm ${className}`}>{note}</p>;
  return null;
};

export const SomethingWrong = ({ onRestart, tone = 'paper' }: { onRestart: () => void; tone?: 'paper' | 'wine' }) => (
  <div className="py-24 text-center px-6" role="alert">
    <h1 className={`font-display text-4xl ${tone === 'wine' ? 'text-primary-foreground' : 'text-wine'}`}>
      Something went wrong with that answer.
    </h1>
    <button
      onClick={onRestart}
      className={`mt-8 rounded-full px-7 py-3 min-h-[48px] ${tone === 'wine' ? 'bg-background text-wine' : 'bg-wine text-primary-foreground'}`}
    >
      Start again
    </button>
  </div>
);
