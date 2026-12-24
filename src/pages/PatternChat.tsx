import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { OPENER } from "../../api/_lib/pattern/opener";
import { sendToServer, type Reply, type Send } from "@/lib/patternApi";
import { LOOKS, type Look } from "@/lib/patternLooks";
import "./PatternChat.css";

/** The pattern chat. It opens straight into the conversation and stays there. */

interface Line {
  from: "them" | "you";
  text: string;
  /** The pattern's name, shown above the first message of the read. */
  name?: string;
}

export interface Saved {
  lines: Line[];
  last: Reply | null;
  people?: Reply["people"];
}

const lookFromUrl = (): Look => {
  const asked = new URLSearchParams(window.location.search).get("look");
  return LOOKS.find(l => l === asked) ?? "messages";
};

interface Props {
  look?: Look;
  send?: Send;
  saved?: Saved;
  onChange?: (s: Saved) => void;
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const START: Line[] = OPENER.map(text => ({ from: "them", text }));

const PatternChat = ({ look = lookFromUrl(), send = sendToServer, saved, onChange }: Props) => {
  const [lines, setLines] = useState<Line[]>(saved?.lines ?? START);
  const [last, setLast] = useState<Reply | null>(saved?.last ?? null);
  const [people, setPeople] = useState<NonNullable<Reply["people"]>>(saved?.people ?? []);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const open = last?.open ?? true;

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [lines, busy, error, look]);
  useEffect(() => {
    if (!busy) onChange?.({ lines, last, people });
  }, [busy, lines, last, people, onChange]);
  const pattern = lines.filter(l => l.name).pop()?.name;

  const say = async (raw: string) => {
    const said = raw.trim();
    if (!said || busy || !open) return;
    const before = lines;
    setBusy(true);
    setError("");
    setText("");
    setLines([...before, { from: "you", text: said }]);
    try {
      const reply = await send(said, last?.chat);
      if (reply.people) setPeople(reply.people);
      for (const [i, message] of reply.messages.entries()) {
        // Longer things arrive one message at a time, at reading speed.
        if (i) await wait(Math.min(2200, 500 + reply.messages[i - 1].length * 12));
        setLines(l => [...l, { from: "them", text: message, name: i ? undefined : reply.name }]);
      }
      setLast(reply);
    } catch (e) {
      setLines(before);
      setText(raw);
      setError(e instanceof Error ? e.message : "That didn't go through. Send it again.");
    } finally {
      setBusy(false);
      box.current?.focus({ preventScroll: true });
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    say(text);
  };

  return (
    <main className={`pc pc-look-${look}`}>
      <header className="pc-top">
        <img src="/meant2bae-logo.png" alt="Meant2Bae" width={127} height={20} />
      </header>

      {look === "notes" && (
        <aside className={`pc-notes${people.length || pattern ? "" : " pc-empty"}`} aria-label="Notes so far">
          {pattern && <p className="pc-found">{pattern}</p>}
          {people.map(p => (
            <p key={p.who} className="pc-note">
              <strong>{p.who}</strong>
              {p.what_happened}
            </p>
          ))}
          {!people.length && <p className="pc-hint">I'll keep track of who you tell me about here.</p>}
        </aside>
      )}

      <div className="pc-scroll">
        <div className="pc-thread">
          <ol aria-live="polite">
            {lines.map((l, i) => (
              <li key={i} className={`pc-line pc-${l.from}${lines[i + 1]?.from === l.from ? "" : " pc-tail"}`}>
                {l.name && <strong className="pc-name">{l.name}</strong>}
                {l.text}
              </li>
            ))}
          </ol>
          {busy && (
            <div className="pc-line pc-them pc-tail pc-dots" role="status" aria-label="Typing">
              <i /><i /><i />
            </div>
          )}
          {!busy && open && !!last?.options.length && (
            <div className="pc-taps">
              {last.options.map(o => (
                <button key={o} type="button" onClick={() => say(o)}>{o}</button>
              ))}
            </div>
          )}
          {!busy && last?.support && (
            <p className="pc-help">
              If you might be in danger, call your local emergency number. You can find a free helpline for your country at{" "}
              <a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">findahelpline.com</a>.
            </p>
          )}
          {error && <p className="pc-error" role="alert">{error}</p>}
          <div ref={end} />
        </div>
      </div>

      {(open || busy) && (
        <form
          className="pc-box"
          onSubmit={e => {
            e.preventDefault();
            say(text);
          }}
        >
          <textarea
            ref={box}
            rows={1}
            maxLength={500}
            aria-label="Message"
            placeholder="Message"
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={onKey}
          />
          <button type="submit" aria-label="Send" disabled={busy || !text.trim()}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
            </svg>
          </button>
        </form>
      )}
    </main>
  );
};

export default PatternChat;
