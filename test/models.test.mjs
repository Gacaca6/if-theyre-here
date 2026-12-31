import test from "node:test";
import assert from "node:assert/strict";
import { FREE, ask, models } from "../src/models.js";

const env = { GROQ_KEY: "g", OPENROUTER_KEY: "o" };
const chat = { messages: [{ role: "user", content: "hi" }], max_tokens: 700 };
const quiet = async (work) => { const old = console.error; const said = []; console.error = (...x) => said.push(x.join(" ")); try { return [await work(), said.join("\n")]; } finally { console.error = old; } };

test("only models with a key are used, and your own comes first", () => {
  assert.equal(models({}).length, 0);
  assert.equal(models(env).length, FREE.length);
  assert.ok(models({ GROQ_KEY: "g" }).every(({ url }) => url.includes("groq.com")));
  assert.equal(models({ ...env, MODEL_KEY: "m", MODEL_NAME: "mine" })[0].model, "mine");
});

test("when one allowance is used up, the next model answers", async () => {
  const tried = [];
  const get = async (url, { body, headers }) => { tried.push([url, JSON.parse(body).model, headers.Authorization]); return tried.length < FREE.length ? new Response("hi my name is Elena", { status: 429 }) : new Response("ok"); };
  const [response, said] = await quiet(() => ask(models(env), chat, { get }));
  assert.equal(await response.text(), "ok");
  assert.deepEqual(tried.map(([, model]) => model), FREE.map(({ model }) => model));
  // A key only ever goes to the company it belongs to.
  for (const [url, , key] of tried) assert.equal(key, url.includes("groq.com") ? "Bearer g" : "Bearer o");
  assert.ok(!said.includes("Elena"), "what people wrote is not logged");
});

test("nothing left, a broken service or no time gives a polite answer instead of a wait", async () => {
  const [none] = await quiet(() => ask(models(env), chat, { get: async () => { throw new Error("down"); } }));
  assert.equal(none, null);
  assert.equal(await ask(models(env), chat, { get: () => assert.fail("too late to ask"), ends: Date.now() }), null);
});

test("OpenRouter may not use a company that keeps what people write", async () => {
  let sent;
  await ask(models({ OPENROUTER_KEY: "o" }), chat, { get: async (_, { body }) => { sent = JSON.parse(body); return new Response("ok"); } });
  assert.equal(sent.provider.data_collection, "deny");
  assert.equal(sent.max_tokens, 700);
});

test("when all are busy for a moment, it waits for the first one free, once", async () => {
  const tried = [];
  const waits = [];
  const get = async (_, { body }) => {
    tried.push(JSON.parse(body).model);
    if (tried.length > FREE.length) return new Response("ok");
    return new Response("", { status: 429, headers: { "retry-after": String(tried.length === 2 ? 3 : 9) } });
  };
  const [response] = await quiet(() => ask(models(env), chat, { get, rest: async (ms) => { waits.push(ms); } }));
  assert.equal(await response.text(), "ok");
  assert.deepEqual(waits, [3300]);
  assert.equal(tried.at(-1), FREE[1].model);
  // Used up for the day: no waiting.
  const [none] = await quiet(() => ask(models(env), chat, { get: async () => new Response("", { status: 429, headers: { "retry-after": "4000" } }), rest: () => assert.fail("too long to wait") }));
  assert.equal(none, null);
});
