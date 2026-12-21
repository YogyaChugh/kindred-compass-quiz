import { describe, it, expect } from "vitest";
import {
  BRANCH_QUESTION,
  DETAIL_QUESTIONS,
  DRIVER_QUESTIONS,
  PATTERN_NAMES,
  STATUS_QUESTION,
  getResult,
  isComplete,
  nextQuestion,
  sentence,
  totalQuestions,
} from "./quiz";

/** Every complete answer path the quiz can produce. */
function allPaths(): string[][] {
  const out: string[][] = [];
  const walk = (path: string[]) => {
    const q = nextQuestion(path);
    if (!q) return out.push(path);
    q.options.forEach(o => walk([...path, o.value]));
  };
  walk([STATUS_QUESTION.options[0].value]);
  return out;
}

describe("quiz flow", () => {
  it("asks status, then branch, then driver", () => {
    expect(nextQuestion([])).toBe(STATUS_QUESTION);
    expect(nextQuestion(["single"])).toBe(BRANCH_QUESTION);
    expect(nextQuestion(["single", "A2"])).toBe(DRIVER_QUESTIONS.A2);
    expect(nextQuestion(["single", "A2", "chase"])).toBe(DETAIL_QUESTIONS["A2/chase"]);
  });

  it("reuses the chat's five dating-status options", () => {
    expect(STATUS_QUESTION.options).toHaveLength(5);
  });

  it("ends after three questions when a branch has no detail step", () => {
    expect(nextQuestion(["single", "A2", "dont_know"])).toBeNull();
    expect(totalQuestions(["single", "A2", "dont_know"])).toBe(3);
    expect(isComplete(["single", "A2", "dont_know"])).toBe(true);
  });

  it("gives every complete path a named result with a risk and one thing to try", () => {
    const paths = allPaths();
    expect(paths.length).toBe(46);
    for (const path of paths) {
      const r = getResult(path);
      expect(r, path.join("/")).not.toBeNull();
      expect(r!.name).toBe(PATTERN_NAMES[r!.key]);
      expect(r!.primary.length).toBeGreaterThan(10);
      expect(r!.risk.length).toBeGreaterThan(5);
      expect(r!.helps.length).toBeGreaterThan(5);
    }
  });

  it("uses the rule set's wording for the chosen path", () => {
    const r = getResult(["single", "A2", "chase", "focus_on_them"])!;
    expect(r.name).toBe("The Chaser");
    expect(r.primary).toBe("Your self-worth is tied to being chosen");
  });

  it("returns no result for an unfinished quiz", () => {
    expect(getResult(["single", "A1"])).toBeNull();
  });

  it("adds a full stop only when needed", () => {
    expect(sentence("Done")).toBe("Done.");
    expect(sentence("Done?")).toBe("Done?");
  });
});
