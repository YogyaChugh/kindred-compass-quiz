import { useState } from 'react';
import { sentence, shareText, type QuizResult } from '@/lib/quiz';
import { inviteLink } from '@/lib/referral';

const PatternCard = ({ result, inviteCode }: { result: QuizResult; inviteCode: string }) => {
  const [note, setNote] = useState('');
  const link = inviteLink(inviteCode);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText(result, link));
      setNote('Copied. Paste it into your story or a chat.');
    } catch {
      setNote("Couldn't copy here. Take a screenshot of the card instead.");
    }
  };

  return (
    <section className="grid gap-10 md:grid-cols-2 md:items-center">
      <div>
        <h2 className="font-display text-4xl sm:text-5xl text-wine leading-tight">Your pattern card</h2>
        <p className="mt-4 text-foreground/80 text-lg max-w-md">
          Sized for a story. Friends who take the quiz from your link get their own.
        </p>
        <button
          onClick={copy}
          className="mt-6 rounded-full bg-wine text-primary-foreground px-6 h-12 font-medium hover:bg-wine-deep"
        >
          Copy share text
        </button>
        {note && <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">{note}</p>}
      </div>
      <div className="relative mx-auto w-full max-w-[320px]">
        <div aria-hidden className="absolute inset-0 translate-x-2 translate-y-3 rotate-[4deg] rounded-[28px] bg-crimson" />
        <div
          data-testid="pattern-card"
          className="relative -rotate-[2deg] aspect-[9/14] rounded-[28px] bg-wine p-7 flex flex-col text-primary-foreground shadow-soft"
        >
          <p className="font-display text-lg text-wine-soft">Meant2Bae</p>
          <p className="mt-auto text-sm text-wine-soft">My dating pattern</p>
          <p className="mt-1 font-display text-[44px] leading-none">{result.name}</p>
          <p className="mt-4 leading-snug">{sentence(result.primary)}</p>
          <p className="mt-auto pt-6 font-hand text-2xl text-white/90 leading-tight">{sentence(result.helps)}</p>
          <p className="mt-4 text-xs text-wine-soft">What's yours? Kindred Compass by Meant2Bae</p>
        </div>
      </div>
    </section>
  );
};

export default PatternCard;
