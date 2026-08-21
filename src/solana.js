/** Live-mode tx verify. Reads only. Never holds a key. */

const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const SYSTEM_PROGRAM = "11111111111111111111111111111111";

export async function rpc(url, method, params) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`rpc ${res.status}`);
  const body = await res.json();
  if (body.error) throw new Error(body.error.message || "rpc error");
  return body.result;
}

function lamportsOf(sol) {
  return Math.round(Number(sol) * 1e9);
}

export async function verifyTransfer({
  rpcUrl,
  signature,
  treasury,
  bidder,
  mint,
  dueSol,
}) {
  if (!signature || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature)) {
    return { ok: false, error: "bad tx sig" };
  }
  const tx = await rpc(rpcUrl, "getTransaction", [
    signature,
    { encoding: "json", maxSupportedTransactionVersion: 0, commitment: "confirmed" },
  ]);
  if (!tx) return { ok: false, error: "tx not found" };
  if (tx.meta?.err) return { ok: false, error: "tx failed on chain" };

  const keys = tx.transaction?.message?.accountKeys || [];
  const named = keys.map((k) => (typeof k === "string" ? k : k.pubkey));
  const instr = tx.transaction?.message?.instructions || [];

  const due = lamportsOf(dueSol);
  let paid = 0;
  let memo = "";
  for (const ix of instr) {
    const pid = named[ix.programIdIndex];
    if (pid === SYSTEM_PROGRAM && ix.accounts?.length >= 2) {
      const dest = named[ix.accounts[1]];
      if (dest === treasury) {
        const data = Buffer.from(ix.data, "base64");
        // System transfer: 4 byte disc (2) + 8 byte lamports
        if (data.length >= 12) paid += Number(data.readBigUInt64LE(4));
      }
    }
    if (pid === MEMO_PROGRAM) {
      try {
        memo = Buffer.from(ix.data, "base64").toString("utf8");
      } catch {
        memo = "";
      }
    }
  }

  const signer = named[0];
  if (signer !== bidder) return { ok: false, error: "bidder is not tx signer" };
  if (paid + 1 < due) return { ok: false, error: `paid ${paid} lamports, need ${due}` };
  if (memo && memo !== mint) return { ok: false, error: "memo mint mismatch" };
  return { ok: true, paidLamports: paid, memo };
}
