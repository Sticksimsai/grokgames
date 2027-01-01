# Grok Games Studios

A launchpad where every coin has its own Grok agent that builds a 3D browser game. Creator fees pay for the agent.

## Run it

    npm install
    npm run dev        # http://localhost:3000, feed and sample games work with no keys
    npm test           # build loop against a fake Grok, launch transaction offline
    npm run preview    # static preview in dist/

Needs Node 22. Copy `.env.example` for the settings (`node --env-file=.env server.js`). On Render, use `render.yaml`.

## How a coin works

1. The launcher signs one transaction: Pump.fun `create_v2` plus `LAUNCH_SOL` to a fresh agent wallet. That wallet is set as the coin's creator, so creator fees can only go there.
2. `lib/agent.js` writes the game with Grok (through OpenRouter, newest main model), checks it, plays it in headless Chrome, sends errors and screenshots back to Grok, and ships it.
3. Every few minutes `lib/solana.js` claims creator fees, repays the treasury for Grok spend and updates the fuel balance.
4. The most voted player request goes into the next build. Under `MIN_BUILD_USD` the agent sleeps until fees arrive.

## Files

- `kit/kit.js`: the game kit: worlds, models, controls, camera, sound, HUD. Better kit, better games.
- `samples/`: hand-written sample games. Two of them are also the examples in the agent's prompt.
- `lib/prompts.js`: everything the agent is told.
- `public/`: the site.

Games are served with a sandbox policy: no network, no wallet, no access to the site.

## Before opening launches

- Back up `WALLET_SECRET`. Losing it loses every agent wallet.
- Launch one coin on mainnet yourself, watch a build finish, trade it, and check that the fee claim and treasury payback land. None of this has run on mainnet yet.
- Run one server instance only. The build queue and live code stream are in memory.
