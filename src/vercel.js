// The little that is particular to Vercel.
import { json, open } from "./http.js";

/** Whose connection this is, for the daily limits. Vercel sets this header itself. */
export const who = (request) => request.headers.get("x-real-ip") || "unknown";

/** Every path under /api and /v1 is sent to one function, with the path it was asked for. */
export async function route(request, answer) {
  const url = new URL(request.url);
  const at = url.searchParams.get("at");
  if (at) {
    url.pathname = at;
    url.searchParams.delete("at");
    request = new Request(url, request);
  }
  try {
    return await answer(request);
  } catch (error) {
    // The words of an error may hold what was asked, so only its kind is written down.
    console.error("Failed", url.pathname, error.name, error.code || "");
    return json({ error: "Something went wrong here. Please try again." }, 500, open);
  }
}
