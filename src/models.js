// The free models behind the helper, in the order they are tried. Each has a small daily
// allowance, so when one is used up or busy the next one answers. None costs money.
const GROQ = { name: "Groq", url: "https://api.groq.com/openai/v1", key: "GROQ_KEY" };
const OPENROUTER = { name: "OpenRouter", url: "https://openrouter.ai/api/v1", key: "OPENROUTER_KEY" };

export const FREE = [
  { from: GROQ, model: "openai/gpt-oss-120b", extra: { reasoning_effort: "low" } },
  { from: GROQ, model: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } },
  { from: GROQ, model: "openai/gpt-oss-20b", extra: { reasoning_effort: "low" } },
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
 * `ends` is when to stop trying, so a visitor is never left waiting.
 */
export async function ask(list, chat, { get = fetch, ends = Date.now() + 45_000 } = {}) {
  for (const { url, key, model, extra } of list) {
    const left = ends - Date.now();
    if (left < 2000) break;
    try {
      const response = await get(`${url}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ ...chat, model, ...extra }),
        signal: AbortSignal.timeout(left),
      });
      if (response.ok) return response;
      // Only the number is logged: some services repeat the request in their error text.
      console.error("Model", model, response.status);
    } catch (error) {
      console.error("Model", model, error.name);
    }
  }
  return null;
}
