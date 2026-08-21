# Outmeme

**Repo:** [github.com/Ceejayski/outmeme](https://github.com/Ceejayski/outmeme)

Timed SOL attention auction for pump.fun coins. Same mechanic as [outbid.lol](https://outbid.lol): highest bid owns the jumbotron. Ours is SOL, a 30-minute lease, and pump.fun mints instead of SaaS URLs.

Highest bid sits the jumbotron for 30 minutes. When the clock dies the crown is defenseless — `0.05 SOL` snipes it. Spite is the payment method.

Plan: [`PLAN.md`](./PLAN.md)

## Run

```bash
npm test
npm start                 # paper mode, http://127.0.0.1:4848
```

Live (optional, no private keys on this box):

```bash
OUTMEME_MODE=live \
OUTMEME_TREASURY=<solana-pubkey> \
OUTMEME_RPC=https://api.mainnet-beta.solana.com \
npm start
```

## Rules

- Vacant or expired throne: **0.05 SOL**
- Defended throne: current bid **+ 0.01 SOL**
- Same wallet on the same mint: pay the difference (top-up), clock resets
- Bids are spent (no refunds in v1)
- Paper mode never touches chain
