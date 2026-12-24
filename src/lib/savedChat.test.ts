import { beforeEach, describe, expect, it } from "vitest";
import { loadChat, patternText, saveChat, type Line } from "./savedChat";

const lines: Line[] = [
  { from: "you", text: "hi" },
  { from: "them", name: "Old", text: "old read" },
  { from: "you", text: "not really" },
  { from: "them", name: "Goes flat", text: "You cool off." },
  { from: "them", text: "Try two more dates." },
  { from: "them", text: "Does that sound like you?" },
  { from: "you", text: "private words" },
];
const last = { messages: [], options: [], open: true };

describe("the chat kept in the browser", () => {
  beforeEach(() => localStorage.clear());

  it("comes back, and is gone after a week or when forgotten", () => {
    saveChat({ lines, last });
    expect(loadChat()?.lines).toEqual(lines);
    expect(loadChat(Date.now() + 8 * 86_400_000)).toBeUndefined();
    expect(localStorage.length).toBe(0);
    saveChat({ lines, last });
    saveChat(null);
    expect(loadChat()).toBeUndefined();
  });

  it("starts fresh when what's there is broken", () => {
    localStorage.setItem("pattern-chat", "{oops");
    expect(loadChat()).toBeUndefined();
  });

  it("saves only the latest pattern", () => {
    expect(patternText(lines.slice(0, 1))).toBeNull();
    expect(patternText(lines)).toBe("Goes flat\n\nYou cool off.\n\nTry two more dates.\n\nFrom my pattern chat with Meant2Bae");
  });
});
