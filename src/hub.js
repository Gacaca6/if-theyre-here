// The finder. It carries sealed envelopes and pays for the helper. It is never given a name.
import { FINDER, PLACES } from "./ring.js";
import { body, json, open, scene } from "./http.js";
import { hash, sign } from "./sign.js";
import { isPublicKey, seal } from "./seal.js";
import { ask } from "./models.js";

const MODEL = "alibaba/qwen3.8-flash";

/** Ask every place for its envelope, mix them, and pass them on unopened. */
async function collect(request, finder, world) {
  const { id, key } = (await body(request)) || {};
  if (!/^[\w-]{22}$/.test(id || "") || !(await isPublicKey(key))) return json({ error: "Not a card." }, 400);
  const at = Date.now();
  const envelopes = await Promise.all(PLACES.map(async (place) => {
    try {
      const response = await fetch(`${place.url}/api/envelope?scene=${world}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, key, at, proof: await sign(`collect:${place.id}:${id}:${at}`, finder.signingKey) }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 80)}`);
      return (await response.json()).envelope;
    } catch (error) {
      console.error("No envelope from", place.id, error.message);
      // A missing envelope would show which place is quiet, so an empty one takes its place.
      return seal(null, key);
    }
  }));
  for (let i = envelopes.length - 1; i > 0; i -= 1) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [envelopes[i], envelopes[j]] = [envelopes[j], envelopes[i]];
  }
  return json({ envelopes });
}

const ELSE = "You can write the card yourself, it works the same, or add your own AI key under About the helper.";
const BUSY = `The free helper can't answer just now. Try again in a minute. ${ELSE}`;
const USED_UP = `That is all the free help for today. ${ELSE}`;

/** A plain answer in the shape the chat expects. */
function say(text, stream) {
  const id = `say-${crypto.randomUUID()}`;
  if (!stream) return json({ id, object: "chat.completion", model: MODEL, choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }] }, 200, open);
  const chunk = (delta, end = null) => `data: ${JSON.stringify({ id, object: "chat.completion.chunk", model: MODEL, choices: [{ index: 0, delta, finish_reason: end }] })}\n\n`;
  return new Response(`${chunk({ role: "assistant", content: text })}${chunk({}, "stop")}data: [DONE]\n\n`, { headers: { ...open, "Content-Type": "text/event-stream" } });
}

/** The helper's model, paid for by this site. No key comes in and none goes out. */
async function chat(request, finder) {
  const origin = request.headers.get("Origin");
  const ours = [new URL(request.url).origin, FINDER.url, ...PLACES.map((place) => place.url)];
  if (origin && !ours.includes(origin)) return json({ error: { message: "This model is only for the finder and its places." } }, 403, open);
  const sent = await body(request, 120_000);
  if (!Array.isArray(sent?.messages)) return json({ error: { message: "Send messages." } }, 400, open);
  const day = new Date().toISOString().slice(0, 10);
  if (!finder.models.length) return say(BUSY, sent.stream);
  if (!(await finder.meter(day, await hash(`${finder.who(request)}:${day}`)))) return say(USED_UP, sent.stream);
  const response = await ask(finder.models, {
    messages: sent.messages, max_tokens: 700, temperature: 0.3, stream: !!sent.stream,
    ...(sent.tools?.length ? { tools: sent.tools, tool_choice: "auto" } : {}),
  });
  if (!response) return say(BUSY, sent.stream);
  return new Response(response.body, { headers: { ...open, "Content-Type": response.headers.get("Content-Type") || "application/json", "Cache-Control": "no-store" } });
}

/** Answer one request to the finder. `finder` is { signingKey, models: [{ url, key, model, extra }], meter(day, who), who(request) }. */
export async function finderApi(request, finder) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: open });
  if (url.pathname === "/v1/models") return json({ object: "list", data: [{ id: MODEL, object: "model" }] }, 200, open);
  if (request.method === "POST" && url.pathname === "/v1/chat/completions") return chat(request, finder);
  const world = scene(url.searchParams.get("scene"));
  if (request.method === "POST" && url.pathname === "/api/collect" && world) return collect(request, finder, world);
  return json({ error: "Not found" }, 404);
}
