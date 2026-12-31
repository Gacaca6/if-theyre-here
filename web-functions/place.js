// One place's server on Vercel. Two sign-ins to the database: the door may write and read
// cards, and only the desk may read who is staying here.
import { neon } from "@neondatabase/serverless";
import { placeApi } from "../src/place.js";
import { GuestList, Inbox } from "../src/store.js";
import { route, who } from "../src/vercel.js";

const [door, desk] = [neon(process.env.DOOR_URL), neon(process.env.DESK_URL)];
const place = process.env.PLACE;
const boxes = {
  place,
  signingKey: JSON.parse(process.env.SIGNING_KEY),
  who,
  inbox: (world) => new Inbox((text, values) => door.query(text, values), place, world),
  guestList: (world) => new GuestList((text, values) => desk.query(text, values), place, world),
};

export default { fetch: (request) => route(request, (one) => placeApi(one, boxes)) };
