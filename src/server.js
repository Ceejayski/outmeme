import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBid, applyClick, publicState, mintOk, dueForBid } from "./engine.js";
import { createStore } from "./store.js";
import { lookupToken } from "./tokens.js";
import { verifyTransfer } from "./solana.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PORT = Number(process.env.OUTMEME_PORT || 4848);
const HOST = process.env.OUTMEME_HOST || "127.0.0.1";
const MODE = process.env.OUTMEME_MODE === "live" ? "live" : "paper";
const TREASURY = process.env.OUTMEME_TREASURY || null;
const RPC = process.env.OUTMEME_RPC || "https://api.mainnet-beta.solana.com";
const DATA = process.env.OUTMEME_DATA || join(ROOT, "data", "state.json");

const store = createStore(DATA, MODE);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
};

function json(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(data);
}

async function readBody(req) {
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > 32_000) throw new Error("body too large");
    chunks.push(c);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function staticFile(res, urlPath) {
  let rel = urlPath === "/" ? "/index.html" : urlPath;
  if (rel.includes("..")) {
    res.writeHead(400);
    res.end("bad path");
    return;
  }
  const file = join(ROOT, "public", rel);
  try {
    const buf = await readFile(file);
    res.writeHead(200, {
      "content-type": MIME[extname(file)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(buf);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    const { pathname } = url;

    if (req.method === "GET" && pathname === "/api/health") {
      return json(res, 200, { ok: true, mode: MODE, port: PORT });
    }

    if (req.method === "GET" && pathname === "/api/state") {
      const state = await store.get();
      state.treasury = TREASURY;
      state.mode = MODE;
      return json(res, 200, publicState(state, Date.now()));
    }

    if (req.method === "GET" && pathname.startsWith("/api/token/")) {
      const mint = decodeURIComponent(pathname.slice("/api/token/".length));
      if (!mintOk(mint)) return json(res, 400, { ok: false, error: "bad mint" });
      const tok = await lookupToken(mint);
      return json(res, tok.ok ? 200 : 404, tok);
    }

    if (req.method === "POST" && pathname === "/api/clicks") {
      const body = await readBody(req);
      const result = await store.update((s) => {
        const out = applyClick(s, body.mint);
        return out.ok ? out.state : s;
      });
      return json(res, 200, publicState(result, Date.now()));
    }

    if (req.method === "POST" && pathname === "/api/bids") {
      const body = await readBody(req);
      const now = Date.now();
      let err = null;
      const result = await store.update(async (s) => {
        s.mode = MODE;
        s.treasury = TREASURY;
        const quote = dueForBid(
          s,
          { mint: body.mint, bidder: body.bidder, amount: body.amount },
          now,
        );
        if (MODE === "live") {
          if (!TREASURY) {
            err = "live mode needs OUTMEME_TREASURY";
            return s;
          }
          try {
            const v = await verifyTransfer({
              rpcUrl: RPC,
              signature: body.txSig,
              treasury: TREASURY,
              bidder: body.bidder,
              mint: String(body.mint || "").trim(),
              dueSol: quote.due,
            });
            if (!v.ok) {
              err = v.error;
              return s;
            }
          } catch (e) {
            err = e.message || "rpc verify failed";
            return s;
          }
        }
        const out = applyBid(s, body, now);
        if (!out.ok) {
          err = out.error;
          return s;
        }
        return out.state;
      });
      if (err) return json(res, 400, { ok: false, error: err, state: publicState(result, now) });
      return json(res, 200, { ok: true, state: publicState(result, now) });
    }

    if (req.method === "GET") return staticFile(res, pathname);

    res.writeHead(405);
    res.end("method not allowed");
  } catch (err) {
    json(res, 500, { ok: false, error: err.message || "server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`outmeme ${MODE} http://${HOST}:${PORT}`);
});
