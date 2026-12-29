import type { View } from "../../api/pattern";

/** Talks to the pattern chat. The rules and limits live on the server. */

const MESSAGES: Record<string, string> = {
  chats_used_up: "That's all your chats for today. Come back tomorrow.",
  chat_used_up: "This chat has gone as far as it can.",
  busy_today: "We've hit today's limit for everyone. Please try again tomorrow.",
  not_connected: "The chat isn't open right now. Please come back a little later.",
  chat_expired: "This chat is too old to pick up again.",
  bad_chat: "This chat can't be picked up again.",
  answer_too_long: "That's a bit long. Keep it under 500 characters.",
  no_answer: "That didn't go through. Send it again.",
  too_slow: "That took too long, so I stopped waiting. Send it again.",
  bad_email: "That email doesn't look right.",
  email_limit: "We've sent as many as we can for today. You can save a copy instead.",
  email_failed: "We couldn't send it just now. You can save a copy instead.",
  no_email: "We can't send email right now. You can save a copy instead.",
};
/** A little longer than the server allows itself (CAPS.replyMs), so its own answer comes first. */
const WAIT_MS = 40_000;
const OVER = ["chat_used_up", "chat_expired", "bad_chat"];

/** `message` can be shown as it is. `over` means this chat can't go on, so offer a new one. */
export class ChatError extends Error {
  constructor(message: string, public over = false) {
    super(message);
  }
}

export type Reply = View;
/** `noticed`: the page told them the chat is saved, so the server may save it. */
export type Send = (text: string, chat?: string, noticed?: boolean) => Promise<Reply>;
/** Previews with no sender set up show the email instead of sending it. */
export type ShownEmail = { subject: string; html: string };
export type SendEmail = (email: string, chat?: string, noticed?: boolean) => Promise<ShownEmail | void>;
/** Whether the server saves chats. False whenever it can't tell. */
export type GetSettings = () => Promise<{ saves: boolean }>;

const tooSlow = (e: unknown) => (e as Error)?.name === "TimeoutError";

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/pattern", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    // Missing in older browsers, which just wait.
    signal: AbortSignal.timeout?.(WAIT_MS),
  }).catch(e => {
    throw new ChatError(tooSlow(e) ? MESSAGES.too_slow : "Couldn't connect. Try again.");
  });
  const data = await res.json().catch(e => {
    if (tooSlow(e)) throw new ChatError(MESSAGES.too_slow);
    return {};
  });
  // Vercel's firewall answers 429 itself, without one of our codes.
  if (res.status === 429 && !data.error) throw new ChatError("That's a lot at once. Try again in a few minutes.");
  if (!res.ok) throw new ChatError(MESSAGES[data.error] ?? MESSAGES.no_answer, OVER.includes(data.error));
  return data;
}

export const sendToServer: Send = (text, chat, noticed) => post({ text, chat, ...(noticed ? { noticed: true } : {}) });
export const emailFromServer: SendEmail = async (email, chat, noticed) => {
  const { shown } = await post({ email, chat, ...(noticed ? { noticed: true } : {}) });
  return shown;
};
export const settingsFromServer: GetSettings = async () => {
  try {
    const res = await fetch("/api/pattern", { signal: AbortSignal.timeout?.(10_000) });
    const data = res.ok ? await res.json() : {};
    return { saves: data?.saves === true };
  } catch {
    return { saves: false };
  }
};
