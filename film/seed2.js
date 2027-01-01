// Local only: two copies of one coin for the Studio film, before and after a build that turns the map to night.
import { createHmac } from 'node:crypto'; import { readFileSync } from 'node:fs'; import { q } from '../lib/db.js';
const wallet = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', exp = Date.now() + 864e5, mac = createHmac('sha256', process.env.SESSION_SECRET).update(`${wallet}.${exp}`).digest('base64url'), img = readFileSync('public/posters/mars.jpg').toString('base64');
for (const [id, mint, v, code] of [['aaaaaaaaaaaa', 'So11111111111111111111111111111111111111112', 3, 'samples/dust-run.js'], ['bbbbbbbbbbbb', 'So11111111111111111111111111111111111111113', 4, 'film/night-tow.js']]) {
  await q(`insert into coins(id,mint,name,ticker,prompt,world,ride,creator,agent,agent_secret,image,status,version,balance_usd,fees_usd,spent_usd,plays) values($1,$2,'Last Tow','TOW','Tow broken rovers back to base before their batteries die. Towing makes me slow and the storm is coming.','mars','rover',$3,$3,'x',$4,'live',$5,$6,14.2,1.8,214)`, id, mint, wallet, img, v, v === 3 ? 12.4 : 11.86);
  await q(`insert into builds(coin,version,code,note,cost,plan,scene) values($1,$2,$3,'x',.41,'x','The rover crests a dune at dusk as the storm wall rolls in behind it.')`, id, v, readFileSync(code, 'utf8'));
  await q(`insert into chat(coin,role,body) values($1,'dev','How do I win right now?'),($1,'agent','Grab all ten fuel cells before the storm timer runs out. Each cell buys you four more seconds.')`, id);
}
console.log(JSON.stringify({ wallet, token: `${wallet}.${exp}.${mac}` })); process.exit(0);
