import { PATTERNS, type Pattern } from "../../supabase/functions/analyze-patterns/patterns.js";
import { QUESTION_MAP } from "./questions.js";

export interface QuizOption {
  value: string;
  label: string;
}

export interface QuizQuestion {
  id: string;
  text: string;
  options: QuizOption[];
}

export interface QuizResult {
  /** Branch key, e.g. "A2/chase" */
  key: string;
  /** Full answer path used to pick the pattern, e.g. "A2/chase/focus_on_them" */
  patternPath: string;
  name: string;
  primary: string;
  alt: string;
  risk: string;
  helps: string;
}

const opts = (pairs: [string, string][]): QuizOption[] =>
  pairs.map(([value, label]) => ({ value, label }));

/** Step 1 reuses the chat's dating-status options so both flows ask the same thing. */
export const STATUS_QUESTION: QuizQuestion = {
  id: "status",
  text: "Where are you at with dating right now?",
  options: (QUESTION_MAP.q1.options ?? []).map(o => ({ value: o.value, label: o.label })),
};

/** Step 2: the three top branches of the rule set (A1–A3). */
export const BRANCH_QUESTION: QuizQuestion = {
  id: "branch",
  text: "When it doesn't work out, what usually happens?",
  options: opts([
    ["A1", "I lose interest in them"],
    ["A2", "I like them more than they like me"],
    ["A3", "It fizzles before it goes anywhere"],
  ]),
};

/** Step 3, keyed by branch. */
export const DRIVER_QUESTIONS: Record<string, QuizQuestion> = {
  A1: {
    id: "driver",
    text: "What's usually behind it?",
    options: opts([
      ["no_spark", "There's just no spark"],
      ["nitpicking", "I start noticing little things"],
      ["standards", "I stop respecting them a bit"],
    ]),
  },
  A2: {
    id: "driver",
    text: "Which sounds most like you?",
    options: opts([
      ["chase", "I end up chasing"],
      ["invest_early", "I get invested really early"],
      ["timing", "My timing feels off"],
      ["dont_know", "Honestly, I'm not sure"],
    ]),
  },
  A3: {
    id: "driver",
    text: "Where does it usually stall?",
    options: opts([
      ["stuck_texting", "We get stuck texting"],
      ["lame", "Conversations feel flat"],
      ["lose_interest", "One of us loses interest"],
      ["not_clicking", "We just don't click"],
      ["dont_know", "I can't tell when it dies"],
    ]),
  },
};

/** Step 4, keyed by "branch/driver". Branches with no entry end after step 3. */
export const DETAIL_QUESTIONS: Record<string, QuizQuestion> = {
  "A1/no_spark": {
    id: "detail",
    text: "What does the no-spark feel like?",
    options: opts([
      ["no_physical", "No physical pull"],
      ["too_available", "They're too keen, too soon"],
      ["platonic", "It feels like friendship"],
      ["cant_explain", "Something feels off, I can't say what"],
      ["off_or_boring", "Great on paper, but I feel nothing"],
    ]),
  },
  "A1/nitpicking": {
    id: "detail",
    text: "Why do the little things get to you?",
    options: opts([
      ["no_attraction", "Honestly, I'm just not attracted"],
      ["small_things_big", "Small things feel like big things"],
      ["pull_back", "It's my cue to pull back"],
      ["avoid_mistakes", "I don't want to repeat a mistake"],
      ["comparing_options", "I wonder if there's someone better"],
    ]),
  },
  "A1/standards": {
    id: "detail",
    text: "Where does that come from?",
    options: opts([
      ["past_relationships", "Past relationships"],
      ["external_pressure", "How I was raised"],
      ["earned", "They didn't try hard enough"],
      ["not_sure", "I'm not sure"],
    ]),
  },
  "A2/chase": {
    id: "detail",
    text: "What keeps you chasing?",
    options: opts([
      ["focus_on_them", "I focus on whether they like me"],
      ["uncertainty_attraction", "Not knowing is exciting"],
    ]),
  },
  "A2/invest_early": {
    id: "detail",
    text: "Why so early?",
    options: opts([
      ["catch_feelings", "I catch feelings fast"],
      ["misread", "I read more into it than is there"],
      ["familiar", "Giving more feels familiar"],
    ]),
  },
  "A2/timing": {
    id: "detail",
    text: "How is it off?",
    options: opts([
      ["too_strong", "I come on too strong"],
      ["wait_too_long", "I wait too long to show interest"],
    ]),
  },
  "A3/stuck_texting": {
    id: "detail",
    text: "What keeps it in the texts?",
    options: opts([
      ["bad_texter", "I'm not a great texter"],
      ["cant_tell_if_theyre_interested", "I can't tell if they're interested"],
      ["dont_know_when", "I don't know when to suggest meeting"],
      ["nervous", "I get nervous about meeting"],
      ["waiting", "I'm waiting for them to ask"],
    ]),
  },
  "A3/lame": {
    id: "detail",
    text: "What makes it flat?",
    options: opts([
      ["interview", "It feels like an interview"],
      ["run_out", "We run out of things to say"],
      ["no_flirting_play", "There's no flirting or play"],
      ["not_giving", "They don't give much back"],
      ["dont_know_how_interesting", "I don't know how to be interesting"],
    ]),
  },
  "A3/lose_interest": {
    id: "detail",
    text: "Why does interest drop?",
    options: opts([
      ["bored_newness", "The newness wears off"],
      ["burnt_out", "I'm burnt out on dating"],
      ["distracted", "Life gets busy"],
      ["not_excited", "I'm just not that excited"],
      ["small_turnoff", "A small turn-off kills it"],
    ]),
  },
  "A3/not_clicking": {
    id: "detail",
    text: "What's the mismatch?",
    options: opts([
      ["energy_mismatch", "Our energy doesn't match"],
      ["more_effort", "One of us puts in more"],
      ["texting_mismatch", "Different texting styles"],
      ["timing_off", "Bad timing"],
      ["want_different", "We want different things"],
    ]),
  },
  "A3/dont_know": {
    id: "detail",
    text: "When does it usually die?",
    options: opts([
      ["first_messages", "In the first few messages"],
      ["few_days", "After a few days"],
      ["before_meet", "Right before we'd meet"],
      ["randomly", "No clear point"],
    ]),
  },
};

/** Draft names, one per branch. Shown as the headline of the result and the share card. */
export const PATTERN_NAMES: Record<string, string> = {
  "A1/no_spark": "The Spark Seeker",
  "A1/nitpicking": "The Fine-Tooth Comb",
  "A1/standards": "The High Bar",
  "A2/chase": "The Chaser",
  "A2/invest_early": "The All-In Early",
  "A2/timing": "The Off-Beat",
  "A2/dont_know": "The Open Question",
  "A3/stuck_texting": "The Pen Pal",
  "A3/lame": "The Small-Talk Loop",
  "A3/lose_interest": "The Slow Fade",
  "A3/not_clicking": "The Near Miss",
  "A3/dont_know": "The Vanishing Point",
};

/**
 * Where the quiz stops short of a rule's full path (the rule set goes up to six levels deep),
 * this picks which rule to show. Without an entry, the first matching rule wins.
 */
const PREFERRED_RULE: Record<string, string> = {
  "A1/no_spark/no_physical": "A1/no_spark/no_physical/not_sure/unknown/not_mutual",
};

/** Answers after the status question, in order: [branch, driver, detail?]. */
export function nextQuestion(path: string[]): QuizQuestion | null {
  if (path.length === 0) return STATUS_QUESTION;
  if (path.length === 1) return BRANCH_QUESTION;
  if (path.length === 2) return DRIVER_QUESTIONS[path[1]] ?? null;
  if (path.length === 3) return DETAIL_QUESTIONS[`${path[1]}/${path[2]}`] ?? null;
  return null;
}

/** Total questions for the path taken so far (3 or 4), for the progress bar. */
export function totalQuestions(path: string[]): number {
  if (path.length >= 3 && !DETAIL_QUESTIONS[`${path[1]}/${path[2]}`]) return 3;
  return 4;
}

export function isComplete(path: string[]): boolean {
  return path.length >= 2 && nextQuestion(path) === null;
}

function findRule(codes: string[]): Pattern | undefined {
  const joined = codes.join("/");
  const preferred = PREFERRED_RULE[joined];
  if (preferred) {
    const hit = PATTERNS.find(p => p.p.join("/") === preferred);
    if (hit) return hit;
  }
  return PATTERNS.find(p => codes.every((c, i) => p.p[i] === c));
}

export function getResult(path: string[]): QuizResult | null {
  if (!isComplete(path)) return null;
  const codes = path.slice(1);
  const rule = findRule(codes);
  if (!rule) return null;
  const key = `${codes[0]}/${codes[1]}`;
  return {
    key,
    patternPath: codes.join("/"),
    name: PATTERN_NAMES[key] ?? "Your pattern",
    primary: rule.primary,
    alt: rule.alt,
    risk: rule.risk,
    helps: rule.helps,
  };
}

/** Adds a full stop unless the line already ends in one. */
export const sentence = (s: string) => (/[.!?]["'”’)]*$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** The text people paste when they share their pattern card. */
export function shareText(result: QuizResult, link: string): string {
  return `My dating pattern is ${result.name}: ${sentence(result.primary)} What's yours? ${link}`;
}
