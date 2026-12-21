import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Quiz from "./Quiz";
import { LOCAL_LEADS_KEY } from "@/lib/leadStore";

// jsdom has no ResizeObserver; the Radix checkbox needs one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const renderQuiz = () =>
  render(
    <MemoryRouter initialEntries={["/quiz?ref=friend01"]}>
      <Quiz />
    </MemoryRouter>,
  );

const pick = async (label: string) => fireEvent.click(await screen.findByRole("button", { name: label }));

describe("quiz page", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/quiz?ref=friend01");
  });

  it("walks through the questions, gates the full read, then shows the card and waitlist", async () => {
    renderQuiz();
    await pick("Going on dates but nothing's sticking");
    await pick("I like them more than they like me");
    await pick("I end up chasing");
    await pick("I focus on whether they like me");

    expect(await screen.findByRole("heading", { name: "The Chaser" })).toBeInTheDocument();
    expect(screen.getByText("Your full read is ready")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/where should we send/i), { target: { value: "maya@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /unlock my full read/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/tick the box/i);

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /unlock my full read/i }));

    expect(await screen.findByTestId("pattern-card")).toBeInTheDocument();
    expect(screen.getByText("One thing to try")).toBeInTheDocument();

    const saved = JSON.parse(localStorage.getItem(LOCAL_LEADS_KEY)!);
    expect(saved[0]).toMatchObject({ email: "maya@example.com", source: "quiz", referredBy: "friend01", patternName: "The Chaser" });

    fireEvent.click(screen.getByRole("button", { name: /join the waitlist/i }));
    await waitFor(() => expect(screen.getByTestId("invite-link")).toHaveTextContent(/\/quiz\?ref=[a-z0-9]{8}$/));
    expect(JSON.parse(localStorage.getItem(LOCAL_LEADS_KEY)!)[0].source).toBe("waitlist");
  });

  it("goes back a step", async () => {
    renderQuiz();
    await pick("In a relationship");
    fireEvent.click(await screen.findByRole("button", { name: /back/i }));
    expect(await screen.findByText("Where are you at with dating right now?")).toBeInTheDocument();
  });
});
