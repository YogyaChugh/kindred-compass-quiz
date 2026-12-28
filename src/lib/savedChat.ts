import { CAPS } from "../../api/_lib/pattern/limits";
import type { Reply } from "./patternApi";

/**
 * The conversation, kept only in this browser so people can close the page and come back.
 * We never store it. It is forgotten after a week.
 */

export interface Line {
  from: "them" | "you";
  text: string;
  /** The pattern's name, shown above the first message of the read. */
  name?: string;
}

export interface Saved {
  lines: Line[];
  last: Reply | null;
}

const KEY = "pattern-chat";

export function loadChat(now = Date.now()): Saved | undefined {
  try {
    const { at, lines, last } = JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {};
    if (Array.isArray(lines) && lines.length && last && now - at < CAPS.chatDays * 86_400_000) return { lines, last };
    localStorage.removeItem(KEY);
  } catch {
    // Storage is off or unreadable, so this visit starts fresh.
  }
  return undefined;
}

/** Null forgets it. */
export function saveChat(chat: Saved | null) {
  try {
    if (chat) localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), ...chat }));
    else localStorage.removeItem(KEY);
  } catch {
    // Private windows can refuse. The chat still works until the page is closed.
  }
}

const DRAFT = "pattern-chat-draft";

/** The message being sent, so reloading a slow page doesn't lose it. Gone when it's answered or the tab is closed. */
export const loadDraft = (): string => {
  try {
    return sessionStorage.getItem(DRAFT) ?? "";
  } catch {
    return "";
  }
};
export function saveDraft(text: string) {
  try {
    if (text) sessionStorage.setItem(DRAFT, text);
    else sessionStorage.removeItem(DRAFT);
  } catch {
    // As above.
  }
}

/** The latest pattern as plain text, or null before there is one. */
export function patternText(lines: Line[]): string | null {
  const start = lines.map(l => Boolean(l.name)).lastIndexOf(true);
  if (start < 0) return null;
  const rest = lines.slice(start);
  const stop = rest.findIndex(l => l.from === "you");
  const read = (stop < 0 ? rest : rest.slice(0, stop)).filter((l, i) => !i || !l.text.endsWith("?"));
  return [rest[0].name, ...read.map(l => l.text), "From my pattern chat with Meant2Bae"].join("\n\n");
}
