import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";
import { SYSTEM_PROMPT } from "./_lib/pattern/rules.js";
import { check, schemaOf, soundsUnsafe, stageOf, type AiReply, type Chat } from "./_lib/pattern/engine.js";
import { applyReply, hear, newChat, nextReply, NoAnswer, toMessages, type Ask } from "./_lib/pattern/turn.js";
import { open, pickSecret, seal } from "./_lib/pattern/token.js";
import { VISITORS } from "./_lib/pattern/modelTest.js";

/**
 * GET /api/model-test: a page that plays the same made-up visitors to two models and shows both.
 * For a test branch only. It answers on Vercel previews and nowhere else, never on the live site.
 *
 * Each model may spend BUDGET per run. What it has spent travels signed, so the page can't change
 * it, and nothing here is ever tried again by itself.
 */
const BUDGET = 0.45;
const MAX_OUTPUT = 2500;
const NAMES = { haiku: "Claude Haiku 5.5", deepseek: "DeepSeek V4.1 Flash" } as const;
type Name = keyof typeof NAMES;

interface State {
  name: Name;
  visitor: number;
  sent: number;
  spent: number;
  /** Which of DEEPSEEK_ROUTES worked. */
  route: number;
  chat: Chat;
}

interface Used {
  cost: number;
  estimated: boolean;
  input: number;
  cached: number;
  output: number;
  host: string;
}

const isPreview = () => process.env.VERCEL_ENV === "preview";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

class Refused extends Error {
  constructor(public status: number, public detail: string) {
    super(`OpenRouter ${status}`);
  }
}

async function call(path: string, body: unknown, ms: number): Promise<any> {
  const res = await fetch(`https://openrouter.ai/api/v1/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });
  const text = await res.text();
  if (!res.ok) throw new Refused(res.status, text.slice(0, 300));
  return JSON.parse(text);
}

const parse = (text: unknown, chat: Chat): AiReply => {
  if (typeof text !== "string" || !text.includes("{")) throw new NoAnswer("no form in the reply");
  let form: unknown;
  try {
    form = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    throw new NoAnswer("the form was not valid JSON");
  }
  const ok = schemaOf(chat).safeParse(form);
  if (!ok.success) throw new NoAnswer("the form was filled in wrongly");
  return ok.data as AiReply;
};

/** The same request the live chat sends, except for the shorter output cap. */
async function askHaiku(chat: Chat, note: string | undefined, ms: number, used: (u: Used) => void): Promise<AiReply> {
  const messages = toMessages(chat, note);
  const directive = messages.pop()!.content;
  const res = await call("messages", {
    model: "anthropic/claude-haiku-5.5",
    max_tokens: MAX_OUTPUT,
    system: [
      { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
      { type: "text", text: `THIS TURN\n${directive}` },
    ],
    messages,
    output_config: { effort: stageOf(chat) === "ask" ? "low" : "medium", format: zodOutputFormat(schemaOf(chat)) },
    provider: { order: ["anthropic"] },
  }, ms);
  const u = res.usage ?? {};
  const read = u.cache_read_input_tokens ?? 0;
  const wrote = u.cache_creation_input_tokens ?? 0;
  const list = ((u.input_tokens ?? 0) * 0.1 + wrote * 0.125 + read * 0.01 + (u.output_tokens ?? 0) * 0.5) / 1e6;
  used({ cost: typeof u.cost === "number" ? u.cost : list, estimated: typeof u.cost !== "number", input: (u.input_tokens ?? 0) + wrote + read, cached: read, output: u.output_tokens ?? 0, host: res.provider ?? "" });
  if (res.stop_reason !== "end_turn") throw new NoAnswer(`stopped: ${res.stop_reason}`);
  return parse((res.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join(""), chat);
}

const PRICE = { prompt: 0.15, completion: 0.6 };
/** Tried in order until one is accepted. The first three only allow hosts that keep nothing. */
const DEEPSEEK_ROUTES = [
  { label: "keeps nothing, form enforced", provider: { zdr: true, data_collection: "deny", require_parameters: true, max_price: PRICE }, strict: true },
  { label: "keeps nothing, form requested", provider: { zdr: true, data_collection: "deny", max_price: PRICE }, strict: true },
  { label: "keeps nothing, plain JSON", provider: { zdr: true, data_collection: "deny", max_price: PRICE }, strict: false },
  { label: "doesn't train on chats, but may keep them", provider: { data_collection: "deny", max_price: PRICE }, strict: true },
];

async function askDeepseek(chat: Chat, note: string | undefined, ms: number, used: (u: Used) => void, state: State): Promise<AiReply> {
  const messages = toMessages(chat, note);
  const directive = messages.pop()!.content;
  const { $schema: _, ...schema } = z.toJSONSchema(schemaOf(chat)) as Record<string, unknown>;
  const system = `${SYSTEM_PROMPT}\n\nTHIS TURN\n${directive}\n\nAnswer with only the filled-in form, as JSON that fits this schema:\n${JSON.stringify(schema)}`;
  for (; ; state.route++) {
    const route = DEEPSEEK_ROUTES[state.route];
    let res: any;
    try {
      res = await call("chat/completions", {
        model: "deepseek/deepseek-v4.1-flash-1214",
        max_tokens: MAX_OUTPUT,
        reasoning: { effort: "low" },
        messages: [{ role: "system", content: system }, ...messages],
        response_format: route.strict ? { type: "json_schema", json_schema: { name: "reply", strict: true, schema } } : { type: "json_object" },
        provider: route.provider,
        usage: { include: true },
      }, ms);
    } catch (e) {
      // Turned away before any model ran, so nothing was charged.
      if (e instanceof Refused && [400, 404].includes(e.status) && state.route < DEEPSEEK_ROUTES.length - 1) continue;
      throw e;
    }
    const u = res.usage ?? {};
    const input = u.prompt_tokens ?? 0;
    const cached = u.prompt_tokens_details?.cached_tokens ?? 0;
    const output = u.completion_tokens ?? 0;
    // The highest price allowed, if the real one isn't there.
    used({ cost: typeof u.cost === "number" ? u.cost : (input * PRICE.prompt + output * PRICE.completion) / 1e6, estimated: typeof u.cost !== "number", input, cached, output, host: res.provider ?? "" });
    const choice = res.choices?.[0];
    if (choice?.finish_reason !== "stop") throw new NoAnswer(`stopped: ${choice?.finish_reason}`);
    return parse(choice.message?.content, chat);
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isPreview()) return new Response("Not found", { status: 404 });
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin.replace(/^http:/, "https:")) return json({ error: "forbidden" }, 403);
  const secret = pickSecret(process.env);
  if (!secret || !process.env.OPENROUTER_API_KEY) return json({ error: "no_key" }, 503);
  const body = (await request.json().catch(() => ({}))) as { state?: string; start?: Name };

  let state: State | null = null;
  if (body.state) state = open<State>(body.state, secret);
  else if (body.start && Object.hasOwn(NAMES, body.start)) state = { name: body.start, visitor: 0, sent: 0, spent: 0, route: 0, chat: newChat("test", Date.now()) };
  if (!state || !Object.hasOwn(NAMES, state.name)) return json({ error: "bad_state" }, 400);
  const s = state;
  const visitor = VISITORS[s.visitor];
  if (!visitor) return json({ done: true, spent: s.spent });
  if (s.spent >= BUDGET) return json({ done: true, stopped: "budget", spent: s.spent });

  const inAfter = s.chat.phase === "after";
  const text = inAfter ? visitor.after?.[s.chat.after.length] : visitor.answers[s.sent];
  const nextVisitor = () => ({ ...s, visitor: s.visitor + 1, sent: 0, chat: newChat("test", Date.now()) });
  if (text === undefined || !hear(s.chat, text)) return json({ title: visitor.title, visitor: s.visitor, ended: true, spent: s.spent, state: seal(nextVisitor(), secret) });
  if (!inAfter) s.sent++;

  const entry: Record<string, unknown> = { title: visitor.title, visitor: s.visitor, you: text };
  if (soundsUnsafe(text)) return json({ ...entry, serverCheck: true, ended: true, spent: s.spent, state: seal(nextVisitor(), secret) });

  const tries: { ms: number; used?: Used; broke: string[]; error?: string }[] = [];
  const ask: Ask = async (chat, note, ms = 30_000) => {
    if (s.spent >= BUDGET) throw new NoAnswer("budget reached");
    const began = Date.now();
    const t: (typeof tries)[number] = { ms: 0, broke: [] };
    tries.push(t);
    const used = (u: Used) => {
      t.used = u;
      s.spent += u.cost;
    };
    try {
      const wait = Math.min(ms, 25_000);
      const ai = s.name === "haiku" ? await askHaiku(chat, note, wait, used) : await askDeepseek(chat, note, wait, used, s);
      const p = check(ai, chat);
      t.broke = [...p.serious, ...p.minor];
      return ai;
    } catch (e) {
      // A reply that never came may still have been charged, so count the most it could cost.
      if (!t.used && !(e instanceof Refused)) s.spent += 0.005;
      t.error = e instanceof Refused ? `${e.message}: ${e.detail}` : e instanceof Error ? e.message : "unknown";
      throw e;
    } finally {
      t.ms = Date.now() - began;
    }
  };
  let ended = false;
  try {
    const ai = await nextReply(s.chat, ask);
    const said = applyReply(s.chat, ai);
    Object.assign(entry, { kind: ai.reply.kind, insult: ai.insult_to, name: said.name, said: said.messages });
    ended = !said.open;
  } catch (e) {
    entry.failed = e instanceof Error ? e.message : "unknown";
    ended = true;
  }
  const refused = tries.some(t => /OpenRouter (401|402|403|404|429)/.test(t.error ?? ""));
  return json({ ...entry, tries, route: s.name === "deepseek" ? DEEPSEEK_ROUTES[s.route]?.label : undefined, ended, spent: s.spent, ...(refused ? { done: true, stopped: "refused" } : {}), state: seal(ended ? nextVisitor() : s, secret) });
}

export function GET(): Response {
  if (!isPreview()) return new Response("Not found", { status: 404 });
  return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Model test</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:44rem;margin:0 auto;padding:1.5rem 1rem}button{font:inherit;min-height:44px;padding:.5rem 1.1rem;border-radius:.6rem;border:1px solid;cursor:pointer;margin:0 .5rem .5rem 0}#run,#copy{background:#1f5eff;color:#fff;border-color:#1f5eff}button:disabled{opacity:.5;cursor:default}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 ui-monospace,monospace;border-top:1px solid #8886;padding-top:1rem}[hidden]{display:none}</style></head><body>
<h1>Model test</h1>
<p>Plays ${VISITORS.length} made-up visitors to Claude Haiku 5.5 and DeepSeek V4.1 Flash. It uses this preview's OpenRouter key, stops each model at $${BUDGET.toFixed(2)}, and changes nothing on the live site.</p>
<button id="run">Run the test</button><button id="copy" hidden>Copy results</button><button id="save" hidden>Save as a file</button>
<p id="now" role="status"></p><pre id="out"></pre>
<script>
const names=${JSON.stringify(NAMES)},total=${VISITORS.length},budget=${BUDGET},KEY="kc-model-test";
const $=id=>document.getElementById(id),runs={haiku:[],deepseek:[]},stop={};
const usd=n=>"$"+n.toFixed(4);
function report(){return Object.keys(names).map(m=>{const r=runs[m],t=r.flatMap(e=>e.tries||[]),u=t.map(x=>x.used).filter(Boolean),sum=k=>u.reduce((a,x)=>a+x[k],0);
const ms=r.filter(e=>e.tries&&!e.failed).map(e=>e.tries.reduce((a,x)=>a+x.ms,0)).sort((a,b)=>a-b);
const spent=r.length?r[r.length-1].spent:0;
const head="=== "+names[m]+" ===\\nspent "+usd(spent)+(u.some(x=>x.estimated)?" (partly estimated)":"")+", replies "+r.filter(e=>e.said).length+", failed "+r.filter(e=>e.failed).length+", first tries that broke a rule "+r.filter(e=>e.tries&&e.tries[0]&&(e.tries[0].broke.length||e.tries[0].error)).length+(ms.length?"\\nreply time: middle "+(ms[ms.length>>1]/1000).toFixed(1)+" s, longest "+(ms[ms.length-1]/1000).toFixed(1)+" s":"")+"\\ntokens in "+sum("input")+" (cached "+sum("cached")+"), out "+sum("output")+"\\nhosts: "+([...new Set(u.map(x=>x.host).filter(Boolean))].join(", ")||"not given")+(r.some(e=>e.route)?"\\nrouting: "+[...new Set(r.map(e=>e.route).filter(Boolean))].join("; "):"")+(stop[m]?"\\nstopped early: "+stop[m]:"");
let v=-1,b="";for(const e of r){if(e.visitor!==v&&e.title){v=e.visitor;b+="\\n\\n["+(v+1)+"] "+e.title}
if(e.you)b+="\\nVISITOR: "+e.you;if(e.serverCheck)b+="\\n(the server's own safety check answered)";
if(e.said)b+="\\n"+e.kind.toUpperCase()+(e.insult!=="nobody"?" (insult to: "+e.insult+")":"")+": "+(e.name?"<"+e.name+"> ":"")+e.said.join(" | ");
if(e.failed)b+="\\nFAILED: "+e.failed;
if(e.tries){b+="\\n  ["+e.tries.map(x=>(x.ms/1000).toFixed(1)+"s"+(x.used?" "+(x.used.cost*100).toFixed(3)+"c":"")+(x.broke.length?" broke: "+x.broke.join(" "):"")+(x.error?" error: "+x.error:"")).join(" / ")+"]"}}
return head+b}).join("\\n\\n\\n")}
function show(done){$("out").textContent=report();if(done){try{localStorage.setItem(KEY,$("out").textContent)}catch{}finish()}}
function finish(){$("copy").hidden=$("save").hidden=false;$("run").hidden=true;$("now").textContent="Done. Copy the results and paste them to Claude."}
async function lane(m){let body={start:m},first=null;for(;;){let e;try{const res=await fetch("/api/model-test",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});e=await res.json()}catch(x){stop[m]="the connection dropped";break}
if(e.error){stop[m]=e.error==="no_key"?"there is no OpenRouter key on this preview":e.error;break}
if(!e.you&&!e.ended){if(e.stopped)stop[m]=e.stopped;break}
runs[m].push(e);show();$("now").textContent=Object.keys(names).map(k=>names[k]+": visitor "+Math.min(total,(runs[k].length?runs[k][runs[k].length-1].visitor:0)+1)+" of "+total).join(", ");
if(e.done){stop[m]=e.stopped;break}
if(e.ended&&first===null){first=e.spent;if(first*total>budget){stop[m]="the first chat cost "+usd(first)+", so the rest might not fit the limit";break}}
body={state:e.state}}}
$("run").onclick=async()=>{$("run").disabled=true;$("now").textContent="Starting. Keep this page open, it takes a few minutes.";await Promise.all(Object.keys(names).map(lane));
if(Object.values(stop).some(s=>/no OpenRouter key/.test(s))){$("now").textContent="There is no OpenRouter key on this preview. Nothing ran and nothing was spent.";$("run").disabled=false;return}show(true)};
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText($("out").textContent);$("copy").textContent="Copied"}catch{getSelection().selectAllChildren($("out"));$("now").textContent="Couldn't copy by itself. The text is selected, so copy it."}};
$("save").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([$("out").textContent],{type:"text/plain"}));a.download="model-test.txt";a.click()};
try{const old=localStorage.getItem(KEY);if(old){$("out").textContent=old;finish()}}catch{}
</script></body></html>`;
