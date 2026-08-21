/** Pure bid rules. No I/O. Amounts are SOL. */

export const MIN_INC = 0.01;
export const MIN_CLAIM = 0.05;
export const THRONE_MS = 30 * 60 * 1000;
export const MAX_PITCH = 180;
export const MAX_FEED = 80;
export const MAX_LISTINGS = 50;

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function roundSol(n) {
  return Math.round(Number(n) * 1e4) / 1e4;
}

export function mintOk(mint) {
  return typeof mint === "string" && MINT_RE.test(mint.trim());
}

export function emptyState(mode = "paper") {
  return {
    version: 1,
    mode,
    treasury: null,
    throne: null,
    listings: [],
    feed: [],
    stats: { bids: 0, volumeSol: 0 },
  };
}

export function throneStatus(throne, now) {
  if (!throne) return "vacant";
  if (throne.holdUntil <= now) return "defenseless";
  return "defended";
}

export function nextThronePrice(state, now) {
  const status = throneStatus(state.throne, now);
  if (status !== "defended") return MIN_CLAIM;
  return roundSol(state.throne.amount + MIN_INC);
}

export function dueForBid(state, { mint, bidder, amount }, now) {
  const total = roundSol(amount);
  const t = state.throne;
  const topping =
    t && t.mint === mint && t.bidder === bidder && throneStatus(t, now) === "defended";
  if (topping) {
    const due = roundSol(total - t.amount);
    return { topping: true, due, minTotal: roundSol(t.amount + MIN_INC) };
  }
  const minTotal = nextThronePrice(state, now);
  return { topping: false, due: total, minTotal };
}

function clip(s, n) {
  return String(s || "").trim().slice(0, n);
}

function listingFromBid(bid, now, extra = {}) {
  return {
    mint: bid.mint,
    ticker: clip(bid.ticker, 16) || "???",
    name: clip(bid.name, 48) || clip(bid.ticker, 16) || "unknown",
    pitch: clip(bid.pitch, MAX_PITCH),
    imageUrl: clip(bid.imageUrl, 300),
    amount: roundSol(bid.amount),
    bidder: clip(bid.bidder, 64),
    holdUntil: now + THRONE_MS,
    claimedAt: now,
    txSig: clip(bid.txSig, 128) || null,
    clicks: extra.clicks || 0,
    lifetimeBid: roundSol((extra.lifetimeBid || 0) + (extra.paid || bid.amount)),
    lastBidAt: now,
  };
}

function upsertListing(listings, row, paid) {
  const next = listings.map((l) => ({ ...l }));
  const i = next.findIndex((l) => l.mint === row.mint);
  if (i >= 0) {
    next[i] = {
      ...row,
      clicks: next[i].clicks || 0,
      lifetimeBid: roundSol((next[i].lifetimeBid || 0) + paid),
    };
  } else {
    next.unshift({ ...row, lifetimeBid: roundSol(paid), clicks: row.clicks || 0 });
  }
  next.sort((a, b) => b.lifetimeBid - a.lifetimeBid || b.lastBidAt - a.lastBidAt);
  return next.slice(0, MAX_LISTINGS);
}

export function applyBid(state, input, now) {
  const mint = String(input.mint || "").trim();
  if (!mintOk(mint)) return { ok: false, error: "bad mint" };

  const bidder = clip(input.bidder, 64);
  if (!bidder) return { ok: false, error: "need bidder" };

  const amount = roundSol(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "bad amount" };

  const quote = dueForBid(state, { mint, bidder, amount }, now);
  if (amount + 1e-9 < quote.minTotal) {
    return {
      ok: false,
      error: `need at least ${quote.minTotal} SOL`,
      minTotal: quote.minTotal,
    };
  }
  if (quote.due + 1e-9 < (quote.topping ? MIN_INC : quote.minTotal === MIN_CLAIM ? MIN_CLAIM : MIN_INC)) {
    return { ok: false, error: "bid too small" };
  }

  const prev = state.throne;
  const status = throneStatus(prev, now);
  const paid = quote.topping ? quote.due : amount;
  const row = listingFromBid(
    {
      mint,
      ticker: input.ticker,
      name: input.name,
      pitch: input.pitch,
      imageUrl: input.imageUrl,
      amount,
      bidder,
      txSig: input.txSig,
    },
    now,
    { paid, clicks: prev && prev.mint === mint ? prev.clicks : 0 },
  );
  const kind = !prev
    ? "claim"
    : quote.topping
      ? "topup"
      : status === "defenseless"
        ? "snipe"
        : "outbid";

  const event = {
    ts: now,
    kind,
    mint,
    ticker: row.ticker,
    amount,
    paid: roundSol(paid),
    bidder,
    prevTicker: prev && prev.mint !== mint ? prev.ticker : null,
    prevBidder: prev && prev.mint !== mint ? prev.bidder : null,
  };

  const listings = upsertListing(state.listings, row, roundSol(paid));

  const feed = [event, ...state.feed].slice(0, MAX_FEED);
  const next = {
    ...state,
    throne: row,
    listings,
    feed,
    stats: {
      bids: (state.stats?.bids || 0) + 1,
      volumeSol: roundSol((state.stats?.volumeSol || 0) + paid),
    },
  };
  return { ok: true, state: next, event, paid: roundSol(paid), kind };
}

export function applyClick(state, mint) {
  if (!mintOk(mint)) return { ok: false, error: "bad mint" };
  const next = {
    ...state,
    throne: state.throne ? { ...state.throne } : null,
    listings: state.listings.map((l) => ({ ...l })),
  };
  if (next.throne && next.throne.mint === mint) next.throne.clicks = (next.throne.clicks || 0) + 1;
  const row = next.listings.find((l) => l.mint === mint);
  if (row) row.clicks = (row.clicks || 0) + 1;
  return { ok: true, state: next };
}

export function publicState(state, now) {
  const t = state.throne;
  const status = throneStatus(t, now);
  return {
    mode: state.mode,
    now,
    treasury: state.treasury,
    status,
    price: nextThronePrice(state, now),
    throneMs: THRONE_MS,
    minClaim: MIN_CLAIM,
    minInc: MIN_INC,
    throne: t
      ? {
          ...t,
          status,
          remainingMs: Math.max(0, t.holdUntil - now),
        }
      : null,
    listings: state.listings,
    feed: state.feed,
    stats: state.stats,
  };
}
