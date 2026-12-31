export const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
});

export const open = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

export async function body(request, most = 8000) {
  const text = await request.text();
  if (text.length > most) return null;
  try { return JSON.parse(text); } catch { return null; }
}

/** Each visitor rehearses in a world of their own, so nobody meets another person's cards. */
export const scene = (value) => (/^[\w-]{8,40}$/.test(value || "") ? value : "");
