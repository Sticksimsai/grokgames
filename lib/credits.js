// Studio credit, paid in USDC on Solana. A wallet sends USDC to the treasury, the chain confirms how much arrived, and that amount becomes credit.
// Nothing here can move anyone's money: the person signs their own transfer, and credit only ever comes from a transfer read back from the chain.
import { createRequire } from 'node:module';
import { q, one } from './db.js';
import { buildOpen, tester } from './gate.js';
const need = createRequire(import.meta.url), bs58 = (m => m.default || m)(need('bs58')), { Connection, PublicKey, Transaction, Message, ComputeBudgetProgram } = need('@solana/web3.js'), spl = need('@solana/spl-token');
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', MICRO = 1_000_000;
const env = (k, d) => { const n = +(process.env[k] ?? d); return Number.isFinite(n) && n >= 0 ? n : d; };
// A change is paid by what it really used: Grok's own cost times the markup, never more than the price on the button.
export const MARKUP = Math.max(1, env('STUDIO_MARKUP', 4)), gift = () => env('STUDIO_WELCOME_CREDIT_USD', 5);
export const PRICES = { change: env('STUDIO_CHANGE_USD', 3), fresh: env('STUDIO_NEW_USD', 5), least: { change: 1, fresh: 3 }, get gift() { return gift(); }, min: 2, max: 200 };
export const depositsOn = () => process.env.STUDIO_CREDITS === 'on' && !!process.env.SOLANA_RPC_URL && !!process.env.TREASURY_WALLET;
let conn; const rpc = () => conn ||= new Connection(process.env.SOLANA_RPC_URL, 'confirmed'), welcome = w => buildOpen() || tester(w) ? gift() : 0;
const lines = new Map(), inLine = (w, fn) => { const run = (lines.get(w) || Promise.resolve()).then(fn, fn); lines.set(w, run.catch(() => {})); if (lines.size > 500) lines.delete(lines.keys().next().value); return run; };
export const balance = async w => { const gift = welcome(w); if (gift > 0) await q(`insert into credits(wallet,micro,kind,ref) values($1,$2,'welcome',$3) on conflict do nothing`, w, Math.round(gift * MICRO), 'welcome:' + w); return Number((await one('select coalesce(sum(micro),0)::text n from credits where wallet=$1', w)).n); };
// takes credit for one job, or returns false when there is not enough. The reference makes each charge and refund happen once.
export const charge = (w, usd, ref) => inLine(w, async () => { const m = Math.round(usd * MICRO); if (m <= 0) return true; if (await balance(w) < m) return false; return (await q(`insert into credits(wallet,micro,kind,ref) values($1,$2,'spend',$3) on conflict do nothing returning id`, w, -m, 'spend:' + ref)).length > 0; });
// sets aside up to `most` for a job, or all there is when that still covers `least`. Returns what was set aside, or 0.
export const hold = (w, most, least, ref) => inLine(w, async () => { const have = await balance(w), m = Math.min(Math.round(most * MICRO), have); if (m < Math.round(Math.min(least, most) * MICRO) || m <= 0) return 0; return (await q(`insert into credits(wallet,micro,kind,ref) values($1,$2,'spend',$3) on conflict do nothing returning id`, w, -m, 'spend:' + ref)).length ? m / MICRO : 0; });
// what a finished job costs the person, and giving back the rest of what was set aside. Happens once per job.
export const owed = (cost, held) => Math.min(held, Math.max(.01, Math.ceil(cost * MARKUP * 100 - 1e-6) / 100));
export const settleJob = async (ref, cost) => { const h = await one('select wallet, -micro as micro from credits where ref=$1', 'spend:' + ref); if (!h) return 0; const held = Number(h.micro) / MICRO, pay = owed(cost, held), back = Math.round((held - pay) * MICRO); if (back > 0) await q(`insert into credits(wallet,micro,kind,ref) values($1,$2,'refund',$3) on conflict do nothing`, h.wallet, back, 'refund:' + ref); return pay; };
// Free credit is real money spent at OpenRouter, and wallets cost nothing to make. So builds by wallets that never paid share one budget a day.
export const freeLeft = async (busy = 0) => env('STUDIO_FREE_DAILY_USD', 25) - Number((await one(`select coalesce(sum(j.cost),0)::float8 n from project_jobs j where j.created>now()-interval '24 hours' and not exists (select 1 from deposits d where d.wallet=j.wallet and d.micro>0)`)).n) - busy * .6;
export const paidBefore = async w => !!(await one('select 1 ok from deposits where wallet=$1 and micro>0 limit 1', w));
export const refund = async ref => { await q(`insert into credits(wallet,micro,kind,ref) select wallet,-micro,'refund',$2 from credits where ref=$1 on conflict do nothing`, 'spend:' + ref, 'refund:' + ref); };
const waiting = new Map();
export async function prepare(wallet, usd) {
  const user = new PublicKey(wallet), mint = new PublicKey(USDC), to = new PublicKey(process.env.TREASURY_WALLET), from = spl.getAssociatedTokenAddressSync(mint, user), dest = spl.getAssociatedTokenAddressSync(mint, to, true), micro = Math.round(usd * 100) * 10_000;
  const held = await rpc().getTokenAccountBalance(from).then(r => Number(r.value.amount)).catch(() => 0); if (held < micro) { const e = new Error(`This wallet holds $${(held / MICRO).toFixed(2)} in USDC. Add some, or pick a smaller amount.`); e.short = true; throw e; }
  const tx = new Transaction({ feePayer: user, recentBlockhash: (await rpc().getLatestBlockhash()).blockhash }).add(ComputeBudgetProgram.setComputeUnitLimit({ units: 80_000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: +(process.env.PRIORITY_MICROLAMPORTS || 100_000) }), spl.createAssociatedTokenAccountIdempotentInstruction(user, dest, to, mint), spl.createTransferCheckedInstruction(from, mint, dest, user, micro, 6));
  waiting.set(wallet, { message: tx.serializeMessage().toString('base64'), at: Date.now() }); if (waiting.size > 1000) waiting.delete(waiting.keys().next().value); return tx.serialize({ requireAllSignatures: false }).toString('base64');
}
// how much USDC a confirmed transaction moved from this wallet to the treasury, read from the balances before and after
export function moved(tx, wallet, treasury) { if (!tx || tx.meta?.err) return 0; const keys = (tx.transaction.message.accountKeys || []).filter(k => k.signer).map(k => String(k.pubkey)); if (!keys.includes(wallet)) return 0; const sum = (list, own) => (list || []).filter(b => b.mint === USDC && b.owner === own).reduce((n, b) => n + Number(b.uiTokenAmount.amount), 0), inn = sum(tx.meta.postTokenBalances, treasury) - sum(tx.meta.preTokenBalances, treasury), out = sum(tx.meta.preTokenBalances, wallet) - sum(tx.meta.postTokenBalances, wallet); return Math.max(0, Math.min(inn, out)); }
export async function confirm(wallet, signed) {
  const w = waiting.get(wallet); if (!w || Date.now() - w.at > 180_000) throw new Error('That payment expired. Start it again.'); const tx = Transaction.from(Buffer.from(signed, 'base64')), ours = Transaction.populate(Message.from(Buffer.from(w.message, 'base64')), []);
  const same = (a, b) => a.programId.equals(b.programId) && Buffer.compare(a.data, b.data) === 0 && a.keys.length === b.keys.length && a.keys.every((k, i) => k.pubkey.equals(b.keys[i].pubkey)), must = ours.instructions.filter(i => !i.programId.equals(ComputeBudgetProgram.programId));
  if (!tx.feePayer?.equals(ours.feePayer) || !must.every(m => tx.instructions.filter(i => same(i, m)).length === 1) || !tx.verifySignatures()) throw new Error('The signed payment is not the one we prepared.');
  waiting.delete(wallet); const sig = bs58.encode(tx.signature); await q(`insert into deposits(sig,wallet) values($1,$2) on conflict do nothing`, sig, wallet); await rpc().sendRawTransaction(tx.serialize(), { maxRetries: 5 }); return sig; // written down before it is sent, so a payment that lands is always credited
}
// credits a sent payment once the chain has it. Safe to call again and again.
export async function settle(sig, wallet) { const d = await one('select * from deposits where sig=$1 and wallet=$2', sig, wallet); if (!d) return null; if (d.micro !== null) return Number(d.micro); const tx = await rpc().getParsedTransaction(sig, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 }); if (!tx) return null; const m = moved(tx, wallet, process.env.TREASURY_WALLET); if (m > 0) await q(`insert into credits(wallet,micro,kind,ref) values($1,$2,'deposit',$3) on conflict do nothing`, wallet, m, 'deposit:' + sig); await q('update deposits set micro=$2 where sig=$1', sig, m); return m; }
// payments that were sent while nobody was watching still get credited
export async function sweepDeposits() { if (!depositsOn()) return; for (const d of await q(`select sig, wallet from deposits where micro is null and created>now()-interval '2 days' limit 20`)) await settle(d.sig, d.wallet).catch(() => {}); }
