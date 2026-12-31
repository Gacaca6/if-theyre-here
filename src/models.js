// The free models behind the helper, in the order they are tried. Each has a small daily
// allowance, so when one is used up or busy the next one answers. None costs money.
const GROQ = { name: "Groq", url: "https://api.groq.com/openai/v1", key: "GROQ_KEY" };
const OPENROUTER = { name: "OpenRouter", url: "https://openrouter.ai/api/v1", key: "OPENROUTER_KEY" };

export const FREE = [
  { from: GROQ, model: "openai/gpt-oss-120b", extra: { reasoning_effort: "low" } },
  { from: GROQ, model: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } },
  // Not gpt-oss-20b: in our tests it wrote over parts of the card that were already right.
  // "deny" leaves out every company that would keep or train on what people write.
  { from: OPENROUTER, model: "google/gemma-4-31b-it:free", extra: { provider: { data_collection: "deny" } } },
];

/** The models this server has a key for. MODEL_KEY, MODEL_URL and MODEL_NAME put one of your own first. */
export function models(env) {
  const own = env.MODEL_KEY ? [{ url: env.MODEL_URL || "https://api.otari.ai/api/v1", key: env.MODEL_KEY, model: env.MODEL_NAME || "alibaba/qwen3.8-flash", extra: {} }] : [];
  return [...own, ...FREE.filter(({ from }) => env[from.key]).map(({ from, model, extra }) => ({ url: from.url, key: env[from.key], model, extra }))];
}

/**
 * Send the chat to the first model that takes it. Returns its response, or null if none did.
 * When all are busy and one says it will be free within seconds, wait for it once.
 * `ends` is when to stop trying, so a visitor is never left waiting.
 */
export async function ask(list, chat, { get = fetch, ends = Date.now() + 45_000, rest = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  let soonest = null;
  const one = async (choice) => {
    const { url, key, model, extra } = choice;
    const left = ends - Date.now();
    if (left < 2000) return null;
    try {
      const response = await get(`${url}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ ...chat, model, ...extra }),
        signal: AbortSignal.timeout(left),
      });
      if (response.ok) return response;
      const free = Number(response.headers.get("retry-after"));
      if (response.status === 429 && free > 0 && free <= 15 && (!soonest || free < soonest.free)) soonest = { free, choice };
      // Only the number is logged: some services repeat the request in their error text.
      console.error("Model", model, response.status);
    } catch (error) {
      console.error("Model", model, error.name);
    }
    return null;
  };
  for (const choice of list) {
    const response = await one(choice);
    if (response) return response;
  }
  if (!soonest) return null;
  await rest(soonest.free * 1000 + 300);
  return one(soonest.choice);
}
