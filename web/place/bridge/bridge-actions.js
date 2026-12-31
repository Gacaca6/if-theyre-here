// What other sites' helpers may use here: the facts on our front page, and nothing else.
// There is no action that takes a name, so there is nothing to trick.
import { publicFacts } from "../facts.js";

export function registerActions(actions) {
  actions.register({
    name: "read_place",
    description: "Read what this place says about itself: opening hours, languages, how cards reach people, and what helps staff find the right person. Holds nothing about any guest. Changes nothing.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: publicFacts,
  });
}
