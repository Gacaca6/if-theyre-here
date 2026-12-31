// The finder. It carries sealed envelopes and pays for the helper. It is never given a name.
import { FINDER, PLACES } from "./ring.js";
import { body, json, open, scene } from "./http.js";
import { hash, sign } from "./sign.js";
import { isPublicKey, seal } from "./seal.js";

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

const NO_MORE = "The free helper has done all it can for today. You can still write the card yourself, it works the same. Or add your own AI key under AI model settings.";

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
  if (!finder.model.key || !(await finder.meter(day, await hash(`${finder.who(request)}:${day}`)))) return say(NO_MORE, sent.stream);
  try {
    const response = await fetch(`${finder.model.url}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${finder.model.key}` },
      body: JSON.stringify({
        model: finder.model.name || MODEL, messages: sent.messages, max_tokens: 900, temperature: 0.3, stream: !!sent.stream,
        ...(sent.tools?.length ? { tools: sent.tools, tool_choice: "auto" } : {}),
      }),
      signal: AbortSignal.timeout(50_000),
    });
    if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 200)}`);
    return new Response(response.body, { headers: { ...open, "Content-Type": response.headers.get("Content-Type") || "application/json", "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Model", error.message);
    return say(NO_MORE, sent.stream);
  }
}

/** Answer one request to the finder. `finder` is { signingKey, model: { url, key, name }, meter(day, who), who(request) }. */
export async function finderApi(request, finder) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: open });
  if (url.pathname === "/v1/models") return json({ object: "list", data: [{ id: MODEL, object: "model" }] }, 200, open);
  if (request.method === "POST" && url.pathname === "/v1/chat/completions") return chat(request, finder);
  const world = scene(url.searchParams.get("scene"));
  if (request.method === "POST" && url.pathname === "/api/collect" && world) return collect(request, finder, world);
  return json({ error: "Not found" }, 404);
}
