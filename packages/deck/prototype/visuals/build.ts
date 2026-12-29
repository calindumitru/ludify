// PROTOTYPE for #136, never merged. Builds visuals-prototype.html: one self-contained file with a bar
// to flip between three levels of one invented brief, the five new visuals alone, and two deck cards.
// Each view is the real page (src/shell.html, src/brief.css, the real renderer and engine) in a frame,
// so a phone width behaves as a phone does. Run: npm run prototype:visuals (in packages/deck).
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { validateBrief } from '../../src/validate-brief.ts';
import { VIEWS, brief, docData } from './content.ts';

const file = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const json = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c');

/** Each view as a whole page. `data-theme` on its root is "auto" (follow the system), "light" or "dark". */
export async function buildDocs(): Promise<Record<string, string>> {
  const [shell, briefCss, visualsCss, bundle] = await Promise.all([
    readFile(file('../../src/shell.html'), 'utf8'), readFile(file('../../src/brief.css'), 'utf8'), readFile(file('visuals.css'), 'utf8'),
    build({ entryPoints: [file('entry.js')], bundle: true, format: 'iife', write: false, target: 'es2022', charset: 'utf8' }),
  ]);
  // The shell follows the system's theme; the bar needs to force one, so its two sets of colours are named.
  const light = /:root\{([^}]*)\}/.exec(shell)![1], dark = /prefers-color-scheme: dark\)\{:root\{([^}]*)\}/.exec(shell)![1];
  const themes = `:root[data-theme="light"]{${light};color-scheme:light}\n:root[data-theme="dark"]{${dark}}\n`;
  const js = bundle.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  return Object.fromEntries(VIEWS.map(v => {
    const data = docData(v.id);
    const page = shell.replace('/*BRIEF-CSS*/', () => briefCss + themes + visualsCss)
      .replace('<script type="application/json" id="brief">null</script>', () => `<script type="application/json" id="brief">${json(data.brief)}</script>`)
      .replace('<!--DECK-->', () => json(data.deck)).replace('<!--ENGINE-->', () => js);
    return [v.id, `<!doctype html><html data-theme="auto" class="fills">${page}`];
  }));
}

const OUTER = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prototype: a brief with more visuals (#136)</title>
<style>
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{display:flex;flex-direction:column;background:#26242f;color:#f1eee8;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;padding:8px 14px;background:#15141c}
.bar strong{font-size:13px;letter-spacing:.06em}
.bar small{color:#a6a2b5}
.set{display:flex;flex-wrap:wrap;gap:4px}
button{font:inherit;color:inherit;cursor:pointer}
.set button{min-height:36px;padding:4px 12px;border:1px solid #4a4760;border-radius:999px;background:none}
.set button[aria-pressed="true"]{background:#f1eee8;color:#15141c;border-color:#f1eee8;font-weight:700}
:focus-visible{outline:3px solid #f0b43a;outline-offset:2px}
.ask{padding:10px 14px 12px;background:#f7e7c4;color:#1c1a2b}
.ask p{margin:0}
.ask h2{margin:8px 0 2px;font-size:13px;letter-spacing:.04em}
.ask ol{margin:0;padding-left:1.3rem}
.ask li{margin:4px 0}
.ask details{display:inline}
.ask summary{display:inline;cursor:pointer;text-decoration:underline;color:#5d4a12;margin-left:.3rem}
.ask details[open] summary{display:block;margin:2px 0}
.stage{flex:1;min-height:0;overflow-x:auto;padding:10px;display:flex;justify-content:safe center}
iframe{flex:none;height:100%;border:0;border-radius:8px;background:#fff}
</style>
<header class="bar">
  <span><strong>PROTOTYPE #136</strong> <small>invented topic, invented numbers · ← → to flip</small></span>
  <div class="set" role="group" aria-label="What to show" id="views"></div>
  <div class="set" role="group" aria-label="Width" id="widths"></div>
  <div class="set" role="group" aria-label="Theme" id="themes"></div>
</header>
<section class="ask" id="ask" aria-live="polite"></section>
<div class="stage"><iframe id="frame" title="The page being tried"></iframe></div>
<script type="application/json" id="views-data">/*VIEWS*/</script>
<script type="application/json" id="docs">/*DOCS*/</script>
<script>
const VIEWS = JSON.parse(document.getElementById('views-data').textContent), DOCS = JSON.parse(document.getElementById('docs').textContent);
const SETS = {
  v: { box: 'views', options: VIEWS.map(v => [v.id, v.name]) },
  w: { box: 'widths', options: [['fit', 'Fit the window'], ['375', 'Phone 375'], ['1024', 'Desktop 1024']] },
  t: { box: 'themes', options: [['light', 'Light'], ['dark', 'Dark']] },
};
const state = { v: 'a', w: 'fit', t: 'light', ...Object.fromEntries(new URLSearchParams(location.hash.slice(1))) };
for (const k in SETS) if (!SETS[k].options.some(o => o[0] === state[k])) state[k] = SETS[k].options[0][0];
const frame = document.getElementById('frame'), text = (tag, s) => Object.assign(document.createElement(tag), { textContent: s });

function draw() {
  history.replaceState(null, '', '#' + new URLSearchParams(state));
  for (const k in SETS) {
    const box = document.getElementById(SETS[k].box);
    box.replaceChildren(...SETS[k].options.map(([id, name]) => {
      const b = text('button', name);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state[k] === id));
      b.onclick = () => { state[k] = id; draw(); };
      return b;
    }));
  }
  const view = VIEWS.find(v => v.id === state.v), ask = document.getElementById('ask');
  ask.replaceChildren(text('p', view.about));
  if (view.ask.length) {
    const list = document.createElement('ol');
    for (const { q, a } of view.ask) {
      const item = text('li', q), more = document.createElement('details');
      more.append(text('summary', 'Check'), text('span', a));
      item.append(more);
      list.append(item);
    }
    ask.append(text('h2', 'BEFORE YOU SAY WHETHER YOU LIKE IT: CAN YOU ANSWER THESE FROM THIS LEVEL ALONE?'), list);
  }
  frame.style.width = state.w === 'fit' ? '100%' : state.w + 'px';
  frame.srcdoc = DOCS[state.v].replace('data-theme="auto"', 'data-theme="' + state.t + '"');
}
addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' || e.target.closest('input, textarea, [contenteditable]')) return;
  const i = VIEWS.findIndex(v => v.id === state.v) + (e.key === 'ArrowRight' ? 1 : -1);
  state.v = VIEWS[(i + VIEWS.length) % VIEWS.length].id;
  draw();
});
draw();
</script>
`;

if (process.argv[1] === file('build.ts')) {
  // Level 1 is a brief as one is written today, so it has to pass today's validator.
  const today = validateBrief(brief('a'));
  if (!today.ok || today.errors?.length) { console.error('Level 1 is not a valid brief:', today.errors); process.exit(1); }
  const docs = await buildDocs(), out = file('visuals-prototype.html');
  const html = OUTER.replace('/*VIEWS*/', () => json(VIEWS)).replace('/*DOCS*/', () => json(docs));
  await writeFile(out, html);
  console.log(`${out}: ${html.length} bytes`);
}
