import { useCallback, useEffect, useMemo, useState } from "react";
import { getResult, nextQuestion, totalQuestions, type QuizQuestion, type QuizResult } from "@/lib/quiz";

export interface QuizState {
  path: string[];
  question: QuizQuestion | null;
  result: QuizResult | null;
  /** 1-based number of the question on screen. */
  step: number;
  total: number;
  answer: (value: string) => void;
  back: () => void;
  restart: () => void;
}

/**
 * One quiz engine shared by every design. Each screen renders straight from `path`;
 * nothing waits on an animation to appear.
 */
export function useQuiz({ scrollOnChange = true } = {}): QuizState {
  const [path, setPath] = useState<string[]>([]);

  useEffect(() => {
    if (scrollOnChange) window.scrollTo?.({ top: 0 });
  }, [path.length, scrollOnChange]);

  const question = nextQuestion(path);
  const result = useMemo(() => getResult(path), [path]);

  return {
    path,
    question,
    result,
    step: path.length + 1,
    total: totalQuestions(path),
    answer: useCallback((value: string) => setPath(p => [...p, value]), []),
    back: useCallback(() => setPath(p => p.slice(0, -1)), []),
    restart: useCallback(() => setPath([]), []),
  };
}
