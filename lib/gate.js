// Who may use Build. While it is being tested only the wallets in BUILD_ACCESS get in (the prepared-game wallets by default). BUILD_ACCESS=open lets everyone in.
import { prepWallets } from './prep.js';
const list = () => (process.env.BUILD_ACCESS || '').split(',').map(s => s.trim()).filter(Boolean);
export const buildOpen = () => list().includes('open');
export const tester = w => !!w && (list().filter(x => x !== 'open').length ? list() : prepWallets()).includes(w);
// The start page's custom prompt is being rebuilt to design new scenes. Until STUDIO_PROMPT=on only test wallets have it.
export const mayPrompt = w => process.env.STUDIO_PROMPT === 'on' || tester(w);
export const mayBuild = w => buildOpen() || tester(w);
