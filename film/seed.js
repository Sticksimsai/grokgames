// Local only: puts one launched coin with a shipped game and some Studio chat into the embedded database, and prints a session for its launcher.
import { createHmac } from 'node:crypto'; import { readFileSync } from 'node:fs'; import { q } from '../lib/db.js';
const wallet = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', id = 'aaaaaaaaaaaa', exp = Date.now() + 864e5, mac = createHmac('sha256', process.env.SESSION_SECRET).update(`${wallet}.${exp}`).digest('base64url');
const img = readFileSync('public/posters/mars.jpg').toString('base64');
await q(`insert into coins(id,mint,name,ticker,prompt,world,ride,creator,agent,agent_secret,image,status,version,balance_usd,fees_usd,spent_usd,plays) values($1,'So11111111111111111111111111111111111111112','Last Tow','TOW','Tow broken rovers back to base before their batteries die. Towing makes me slow and the storm is coming.','mars','rover',$2,$2,'x',$3,'live',3,12.4,14.2,1.8,214) on conflict do nothing`, id, wallet, img);
await q(`insert into builds(coin,version,code,note,cost,plan,scene) values($1,3,$2,'Drones now chase the tow line.',.41,'Add a boss drone on wave five.','The rover crests a dune at dusk as the storm wall rolls in behind it.') on conflict do nothing`, id, readFileSync('samples/dust-run.js', 'utf8'));
await q(`insert into chat(coin,role,body) values($1,'dev','How do the drones pick a target right now?'),($1,'agent','They go for whichever wreck you are towing. If you are not towing, they circle the nearest wreck with battery left.'),($1,'dev','Make the drones faster and add a boss on wave five'),($1,'agent','On it. Drones go from 14 to 20, and the boss gets a shield you have to break first.')`, id);
await q(`insert into requests(coin,wallet,body,dev) values($1,$2,'Make the drones faster and add a boss on wave five with a shield.',true)`, id, wallet);
console.log(JSON.stringify({ wallet, token: `${wallet}.${exp}.${mac}` }));
process.exit(0);
