// Postgres in production (DATABASE_URL), an embedded Postgres in .data for local work. Same SQL either way.
let run, pool;
if (process.env.DATABASE_URL) {
  const { default: pg } = await import('pg');
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8, ssl: /render\.com/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : undefined });
  run = (sql, args) => pool.query(sql, args);
} else {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = await PGlite.create(process.env.DATA_DIR || '.data');
  run = (sql, args) => db.query(sql, args);
}
export const q = async (sql, ...args) => (await run(sql, args)).rows;
// Only one server may run agents. During a deploy the new one waits here until the old one has gone.
export async function takeLead() {
  if (!pool) return;
  for (;;) { const c = await pool.connect(); c.on('error', () => process.exit(1)); if ((await c.query('select pg_try_advisory_lock(4747) ok')).rows[0].ok) return; c.release(); await new Promise(r => setTimeout(r, 3000)); }
}
export const one = async (sql, ...args) => (await q(sql, ...args))[0];

for (const sql of [
  `create table if not exists coins(
    id text primary key, mint text unique, mint_secret text, name text not null, ticker text not null, prompt text not null,
    world text not null, ride text not null, creator text not null, agent text not null, agent_secret text not null,
    image text, poster text, status text not null default 'draft', error text, version int not null default 0,
    spent_usd double precision not null default 0, settled_usd double precision not null default 0, fees_usd double precision not null default 0, balance_usd double precision not null default 0,
    plays int not null default 0, tx_message text, launch_sig text, next_build timestamptz, fails int not null default 0, created timestamptz not null default now())`,
  `alter table coins add column if not exists x text`, `alter table coins add column if not exists telegram text`,
  `create table if not exists builds(coin text references coins(id), version int, code text not null, note text, cost double precision, created timestamptz not null default now(), primary key(coin, version))`,
  `create table if not exists events(id bigserial primary key, coin text references coins(id), kind text not null, body text not null, created timestamptz not null default now())`,
  `create index if not exists events_coin on events(coin, id desc)`,
  `create table if not exists requests(id bigserial primary key, coin text references coins(id), wallet text not null, body text not null, done int, created timestamptz not null default now())`,
  `create table if not exists votes(request bigint references requests(id), wallet text, primary key(request, wallet))`,
  `create table if not exists likes(coin text references coins(id), wallet text, primary key(coin, wallet))`,
]) await run(sql, []);
