import { useCallback, useState } from "react";
import type { View } from "../../api/pattern";

/** Everything a design needs to run the pattern chat. The rules and limits live on the server. */

const MESSAGES: Record<string, string> = {
  chats_used_up: "You've used your chats for today. Come back tomorrow.",
  chat_used_up: "This chat has reached its limit. Start a new one.",
  busy_today: "We've hit today's limit for everyone. Please try again tomorrow.",
  not_connected: "The chat isn't connected yet.",
  chat_expired: "This chat has expired. Start a new one.",
  answer_too_long: "That's a bit long. Keep it under 500 characters.",
  empty_answer: "Type something first.",
  no_answer: "We couldn't get a real answer just now, so we're not going to make one up. Try again.",
};

export interface Line {
  from: "ai" | "you";
  text: string;
}

export function usePatternChat() {
  const [view, setView] = useState<View | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  /** Resolves to true once the server has replied. On false the chat is as it was, so they can resend. */
  const send = useCallback(async (body: Record<string, unknown>, said?: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/pattern", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({ error: "no_answer" }));
      if (!res.ok) {
        setError(MESSAGES[data.error] ?? "Something went wrong. Try again.");
        return false;
      }
      const next = data as View;
      setView(next);
      setLines(l => [
        ...l,
        ...(said ? [{ from: "you" as const, text: said }] : []),
        ...(next.type === "question" ? [{ from: "ai" as const, text: next.text }] : []),
      ]);
      return true;
    } catch {
      setError("We couldn't reach the server. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    view,
    lines,
    busy,
    error,
    start: (name: string, status: string) => send({ action: "start", name, status }),
    answer: (text: string) =>
      view?.type === "question" ? send({ action: "answer", chat: view.chat, answer: text }, text) : Promise.resolve(false),
    confirm: (fits: boolean, correction = "") =>
      view?.type === "read" ? send({ action: "confirm", chat: view.chat, fits, correction }, correction || undefined) : Promise.resolve(false),
    restart: () => {
      setView(null);
      setLines([]);
      setError("");
    },
  };
}
