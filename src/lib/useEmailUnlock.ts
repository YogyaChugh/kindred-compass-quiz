import { useState } from "react";
import { isValidEmail, leadStore, type LeadStore } from "@/lib/leadStore";
import { sentence, type QuizResult } from "@/lib/quiz";

export interface ReadItem {
  label: string;
  text: string;
}

/** The part of the result shown once the visitor gives an email. */
export function readItems(result: QuizResult): ReadItem[] {
  return [
    ...(result.alt ? [{ label: "Another way to see it", text: sentence(result.alt) }] : []),
    { label: "The risk to watch", text: sentence(result.risk) },
    { label: "One thing to try this week", text: sentence(result.helps) },
  ];
}

/**
 * Email step shared by every design. A valid email shows the full read straight away,
 * whether or not the server could save it; the note says plainly when it couldn't.
 */
export function useEmailUnlock(result: QuizResult | null, path: string[], variant: string, store: LeadStore = leadStore) {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState("");

  const submit = async (e?: { preventDefault(): void }) => {
    e?.preventDefault();
    if (!result || saving) return;
    setError("");
    if (!isValidEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    setSaving(true);
    setUnlocked(true);
    const outcome = await store.save({
      email,
      variant,
      patternKey: result.patternPath,
      patternName: result.name,
      answers: path,
      website,
    });
    setSaved(outcome.saved);
    setSent(outcome.sent === true);
    setNote(outcome.note ?? "");
    setSaving(false);
  };

  const reset = () => {
    setUnlocked(false);
    setSaved(null);
    setSent(false);
    setNote("");
    setError("");
  };

  return { email, setEmail, website, setWebsite, error, saving, unlocked, saved, sent, note, submit, reset };
}

export async function copyShareLink(variant: string): Promise<string> {
  const link = `${window.location.origin}/${variant}`;
  try {
    await navigator.clipboard.writeText(link);
    return "Link copied. Send it to a friend.";
  } catch {
    return link;
  }
}

export const COACHING_URL = "https://www.meant2bae.com/coaching";
