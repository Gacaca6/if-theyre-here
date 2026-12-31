import test from "node:test";
import assert from "node:assert/strict";
import { nameScore, mayBe, ASK_FROM } from "../src/names.js";
import { newKeys, seal, open, isPublicKey } from "../src/seal.js";

const SAME = [
  ["Yusuf Haddad", "Youssef Hadad"], ["Yusuf Haddad", "يوسف حداد"], ["Mohamed Salah", "Muhammad Salah"],
  ["Mohammed Ali", "محمد علي"], ["Oleksandr Shevchenko", "Олександр Шевченко"], ["Aleksandr Petrov", "Alexander Petrov"],
  ["Haddad, Yusuf", "Yusuf Haddad"], ["José García López", "Jose Garcia"], ["Nguyễn Thị Hoa", "Nguyen Thi Hoa"],
  ["Elena Marković", "Jelena Markovic"], ["Fatima al-Zahra", "Fatma Zahra"], ["Siobhán O'Brien", "Siobhan OBrien"],
  ["Katarzyna Nowak", "Katarzina Novak"], ["Hussein Karimi", "Hossein Karimi"], ["Hussein Karimi", "حسین کریمی"],
  ["Y. Haddad", "Yusuf Haddad"], ["Tsegaye Bekele", "Tsegaie Bekelle"], ["王秀英", "王秀英"], ["Yelena Ivanova", "Елена Иванова"],
];
const OTHER = [
  ["Yusuf Haddad", "Samir Haddad"], ["Maria Garcia", "Marta Lopez"], ["John Smith", "Jane Doe"],
  ["Ahmed Hassan", "Omar Khalil"], ["Elena Marković", "Ivana Petrović"], ["Nguyen Van An", "Tran Thi Hoa"],
  ["Peter Novak", "Pavel Dvorak"], ["Amina Diallo", "Aissatou Bah"], ["王秀英", "李伟"], ["Daniel Reyes", "Elena Marković"],
];

test("spellings of one name are asked about", () => {
  const missed = SAME.filter(([a, b]) => nameScore(a, b) < ASK_FROM).map((pair) => [...pair, nameScore(...pair).toFixed(2)]);
  assert.deepEqual(missed, []);
});
test("different people are left alone", () => {
  const wrong = OTHER.filter(([a, b]) => nameScore(a, b) >= ASK_FROM).map((pair) => [...pair, nameScore(...pair).toFixed(2)]);
  assert.deepEqual(wrong, []);
});
test("a rough age is fine, a wrong generation is not", () => {
  const guest = { name: "Yusuf Haddad", age: 34 };
  assert.equal(mayBe(guest, { name: "Youssef Haddad", age: 38 }), true);
  assert.equal(mayBe(guest, { name: "Youssef Haddad", age: 71 }), false);
  assert.equal(mayBe(guest, { name: "Youssef Haddad" }), true);
});
test("odd names never crash", () => {
  for (const odd of ["", " ", "...", "💙", "'", "a", null, undefined, 7, "x".repeat(5000)]) {
    for (const other of ["Yusuf", "", "é"]) assert.ok(nameScore(odd, other) >= 0);
  }
});
test("a reply opens for its sender and nobody else", async () => {
  const [mine, theirs] = [await newKeys(), await newKeys()];
  const reply = { kind: "safe", text: "I'm safe. أنا بخير 💛" };
  const envelope = await seal(reply, mine.publicKey);
  assert.deepEqual(await open(envelope, mine.privateKey), reply);
  await assert.rejects(open(envelope, theirs.privateKey));
});
test("an empty envelope and a full one have the same length, and no two are alike", async () => {
  const { publicKey, privateKey } = await newKeys();
  const envelopes = await Promise.all([null, null, { text: "a" }, { text: "ي".repeat(400) }].map((r) => seal(r, publicKey)));
  assert.equal(new Set(envelopes.map((e) => e.length)).size, 1);
  assert.equal(new Set(envelopes).size, 4);
  assert.equal(await open(envelopes[0], privateKey), null);
});
test("a bad public key is refused", async () => {
  for (const bad of ["", "abc", null, 5, "A".repeat(87), "x".repeat(5000)]) assert.equal(await isPublicKey(bad), false);
  assert.equal(await isPublicKey((await newKeys()).publicKey), true);
});
