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
        note: text("What a nurse or volunteer would know them by: glasses, a scar, clothes, a medical need. Only what the visitor said. This replaces what is there, so repeat what the card already says and add to it.", 140),
        message: text("The words to the missing person, as the visitor would say them, first person, at most 25 words, in the language those two speak together. Only what the visitor asked you to pass on: no added wish, request, promise or comfort. Fewer words than 25 is good.", 280),
        from: text("The visitor's own name.", 60),
        visitor_is_their: text("What the VISITOR is to the missing person. It finishes the sentence \"I am your ___\", said to the missing person. My sister is missing, and I am her brother: brother. A name never tells you if somebody is a man or a woman: when a visitor looks for their sister or brother and has not said which they are, write brother or sister; for their mother or father, write child. In the language of the message.", 40),
      },
    },
    execute: ({ visitor_is_their: is, ...given }) => desk.fill({ ...given, is }),
  });
  actions.register({
    name: "send_card",
    description: "Give the finished card to all four places. The visitor is shown the card and confirms first. Cannot be undone. Call it only when the visitor says to send it and nothing is missing.",
    effect: "irreversible",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => desk.send(),
  });
}
