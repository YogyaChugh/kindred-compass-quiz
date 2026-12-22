import Wordmark from '@/components/quiz/Wordmark';

interface Props {
  step: number;
  total: number;
  onBack: () => void;
}

/** Back, wordmark and "2 of 4", over a segmented progress bar, as on Meant2Bae's readiness quiz. */
const QuizTopBar = ({ step, total, onBack }: Props) => (
  <div className="w-full">
    <div className="grid grid-cols-3 items-center">
      <button
        onClick={onBack}
        className="justify-self-start text-sm text-muted-foreground hover:text-foreground min-h-[44px] pr-4"
      >
        Back
      </button>
      <Wordmark className="justify-self-center text-xl" />
      <span className="justify-self-end text-sm text-muted-foreground" aria-live="polite">
        {step} of {total}
      </span>
    </div>
    <div className="mt-3 flex gap-1.5" role="progressbar" aria-label="Quiz progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={step - 1}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i < step ? 'bg-wine' : 'bg-secondary'}`} />
      ))}
    </div>
  </div>
);

export default QuizTopBar;
