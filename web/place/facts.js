// What this place says about itself, to visitors and to other sites' helpers.
export const FACTS = {{FACTS}};
export const PLACE = { id: "{{ID}}", name: "{{NAME}}", kind: "{{KIND}}", url: "{{URL}}" };

export const publicFacts = () => ({
  place: PLACE.name, kind: PLACE.kind, about: FACTS.line, open: FACTS.open, languages: FACTS.languages,
  howCardsReachPeople: FACTS.passesCards, whatHelpsUsFindTheRightPerson: FACTS.helpsUs, rule: FACTS.rule, gifts: FACTS.bring,
});
