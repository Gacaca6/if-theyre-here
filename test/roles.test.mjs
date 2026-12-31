// Who may read what, asked of a real Postgres.
import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { finderSetup, placeSetup } from "../src/store.js";

const db = new PGlite();
await db.waitReady;
for (const place of ["school", "house"]) for (const line of placeSetup(place, { door: "x", desk: "y" })) await db.exec(line);
for (const line of finderSetup("z")) await db.exec(line);
const as = (user, sql) => db.transaction(async (one) => { await one.exec(`SET LOCAL ROLE ${user}`); return one.query(sql); });
const refused = (user, sql) => assert.rejects(as(user, sql), /permission denied/, `${user}: ${sql}`);

test("the door takes cards but may not read who is staying", async () => {
  await as("house_door", "SELECT * FROM house.cards");
  await refused("house_door", "SELECT * FROM house.guests");
  await refused("house_door", "SELECT * FROM house.answers");
  await refused("house_door", "INSERT INTO house.guests (scene, slip) VALUES ('a', 'b')");
});
test("the desk reads cards but may not change them", async () => {
  await as("house_desk", "SELECT * FROM house.guests");
  await as("house_desk", "SELECT * FROM house.cards");
  await refused("house_desk", "DELETE FROM house.cards");
});
test("one place may not read another", async () => {
  for (const user of ["school_door", "school_desk"]) for (const box of ["cards", "guests", "answers"]) await refused(user, `SELECT * FROM house.${box}`);
});
test("the finder may read none of them", async () => {
  await as("finder_door", "SELECT * FROM finder.calls");
  for (const box of ["cards", "guests", "answers"]) await refused("finder_door", `SELECT * FROM house.${box}`);
});
