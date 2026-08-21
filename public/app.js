const $ = (id) => document.getElementById(id);

const PAPER_KEY = "outmeme.paperBidder";
let state = null;
let paperBidder = localStorage.getItem(PAPER_KEY);
if (!paperBidder) {
  paperBidder = "paper" + crypto.getRandomValues(new Uint32Array(2)).join("");
  localStorage.setItem(PAPER_KEY, paperBidder);
}

function roundSol(n) {
  return Math.round(Number(n) * 1e4) / 1e4;
}

function sol(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "—";
  return `${x.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")} SOL`;
}

function timeAgo(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function currentAmount() {
  return roundSol($("amount").value);
}

function setAmount(n) {
  const v = roundSol(Math.max(0, n));
  $("amount").value = String(v);
  $("amt-ghost").textContent = `${v} SOL`;
}

function rankedListings() {
  const rows = [...(state.listings || [])];
  rows.sort((a, b) => (b.amount || 0) - (a.amount || 0) || (b.lastBidAt || 0) - (a.lastBidAt || 0));
  return rows;
}

function claimPriceFor(row, index) {
  if (index === 0 && state.status !== "defended") return state.minClaim;
  return roundSol((row.amount || 0) + (state.minInc || 0.01));
}

function render() {
  if (!state) return;
  $("mode-pill").textContent = state.mode;
  $("bids").textContent = `${state.stats?.bids || 0} bids`;
  $("vol").textContent = `${sol(state.stats?.volumeSol || 0)} vol`;

  const banner = $("status-line");
  if (state.status === "defenseless") {
    banner.hidden = false;
    banner.className = "banner defenseless";
    banner.textContent = `The throne is defenseless. Snipe #1 for ${sol(state.minClaim)}.`;
  } else if (state.status === "vacant") {
    banner.hidden = false;
    banner.className = "banner";
    banner.textContent = `Board is empty. ${sol(state.minClaim)} takes #1 for 30 minutes.`;
  } else {
    banner.hidden = true;
  }

  if (!document.activeElement || document.activeElement.id !== "amount") {
    setAmount(state.price);
  }

  const board = $("board");
  board.replaceChildren();
  const rows = rankedListings();
  if (!rows.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No listings yet. First bid writes history.";
    board.appendChild(empty);
  } else {
    rows.forEach((row, i) => {
      const wrap = document.createElement("div");
      wrap.className = "row";
      const claim = claimPriceFor(row, i);
      const remaining =
        i === 0 && state.throne && state.throne.mint === row.mint
          ? state.throne.remainingMs
          : null;

      const main = document.createElement("button");
      main.type = "button";
      main.className = "row-main";
      main.dataset.mint = row.mint;

      const rank = document.createElement("span");
      rank.className = "rank";
      rank.textContent = `#${i + 1}`;

      const avatar = document.createElement("span");
      avatar.className = "avatar";
      if (/^https?:\/\//i.test(row.imageUrl || "")) {
        const img = document.createElement("img");
        img.alt = "";
        img.src = row.imageUrl;
        avatar.appendChild(img);
      } else {
        avatar.textContent = (row.ticker || "?").slice(0, 1).toUpperCase();
      }

      const meta = document.createElement("div");
      meta.className = "meta";
      const name = document.createElement("p");
      name.className = "name";
      name.textContent = row.ticker ? `$${row.ticker}` : row.name || row.mint;
      const desc = document.createElement("p");
      desc.className = "desc";
      desc.textContent = row.pitch || row.name || "";
      const sub = document.createElement("p");
      sub.className = "sub";
      const ago = document.createElement("span");
      ago.textContent = timeAgo(row.lastBidAt || row.claimedAt);
      const clicks = document.createElement("span");
      clicks.className = "clicks";
      const ping = document.createElement("span");
      ping.className = "ping";
      ping.setAttribute("aria-hidden", "true");
      clicks.append(ping, document.createTextNode(`${row.clicks || 0} clicks`));
      sub.append(ago, clicks);
      if (remaining != null && state.status === "defended") {
        const clockEl = document.createElement("span");
        clockEl.dataset.clock = "1";
        clockEl.textContent = `${clock(remaining)} left`;
        sub.appendChild(clockEl);
      } else if (i === 0 && state.status === "defenseless") {
        const sn = document.createElement("span");
        sn.textContent = "defenseless";
        sub.appendChild(sn);
      }
      meta.append(name, desc, sub);

      const price = document.createElement("p");
      price.className = "price";
      price.textContent = sol(row.amount);

      main.append(rank, avatar, meta, price);

      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "claim-pill";
      pill.textContent = `claim this rank for ${sol(claim)}`;
      pill.addEventListener("click", (ev) => {
        ev.stopPropagation();
        $("mint").value = row.mint;
        $("ticker").value = row.ticker || "";
        $("pitch").value = row.pitch || "";
        setAmount(claim);
        $("claim").scrollIntoView({ behavior: "smooth", block: "start" });
        $("amount").focus();
      });

      wrap.append(main, pill);
      board.appendChild(wrap);
    });
  }

  const w = $("wallet-btn");
  if (state.mode === "live") {
    w.textContent = window.solana?.isConnected ? "Wallet connected" : "Connect Phantom";
  } else {
    w.textContent = `Paying as ${paperBidder.slice(0, 12)}…`;
  }
}

async function pull() {
  const res = await fetch("/api/state", { cache: "no-store" });
  state = await res.json();
  render();
}

async function hydrateMint() {
  const mint = $("mint").value.trim();
  if (mint.length < 32) return;
  try {
    const res = await fetch(`/api/token/${encodeURIComponent(mint)}`);
    const tok = await res.json();
    if (!tok.ok) return;
    if (tok.ticker && !$("ticker").value) $("ticker").value = tok.ticker;
    $("mint").dataset.image = tok.imageUrl || "";
    $("mint").dataset.name = tok.name || "";
  } catch {
    /* ignore */
  }
}

async function connectLive() {
  const p = window.solana;
  if (!p) {
    $("form-msg").textContent = "No Phantom / Solflare found.";
    return null;
  }
  const { publicKey } = await p.connect();
  return publicKey.toString();
}

async function livePay(due, mint) {
  const p = window.solana;
  if (!p || !state.treasury) throw new Error("live treasury missing");
  const lamports = Math.round(due * 1e9);
  const sig = await p
    .request({
      method: "transfer",
      params: { to: state.treasury, amount: lamports, memo: mint },
    })
    .catch(() => null);
  if (sig) return typeof sig === "string" ? sig : sig.signature;
  throw new Error("wallet cannot transfer — use paper mode");
}

$("amt-down").addEventListener("click", () => {
  setAmount(currentAmount() - (state?.minInc || 0.01));
});
$("amt-up").addEventListener("click", () => {
  setAmount(currentAmount() + (state?.minInc || 0.01));
});
$("amount").addEventListener("input", () => setAmount(currentAmount() || 0));
$("mint").addEventListener("blur", hydrateMint);
$("refresh").addEventListener("click", pull);

$("board").addEventListener("click", async (e) => {
  const btn = e.target.closest(".row-main[data-mint]");
  if (!btn) return;
  const mint = btn.getAttribute("data-mint");
  $("mint").value = mint;
  hydrateMint();
  await fetch("/api/clicks", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mint }),
  });
  const row = (state.listings || []).find((l) => l.mint === mint);
  if (row) window.open(`https://dexscreener.com/solana/${mint}`, "_blank", "noopener");
  pull();
});

$("wallet-btn").addEventListener("click", async () => {
  $("form-msg").textContent = "";
  if (state?.mode === "live") {
    try {
      await connectLive();
      render();
    } catch (err) {
      $("form-msg").textContent = err.message || "connect failed";
    }
  }
});

$("bid-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("form-msg");
  msg.textContent = "";
  msg.className = "msg";
  const mint = $("mint").value.trim();
  const amount = currentAmount();
  const ticker = $("ticker").value.trim();
  const pitch = $("pitch").value.trim();
  const btn = $("submit-btn");
  btn.disabled = true;
  try {
    let bidder = paperBidder;
    let txSig = null;
    if (state?.mode === "live") {
      bidder = await connectLive();
      txSig = await livePay(amount, mint);
    }
    const res = await fetch("/api/bids", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mint,
        amount,
        ticker,
        pitch,
        name: $("mint").dataset.name || ticker,
        imageUrl: $("mint").dataset.image || "",
        bidder,
        txSig,
      }),
    });
    const body = await res.json();
    if (!body.ok) {
      msg.textContent = body.error || "bid rejected";
      if (body.state) {
        state = body.state;
        render();
      }
      return;
    }
    state = body.state;
    render();
    msg.textContent = "You're on the board.";
    msg.className = "msg ok";
  } catch (err) {
    msg.textContent = err.message || "bid failed";
  } finally {
    btn.disabled = false;
  }
});

await pull();
setInterval(pull, 2000);
setInterval(() => {
  if (!state?.throne || state.status !== "defended") return;
  state.throne.remainingMs = Math.max(0, state.throne.holdUntil - Date.now());
  const el = document.querySelector("[data-clock]");
  if (el) el.textContent = `${clock(state.throne.remainingMs)} left`;
  if (state.throne.remainingMs === 0) {
    state.status = "defenseless";
    state.price = state.minClaim;
    render();
  }
}, 250);
