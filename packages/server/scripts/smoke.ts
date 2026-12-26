// Smoke test: starts the Worker in `wrangler dev` (the real Workers runtime, locally) and calls
// ludify_plan (a plan with extras, one in Romanian, then bad extras), ludify_guide for a deck, for both and for a brief (whose example it renders), then ludify_render over MCP: the quick fixture deck; a broken copy on attempt 1 and,
// with its deck-level problem, on attempt 2; a deck with broken cards on attempt 2 (partial); then a brief
// on its own, one of 60 KB, two partly broken ones, one with a broken frame, one broken all over, a deck and a brief in one call, and neither.
// Usage: node scripts/smoke.ts [port]   (default 8791; run `npm run build` first)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkBadBrief, checkBigBrief, checkBoth, checkBothGuides, checkBrief, checkBrokenFrame, checkDeckLevel, checkGuide, checkGuideThenBrief, checkInvalid, checkNeither, checkPlan, checkPlanErrors, checkPlanRo, checkPartial, checkPartialBrief, checkTool, checkValid, connect } from './render-checks.ts';

const port = Number(process.argv[2] ?? 8791);
const base = `http://127.0.0.1:${port}`;
const cwd = fileURLToPath(new URL('..', import.meta.url));

const dev = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--ip', '127.0.0.1'], {
  cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
let log = '';
dev.stdout.on('data', d => { log += d; });
dev.stderr.on('data', d => { log += d; });

async function ready(ms = 60_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (dev.exitCode !== null) throw new Error(`wrangler dev exited ${dev.exitCode}`);
    try { if ((await fetch(base)).status === 404) return; } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('wrangler dev did not start in time');
}

let failed = false;
try {
  const t0 = Date.now();
  await ready();
  console.log(`wrangler dev up on ${base} in ${Date.now() - t0} ms`);
  const client = await connect(`${base}/mcp`);
  let t = Date.now();
  const plan = await checkPlan(client);
  console.log(`ok: ludify_plan opens ${plan.uri} (${Date.now() - t} ms); form page ${plan.html.length} bytes; text fallback and method ${plan.text.length} characters`);
  t = Date.now();
  const planRo = await checkPlanRo(client);
  console.log(`ok: ludify_plan in Romanian names its intro and the dropped string (${Date.now() - t} ms): ${planRo.split('\n').at(-2)}`);
  t = Date.now();
  const planErrors = await checkPlanErrors(client);
  console.log(`ok: bad extras are a tool error (${Date.now() - t} ms):\n${planErrors.replace(/^/gm, '    ')}`);
  t = Date.now();
  const guide = await checkGuide(client);
  console.log(`ok: ludify_guide returns the manual (${Date.now() - t} ms): ${guide.length} characters`);
  console.log(`ok: ludify_guide for both returns the two manuals: ${(await checkBothGuides(client)).length} characters`);
  t = Date.now();
  const briefGuide = await checkGuideThenBrief(client);
  console.log(`ok: ludify_guide for a brief (${briefGuide.text.length} characters), then ludify_render with its example (${Date.now() - t} ms): ${briefGuide.shown}`);
  const uri = await checkTool(client);
  console.log(`ok: ludify_render is listed, read-only, opens ${uri}`);
  t = Date.now();
  const { html } = await checkValid(client, uri);
  console.log(`ok: valid deck plays (${Date.now() - t} ms); player page ${html.length} bytes`);
  t = Date.now();
  const text = await checkInvalid(client);
  console.log(`ok: broken deck is a tool error on attempt 1 (${Date.now() - t} ms):\n${text.replace(/^/gm, '    ')}`);
  t = Date.now();
  const partial = await checkPartial(client);
  console.log(`ok: broken cards on attempt 2 play as a partial deck (${Date.now() - t} ms, both attempts):\n${partial.replace(/^/gm, '    ')}`);
  t = Date.now();
  const deckLevel = await checkDeckLevel(client);
  console.log(`ok: a deck-level problem on attempt 2 is still a tool error (${Date.now() - t} ms): ${deckLevel.split('\n').filter(l => l.startsWith('- ')).length} problems`);
  t = Date.now();
  const brief = await checkBrief(client);
  console.log(`ok: a brief on its own (${Date.now() - t} ms): ${brief}`);
  t = Date.now();
  const big = await checkBigBrief(client);
  console.log(`ok: a brief of ${big} bytes gets through (${Date.now() - t} ms)`);
  for (const name of ['broken-block-brief.json', 'broken-tab-brief.json', 'empty-section-brief.json']) {
    t = Date.now();
    const shown = await checkPartialBrief(client, name);
    console.log(`ok: ${name} shows on the first try (${Date.now() - t} ms):\n${shown.replace(/^/gm, '    ')}`);
  }
  t = Date.now();
  const frame = await checkBrokenFrame(client);
  console.log(`ok: a brief with a broken frame is a tool error (${Date.now() - t} ms):\n${frame.replace(/^/gm, '    ')}`);
  t = Date.now();
  const badBrief = await checkBadBrief(client);
  console.log(`ok: a broken brief is a tool error (${Date.now() - t} ms):\n${badBrief.replace(/^/gm, '    ')}`);
  t = Date.now();
  const both = await checkBoth(client);
  console.log(`ok: a deck and a brief in one call (${Date.now() - t} ms):\n${both.replace(/^/gm, '    ')}`);
  console.log(`ok: neither is a tool error: ${await checkNeither(client)}`);
  await client.close();
} catch (e) {
  failed = true;
  console.error('SMOKE FAILED:', e);
  console.error('--- wrangler dev output ---\n' + log);
} finally {
  dev.kill('SIGTERM');
}
process.exit(failed ? 1 : 0);
