// PROTOTYPE for #136, never merged. Screenshots of every view at phone (375) and desktop (1024) width,
// light and dark, into shots/, and one sheet per subject that sets the four side by side.
// Run: npm run prototype:visuals:shots (in packages/deck).
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, type Page } from 'playwright';
import { buildDocs } from './build.ts';

const file = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const shots = file('shots/'), pages = file('../../dist/prototype-visuals/');
await rm(shots, { recursive: true, force: true });
await mkdir(shots, { recursive: true });
await mkdir(pages, { recursive: true });
const docs = await buildDocs();
for (const [id, html] of Object.entries(docs)) await writeFile(`${pages}${id}.html`, html);

const WIDTHS = [375, 1024], THEMES = ['light', 'dark'] as const;
const LEVELS = { a: 'level-1-today', b: 'level-2-with-visuals', c: 'level-3-visuals-lead', e: 'level-3b-visuals-lead-text' };
const VISUALS = ['scale', 'timeline', 'flow', 'line', 'grid'];
const browser = await chromium.launch();

async function open(id: string, width: number, theme: 'light' | 'dark', scale: number, long = false): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: theme, deviceScaleFactor: scale });
  const page = await context.newPage();
  await page.goto(pathToFileURL(`${pages}${id}.html`).href);
  if (long) await page.evaluate(() => document.documentElement.classList.add('long'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  return page;
}

for (const width of WIDTHS) {
  for (const theme of THEMES) {
    const tail = `${width}-${theme}.png`;
    for (const [id, name] of Object.entries(LEVELS)) {
      const page = await open(id, width, theme, 1, true);
      await page.screenshot({ path: `${shots}${name}-${tail}`, fullPage: true });
      await page.context().close();
    }
    // The same page in a phone- or desktop-high window, a little way down, to show the floating button.
    const read = await open('e', width, theme, 1);
    await read.locator('#sec-year').evaluate(el => el.scrollIntoView());
    await read.waitForTimeout(100);
    await read.screenshot({ path: `${shots}level-3b-next-button-${tail}` });
    await read.context().close();
    const gallery = await open('g', width, theme, 2, true);
    for (const v of VISUALS) await gallery.locator(`#sec-${v} .v-fig`).screenshot({ path: `${shots}visual-${v}-${tail}` });
    await gallery.context().close();

    const deck = await open('d', width, theme, 2);
    // The deck's Next bar is fixed to the foot of the window, so the window is made as tall as the card.
    const whole = async () => deck.setViewportSize({ width, height: await deck.evaluate(() => { document.documentElement.style.height = 'auto'; return document.documentElement.scrollHeight; }) });
    await whole();
    await deck.screenshot({ path: `${shots}card-scale-${tail}` });
    await deck.click('#next');
    await deck.locator('#gr').fill('45');
    await whole();
    await deck.screenshot({ path: `${shots}card-guess-before-${tail}` });
    await deck.click('[data-act="lock"]');
    await deck.waitForTimeout(1700); // the XP toast goes
    await whole();
    await deck.screenshot({ path: `${shots}card-guess-after-${tail}` });
    await deck.context().close();
  }
}

// The switcher itself, as the Owner opens it.
const whole = await browser.newPage({ viewport: { width: 1280, height: 860 } });
await whole.goto(`${pathToFileURL(file('visuals-prototype.html')).href}#v=b&w=fit&t=light`);
await whole.waitForTimeout(900);
await whole.screenshot({ path: `${shots}switcher.png` });

// Sheets: phone and desktop side by side, light above dark.
const sheet = await browser.newPage({ viewport: { width: 1500, height: 600 } });
for (const name of [...VISUALS.map(v => `visual-${v}`), 'card-scale', 'card-guess-before', 'card-guess-after', ...Object.values(LEVELS), 'level-3b-next-button']) {
  const tall = name.startsWith('level'), cell = (w: number, t: string) => `<figure><figcaption>${w} px · ${t}</figcaption><img src="${pathToFileURL(`${shots}${name}-${w}-${t}.png`).href}" width="${w}"></figure>`;
  const rows = tall ? [WIDTHS.flatMap(w => THEMES.map(t => cell(w, t)))] : THEMES.map(t => WIDTHS.map(w => cell(w, t)));
  await writeFile(`${pages}sheet.html`, `<!doctype html><style>body{margin:0;padding:16px;background:#8a8794;font:13px system-ui;width:max-content}div{display:flex;gap:16px;align-items:flex-start;margin-bottom:16px}`
    + `figure{margin:0}figcaption{color:#fff;margin-bottom:4px}img{display:block;height:auto}</style>${rows.map(r => `<div>${r.join('')}</div>`).join('')}`);
  await sheet.goto(pathToFileURL(`${pages}sheet.html`).href, { waitUntil: 'load' });
  await sheet.locator('body').screenshot({ path: `${shots}sheet-${name}.png` });
}
await browser.close();
console.log(`shots in ${shots}`);
