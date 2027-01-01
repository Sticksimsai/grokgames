// Coin launches, agent wallets, creator fees in, API bill out.
import { createRequire } from 'node:module';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { q } from './db.js';
const need = createRequire(import.meta.url);
const { Connection, Keypair, PublicKey, Transaction, Message, SystemProgram, ComputeBudgetProgram, LAMPORTS_PER_SOL } = need('@solana/web3.js');
const { PUMP_SDK, OnlinePumpSdk } = need('@pump-fun/pump-sdk');

export const LAUNCH_SOL = +(process.env.LAUNCH_SOL || .05);      // goes to the coin's agent wallet, pays for version 1
const KEEP = .003 * LAMPORTS_PER_SOL;                            // rent and transaction fees left in each agent wallet
const live = () => process.env.LAUNCHES_LIVE === 'true' && !!process.env.SOLANA_RPC_URL && !!process.env.WALLET_SECRET && !!process.env.TREASURY_WALLET;
export { live as launchesLive };
let conn, sdk; const rpc = () => conn ||= new Connection(process.env.SOLANA_RPC_URL, 'confirmed'), pump = () => sdk ||= new OnlinePumpSdk(rpc());

const key = () => createHash('sha256').update(process.env.WALLET_SECRET).digest();
export function seal(bytes) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv), body = Buffer.concat([c.update(bytes), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64'); }
export function unseal(s) { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); }
const wallet = s => Keypair.fromSecretKey(unseal(s));
export const newWallet = () => { const k = Keypair.generate(); return { address: k.publicKey.toBase58(), secret: seal(k.secretKey) }; };
export const validKey = s => { try { return PublicKey.isOnCurve(new PublicKey(s).toBytes()); } catch { return false; } };

let price = { usd: 0, at: 0 };
export async function solPrice() {
  if (Date.now() - price.at < 60_000) return price.usd;
  for (const [url, pick] of [
    ['https://api.coinbase.com/v2/prices/SOL-USD/spot', j => +j.data.amount],
    ['https://api.kraken.com/0/public/Ticker?pair=SOLUSD', j => +Object.values(j.result)[0].c[0]],
  ]) { try { const usd = pick(await (await fetch(url, { signal: AbortSignal.timeout(8000) })).json()); if (usd > 0) return (price = { usd, at: Date.now() }).usd; } catch {} }
  if (price.usd && Date.now() - price.at < 3600_000) return price.usd;
  throw new Error('No SOL price available');
}

// The launcher pays for everything. The agent wallet is the coin's creator, so creator fees can only go to it.
export async function launchInstructions({ name, ticker, uri, mint, creator, agent, fuel = LAUNCH_SOL }) {
  const user = new PublicKey(creator), to = new PublicKey(agent);
  return [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: +(process.env.PRIORITY_MICROLAMPORTS || 100_000) }),
    await PUMP_SDK.createV2Instruction({ mint: new PublicKey(mint), name, symbol: ticker, uri, creator: to, user, mayhemMode: false }),
    // a game built in the Studio before launch has already been given its fuel
    ...(fuel > 0 ? [SystemProgram.transfer({ fromPubkey: user, toPubkey: to, lamports: Math.round(fuel * LAMPORTS_PER_SOL) })] : []),
  ];
}
export async function launchTx(args, blockhash) {
  const tx = new Transaction({ feePayer: new PublicKey(args.creator), recentBlockhash: blockhash || (await rpc().getLatestBlockhash()).blockhash }).add(...await launchInstructions(args));
  return { tx: tx.serialize({ requireAllSignatures: false }).toString('base64'), message: tx.serializeMessage().toString('base64') };
}
// Opening the Studio before launch: the same fuel, sent to the game's agent wallet, and no coin yet.
export async function fundTx({ creator, agent }, blockhash) {
  const user = new PublicKey(creator), tx = new Transaction({ feePayer: user, recentBlockhash: blockhash || (await rpc().getLatestBlockhash()).blockhash }).add(SystemProgram.transfer({ fromPubkey: user, toPubkey: new PublicKey(agent), lamports: Math.round(LAUNCH_SOL * LAMPORTS_PER_SOL) }));
  return { tx: tx.serialize({ requireAllSignatures: false }).toString('base64'), message: tx.serializeMessage().toString('base64') };
}
// Wallets may add their own safety or priority-fee instructions, so compare the parts that matter: the create and the fuel transfer.
const sameIx = (a, b) => a.programId.equals(b.programId) && Buffer.compare(a.data, b.data) === 0 && a.keys.length === b.keys.length && a.keys.every((k, i) => k.pubkey.equals(b.keys[i].pubkey));
export function finishTx(signed, message, mintSecret) {
  const tx = Transaction.from(Buffer.from(signed, 'base64')), ours = Transaction.populate(Message.from(Buffer.from(message, 'base64')), []);
  const must = ours.instructions.filter(i => !i.programId.equals(ComputeBudgetProgram.programId));
  if (!tx.feePayer?.equals(ours.feePayer) || !must.every(m => tx.instructions.filter(i => sameIx(i, m)).length === 1)) throw new Error('The signed transaction is not the one we prepared.');
  if (mintSecret) tx.partialSign(wallet(mintSecret)); if (!tx.verifySignatures()) throw new Error('A signature is missing.');
  return tx;
}
export async function sendLaunch(signed, message, mintSecret) {
  const tx = finishTx(signed, message, mintSecret), sig = await rpc().sendRawTransaction(tx.serialize(), { maxRetries: 5 });
  return sig;
}
export async function landed(sig, tries = 45) {
  for (let i = 0; i < tries; i++) {
    const s = (await rpc().getSignatureStatuses([sig], { searchTransactionHistory: true })).value[0];
    if (s?.err) return false; if (s && /confirmed|finalized/.test(s.confirmationStatus)) return true; await new Promise(r => setTimeout(r, 1500));
  } return null;
}
async function send(k, ixs) {
  const { blockhash, lastValidBlockHeight } = await rpc().getLatestBlockhash(), tx = new Transaction({ feePayer: k.publicKey, recentBlockhash: blockhash }).add(...ixs); tx.sign(k);
  const signature = await rpc().sendRawTransaction(tx.serialize(), { maxRetries: 5 }), r = await rpc().confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed');
  if (r.value.err) throw new Error(`Transaction ${signature} failed`); return signature;
}

// For every launched coin: collect creator fees, pay the treasury back for API spend, refresh the fuel balance.
// A coin adopted before its launch stays off the feed, and its address stays private, until the mint shows up on chain.
export async function reveal(log) {
  if (!process.env.SOLANA_RPC_URL) return;
  for (const c of await q(`select id, mint, prompt from coins where hidden and mint is not null and status not in ('draft','sending','dropped')`)) {
    try { if (await rpc().getAccountInfo(new PublicKey(c.mint))) { const [r] = await q('update coins set hidden=false, mint_secret=null, created=now() where id=$1 and hidden returning id', c.id); if (r) await log(c.id, 'launch', c.prompt); } } catch (e) { console.error('reveal', c.id, e.message); }
  }
}
export async function sweep(log) {
  if (!live()) return; const usd = await solPrice(), minFee = +(process.env.MIN_CLAIM_SOL || .01) * LAMPORTS_PER_SOL;
  for (const c of await q(`select * from coins where launch_sig is not null and status not in ('draft','sending')`)) {
    try {
      const k = wallet(c.agent_secret), fees = (await pump().getCreatorVaultBalanceBothPrograms(k.publicKey)).toNumber();
      if (fees >= minFee) {
        await send(k, await pump().collectCoinCreatorFeeInstructions(k.publicKey)); const v = fees / LAMPORTS_PER_SOL;
        await q('update coins set fees_usd=fees_usd+$2 where id=$1', c.id, v * usd); await log(c.id, 'fuel', `${v.toFixed(3)} SOL in creator fees`);
      }
      const owed = Math.max(0, c.spent_usd - c.settled_usd), have = Math.max(0, await rpc().getBalance(k.publicKey) - KEEP);
      if (owed >= +(process.env.SETTLE_USD || 1)) {
        const lamports = Math.min(have, Math.floor(owed / usd * LAMPORTS_PER_SOL));
        if (lamports > 0) { await send(k, [SystemProgram.transfer({ fromPubkey: k.publicKey, toPubkey: new PublicKey(process.env.TREASURY_WALLET), lamports })]); await q('update coins set settled_usd=settled_usd+$2 where id=$1', c.id, lamports / LAMPORTS_PER_SOL * usd); }
      }
      const now = Math.max(0, await rpc().getBalance(k.publicKey) - KEEP) / LAMPORTS_PER_SOL * usd;
      const [r] = await q(`update coins set balance_usd=$2-(spent_usd-settled_usd) where id=$1 returning *`, c.id, now);
      if (r.status === 'asleep' && r.balance_usd >= +(process.env.MIN_BUILD_USD || 1)) { await q(`update coins set status='live' where id=$1`, c.id); await log(c.id, 'wake', 'Fuel is back. Agent is awake.'); }
    } catch (e) { console.error('sweep', c.id, e.message); }
  }
}
