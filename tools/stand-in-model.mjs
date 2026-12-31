// Not an AI. A few fixed lines, so the pages can be looked at on a computer without a key.
export function standIn({ messages, tools = [], stream }) {
  const has = (name) => tools.some((tool) => tool.function.name === name);
  const said = String(messages.findLast((m) => m.role === "user")?.content || "");
  const done = messages.slice(messages.findLastIndex((m) => m.role === "user") + 1).filter((m) => m.role === "tool").length;
  const partners = tools.map((tool) => tool.function.name).filter((name) => /halden|riverside|ferry|quiet/.test(name));
  const call = (name, args = {}) => ({ id: `c${Math.random().toString(36).slice(2, 9)}`, type: "function", function: { name, arguments: JSON.stringify(args) } });
  let message = { content: "Is there something they would know you by?" };
  if (has("website_write_card")) {
    if (/send it|ready/i.test(said)) message = done ? { content: "All four places have the card. Each gave the same answer." } : { tool_calls: [call("website_send_card")] };
    else if (/help them|yes|partner/i.test(said)) message = done ? { content: "The hospital says glasses, a scar or a ring helps, for people who cannot say their name. Is there anything like that?" } : { tool_calls: partners.map((name) => call(name, { request: "What helps you pass a card to the right person?" })) };
    else message = done ? { content: "It’s on the card. Shall I ask the four places what helps them find people?" } : { tool_calls: [call("website_write_card", { name: "Elena Marković", age: 34, aka: ["Jelena Markovic", "Lena Marković"], message: "We are all at Aunt Vera's. Mum is fine. Tell us you are too.", from: "Danilo", visitor_is_their: "brother" })] };
  } else if (has("website_read_place")) message = done ? { content: "The name people call them at home, and every way it may be spelled." } : { tool_calls: [call("website_read_place")] };
  const base = { id: "stand-in", model: "stand-in" };
  if (!stream) return Response.json({ ...base, object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", ...message }, finish_reason: message.tool_calls ? "tool_calls" : "stop" }] });
  const chunk = (delta, end = null) => `data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: end }] })}\n\n`;
  const delta = { role: "assistant", ...(message.content ? { content: message.content } : { tool_calls: message.tool_calls.map((one, index) => ({ index, ...one })) }) };
  return new Response(`${chunk(delta)}${chunk({}, message.tool_calls ? "tool_calls" : "stop")}data: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream", "Access-Control-Allow-Origin": "*" } });
}
