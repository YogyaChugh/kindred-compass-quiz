import { useState, type FormEvent } from "react";
import { QUESTION_MAP } from "@/lib/questions";
import { usePatternChat } from "@/lib/usePatternChat";

/** A deliberately plain page for trying the pattern chat. The real designs will use the same hook. */

const button = "rounded-full bg-wine text-primary-foreground px-6 min-h-[48px] font-medium disabled:opacity-50";
const field = "w-full rounded-2xl bg-white border border-input px-4 py-3 text-base";

const PatternChat = () => {
  const chat = usePatternChat();
  const { view, busy } = chat;
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [text, setText] = useState("");
  const [fits, setFits] = useState<boolean | null>(null);

  const reply = async (value: string) => {
    if (value.trim() && !busy && (await chat.answer(value.trim()))) setText("");
  };
  const correct = async (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() && !busy && (await chat.confirm(false, text.trim()))) setText("");
  };
  const restart = () => {
    chat.restart();
    setText("");
    setFits(null);
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-xl px-6 py-10 space-y-6">
        <h1 className="font-display text-3xl text-wine">Pattern chat, test page</h1>

        {!view && (
          <form
            className="space-y-4"
            onSubmit={e => {
              e.preventDefault();
              if (name.trim() && status && !busy) chat.start(name.trim(), status);
            }}
          >
            <label className="block">
              What should I call you?
              <input className={`${field} mt-2`} value={name} maxLength={40} onChange={e => setName(e.target.value)} />
            </label>
            <fieldset>
              <legend>Where are you at with dating right now?</legend>
              {QUESTION_MAP.q1.options?.map(o => (
                <label key={o.value} className="flex items-center gap-3 min-h-[44px]">
                  <input type="radio" name="status" checked={status === o.value} onChange={() => setStatus(o.value)} />
                  {o.label}
                </label>
              ))}
            </fieldset>
            <button className={button} disabled={busy || !name.trim() || !status}>Start</button>
          </form>
        )}

        <ol className="space-y-3" aria-live="polite">
          {chat.lines.map((l, i) => (
            <li key={i} className={l.from === "you" ? "text-right text-wine font-medium" : ""}>{l.text}</li>
          ))}
        </ol>

        {view?.type === "question" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Question {view.number} of up to {view.max}</p>
            {view.options.map(o => (
              <button key={o} disabled={busy} onClick={() => reply(o)} className={`${field} text-left disabled:opacity-50`}>{o}</button>
            ))}
            <form
              className="space-y-3"
              onSubmit={e => {
                e.preventDefault();
                reply(text);
              }}
            >
              <textarea
                aria-label="Your answer"
                className={field}
                rows={3}
                maxLength={500}
                placeholder={view.options.length ? "Or say it your way" : "Type your answer"}
                value={text}
                onChange={e => setText(e.target.value)}
              />
              <button className={button} disabled={busy || !text.trim()}>Send</button>
            </form>
          </div>
        )}

        {view?.type === "read" && (
          <section className="space-y-5" data-testid="read">
            <div className="rounded-3xl bg-wine text-primary-foreground p-7">
              <h2 className="font-display text-3xl">{view.name}</h2>
              <p className="mt-4 text-lg leading-relaxed">{view.text}</p>
            </div>
            <div>
              <h3 className="font-medium">Why we think so</h3>
              <ul className="mt-2 space-y-2">
                {view.evidence.map(e => (
                  <li key={e.quote}>You said "{e.quote}". <span className="text-muted-foreground">{e.shows}</span></li>
                ))}
              </ul>
            </div>
            {view.askIfItFits && fits !== false && (
              <div className="space-y-3">
                <p>Does this sound like you?</p>
                <button className={button} disabled={busy} onClick={() => chat.confirm(true)}>Yes</button>{" "}
                <button className={button} disabled={busy} onClick={() => setFits(false)}>Not quite</button>
              </div>
            )}
            {view.askIfItFits && fits === false && (
              <form onSubmit={correct} className="space-y-3">
                <textarea aria-label="What's off?" placeholder="What's off?" className={field} rows={3} maxLength={500} value={text} onChange={e => setText(e.target.value)} />
                <button className={button} disabled={busy || !text.trim()}>Look again</button>
              </form>
            )}
          </section>
        )}

        {view?.type === "support" && (
          <section className="space-y-3">
            <p className="text-lg">{view.text}</p>
            <p>
              If you might be in danger, call your local emergency number. Free helplines by country:{" "}
              <a className="underline" href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">findahelpline.com</a>
            </p>
          </section>
        )}
        {view?.type === "done" && <p className="text-lg">Glad it fits. Take care of yourself.</p>}

        {busy && <p role="status" className="text-muted-foreground">Thinking…</p>}
        {chat.error && <p role="alert" className="text-crimson font-medium">{chat.error}</p>}
        {view && <button className="underline min-h-[44px]" onClick={restart}>Start again</button>}
      </div>
    </main>
  );
};

export default PatternChat;
