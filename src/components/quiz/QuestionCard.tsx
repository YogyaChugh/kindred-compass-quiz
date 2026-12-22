import type { QuizQuestion } from '@/lib/quiz';

interface Props {
  question: QuizQuestion;
  onAnswer: (value: string) => void;
  /** "stacked" is the tilted card on the intro screen; "wide" is the in-quiz card. */
  variant?: 'stacked' | 'wide';
}

const Options = ({ question, onAnswer }: Omit<Props, 'variant'>) => (
  <div className="grid gap-2.5">
    {question.options.map(opt => (
      <button
        key={opt.value}
        onClick={() => onAnswer(opt.value)}
        className="text-left text-base text-foreground bg-white rounded-xl px-5 py-3.5 min-h-[52px] border border-white hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-wine transition-colors"
      >
        {opt.label}
      </button>
    ))}
  </div>
);

const QuestionCard = ({ question, onAnswer, variant = 'wide' }: Props) => {
  if (variant === 'stacked') {
    return (
      <div className="relative mx-auto w-full max-w-md">
        <div aria-hidden className="absolute inset-0 translate-x-2 translate-y-3 rotate-[4deg] rounded-[28px] bg-crimson" />
        <section className="relative -rotate-[2deg] rounded-[28px] bg-wine p-6 sm:p-7 shadow-soft" aria-label={question.text}>
          <h2 className="font-display text-2xl sm:text-[28px] leading-tight text-primary-foreground mb-5">{question.text}</h2>
          <Options question={question} onAnswer={onAnswer} />
        </section>
      </div>
    );
  }

  return (
    <section
      className="rounded-[28px] bg-wine p-6 sm:p-10 md:p-12 grid gap-6 md:grid-cols-2 md:items-center md:gap-12 animate-rise"
      aria-label={question.text}
    >
      <h2 className="font-display text-3xl sm:text-4xl md:text-[42px] leading-[1.12] text-primary-foreground">
        {question.text}
      </h2>
      <Options question={question} onAnswer={onAnswer} />
    </section>
  );
};

export default QuestionCard;
