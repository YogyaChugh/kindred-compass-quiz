import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { OPENER, OPENER_OPTIONS } from "../../api/_lib/pattern/opener";
import { ChatError, emailFromServer, sendToServer, settingsFromServer, type GetSettings, type Reply, type Send, type SendEmail, type ShownEmail } from "@/lib/patternApi";
import { loadChat, loadDraft, patternText, saveChat, saveDraft, type Line, type Saved } from "@/lib/savedChat";
import "./PatternChat.css";

/** The pattern chat. It opens straight into the conversation, or back where they left it. */

interface Props {
  send?: Send;
  email?: SendEmail;
  save?: (text: string) => void;
  settings?: GetSettings;
}

/** Shown above the message box whenever the server saves chats, so they know before they type. */
export const SAVED_NOTICE = "This chat is saved by Meant2Bae to help us improve it. Leave out anything you'd rather not share, like full names.";

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Most replies take 2 to 7 seconds. After this long we say it is still coming. */
const SLOW_MS = 8000;
const START: Line[] = OPENER.map(text => ({ from: "them", text }));

function download(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "my-dating-pattern.txt" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What they can do with their pattern. Shown once they have it, and never in the way of it. */
const Keep = ({ text, onSave, onEmail, onAgain, keeps }: { text: string; onSave: (text: string) => void; onEmail?: (email: string) => ReturnType<SendEmail>; onAgain?: () => void; keeps?: boolean }) => {
  const [asking, setAsking] = useState(false);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"" | "sending" | "sent">("");
  const [error, setError] = useState("");
  const [shown, setShown] = useState<ShownEmail | null>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (asking) form.current?.scrollIntoView?.({ block: "end" });
  }, [asking]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === "sending" || !onEmail) return;
    setState("sending");
    setError("");
    try {
      const instead = (await onEmail(email.trim())) as ShownEmail | undefined;
      setShown(instead ?? null);
      setState(instead ? "" : "sent");
      setAsking(false);
    } catch (err) {
      setState("");
      setError(err instanceof Error ? err.message : "We couldn't send it. You can save a copy instead.");
    }
  };

  return (
    <div className="pc-keep">
      <div className="pc-links">
        <button type="button" onClick={() => onSave(text)}>Save a copy</button>
        {onEmail && state !== "sent" && <button type="button" aria-expanded={asking} onClick={() => setAsking(a => !a)}>Email it to me</button>}
        {onAgain && <button type="button" onClick={onAgain}>New chat</button>}
      </div>
      {asking && (
        <form ref={form} onSubmit={submit}>
          <div className="pc-email">
            <input type="email" required maxLength={254} autoComplete="email" aria-label="Your email" placeholder="Your email" value={email} onChange={e => setEmail(e.target.value)} />
            <button type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending" : "Send"}</button>
          </div>
          <p className="pc-note">
            {keeps ? "We keep your address with this chat and your pattern." : "We use your address only to send this."}
          </p>
        </form>
      )}
      {state === "sending" && <p role="status">Writing it from your chat. This can take a few seconds.</p>}
      {state === "sent" && <p role="status">Sent. Check your inbox.</p>}
      {shown && (
        <div className="pc-mail">
          <p role="status">This is a preview, so nothing was sent. The email they'd get:</p>
          <p>{shown.subject}</p>
          <iframe title="The email" sandbox="" srcDoc={shown.html} />
        </div>
      )}
      {error && <p className="pc-error" role="alert">{error}</p>}
    </div>
  );
};

const PatternChat = ({ send = sendToServer, email = emailFromServer, save = download, settings = settingsFromServer }: Props) => {
  const [saves, setSaves] = useState(false);
  useEffect(() => {
    let live = true;
    settings().then(s => live && setSaves(s.saves));
    return () => {
      live = false;
    };
  }, [settings]);
  const [saved] = useState(loadChat);
  const [lines, setLines] = useState<Line[]>(saved?.lines ?? START);
  const [last, setLast] = useState<Reply | null>(saved?.last ?? null);
  const [text, setText] = useState(loadDraft);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [over, setOver] = useState(false);
  const open = !over && (last?.open ?? true);
  // Topics at the start, and yes or no under the pattern. A chat saved before that rule can still hold others.
  const options = !last ? OPENER_OPTIONS : last.name ? last.options : [];
  const pattern = patternText(lines);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [lines, busy, error, slow]);

  const say = async (raw: string) => {
    const said = raw.trim();
    if (!said || busy || !open) return;
    const before = lines;
    setBusy(true);
    setError("");
    setText("");
    const mine: Line[] = [...before, { from: "you", text: said }];
    setLines(mine);
    saveDraft(raw);
    const late = setTimeout(() => setSlow(true), SLOW_MS);
    const answered = () => {
      clearTimeout(late);
      setSlow(false);
    };
    try {
      const reply = await send(said, last?.chat, saves);
      answered();
      saveDraft("");
      const theirs = reply.messages.map((message, i): Line => ({ from: "them", text: message, name: i ? undefined : reply.name }));
      // Kept before it's shown, so closing the page halfway loses nothing. A chat that turned to someone's safety is forgotten.
      saveChat(reply.support ? null : { lines: [...mine, ...theirs], last: reply });
      for (const [i, line] of theirs.entries()) {
        // Longer things arrive one message at a time, at reading speed.
        if (i) await wait(Math.min(2200, 500 + theirs[i - 1].text.length * 12));
        setLines(l => [...l, line]);
      }
      setLast(reply);
    } catch (e) {
      answered();
      saveDraft("");
      setLines(before);
      if (e instanceof ChatError && e.over) setOver(true);
      // Back in the box, ahead of anything they typed while waiting.
      else setText(typed => (typed.trim() ? `${raw} ${typed}` : raw));
      setError(e instanceof Error ? e.message : "That didn't go through. Send it again.");
    } finally {
      setBusy(false);
      box.current?.focus({ preventScroll: true });
    }
  };

  const again = () => {
    saveChat(null);
    setLines(START);
    setLast(null);
    setOver(false);
    setError("");
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    say(text);
  };

  return (
    <main className="pc">
      <header className="pc-top">
        <img src="/meant2bae-logo.png" alt="Meant2Bae" width={127} height={20} />
      </header>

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
          {slow && <p className="pc-slow" role="status">Still thinking. This one is taking longer than usual.</p>}
          {!busy && open && !!options.length && (
            <div className="pc-taps">
              {options.map(o => (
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
          {!busy && pattern && !last?.support && (
            <Keep
              key={pattern}
              text={pattern}
              onSave={save}
              onEmail={last?.canEmail && !over ? to => email(to, last.chat, saves) : undefined}
              keeps={last?.keepsEmail === true}
              onAgain={!open || saved ? again : undefined}
            />
          )}
          {!busy && (over || (!open && !last?.support)) && !pattern && (
            <div className="pc-keep pc-links"><button type="button" onClick={again}>New chat</button></div>
          )}
          <div ref={end} />
        </div>
      </div>

      {saves && (open || busy) && <p className="pc-saved">{SAVED_NOTICE}</p>}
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
