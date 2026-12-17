import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair } from "@stellar/stellar-sdk";
import { parseReport, signedBy } from "../src/attempts";

const now = 1_800_000_000_000;
const report = {
  account: "CALSAMPQW2YGLULCM4J2CRL37RISKM72YAZYMXHDLY7AQ4FJ2CDK22P3", ruleId: 1, endpoint: "/weather",
  payee: Keypair.random().publicKey(), amount: "100000", status: "blocked", code: "PayeeNotAllowed", reason: "no", at: now,
};
const parse = (extra: object) => parseReport(JSON.stringify({ ...report, ...extra }), now);

test("accepts a well-formed report", () => assert.ok(parse({})));

test("rejects malformed and outdated reports", () => {
  const bad = [
    { account: "nope" }, { ruleId: 0 }, { ruleId: "1" }, { amount: "-1" }, { amount: 5 }, { status: "won" },
    { payee: "x" }, { endpoint: "" }, { endpoint: "a".repeat(501) }, { at: now - 10 * 60_000 },
    { status: "paid" }, { txHash: "00" },
  ];
  for (const extra of bad) assert.equal(parse(extra), null, JSON.stringify(extra));
  for (const body of ["", "null", "[]", "{"]) assert.equal(parseReport(body, now), null);
});

test("only the agent's own signature is accepted", () => {
  const [agent, other] = [Keypair.random(), Keypair.random()];
  const body = JSON.stringify(report);
  const sign = (key: Keypair) => Buffer.from(key.sign(Buffer.from(body))).toString("base64");
  assert.equal(signedBy(agent.publicKey(), body, sign(agent)), true);
  assert.equal(signedBy(agent.publicKey(), body, sign(other)), false);
  assert.equal(signedBy(agent.publicKey(), `${body} `, sign(agent)), false);
  assert.equal(signedBy(agent.publicKey(), body, undefined), false);
  assert.equal(signedBy(agent.publicKey(), body, "garbage"), false);
});
