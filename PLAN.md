# Outmeme

Pay SOL to steal the memecoin jumbotron.

Not another launchpad. Not a static paid list. A **timed attention auction** for pump.fun coins — outbid.lol's spite loop, pointed at people who already light money on fire for rank.

Existing [outmeme.lol](https://outmeme.lol) is a thin fiat clone of [outbid.lol](https://outbid.lol). This is the version that should have shipped: onchain SOL, a decaying throne, DexScreener tape, paper mode first.

## Why this, not a 1:1 clone

outbid.lol printed ~$21k in 24h because spite > ads. Its structural bug: a $10k #1 freezes the game.

Crypto fix: **rent the throne, don't sell it forever.**

| outbid.lol | Outmeme |
|---|---|
| Fiat / Polar | SOL (paper now, live later) |
| Permanent rank by $ | One throne, 30-minute lease |
| Indie SaaS URLs | pump.fun mint + DexScreener |
| Dead once a whale sits | Expiry makes the crown defenseless |
| Copycat already live | Bloodsport + tape they don't have |

## Mechanics

Currency: SOL, displayed to 4 decimals.
Min increment: `0.01 SOL` above a defended throne.
Vacant or expired throne: `0.05 SOL` to claim.
Same mint / same bidder: pay only the difference (top-up), clock resets.
Outbid: you take the throne, clock resets to 30 minutes. Prior bid is **spent** (v1, same as outbid — no refunds).
House: 100% of confirmed bids to treasury (paper: logged only).

Throne states:

1. **Vacant** — nobody on the jumbotron. Min claim `0.05`.
2. **Defended** — holdUntil > now. Next bid must be `amount + 0.01`.
3. **Defenseless** — lease expired, still showing as last king. Next bid of `0.05` yeets them. This is the snipe window.

The board under the jumbotron is a history of listings ranked by lifetime bid (spectacle, not ownership). Clicks on a row increment a counter (vanity, same as outbid).

## Modes

- `OUTMEME_MODE=paper` (default) — no chain, fake wallet in localStorage, bids settle instantly. Demo + tests.
- `OUTMEME_MODE=live` — Phantom/Solflare transfer to `OUTMEME_TREASURY` with memo = mint. Server verifies via RPC `getTransaction` before applying. **Not wired to a private key. Ever.**

Live is a real transfer, not a custom program. Custom program is v2.

## Stack (v1)

Zero npm dependencies. Node 24, ESM, `node:http` + `node:test` + JSON file store.

```
outmeme/
  PLAN.md
  README.md
  package.json
  src/engine.js    pure bid rules
  src/store.js     atomic JSON persist
  src/solana.js    live tx verify (RPC only)
  src/tokens.js    DexScreener lookup
  src/server.js    HTTP + static + API
  public/          one-page UI
  tests/           engine tests
  data/state.json  runtime (gitignored)
```

No Express, no SQLite native addons, no wallet adapter SDK. Phantom via `window.solana`.

## API

- `GET /api/state` — `{ mode, now, throne, listings, feed, treasury }`
- `GET /api/token/:mint` — DexScreener hydrate
- `POST /api/bids` — `{ mint, ticker, name, pitch, imageUrl, amount, bidder, txSig? }`
- `POST /api/clicks` — `{ mint }`
- `GET /api/health`

Poll `/api/state` every 2s. No websocket in v1.

## UI (one page)

1. Masthead: OUTMEME / mode pill / countdown
2. Jumbotron: current throne (logo, ticker, CA, bid, hold clock, DexScreener)
3. Bid sheet: mint, pitch, amount, connect (live) or paper alias, submit
4. Board: ranked listings
5. Feed: throne flips, claims, snipes

Visual: void black, acid lime, gold throne, magenta alerts. System fonts only (no CDN). Brutal terminal, not a SaaS card grid. Touch targets ≥44px. Reduced-motion respected.

## What v1 will not do

- Custom Solana program / escrow / refunds
- X auto-tweet bot (v1.1)
- Rug/fade score overlay (plug Firstmate Deck later)
- Stripe / USD
- Multi-chain
- User accounts

## Ship sequence

1. Engine + tests (this repo)
2. Paper server + UI
3. Qwen CLI polishes CSS/HTML only — **never payment, wallet, or live verify**
4. Optional live mode behind env once treasury pubkey is set

## Run

```
cd ~/Documents/my-projects/outmeme
npm test
npm start          # paper, http://127.0.0.1:4848
OUTMEME_MODE=live OUTMEME_TREASURY=<pubkey> OUTMEME_RPC=<url> npm start
```
