import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { AttemptReport } from "@agent-allowance/core";
import { Store } from "../src/store";

const account = "CALSAMPQW2YGLULCM4J2CRL37RISKM72YAZYMXHDLY7AQ4FJ2CDK22P3";
const hash = (n: number) => n.toString(16).padStart(64, "0");
const payment = (n: number, ruleId = 1) =>
  ({ txHash: hash(n), account, ruleId, payee: "G", amount: "100000", ledger: n, at: n * 1000 });
const attempt = (extra: Partial<AttemptReport>): AttemptReport =>
  ({ account, ruleId: 1, endpoint: "/weather", payee: "G", amount: "100000", status: "paid", at: 5000, ...extra });

let store: Store;
beforeEach(() => { store = new Store(":memory:"); });

test("a reported payment becomes confirmed when it is indexed, and is listed once", () => {
  assert.equal(store.addAttempt(attempt({ txHash: hash(1) })), hash(1));
  assert.deepEqual(store.feed({}).map((i) => [i.id, i.onChain]), [[hash(1), false]]);
  assert.equal(store.addPayment(payment(1)), true);
  const feed = store.feed({});
  assert.equal(feed.length, 1);
  assert.equal(feed[0]!.onChain, true);
  assert.equal(feed[0]!.endpoint, "/weather");
});

test("a payment nobody reported is still listed", () => {
  store.addPayment(payment(1));
  assert.equal(store.feed({})[0]!.endpoint, null);
});

test("indexing or reporting twice changes nothing", () => {
  store.addPayment(payment(1));
  assert.equal(store.addPayment(payment(1)), false);
  store.addAttempt(attempt({ txHash: hash(1) }));
  assert.equal(store.addAttempt(attempt({ txHash: hash(1) })), null);
  assert.equal(store.feed({}).length, 1);
});

test("owner transfers stay out of the feed and the stats", () => {
  store.addPayment(payment(1, 0));
  assert.deepEqual(store.feed({}), []);
  assert.equal(store.stats({}).paidCount, 0);
});

test("feed filters by agent, newest first", () => {
  store.addPayment(payment(1, 1));
  store.addPayment(payment(2, 2));
  store.addAttempt(attempt({ status: "blocked", code: "PayeeNotAllowed", reason: "no" }));
  assert.deepEqual(store.feed({ account, ruleId: 1 }).map((i) => i.status), ["blocked", "paid"]);
  assert.deepEqual(store.feed({ account, ruleId: 2 }).map((i) => i.id), [hash(2)]);
});

test("stats add up paid and blocked separately", () => {
  store.addPayment(payment(1));
  store.addPayment(payment(2));
  store.addAttempt(attempt({ status: "blocked", amount: "20000000" }));
  assert.deepEqual(store.stats({ account }), {
    paidCount: 2, paidTotal: "200000", blockedCount: 1, blockedTotal: "20000000", agents: 0,
  });
});

test("a failed transaction leaves nothing behind", () => {
  assert.throws(() => store.transaction(() => { store.addPayment(payment(1)); throw new Error("rpc"); }));
  assert.deepEqual(store.feed({}), []);
});
