import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, render, screen, fireEvent, cleanup } from "@testing-library/react";
import PatternChat, { SAVED_NOTICE } from "./PatternChat";
import { saveChat } from "@/lib/savedChat";
import { OPENER_OPTIONS } from "../../api/_lib/pattern/opener";

Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe("the opening topics", () => {
  it("shows them at the start, sends the one tapped, then leaves an open question", async () => {
    const send = vi.fn().mockResolvedValue({ messages: ["What happened?"], options: [], open: true, chat: "t" });
    render(<PatternChat send={send} />);
    for (const o of OPENER_OPTIONS) expect(screen.getByRole("button", { name: o })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: OPENER_OPTIONS[1] }));
    expect(await screen.findByText("What happened?")).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith(OPENER_OPTIONS[1], undefined, false);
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

describe("a slow reply", () => {
  const type = (text: string) => {
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
  };
  const box = () => screen.getByLabelText("Message") as HTMLTextAreaElement;

  it("says it's still coming, then puts back what they typed if it never does", async () => {
    vi.useFakeTimers();
    try {
      let fail = (_: Error) => {};
      render(<PatternChat send={() => new Promise((_, no) => { fail = no; })} />);
      type("she just left");
      expect(screen.queryByText(/Still thinking/)).toBeNull();
      act(() => { vi.advanceTimersByTime(8000); });
      expect(screen.getByText(/Still thinking/)).toBeInTheDocument();
      fireEvent.change(box(), { target: { value: "hello?" } });
      await act(async () => fail(new Error("That took too long, so I stopped waiting. Send it again.")));
      expect(screen.queryByText(/Still thinking/)).toBeNull();
      expect(screen.getByRole("alert")).toHaveTextContent("Send it again");
      expect(box().value).toBe("she just left hello?");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the message when they reload while waiting, and forgets it once it's answered", async () => {
    render(<PatternChat send={() => new Promise(() => {})} />);
    type("she just left");
    cleanup();
    const send = vi.fn().mockResolvedValue({ messages: ["What happened?"], options: [], open: true, chat: "t" });
    render(<PatternChat send={send} />);
    expect(box().value).toBe("she just left");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("What happened?");
    cleanup();
    render(<PatternChat send={send} />);
    expect(box().value).toBe("");
  });
});

describe("when chats are saved", () => {
  it("says so above the message box before they type, and tells the server it did", async () => {
    const send = vi.fn().mockResolvedValue({ messages: ["What happened?"], options: [], open: true, chat: "t" });
    render(<PatternChat send={send} settings={async () => ({ saves: true })} />);
    expect(await screen.findByText(SAVED_NOTICE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: OPENER_OPTIONS[0] }));
    await screen.findByText("What happened?");
    expect(send).toHaveBeenCalledWith(OPENER_OPTIONS[0], undefined, true);
  });

  it("shows no notice and sends nothing extra when they aren't", async () => {
    const send = vi.fn().mockResolvedValue({ messages: ["What happened?"], options: [], open: true, chat: "t" });
    render(<PatternChat send={send} settings={async () => ({ saves: false })} />);
    fireEvent.click(screen.getByRole("button", { name: OPENER_OPTIONS[0] }));
    await screen.findByText("What happened?");
    expect(screen.queryByText(SAVED_NOTICE)).toBeNull();
    expect(send).toHaveBeenCalledWith(OPENER_OPTIONS[0], undefined, false);
  });
});
