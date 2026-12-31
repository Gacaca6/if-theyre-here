// What the helper can do on this page. There is nothing here that looks anybody up,
// because no place offers that to anyone.
import { desk } from "./page.js";

const text = (description, maxLength) => ({ type: "string", description, maxLength });

export function registerActions(actions) {
  actions.register({
    name: "read_card",
    description: "Read the card as it is now: what is written, what is still missing, how many words are left, which places take cards, and whether it was sent. Changes nothing. Call it when you are not sure what is on the card.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => desk.view(),
  });
  actions.register({
    name: "write_card",
    description: "Write on the visitor's card, where they can see and change it. Give only the parts that are new or different. Returns the card and what is still missing. Does not send it. Call it as soon as the visitor tells you anything for the card.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        name: text("Full name of the missing person, in the letters the visitor used.", 80),
        age: { type: "integer", description: "Their age, roughly.", minimum: 0, maximum: 119 },
        aka: { type: "array", description: "Nicknames and other ways the name may be written, such as in another alphabet. All of them, not only new ones.", items: { type: "string", maxLength: 80 }, maxItems: 6 },
        note: text("What a nurse or volunteer would know them by: glasses, a scar, clothes, a medical need. Only what the visitor said.", 140),
        message: text("The words to the missing person, as the visitor would say them, first person, at most 25 words, in the language those two speak together.", 280),
        from: text("The visitor's own name.", 60),
        is: text("What the visitor is to them, such as sister.", 40),
      },
    },
    execute: (given) => desk.fill(given),
  });
  actions.register({
    name: "send_card",
    description: "Give the finished card to all four places. The visitor is shown the card and confirms first. Cannot be undone. Call it only when the visitor says to send it and nothing is missing.",
    effect: "irreversible",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => desk.send(),
  });
}
