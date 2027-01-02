// Postgres in production (DATABASE_URL), an embedded Postgres in .data for local work. Same SQL either way.
import { randomUUID } from 'node:crypto';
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
// Only one server may run agents. Leadership is a short lease in a table, renewed every few seconds, so a server that dies
// without saying goodbye can never block the next one for long.
const ME = randomUUID();
export async function lead() { return (await q(`insert into lease values(1,$1,now()+interval '40 seconds') on conflict (id) do update set holder=$1, until=now()+interval '40 seconds' where lease.holder=$1 or lease.until<now() returning holder`, ME)).length > 0; }
export const dropLead = () => q(`update lease set until=now() where holder=$1`, ME);
export const one = async (sql, ...args) => (await q(sql, ...args))[0];

for (const sql of [
  `create table if not exists coins(
    id text primary key, mint text unique, mint_secret text, name text not null, ticker text not null, prompt text not null,
    world text not null, ride text not null, creator text not null, agent text not null, agent_secret text not null,
    image text, poster text, status text not null default 'draft', error text, version int not null default 0,
    spent_usd double precision not null default 0, settled_usd double precision not null default 0, fees_usd double precision not null default 0, balance_usd double precision not null default 0,
    plays int not null default 0, tx_message text, launch_sig text, next_build timestamptz, fails int not null default 0, created timestamptz not null default now())`,
  `alter table coins add column if not exists x text`, `alter table coins add column if not exists telegram text`, `alter table coins add column if not exists world_idea text`,
  `update coins set next_build=null, fails=0 where status='queued' and version=0 and error like 'Navigation timeout%'`,
  `update coins set next_build=null, fails=0 where error like 'OpenRouter is out of credit%'`,
  `create table if not exists lease(id int primary key, holder text not null, until timestamptz not null)`,
  `create table if not exists builds(coin text references coins(id), version int, code text not null, note text, cost double precision, created timestamptz not null default now(), primary key(coin, version))`,
  `alter table builds add column if not exists plan text`, `alter table builds add column if not exists scene text`,
  `alter table coins add column if not exists cutscene_v int not null default 0`, `alter table coins add column if not exists cutscene_try timestamptz`, `update coins set cutscene_try=null where cutscene_v=0`, `create table if not exists cutscenes(coin text primary key references coins(id), video text not null, created timestamptz not null default now())`,
  `alter table coins add column if not exists layout text`, `alter table coins add column if not exists live text`, `alter table coins add column if not exists cut_line text`, `alter table coins add column if not exists prep text`, `alter table coins add column if not exists hidden boolean not null default false`, `alter table coins add column if not exists layout_v int`, `alter table coins add column if not exists style text`, `alter table coins add column if not exists card text`, `alter table coins add column if not exists card_key text`,
  `create table if not exists chat(id bigserial primary key, coin text references coins(id), role text not null, body text not null, created timestamptz not null default now())`,
  `create table if not exists events(id bigserial primary key, coin text references coins(id), kind text not null, body text not null, created timestamptz not null default now())`,
  `create index if not exists events_coin on events(coin, id desc)`,
  `create table if not exists requests(id bigserial primary key, coin text references coins(id), wallet text not null, body text not null, done int, created timestamptz not null default now())`,
  `alter table requests add column if not exists dev boolean not null default false`,
  `create table if not exists votes(request bigint references requests(id), wallet text, primary key(request, wallet))`,
  `create table if not exists likes(coin text references coins(id), wallet text, primary key(coin, wallet))`,
  // recreations asked for on X: a free, unlaunched copy of a game with one person's changes
  `alter table coins add column if not exists remix_of text`, `alter table coins add column if not exists remix_by text`, `alter table coins add column if not exists remix_ask text`, `alter table coins add column if not exists remix_src text`,
  // a few seconds of each game being played, for its tile
  `alter table coins add column if not exists clip_v int not null default 0`, `alter table coins add column if not exists clip_try timestamptz`, `alter table coins add column if not exists clip_bad int not null default 0`, `alter table coins add column if not exists clip_fails int not null default 0`, `create table if not exists clips(coin text primary key references coins(id), version int not null, video text not null, created timestamptz not null default now())`,
  `create table if not exists kv(k text primary key, v text not null)`,
  `create table if not exists community(slug text primary key, plays int not null default 0, data text not null default '{}')`,
  `create table if not exists art(coin text references coins(id), slot text not null, image text not null, mime text not null, primary key(coin, slot))`,
  // games people make in the Studio from a preset or their own idea, and the USDC credit that pays for Grok's changes
  `create table if not exists projects(id text primary key, wallet text not null, preset text not null, name text not null, cfg text not null, code text, live text, layout text, idea text, version int not null default 0, plays int not null default 0, error text, created timestamptz not null default now(), updated timestamptz not null default now())`,
  `create index if not exists projects_wallet on projects(wallet, updated desc)`,
  `create table if not exists project_versions(project text not null, version int not null, code text not null, cfg text not null, note text, ask text, created timestamptz not null default now(), primary key(project, version))`,
  `create table if not exists project_jobs(id text primary key, project text not null, wallet text not null, ask text not null, usd float8 not null, cost float8 not null default 0, state text not null default 'run', note text, created timestamptz not null default now())`,
  `create table if not exists credits(id bigserial primary key, wallet text not null, micro bigint not null, kind text not null, ref text not null unique, created timestamptz not null default now())`,
  `create index if not exists credits_wallet on credits(wallet)`,
  `create table if not exists deposits(sig text primary key, wallet text not null, micro bigint, created timestamptz not null default now())`,
  `create table if not exists remixes(tweet text primary key, author text not null, handle text, source text, coin text, ask text, state text not null default 'made', created timestamptz not null default now())`,
]) await run(sql, []);
