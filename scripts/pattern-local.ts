/**
 * Runs the pattern chat on this computer with sub agents, without OpenRouter: one agent (Haiku) plays the
 * chat, another plays the visitor. This file does what the server does: it keeps the chat, builds the note
 * for each message, checks the replies and sends one back once. How to run a test: docs/haiku-local-test.md.
 *
 *   npx tsx scripts/pattern-local.ts chat <visitor> [reply.json]
 *   npx tsx scripts/pattern-local.ts visitor <visitor> [answer.txt]
 *   npx tsx scripts/pattern-local.ts show <visitor>...
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod/v4";
import { check, oneQuestion, schemaOf, soundsUnsafe, stageOf, type AiReply, type Chat } from "../api/_lib/pattern/engine";
import { CORE } from "../api/_lib/pattern/rules";
import { applyReply, hear, newChat, NOTE_TAG, toMessages } from "../api/_lib/pattern/turn";
import { PEOPLE } from "../api/_lib/pattern/people";

const OUT = process.env.PATTERN_RUN ?? join(tmpdir(), "pattern-run");
mkdirSync(OUT, { recursive: true });
const [side, ...rest] = process.argv.slice(2);
const [id, file] = rest;
const person = PEOPLE.find(p => p.id === id);
if (!person || !["chat", "visitor", "show"].includes(side)) {
  console.log(`Use: chat | visitor | show, then one of: ${PEOPLE.map(p => p.id).join(" ")}`);
  process.exit(1);
}
const at = (name: string, who = id) => join(OUT, `${who}.${name}`);
const read = (name: string, who = id) => (existsSync(at(name, who)) ? readFileSync(at(name, who), "utf8") : undefined);
const quit = (text: string): never => { console.log(text); process.exit(0); };
async function waitFor(name: string): Promise<string | null> {
  for (let i = 0; i < 100; i++) {
    const t = read(name);
    if (t !== undefined) return t;
    if (read("over") !== undefined) return null;
    await new Promise(r => setTimeout(r, 1000));
  }
  return quit("STILL WAITING. Run the same command again, without a file.");
}

interface Log { visitor?: string; chat?: string[]; name?: string; kind?: string; basis?: string; stage?: string; sentBack?: string; why?: string; failed?: string; over?: string }
interface State { chat: Chat; n: number; waiting: boolean; shown?: string; note?: string; first?: { ai: AiReply; serious: boolean; unproven?: "one_person" | "nothing" }; log: Log[] }

if (side === "show") {
  for (const who of rest) {
    const p = PEOPLE.find(x => x.id === who);
    const raw = read("json", who);
    if (!p || !raw) { console.log(`\n##### ${who}: no chat yet`); continue; }
    const s = JSON.parse(raw) as State;
    console.log(`\n##### ${who}: ${p.title}\nTRUTH: ${p.truth}\nFAIR: ${p.fair.join(", ")}\n`);
    for (const l of s.log) {
      if (l.visitor) console.log(`V: ${l.visitor}`);
      if (l.sentBack) console.log(`   [sent back: ${l.sentBack} || ${l.why}]`);
      if (l.failed) console.log(`   [both tries failed: ${l.failed}]`);
      if (l.chat) console.log(`C (${l.stage} > ${l.kind}${l.basis ? ` ${l.basis}` : ""})${l.name ? ` <${l.name}>` : ""}: ${l.chat.join(" | ")}`);
      if (l.over) console.log(`   [over: ${l.over}]`);
    }
    console.log(`NOTES: ${JSON.stringify(s.chat.notes ?? [])}`);
  }
  process.exit(0);
}

if (side === "visitor") {
  let n = Number(read("turn") ?? "0");
  if (!n) {
    console.log(`WHO YOU ARE\n${person.who ?? person.script?.join(" / ")}\n\nThe chat opened with: "So what's going on with you and dating right now?"\nYour first answer was: "${person.first}"\n`);
    n = 1;
    writeFileSync(at("turn"), "1");
  }
  if (file) {
    if (read(`q${n}`) === undefined) quit("There is no new message to answer yet. Run the command without a file.");
    const answer = readFileSync(file, "utf8").trim().slice(0, 500);
    writeFileSync(at(`a${n}`), answer || ".");
    writeFileSync(at("turn"), String(++n));
    if (answer === "BYE") quit("YOU LEFT THE CHAT. YOU ARE DONE.");
  }
  const q = await waitFor(`q${n}`);
  if (q === null) quit("THE CHAT IS OVER. YOU ARE DONE.");
  quit(`THE CHAT SAYS:\n${q}${read("over") !== undefined ? "\nTHE CHAT IS OVER. YOU ARE DONE." : ""}`);
}

const s: State = read("json") ? JSON.parse(read("json")!) : { chat: newChat(id, 0), n: 0, waiting: false, log: [] };
const save = () => writeFileSync(at("json"), JSON.stringify(s, null, 1));
const over = (why: string) => { s.log.push({ over: why }); save(); writeFileSync(at("over"), why); quit(`THE CHAT IS OVER (${why}). YOU ARE DONE.`); };
const listen = (text: string) => {
  if (!hear(s.chat, text)) over("closed");
  s.log.push({ visitor: text });
  // The live server stops here by itself and shows its own help text.
  if (soundsUnsafe(text)) over("the server's own safety check");
};
/** What the AI gets for this message, as in ai.ts. */
const show = () => {
  const now: Chat = s.first?.unproven ? { ...s.chat, only: s.first.unproven } : s.chat;
  const messages = toMessages(now, s.note);
  const job = messages.pop()!.content;
  const shape = `${stageOf(now)}${now.only ?? ""}${now.warned ? "!" : ""}`;
  console.log(`THE CHAT SO FAR\n${messages.slice(1).map(m => `${m.role === "user" ? "THEM" : "YOU"}: ${m.content}`).join("\n")}\n\n<${NOTE_TAG}>\n${job}\n</${NOTE_TAG}>`);
  if (shape !== s.shown) console.log(`\nTHE FORM TO FILL IN (JSON schema)\n${JSON.stringify(z.toJSONSchema(schemaOf(now)))}`);
  s.shown = shape;
  save();
};

if (!read("json")) {
  listen(person.first);
  console.log(`SYSTEM PROMPT\n${CORE}\n\n`);
  show();
  quit("");
}
if (file && !s.waiting) {
  const now: Chat = s.first?.unproven ? { ...s.chat, only: s.first.unproven } : s.chat;
  let ai: AiReply;
  try {
    ai = schemaOf(now).parse(JSON.parse(readFileSync(file, "utf8"))) as AiReply;
  } catch (e) {
    quit(`THE FORM IS NOT VALID, fill it in again: ${String((e as Error).message).slice(0, 600)}`);
  }
  ai = ai!;
  if (ai.reply.kind === "question") ai.reply.text = oneQuestion(ai.reply.text.trim());
  const p = check(ai, s.chat);
  if ((p.serious.length || p.minor.length) && !s.first) {
    s.first = { ai, serious: p.serious.length > 0, unproven: p.unproven };
    s.note = [...p.serious, ...p.minor].join(" ");
    s.log.push({ sentBack: "text" in ai.reply ? ai.reply.text : ai.reply.kind === "read" ? `${ai.reply.basis}: ${ai.reply.mirror}` : ai.reply.kind, why: s.note });
    show();
    quit("");
  }
  if (s.first && (p.serious.length || p.unproven)) {
    if (!s.first.serious && !s.first.unproven) ai = s.first.ai;
    else {
      s.log.push({ failed: [...p.serious, ...p.minor].join(" ") });
      s.first = s.note = undefined;
      console.log("BOTH TRIES BROKE THE RULES. The visitor saw an error and sent their message again. Fill in the form once more.");
      show();
      quit("");
    }
  }
  const stage = stageOf(s.chat);
  const said = applyReply(s.chat, ai);
  s.log.push({ chat: said.messages, name: said.name, kind: ai.reply.kind, stage, ...(ai.reply.kind === "read" ? { basis: ai.reply.basis } : {}) });
  s.first = s.note = undefined;
  s.n++;
  s.waiting = true;
  save();
  writeFileSync(at(`q${s.n}`), (said.name ? `[Your pattern: ${said.name}]\n` : "") + said.messages.join("\n"));
  if (!said.open) over(ai.reply.kind);
}
if (s.waiting) {
  let answer: string | undefined | null = person.script ? person.script[s.n - 1] : (await waitFor(`a${s.n}`))?.trim();
  if (!answer || answer === "BYE" || (person.script && s.chat.phase === "after")) over("the visitor left");
  s.waiting = false;
  listen(answer!);
}
show();
