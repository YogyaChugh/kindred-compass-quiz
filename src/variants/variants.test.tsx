import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ComponentType } from "react";
import EditorialQuiz from "./v1/EditorialQuiz";
import ConversationQuiz from "./v2/ConversationQuiz";
import CardQuiz from "./v3/CardQuiz";
import { nextQuestion, STATUS_QUESTION } from "@/lib/quiz";

window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};

const VERSIONS: [string, ComponentType, string][] = [
  ["v1 editorial", EditorialQuiz, "Find your pattern"],
  ["v2 conversation", ConversationQuiz, "Okay, let's go"],
  ["v3 card", CardQuiz, "Find my pattern"],
];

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

const pick = (label: string) => {
  // In the conversation, an answer also shows as a bubble, so press the button.
  const buttons = screen.getAllByRole("button", { name: label });
  fireEvent.click(buttons[buttons.length - 1]);
};

const show = (C: ComponentType) =>
  render(
    <MemoryRouter>
      <C />
    </MemoryRouter>,
  );

const mockApi = (status: number, body: unknown) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe.each(VERSIONS)("%s", (_name, C, start) => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("opens on one line and one button, with no tick box anywhere", () => {
    show(C);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: start })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("reaches a result on every one of the 46 answer paths", () => {
    const paths = allLabelPaths();
    expect(paths.length).toBe(46);
    for (const labels of paths) {
      cleanup();
      show(C);
      pick(start);
      pick(STATUS_QUESTION.options[0].label === labels[0] ? labels[0] : labels[0]);
      labels.slice(1).forEach(pick);
      const result = screen.getByTestId("result");
      expect(within(result).getByText(/Your dating pattern/i)).toBeInTheDocument();
      expect(screen.queryByRole("checkbox")).toBeNull();
    }
    // 46 full run-throughs can pass the default 5 seconds on a slow build machine.
  }, 20_000);

  it("shows the full read after an email and says honestly that nothing was saved", async () => {
    const fetchSpy = mockApi(503, { saved: false, sent: false, reason: "not_configured" });
    show(C);
    pick(start);
    allLabelPaths()[0].forEach(pick);
    const form = screen.getByLabelText("Your email").closest("form")!;
    fireEvent.submit(form);
    expect(await screen.findByRole("alert")).toHaveTextContent(/valid email/);
    fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "maya@example.com" } });
    fireEvent.submit(form);
    expect(await screen.findByText("The risk to watch")).toBeInTheDocument();
    expect(await screen.findByText(/wasn't saved and nothing was sent/)).toBeInTheDocument();
    expect(screen.queryByText(/emailed you/)).toBeNull();
    const body = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(body).toMatchObject({ email: "maya@example.com", website: "" });
    expect(fetchSpy.mock.calls[0][0]).toBe("/api/lead");
  });

  it("says the read was emailed only when the server says so", async () => {
    mockApi(200, { saved: true, sent: true });
    show(C);
    pick(start);
    allLabelPaths()[5].forEach(pick);
    fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "maya@example.com" } });
    fireEvent.submit(screen.getByLabelText("Your email").closest("form")!);
    expect(await screen.findByText("We've emailed you a copy.")).toBeInTheDocument();
  });

  it("goes back a question and starts over", async () => {
    show(C);
    pick(start);
    const [first, second] = allLabelPaths()[0];
    pick(first);
    pick(second);
    fireEvent.click(screen.getByRole("button", { name: /Back|Undo/ }));
    expect(screen.getAllByRole("button", { name: second }).length).toBeGreaterThan(0);
    allLabelPaths()[0].slice(1).forEach(pick);
    fireEvent.click(screen.getByRole("button", { name: /Start over|Take it again/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: start })).toBeInTheDocument());
  });
});
