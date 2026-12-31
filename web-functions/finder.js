// The finder's server on Vercel.
import { neon } from "@neondatabase/serverless";
import { finderApi } from "../src/hub.js";
import { models } from "../src/models.js";
import { countCall } from "../src/store.js";
import { route, who } from "../src/vercel.js";

const db = neon(process.env.DOOR_URL);
const finder = {
  signingKey: JSON.parse(process.env.SIGNING_KEY),
  who,
  meter: (day, person) => countCall((text, values) => db.query(text, values), day, person),
  models: models(process.env),
};

export default { fetch: (request) => route(request, (one) => finderApi(one, finder)) };
