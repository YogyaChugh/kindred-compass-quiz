export type QuestionType = 'mcq' | 'text';

export interface QuestionOption {
  label: string;
  value: string;
  next?: string;
}

export interface Question {
  id: string;
  text: string;
  type: QuestionType;
  options?: QuestionOption[];
  placeholder?: string;
  next?: string;
}

// Only the initial MCQ questions — after these, the AI takes over
export const QUESTION_MAP: Record<string, Question> = {
  name: {
    id: 'name',
    text: "Before we start — what should I call you?",
    type: 'text',
    placeholder: 'Your first name or nickname...',
    next: 'q1',
  },

  q1: {
    id: 'q1',
    text: "Nice to meet you, {name}. So — where are you at with dating right now?",
    type: 'mcq',
    options: [
      { label: 'Single and trying to meet people', value: 'single' },
      { label: "Going on dates but nothing's sticking", value: 'dates_not_sticking' },
      { label: "Seeing someone (it's early)", value: 'seeing_someone' },
      { label: 'In a relationship', value: 'in_relationship' },
      { label: 'Just got out of something', value: 'just_ended' },
    ],
  },

  feedback: {
    id: 'feedback',
    text: "Was this helpful ?",
    type: 'mcq',
    options: [
      { label: 'Yes, spot on', value: 'helpful' },
      { label: 'Somewhat', value: 'somewhat' },
      { label: 'Not really', value: 'not_helpful' },
    ],
  },
};

export const FIRST_QUESTION_ID = 'name';

export function getQuestion(id: string): Question | undefined {
  return QUESTION_MAP[id];
}

export function processQuestionText(text: string, answers: Record<string, string>): string {
  return text.replace(/{(\w+)}/g, (_, key) => answers[key] || key);
}
