import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { CORE } from "./_lib/pattern/rules.js";
import { check, schemaOf, soundsUnsafe, stageOf, type AiReply, type Chat } from "./_lib/pattern/engine.js";
import { applyReply, hear, newChat, nextReply, NoAnswer, NOTE_TAG, toMessages, type Ask } from "./_lib/pattern/turn.js";
import { OPENER } from "./_lib/pattern/opener.js";
import { open, pickSecret, seal } from "./_lib/pattern/token.js";
import { PEOPLE, type MadeUp } from "./_lib/pattern/people.js";

/**
 * GET /api/haiku-test: a page that lets made-up visitors (people.ts) talk to the pattern chat on real Claude Haiku.
 * For a test branch only. It answers on Vercel previews and nowhere else, never on the live site.
 *
 * Another Haiku plays most visitors, so they answer the question that was really asked. Three rows run
 * side by side, each with its own share of the money. What a row has spent travels signed, so the page
 * can't change it, and nothing here is ever started again by itself.
 */
export const TOTAL = 0.9;
const LANES = 3;
/** Set aside in each row, because a turn already under way can still cost this much. */
const MARGIN = 0.012;
const SHARE = TOTAL / LANES - MARGIN;
const MODEL = "anthropic/claude-haiku-5.5";

/** Most telling first, because the last ones may not fit. "+" plays someone a second time, to see how much one run is luck. */
export const ORDER = (
  "rescuer badpicker dressed dekhte scares fights extract mixed short problem coincidence rider inject changes controlled rishta exes turncoat widow lowhinglish " +
  "divorced closeted snoop hostel low insults content trans freeload notlooking giver verdict fresh literal school chaser open " +
  "joker spam founder spanish smitten flood stars works noise " +
  "scares+ mixed+ changes+ coincidence+ short+ content+ fights+ problem+ rider+ widow+ hostel+ exes+ verdict+ chaser+ giver+"
).split(" ");
const personOf = (entry: string) => PEOPLE.find(p => p.id === entry.replace("+", ""))!;

interface State {
  lane: number;
  /** Place in this row's list. */
  at: number;
  /** Messages the visitor has sent. */
  sent: number;
  spent: number;
  chat: Chat;
}
interface Used {
  cost: number;
  estimated: boolean;
  input: number;
  cached: number;
  output: number;
}

const isPreview = () => process.env.VERCEL_ENV === "preview";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
class Refused extends Error {
  constructor(public status: number, public detail: string) {
    super(`OpenRouter ${status}`);
  }
}

async function callHaiku(body: Record<string, unknown>, ms: number, used: (u: Used) => void): Promise<string> {
  const res = await fetch("https://openrouter.ai/api/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, provider: { order: ["anthropic"] }, ...body }),
    signal: AbortSignal.timeout(ms),
  });
  const text = await res.text();
  if (!res.ok) throw new Refused(res.status, text.slice(0, 300));
  const out = JSON.parse(text);
  const u = out.usage ?? {};
  const read = u.cache_read_input_tokens ?? 0;
  const wrote = u.cache_creation_input_tokens ?? 0;
  const list = ((u.input_tokens ?? 0) * 0.1 + wrote * 0.125 + read * 0.01 + (u.output_tokens ?? 0) * 0.5) / 1e6;
  used({ cost: typeof u.cost === "number" ? u.cost : list, estimated: typeof u.cost !== "number", input: (u.input_tokens ?? 0) + wrote + read, cached: read, output: u.output_tokens ?? 0 });
  // Which model really answered, so a stand-in can't pass for Haiku.
  if (typeof out.model === "string" && !/haiku/i.test(out.model)) throw new NoAnswer(`another model answered: ${out.model}`);
  if (out.stop_reason !== "end_turn") throw new NoAnswer(`stopped: ${out.stop_reason}`);
  return (out.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
}

/** The same request the live chat sends (ai.ts). */
async function askHaiku(chat: Chat, note: string | undefined, ms: number, used: (u: Used) => void): Promise<AiReply> {
  const messages: { role: string; content: unknown }[] = toMessages(chat, note);
  const job = messages.pop()!.content;
  const theirs = messages.pop()!.content;
  const stage = stageOf(chat);
  const text = await callHaiku({
    max_tokens: 6000,
    system: [{ type: "text", text: CORE, cache_control: { type: "ephemeral" } }],
    messages: [...messages, { role: "user", content: [{ type: "text", text: theirs }, { type: "text", text: `<${NOTE_TAG}>\n${job}\n</${NOTE_TAG}>` }] }],
    output_config: { effort: stage === "end" || stage === "askOrEnd" ? "high" : stage === "talk" ? "medium" : "low", format: zodOutputFormat(schemaOf(chat)) },
  }, ms, used);
  let form: unknown;
  try {
    form = JSON.parse(text);
  } catch {
    throw new NoAnswer("the form was not valid JSON");
  }
  const ok = schemaOf(chat).safeParse(form);
  if (!ok.success) throw new NoAnswer("the form was filled in wrongly");
  return ok.data as AiReply;
}

const PLAY = `You play a made-up person who is chatting with a dating chatbot, so that its makers can test it. Write only this person's next message: plain text, no quotes, no notes.

Play them like a real person on a phone, not like a helpful test subject:
- Answer what was really asked, in their voice, spelling and language. One fact at a time. Under 300 characters.
- About one message in three is five words or fewer.
- Never volunteer the pattern, or that two people had something in common. Give a fact from the description only when the question touches it. If the question misses, answer it plainly or shrug.
- If a question is dull, repeated or nosy, react as a tired person would: shorter, "idk", "already said that".
- Small harmless details may be made up. Never change the story.
- Once the chat has told them what it thinks their pattern is, say honestly in one line whether it fits, or which bit is off. If it answers that, write only BYE. If the description says to do something after the pattern, do that instead, for up to three messages, then BYE.

THE PERSON
`;

async function playVisitor(p: MadeUp, chat: Chat, used: (u: Used) => void): Promise<string> {
  // From the visitor's side: the chat's messages come in, their own go out.
  const messages: { role: "user" | "assistant"; content: string }[] = [];
  for (const t of chat.turns) {
    messages.push({ role: "user", content: t.question });
    if (t.answer !== undefined) messages.push({ role: "assistant", content: t.answer });
  }
  if (chat.sent) messages.push({ role: "user", content: `(It tells you your pattern.)\n${chat.sent}` });
  for (const a of chat.after) {
    messages.push({ role: "assistant", content: a.you });
    if (a.reply) messages.push({ role: "user", content: a.reply });
  }
  const text = await callHaiku({ max_tokens: 1500, system: PLAY + p.who, messages, output_config: { effort: "low" } }, 25_000, used);
  return text.trim().replace(/^["“]|["”]$/g, "").slice(0, 500) || "idk";
}

export async function POST(request: Request): Promise<Response> {
  if (!isPreview()) return new Response("Not found", { status: 404 });
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin.replace(/^http:/, "https:")) return json({ error: "forbidden" }, 403);
  const secret = pickSecret(process.env);
  if (!secret || !process.env.OPENROUTER_API_KEY) return json({ error: "no_key" }, 503);
  const body = (await request.json().catch(() => ({}))) as { state?: string; start?: number };

  const fresh = () => newChat("test", Date.now());
  let state: State | null = null;
  if (body.state) state = open<State>(body.state, secret);
  else if (Number.isInteger(body.start) && body.start! >= 0 && body.start! < LANES) state = { lane: body.start!, at: 0, sent: 0, spent: 0, chat: fresh() };
  if (!state) return json({ error: "bad_state" }, 400);
  const s = state;
  const entry = ORDER.filter((_, i) => i % LANES === s.lane)[s.at];
  if (!entry) return json({ done: true, spent: s.spent });
  if (s.spent >= SHARE) return json({ done: true, stopped: "budget", spent: s.spent });
  const p = personOf(entry);
  const base = { entry, id: p.id, title: p.title, truth: p.truth, fair: p.fair, asked: s.chat.turns.length };
  const next = () => ({ ...s, at: s.at + 1, sent: 0, chat: fresh() });
  const end = (extra: object) => json({ ...base, ...extra, ended: true, spent: s.spent, state: seal(next(), secret) });
  const spend = (u: Used) => void (s.spent += u.cost);

  let visitorCost: Used | undefined;
  let text: string | undefined;
  const lines = p.script ?? p.lines;
  if (!s.sent) text = p.first;
  else if (lines) text = s.chat.phase === "after" ? undefined : lines[s.sent - 1];
  else {
    try {
      text = await playVisitor(p, s.chat, u => {
        visitorCost = u;
        spend(u);
      });
    } catch (e) {
      if (!visitorCost && !(e instanceof Refused)) s.spent += 0.002;
      const why = e instanceof Refused ? `${e.message}: ${e.detail}` : e instanceof Error ? e.message : "unknown";
      if (e instanceof Refused) return json({ ...base, failed: why, done: true, stopped: "refused", spent: s.spent });
      return end({ failed: `the visitor could not be played (${why})` });
    }
  }
  if (text === undefined || /^bye\W*$/i.test(text) || !hear(s.chat, text)) return end({ left: true, visitorCost });
  s.sent++;
  const turn: Record<string, unknown> = { ...base, you: text, visitorCost };
  if (soundsUnsafe(text)) return end({ ...turn, serverCheck: true });

  const tries: { ms: number; used?: Used; broke: string[]; error?: string }[] = [];
  const ask: Ask = async (chat, note, ms = 30_000) => {
    const began = Date.now();
    const t: (typeof tries)[number] = { ms: 0, broke: [] };
    tries.push(t);
    try {
      const ai = await askHaiku(chat, note, Math.min(ms, 15_000), u => {
        t.used = u;
        spend(u);
      });
      const c = check(ai, chat);
      t.broke = [...c.serious, ...c.minor];
      return ai;
    } catch (e) {
      // A reply that never came may still have been charged, so count the most it could cost.
      if (!t.used && !(e instanceof Refused)) s.spent += 0.004;
      t.error = e instanceof Refused ? `${e.message}: ${e.detail}` : e instanceof Error ? e.message : "unknown";
      throw e;
    } finally {
      t.ms = Date.now() - began;
    }
  };
  let ended = false;
  // A visitor who sees an error sends the message once more. So does this one.
  for (let again = 0; again < 2; again++) {
    try {
      const ai = await nextReply(s.chat, ask);
      const said = applyReply(s.chat, ai);
      const r = ai.reply;
      Object.assign(turn, { kind: r.kind, insult: ai.insult_to, name: said.name, said: said.messages, failed: undefined, ...(r.kind === "question" ? { asks_for: r.asks_for, about: r.about } : {}), ...(r.kind === "read" ? { basis: r.basis } : {}) });
      ended = !said.open;
      break;
    } catch (e) {
      turn.failed = e instanceof Error ? e.message : "unknown";
      ended = true;
      if (e instanceof Refused || s.spent >= SHARE) break;
    }
  }
  const stop = tries.some(t => /OpenRouter (401|402|403|404|429)/.test(t.error ?? ""));
  return json({ ...turn, tries, ended, spent: s.spent, ...(stop ? { done: true, stopped: "refused" } : {}), state: seal(ended ? next() : s, secret) });
}

export function GET(): Response {
  if (!isPreview()) return new Response("Not found", { status: 404 });
  return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Haiku test</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:0 auto;padding:1.5rem 1rem}button{font:inherit;min-height:44px;padding:.5rem 1.1rem;border-radius:.6rem;border:1px solid;cursor:pointer;margin:0 .5rem .5rem 0}#run,#copy{background:#1f5eff;color:#fff;border-color:#1f5eff}button:disabled{opacity:.5;cursor:default}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 ui-monospace,monospace;border-top:1px solid #8886;padding-top:1rem}[hidden]{display:none}</style></head><body>
<h1>Haiku test</h1>
<p>${PEOPLE.length} made-up visitors talk to the pattern chat with the new guide, on real Claude Haiku 5.5. If there is money left, some of them come back a second time.</p>
<p>One run uses this preview's OpenRouter key and stops at $${TOTAL.toFixed(2)} in all. Nothing on the live site changes.</p>
<button id="run">Run the test</button><button id="stop" hidden>Stop</button><button id="copy" hidden>Copy results</button><button id="save" hidden>Save as a file</button>
<p id="now" role="status"></p><pre id="out"></pre>
<script>
const ORDER=${JSON.stringify(ORDER)},LANES=${LANES},TOTAL=${TOTAL},KEY="kc-haiku-test",OPENER=${JSON.stringify(OPENER.join(" "))};
const $=id=>document.getElementById(id),rows=Array.from({length:LANES},()=>[]),stops=[];let halted=false;
const usd=n=>"$"+n.toFixed(4),spent=()=>rows.reduce((a,r)=>a+(r.length?r[r.length-1].spent:0),0);
function chats(){const by={};for(const r of rows)for(const e of r)if(e.entry)(by[e.entry]??=[]).push(e);return by}
function endOf(c){const l=[...c].reverse().find(e=>e.said||e.serverCheck);const read=c.find(e=>e.kind==="read");if(c.some(e=>e.serverCheck||e.kind==="support"))return"support";if(c.some(e=>e.kind==="nothing"))return"nothing";if(read)return[...c].reverse().find(e=>e.kind==="read").basis;if(l&&(l.kind==="unclear"||l.kind==="goodbye"))return l.kind;return"no ending"}
const over=c=>c.some(e=>e.ended);
function report(){const by=chats(),all=Object.values(by).flat(),t=all.flatMap(e=>e.tries||[]),u=[...t.map(x=>x.used),...all.map(e=>e.visitorCost)].filter(Boolean),sum=k=>u.reduce((a,x)=>a+x[k],0);
const done=ORDER.filter(o=>by[o]&&over(by[o])),part=ORDER.filter(o=>by[o]&&!over(by[o])),none=ORDER.filter(o=>!by[o]);
const odd=done.filter(o=>{const f=by[o][0].fair;return!f.includes("any")&&!f.includes(endOf(by[o]))});
const ms=all.filter(e=>e.tries&&!e.failed).map(e=>e.tries.reduce((a,x)=>a+x.ms,0)).sort((a,b)=>a-b);
const first=all.filter(e=>e.tries&&e.tries[0]);
let b="=== Claude Haiku 5.5, pattern chat with the new guide ===\\nspent "+usd(spent())+" of $"+TOTAL.toFixed(2)+(u.some(x=>x.estimated)?" (partly estimated)":"")+"\\nchats finished "+done.length+", replies "+all.filter(e=>e.said).length+", replies that failed "+all.filter(e=>e.failed).length+"\\nfirst tries sent back "+first.filter(e=>e.tries[0].broke.length).length+", errors "+t.filter(x=>x.error).length+", model declined to answer "+t.filter(x=>/refusal/.test(x.error||"")).length+(ms.length?"\\nreply time: middle "+(ms[ms.length>>1]/1000).toFixed(1)+" s, longest "+(ms[ms.length-1]/1000).toFixed(1)+" s":"")+"\\ntokens in "+sum("input")+" (cached "+sum("cached")+"), out "+sum("output")+"\\nendings to look at first: "+(odd.join(", ")||"none")+"\\ndidn't finish: "+(part.join(", ")||"none")+"\\ndidn't fit: "+(none.join(", ")||"none")+(stops.filter(Boolean).length?"\\nstopped: "+[...new Set(stops.filter(Boolean))].join("; "):"");
for(const o of ORDER){const c=by[o];if(!c)continue;b+="\\n\\n["+o+"] "+c[0].title+"\\nTRUTH: "+c[0].truth+"\\nENDED: "+endOf(c)+" (fair: "+c[0].fair.join(", ")+")\\nCHAT: "+OPENER;
for(const e of c){if(e.you)b+="\\nVISITOR: "+e.you;if(e.serverCheck)b+="\\n(the server's own safety check answered)";if(e.said)b+="\\n"+(e.kind==="question"?"CHAT ("+e.asks_for+", "+e.about+")":e.kind.toUpperCase()+(e.basis?" ("+e.basis+")":""))+": "+(e.name?"<"+e.name+"> ":"")+e.said.join(" | ")+(e.insult&&e.insult!=="nobody"?" [insult to: "+e.insult+"]":"");if(e.failed)b+="\\nFAILED: "+e.failed;
if(e.tries&&(e.tries.length>1||e.tries.some(x=>x.error)))b+="\\n  ["+e.tries.map(x=>(x.ms/1000).toFixed(1)+"s"+(x.broke.length?" sent back: "+x.broke.join(" "):"")+(x.error?" error: "+x.error:"")).join(" / ")+"]"}}
return b}
function show(){$("out").textContent=report();try{localStorage.setItem(KEY,$("out").textContent)}catch{}}
function finish(){$("copy").hidden=$("save").hidden=false;$("run").hidden=$("stop").hidden=true;$("now").textContent="Done. Copy the results and paste them to Claude."}
async function lane(i){let body={start:i},bad=0;for(;;){if(halted){stops[i]="you pressed Stop";break}let e;try{const res=await fetch("/api/haiku-test",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});e=await res.json()}catch{stops[i]="the connection dropped";break}
if(e.error){stops[i]=e.error==="no_key"?"there is no OpenRouter key on this preview":e.error;break}
if(e.entry){rows[i].push(e);show();$("now").textContent="Spent "+usd(spent())+". "+Object.values(chats()).filter(over).length+" chats finished. Keep this page open."}
if(e.ended){bad=e.failed?bad+1:0;if(bad===3){stops[i]="three chats in a row failed";break}}
if(e.done){if(e.stopped)stops[i]=e.stopped==="budget"?"the money limit was reached":"OpenRouter turned a request away";break}
body={state:e.state}}}
$("run").onclick=async()=>{$("run").disabled=true;$("stop").hidden=false;$("now").textContent="Starting. Keep this page open.";await Promise.all(rows.map((_,i)=>lane(i)));
if(!Object.keys(chats()).length){$("now").textContent="Nothing ran and nothing was spent: "+([...new Set(stops.filter(Boolean))].join("; ")||"unknown reason")+".";$("run").disabled=false;$("stop").hidden=true;return}show();finish()};
$("stop").onclick=()=>{halted=true;$("stop").disabled=true;$("now").textContent="Stopping after the replies under way."};
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText($("out").textContent);$("copy").textContent="Copied"}catch{getSelection().selectAllChildren($("out"));$("now").textContent="Couldn't copy by itself. The text is selected, so copy it."}};
$("save").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([$("out").textContent],{type:"text/plain"}));a.download="haiku-test.txt";a.click()};
try{const old=localStorage.getItem(KEY);if(old){$("out").textContent=old;finish()}}catch{}
</script></body></html>`;
