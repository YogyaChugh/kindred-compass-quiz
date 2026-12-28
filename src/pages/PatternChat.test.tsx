import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import PatternChat from "./PatternChat";
import { saveChat } from "@/lib/savedChat";
import { OPENER_OPTIONS } from "../../api/_lib/pattern/opener";

Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  cleanup();
  localStorage.clear();
});

describe("the opening topics", () => {
  it("shows them at the start, sends the one tapped, then leaves an open question", async () => {
    const send = vi.fn().mockResolvedValue({ messages: ["What happened?"], options: [], open: true, chat: "t" });
    render(<PatternChat send={send} />);
    for (const o of OPENER_OPTIONS) expect(screen.getByRole("button", { name: o })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: OPENER_OPTIONS[1] }));
    expect(await screen.findByText("What happened?")).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith(OPENER_OPTIONS[1], undefined);
    for (const o of OPENER_OPTIONS) expect(screen.queryByRole("button", { name: o })).toBeNull();
  });
});

it("offers a new chat when there wasn't enough for a pattern", async () => {
  const send = vi.fn().mockResolvedValue({ messages: ["Not enough to go on yet."], options: [], open: false, chat: "t" });
  render(<PatternChat send={send} />);
  fireEvent.click(screen.getByRole("button", { name: OPENER_OPTIONS[3] }));
  fireEvent.click(await screen.findByRole("button", { name: "New chat" }));
  expect(screen.getByRole("button", { name: OPENER_OPTIONS[0] })).toBeInTheDocument();
  expect(screen.queryByText("Not enough to go on yet.")).toBeNull();
});

it("doesn't bring back options from a chat saved earlier", () => {
  saveChat({ lines: [{ from: "them", text: "Who went quiet first?" }], last: { messages: [], options: ["me", "them"], open: true, chat: "t" } });
  render(<PatternChat send={vi.fn()} />);
  expect(screen.getByText("Who went quiet first?")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "them" })).toBeNull();
});
