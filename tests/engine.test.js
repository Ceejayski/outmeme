import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyState,
  applyBid,
  applyClick,
  nextThronePrice,
  throneStatus,
  publicState,
  MIN_CLAIM,
  MIN_INC,
  THRONE_MS,
} from "../src/engine.js";

const MINT_A = "So11111111111111111111111111111111111111112";
const MINT_B = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function bid(over, extra = {}) {
  return {
    mint: MINT_A,
    ticker: "BONK",
    name: "Bonk",
    pitch: "the dog",
    bidder: "alice",
    amount: MIN_CLAIM,
    ...over,
    ...extra,
  };
}

test("vacant throne costs MIN_CLAIM", () => {
  const s = emptyState();
  assert.equal(nextThronePrice(s, 0), MIN_CLAIM);
  assert.equal(throneStatus(s.throne, 0), "vacant");
});

test("rejects bad mint", () => {
  const out = applyBid(emptyState(), bid({ mint: "nope" }), 0);
  assert.equal(out.ok, false);
  assert.match(out.error, /mint/);
});

test("first claim sits the throne for 30 minutes", () => {
  const out = applyBid(emptyState(), bid(), 1000);
  assert.equal(out.ok, true);
  assert.equal(out.kind, "claim");
  assert.equal(out.state.throne.mint, MINT_A);
  assert.equal(out.state.throne.holdUntil, 1000 + THRONE_MS);
  assert.equal(out.state.stats.volumeSol, MIN_CLAIM);
});

test("defended throne requires +0.01", () => {
  const first = applyBid(emptyState(), bid(), 0);
  const low = applyBid(first.state, bid({ bidder: "bob", amount: MIN_CLAIM }), 1);
  assert.equal(low.ok, false);
  const ok = applyBid(
    first.state,
    bid({ bidder: "bob", mint: MINT_B, ticker: "USDC", amount: MIN_CLAIM + MIN_INC }),
    1,
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.kind, "outbid");
  assert.equal(ok.state.throne.bidder, "bob");
  assert.equal(ok.state.listings.length, 2);
});

test("same bidder can top up by the difference", () => {
  const first = applyBid(emptyState(), bid(), 0);
  const top = applyBid(first.state, bid({ amount: 0.2 }), 50);
  assert.equal(top.ok, true);
  assert.equal(top.kind, "topup");
  assert.equal(top.paid, 0.15);
  assert.equal(top.state.throne.amount, 0.2);
  assert.equal(top.state.stats.volumeSol, 0.2);
});

test("expired throne is defenseless and snipable at MIN_CLAIM", () => {
  const first = applyBid(emptyState(), bid({ amount: 10 }), 0);
  const later = first.state.throne.holdUntil + 1;
  assert.equal(throneStatus(first.state.throne, later), "defenseless");
  assert.equal(nextThronePrice(first.state, later), MIN_CLAIM);
  const snipe = applyBid(
    first.state,
    bid({ bidder: "eve", mint: MINT_B, ticker: "USDC", amount: MIN_CLAIM }),
    later,
  );
  assert.equal(snipe.ok, true);
  assert.equal(snipe.kind, "snipe");
  assert.equal(snipe.state.throne.bidder, "eve");
  const fallen = snipe.state.listings.find((l) => l.mint === MINT_A);
  assert.ok(fallen.lifetimeBid >= 10);
});

test("clicks increment throne and listing", () => {
  const first = applyBid(emptyState(), bid(), 0);
  const c = applyClick(first.state, MINT_A);
  assert.equal(c.state.throne.clicks, 1);
  assert.equal(c.state.listings[0].clicks, 1);
});

test("public state exposes remainingMs and price", () => {
  const first = applyBid(emptyState(), bid(), 1000);
  const pub = publicState(first.state, 1000);
  assert.equal(pub.status, "defended");
  assert.equal(pub.price, 0.06);
  assert.equal(pub.throne.remainingMs, THRONE_MS);
});
