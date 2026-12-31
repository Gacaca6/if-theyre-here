// The boxes, kept in Postgres. `query(text, values)` runs one statement and gives back rows.
//
// Each place has a schema of its own and two database users. The "door" user may write and
// read cards and nothing else. Only the "desk" user may read who is staying there.
import { GUESTS } from "./guests.js";

const CARDS_A_DAY = 60;
const CARDS_HELD = 400;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** The statements that make one place's boxes and its two users. Run once, by the owner. */
export function placeSetup(place, passwords) {
  const quote = (text) => `'${String(text).replace(/'/g, "''")}'`;
  const [door, desk] = [`${place}_door`, `${place}_desk`];
  return [
    `CREATE SCHEMA IF NOT EXISTS ${place}`,
    `CREATE TABLE IF NOT EXISTS ${place}.cards (scene text, id text, hash text, card jsonb, held boolean DEFAULT false, at timestamptz DEFAULT now(), PRIMARY KEY (scene, id))`,
    `CREATE TABLE IF NOT EXISTS ${place}.senders (who text PRIMARY KEY, sent int, day date DEFAULT current_date)`,
    `CREATE TABLE IF NOT EXISTS ${place}.guests (scene text, slip text, guest jsonb, at timestamptz DEFAULT now(), PRIMARY KEY (scene, slip))`,
    `CREATE TABLE IF NOT EXISTS ${place}.answers (scene text, card text, slip text, state text, reply jsonb, at timestamptz DEFAULT now(), PRIMARY KEY (scene, card))`,
    `DO $$ BEGIN CREATE ROLE ${door} LOGIN PASSWORD ${quote(passwords.door)}; EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
    `DO $$ BEGIN CREATE ROLE ${desk} LOGIN PASSWORD ${quote(passwords.desk)}; EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
    `REVOKE ALL ON ALL TABLES IN SCHEMA ${place} FROM PUBLIC`,
    `GRANT USAGE ON SCHEMA ${place} TO ${door}, ${desk}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ${place}.cards, ${place}.senders TO ${door}`,
    `GRANT SELECT ON ${place}.cards TO ${desk}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ${place}.guests, ${place}.answers TO ${desk}`,
  ];
}

export function finderSetup(password) {
  return [
    "CREATE SCHEMA IF NOT EXISTS finder",
    "CREATE TABLE IF NOT EXISTS finder.calls (day date, who text, n int, PRIMARY KEY (day, who))",
    `DO $$ BEGIN CREATE ROLE finder_door LOGIN PASSWORD '${password}'; EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
    "GRANT USAGE ON SCHEMA finder TO finder_door",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON finder.calls TO finder_door",
  ];
}

const read = (value) => (typeof value === "string" ? JSON.parse(value) : value);

export class Inbox {
  constructor(query, place, scene) { Object.assign(this, { query, t: `${place}.cards`, senders: `${place}.senders`, scene }); }

  /** False when this sender has sent too many today. Never depends on the card's words. */
  async put(card, hashed, who) {
    const [{ sent, total }] = await this.query(`WITH counted AS (
        INSERT INTO ${this.senders} (who, sent) VALUES ($1, 1) ON CONFLICT (who) DO UPDATE SET sent = ${this.senders}.sent + 1 RETURNING sent)
      SELECT (SELECT sent FROM counted) AS sent, (SELECT count(*) FROM ${this.t} WHERE scene = $2)::int AS total`, [who, this.scene]);
    if (sent > CARDS_A_DAY || total >= CARDS_HELD) return false;
    await this.query(`INSERT INTO ${this.t} (scene, id, hash, card) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`, [this.scene, card.id, hashed, JSON.stringify(card)]);
    // Now and then, forget what is older than two weeks.
    if (Math.random() < 0.05) await this.query(`WITH old AS (DELETE FROM ${this.senders} WHERE day < current_date) DELETE FROM ${this.t} WHERE at < now() - interval '14 days'`, []);
    return true;
  }

  release(id, hashed) { return this.query(`UPDATE ${this.t} SET held = true WHERE scene = $1 AND id = $2 AND hash = $3`, [this.scene, id, hashed]); }

  async released() {
    const rows = await this.query(`SELECT card, at FROM ${this.t} WHERE scene = $1 AND held ORDER BY at DESC`, [this.scene]);
    return rows.map((row) => ({ ...read(row.card), at: +new Date(row.at) }));
  }

  async keyOf(id) {
    const [row] = await this.query(`SELECT card->>'key' AS key FROM ${this.t} WHERE scene = $1 AND id = $2`, [this.scene, id]);
    return row?.key || null;
  }
}

export class GuestList {
  constructor(query, place, scene) { Object.assign(this, { query, place, t: `${place}.guests`, a: `${place}.answers`, scene }); }

  /** Every rehearsal starts with the same invented people. */
  async ready() {
    if (this.seeded) return;
    const people = GUESTS[this.place];
    await this.query(`INSERT INTO ${this.t} (scene, slip, guest) SELECT $1, g->>'slip', g FROM jsonb_array_elements($2::jsonb) AS g ON CONFLICT DO NOTHING`, [this.scene, JSON.stringify(people)]);
    if (Math.random() < 0.05) await this.query(`WITH old AS (DELETE FROM ${this.a} WHERE at < now() - interval '14 days') DELETE FROM ${this.t} WHERE at < now() - interval '14 days'`, []);
    this.seeded = true;
  }

  async guest(slip) {
    await this.ready();
    const [row] = await this.query(`SELECT guest FROM ${this.t} WHERE scene = $1 AND slip = $2`, [this.scene, String(slip || "").trim().toUpperCase()]);
    return row ? read(row.guest) : null;
  }

  async guests() {
    await this.ready();
    return (await this.query(`SELECT guest FROM ${this.t} WHERE scene = $1 ORDER BY at, slip`, [this.scene])).map((row) => read(row.guest));
  }

  async checkIn(guest) {
    if ((await this.guests()).length >= 60) return null;
    const code = [...crypto.getRandomValues(new Uint8Array(8))].map((n) => LETTERS[n % LETTERS.length]).join("");
    const slip = `${code.slice(0, 4)}-${code.slice(4)}`;
    await this.query(`INSERT INTO ${this.t} (scene, slip, guest) VALUES ($1, $2, $3)`, [this.scene, slip, JSON.stringify({ aka: [], ...guest, slip })]);
    return slip;
  }

  async answers() {
    const rows = await this.query(`SELECT card, slip, state, reply FROM ${this.a} WHERE scene = $1`, [this.scene]);
    return Object.fromEntries(rows.map((row) => [row.card, { ...row, reply: read(row.reply) }]));
  }

  /** Once somebody says "that's me", the card is theirs. A sent reply stays as it was sent. */
  async answer(card, slip, state, reply) {
    const rows = await this.query(`INSERT INTO ${this.a} (scene, card, slip, state, reply) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (scene, card) DO UPDATE SET state = excluded.state, reply = excluded.reply, at = now()
      WHERE ${this.a}.slip = excluded.slip AND ${this.a}.state <> 'replied' RETURNING card`, [this.scene, card, slip, state, reply ? JSON.stringify(reply) : null]);
    return rows.length === 1;
  }

  async replyTo(card) {
    const [row] = await this.query(`SELECT reply FROM ${this.a} WHERE scene = $1 AND card = $2 AND state = 'replied'`, [this.scene, card]);
    return row ? read(row.reply) : null;
  }
}

const CALLS_EACH = 60; // free model calls for one visitor in a day
const CALLS_ALL = 500; // and for everybody together

export async function countCall(query, day, who) {
  const rows = await query(`INSERT INTO finder.calls (day, who, n) VALUES ($1, $2, 1), ($1, 'all', 1)
    ON CONFLICT (day, who) DO UPDATE SET n = finder.calls.n + 1 RETURNING who, n`, [day, who]);
  return rows.every((row) => row.n <= (row.who === "all" ? CALLS_ALL : CALLS_EACH));
}
