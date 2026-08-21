const DEX = "https://api.dexscreener.com/latest/dex/tokens/";

export async function lookupToken(mint) {
  const id = String(mint || "").trim();
  const res = await fetch(`${DEX}${encodeURIComponent(id)}`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) return { ok: false, error: `dexscreener ${res.status}` };
  const body = await res.json();
  const pairs = Array.isArray(body.pairs) ? body.pairs : [];
  const sol = pairs.find((p) => p.chainId === "solana") || pairs[0];
  if (!sol) return { ok: false, error: "token not found" };
  const base = sol.baseToken || {};
  return {
    ok: true,
    mint: base.address || id,
    ticker: base.symbol || "",
    name: base.name || "",
    imageUrl: sol.info?.imageUrl || "",
    url: sol.url || `https://dexscreener.com/solana/${id}`,
    priceUsd: sol.priceUsd || null,
    volume24h: sol.volume?.h24 || null,
    fdv: sol.fdv || sol.marketCap || null,
  };
}
