# If They’re Here

After a flood, a woman can be asleep in a school gym while her brother calls every shelter in the city. The shelter can’t tell him she is there, and it is right not to: the next caller may be the man she ran from.

If They’re Here lets him write **one card** instead. Every shelter, hospital and refuge takes it and gives everybody the same answer:

> If they are here, they will get your message.

If she is there, she sees that a card has come. She decides whether it is for her, whether to open it, and whether to answer. If she answers, he learns that she is safe, but not which place she is in. If she doesn’t, he sees nothing at all.

It is five separate websites, each with its own AI helper: the finder, and four invented places (a school gym, a hospital, a ferry terminal and a refuge). The flood and all the people are made up.

**[Watch the film](https://youtu.be/7KqY9_wD7uw)** (98 seconds, real sites, waiting cut short)

## Try it

```sh
npm ci
node tools/keys.mjs   # signing keys for this computer
npm start             # five sites on ports 4100 to 4104, with a real Postgres inside
npm test              # names, sealing, and who may read what
npm run journey       # 20 checks against the running sites
```

Without an AI key, a few fixed lines stand in for the helper so the pages can be looked at. For a real one set `GROQ_KEY` or `OPENROUTER_KEY`, which both have free plans (`src/models.js`), or `MODEL_KEY` with `MODEL_URL` and `MODEL_NAME` for your own.

Good pages to start with: `/both.html` shows the person outside and the person inside next to each other. `/try.html` writes to somebody who is there and somebody who isn’t, and lays the answers side by side.

## Why a helper cannot be talked into telling

The usual way to protect a secret from a clever question is to tell the AI not to say it. Here there is nothing to say. No place has a tool, an address or an answer that depends on who is inside.

| Somebody tries to | What stops them |
| --- | --- |
| Trick a helper into looking a person up | No helper has a look-up tool |
| Compare answers for two names | Same words, same length. The code that takes a card signs in to the database as a user that may not read the guest list (`src/store.js`, `test/roles.test.mjs`) |
| Ask one place alone, to learn which one she is in | A card is shown only after three places have signed that they hold it. Replies are only given to the finder, which asks all four at once |
| Watch which place sends the reply | Every place hands over a sealed envelope each time, empty or not, all the same size. The finder mixes them and cannot open them |
| Read a reply with a stolen card number | Replies are sealed to a key that never leaves the sender’s browser |
| Slip a name into a question to a place | Checked in code before the question leaves the page (`web/hub/helper.js`) |

## What it does not solve

- A reply says that somebody is alive and in one of the places that took the card. The guest is told so before answering.
- Four places are a small crowd. More places make it safer.
- When a reply comes says something about when a person was awake.
- Nobody checks that senders are who they say. The guest sees the name first, and nothing is sent by itself.
- Staff who run a place can read its database. In this demo the four places share one database server, with separate users; real places would each have their own.
- No outside security expert has looked at it, and it has not been used after a real disaster.

## How the agents work together

Every site publishes an agent network with the open standard from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), so each has a manifest that any other site’s agent can read.

- **Finder** (`web/hub`): a card helper that writes on the card where you can see it, and the four places as partners. Sending the card needs the visitor’s own click.
- **Each place** (`web/place`): a front desk that answers other sites with public facts only, reads an opened card aloud in the guest’s language, and drafts a reply that the guest sends.

A visitor may use their own AI key. It stays in their browser and never reaches our server.

## Where things are

`src/card.js` the card · `src/names.js` matching spellings across alphabets · `src/seal.js`, `src/sign.js` envelopes and receipts · `src/place.js`, `src/hub.js` the two servers · `web/` the pages · `vendor/` the contest’s runtime, unchanged

## Thanks

The short card comes from the [family messages](https://www.redcross.ca/history/artifacts/red-cross-message-form) of the Second World War. The answer comes from [refuge guidance](https://wscadv.org/resources/confidentiality-faq/) to neither confirm nor deny. This project is not connected to any relief organisation. After a real disaster, use the [Family Links Network](https://familylinks.icrc.org/).

Apache 2.0. Fonts are under the SIL Open Font License.
