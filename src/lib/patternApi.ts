import type { View } from "../../api/pattern";

/** One message to the pattern chat. The rules and limits live on the server. */

const MESSAGES: Record<string, string> = {
  chats_used_up: "That's all your chats for today. Come back tomorrow.",
  chat_used_up: "This chat has gone as far as it can.",
  busy_today: "We've hit today's limit for everyone. Please try again tomorrow.",
  not_connected: "The chat isn't connected yet.",
  chat_expired: "This chat is too old to pick up again. Reload to talk again.",
  answer_too_long: "That's a bit long. Keep it under 500 characters.",
  no_answer: "That didn't go through. Send it again.",
};

export type Reply = View;
/** Rejects with an Error whose message can be shown as it is. */
export type Send = (text: string, chat?: string) => Promise<Reply>;

export const sendToServer: Send = async (text, chat) => {
  const res = await fetch("/api/pattern", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, chat }),
  }).catch(() => {
    throw new Error("Couldn't connect. Send it again.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(MESSAGES[data.error] ?? MESSAGES.no_answer);
  return data as Reply;
};
