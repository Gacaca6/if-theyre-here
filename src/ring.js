// The places that agreed to take each other's cards. A place joins by adding a line here.
// `key` is the public half of the key each place signs its receipts with.
import keys from "./ring-keys.js";
import { ADDRESS } from "./address.js";
export const FINDER = { id: "finder", url: ADDRESS.finder, key: keys.finder };

export const PLACES = [
  { id: "school", name: "Halden School gym", kind: "Shelter", url: ADDRESS.school, network: "halden_school", key: keys.school },
  { id: "hospital", name: "Riverside Hospital", kind: "Hospital", url: ADDRESS.hospital, network: "riverside_hospital", key: keys.hospital },
  { id: "ferry", name: "Ferry Terminal 2", kind: "Overnight shelter", url: ADDRESS.ferry, network: "ferry_terminal_two", key: keys.ferry },
  { id: "house", name: "The Quiet House", kind: "Refuge, address not published", url: ADDRESS.house, network: "the_quiet_house", key: keys.house },
];

/** A card is shown to a guest only when this many places hold it. */
export const ENOUGH = 3;

export const ANSWER = "If they are here, they will get your message.";
