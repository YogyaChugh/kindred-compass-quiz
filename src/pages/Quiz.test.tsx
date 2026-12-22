import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Quiz from "./Quiz";
import { LOCAL_LEADS_KEY } from "@/lib/leadStore";
import { nextQuestion, STATUS_QUESTION } from "@/lib/quiz";

// jsdom has no ResizeObserver; the Radix checkbox needs one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
window.scrollTo = () => {};

const renderQuiz = (entry = "/quiz?ref=friend01") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Quiz />
    </MemoryRouter>,
  );

const pick = (label: string) => fireEvent.click(screen.getByRole("button", { name: label }));

/** Every complete answer path, as option labels. */
function allLabelPaths(): string[][] {
  const out: string[][] = [];
  const walk = (values: string[], labels: string[]) => {
    const q = nextQuestion(values);
    if (!q) return out.push(labels);
    q.options.forEach(o => walk([...values, o.value], [...labels, o.label]));
  };
  walk([STATUS_QUESTION.options[1].value], [STATUS_QUESTION.options[1].label]);
  return out;
}

describe("quiz page", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("opens on the first question, with the chat offered as a side door", () => {
    renderQuiz("/");
    expect(screen.getByRole("heading", { level: 1, name: "What's your dating pattern?" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Where are you at with dating right now?" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /chat with the pattern checker/i })).toHaveAttribute("href", "/chat");
  });

  it("ends on a filled result card for every one of the 46 answer paths", () => {
    const paths = allLabelPaths();
    expect(paths).toHaveLength(46);
    for (const labels of paths) {
      renderQuiz();
      labels.forEach(pick);
      const card = screen.getByTestId("result-card");
      expect(within(card).getByRole("heading", { level: 1 }).textContent!.length).toBeGreaterThan(3);
      expect(within(card).getByRole("heading", { name: "Get your full read" })).toBeInTheDocument();
      cleanup();
    }
  });

  it("still shows the result when answers are tapped as fast as possible", () => {
    renderQuiz();
    ["Going on dates but nothing's sticking", "I like them more than they like me", "I end up chasing", "I focus on whether they like me"].forEach(pick);
    expect(screen.getByRole("heading", { level: 1, name: "The Chaser" })).toBeVisible();
  });

  it("gates the full read behind an email and consent, then shows the card and next steps", async () => {
    renderQuiz();
    ["Going on dates but nothing's sticking", "I like them more than they like me", "I end up chasing", "I focus on whether they like me"].forEach(pick);

    fireEvent.change(screen.getByLabelText(/your email/i), { target: { value: "maya@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /send my read/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/tick the box/i);

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /send my read/i }));

    expect(await screen.findByRole("heading", { name: "Your full read" })).toBeInTheDocument();
    expect(screen.getByText("One thing to try this week")).toBeInTheDocument();
    expect(screen.getByTestId("pattern-card")).toHaveTextContent("The Chaser");
    expect(screen.getByRole("link", { name: "Date better" })).toHaveAttribute("href", "https://www.meant2bae.com/coaching");
    expect(screen.getByRole("link", { name: "Find my person" })).toHaveAttribute("href", "https://www.meant2bae.com/matchmaking");

    const saved = JSON.parse(localStorage.getItem(LOCAL_LEADS_KEY)!);
    expect(saved[0]).toMatchObject({ email: "maya@example.com", source: "quiz", referredBy: "friend01", patternName: "The Chaser" });
  });

  it("goes back a step and can start again", async () => {
    renderQuiz();
    pick("In a relationship");
    expect(screen.getByText("2 of 4")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { level: 1, name: "What's your dating pattern?" })).toBeInTheDocument();

    ["In a relationship", "It fizzles before it goes anywhere", "We get stuck texting", "I'm waiting for them to ask"].forEach(pick);
    fireEvent.click(screen.getByRole("button", { name: "Take it again" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "What's your dating pattern?" })).toBeInTheDocument());
  });
});
