import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { sentence, type QuizResult } from '@/lib/quiz';

export function shareText(result: QuizResult, link: string): string {
  return `My dating pattern is ${result.name}: ${sentence(result.primary)} What's yours? ${link}`;
}

const PatternCard = ({ result }: { result: QuizResult }) => {
  const [note, setNote] = useState('');
  const link = `${window.location.origin}/quiz`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText(result, link));
      setNote('Copied. Paste it into your story or a chat.');
    } catch {
      setNote("Couldn't copy here. Take a screenshot of the card instead.");
    }
  };

  return (
    <section>
      <h2 className="font-display text-3xl font-bold text-foreground mb-4">Your pattern card</h2>
      <div
        data-testid="pattern-card"
        className="mx-auto w-full max-w-sm aspect-[9/14] rounded-3xl p-7 flex flex-col gap-3 text-primary-foreground shadow-soft"
        style={{ background: 'linear-gradient(160deg, hsl(340 82% 52%), hsl(340 80% 64%) 55%, hsl(345 100% 85%))' }}
      >
        <p className="font-body text-sm font-semibold opacity-90">My dating pattern</p>
        <p className="font-display text-5xl font-bold leading-none">{result.name}</p>
        <p className="font-body text-lg font-medium leading-snug">{sentence(result.primary)}</p>
        <div className="mt-auto rounded-2xl bg-white/20 p-4 font-body text-sm">
          <span className="font-semibold">One thing to try:</span> {sentence(result.helps)}
        </div>
        <p className="font-body text-xs font-semibold opacity-90">Find yours at Kindred Compass by Meant2Bae</p>
      </div>
      <Button onClick={copy} variant="outline" className="mt-4 w-full rounded-full h-12 font-body font-semibold">
        <Copy className="w-4 h-4 mr-2" /> Copy share text
      </Button>
      {note && <p className="mt-2 text-center font-body text-sm text-muted-foreground" aria-live="polite">{note}</p>}
    </section>
  );
};

export default PatternCard;
