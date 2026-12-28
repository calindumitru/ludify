// Shows a brief, alone and beside its deck, in frames of a set height (a side pane, fullscreen) and in a chat
// message that follows the page's height, in the stand-in host at phone and desktop width. In a set height, told
// by the host or only seen, the brief fills the frame to the bottom without a second scrollbar; from one height
// to another, and back to the chat, the line being read stays; in the chat the brief keeps its own height and
// the asked height stays steady, also with a slow host and one that adds a margin to what the page asks.
// Screenshots: dist/shots/height/. Usage: node scripts/height-check.ts   (run `npm run build` first)
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, type Frame, type Page } from 'playwright';
import type { Box } from './fake-host.ts';
import { loadBoth, loadDeck } from './render-checks.ts';
import { openInHost } from './stand-in.ts';
import { renderBrief, renderCall } from '../src/server.ts';
import { PLAYER_HTML } from '../src/player.gen.ts';

const shots = fileURLToPath(new URL('../dist/shots/height', import.meta.url));
await mkdir(shots, { recursive: true });
const errs: string[] = [];
const browser = await chromium.launch();
const PHONE = 375, DESKTOP = 1024;
const own = (width: number) => (width < 640 ? 520 : 600); // the brief's height in a chat

const pane = (height: number): Box => ({ height, context: { displayMode: 'fullscreen', containerDimensions: { height } } });
const untold = (height: number): Box => ({ height, context: {} });
const chat: Box = { follow: true, context: { displayMode: 'inline', containerDimensions: { maxHeight: 6000 } } };

const alone = renderBrief(await loadDeck('quick-brief.json')), both = await renderCall(await loadBoth('quick'));

async function open(kind: 'alone' | 'both', name: string, width: number, box: Box) {
  const { page, frame } = await openInHost(browser, PLAYER_HTML, kind === 'alone' ? alone : both, name, errs, { width, height: 1400, box });
  if (kind === 'both') {
    await frame.locator('.world').first().click();
    await frame.locator('.more-brief').click();
  }
  await frame.waitForSelector('.b-hero', { timeout: 10_000 });
  return { page, frame };
}

// Where everything stands: the bottoms of the frame, the text and the contents, and the line at the top.
const look = (frame: Frame) => frame.evaluate(() => {
  const main = document.querySelector<HTMLElement>('.brief main, body.brief main')!, root = main.parentElement!;
  const bottom = (e: Element) => Math.round(e.getBoundingClientRect().bottom), doc = document.documentElement;
  const top = main.getBoundingClientRect().top, list = document.querySelector<HTMLElement>('.b-toc')!;
  const line = [...main.querySelectorAll('.b-sec p, .b-sec li, .b-sec h3, .b-sec h4')].filter(e => e.checkVisibility()).find(e => e.getBoundingClientRect().bottom > top + 1);
  const at = list.querySelector('[aria-current]')!;
  return {
    frame: innerHeight, brief: root.offsetHeight, text: bottom(main), list: list.checkVisibility() ? bottom(list) : null,
    over: Math.max(doc.scrollHeight, document.body.scrollHeight) - innerHeight, scrolls: main.scrollHeight - main.clientHeight, top: main.scrollTop,
    line: line?.textContent!.slice(0, 40), off: line ? Math.round(line.getBoundingClientRect().top - top) : 0, marked: at.textContent,
    seen: !list.checkVisibility() || (at.getBoundingClientRect().top >= list.getBoundingClientRect().top - 1 && at.getBoundingClientRect().bottom <= bottom(list) + 1),
    bars: ['.both-tabs', '.to-card'].map(s => document.querySelector(s)?.getBoundingClientRect()).every(b => !b || (b.top >= 0 && b.height >= 44)),
  };
});
type Look = Awaited<ReturnType<typeof look>>;

function filled(name: string, l: Look, height: number) {
  if (l.frame !== height || l.text !== height || (l.list !== null && l.list !== height)) errs.push(`${name}: in ${height}px the text ends at ${l.text}px, the contents at ${l.list}px`);
  if (l.over > 0) errs.push(`${name}: the page scrolls ${l.over}px beside the brief`);
  if (!l.bars) errs.push(`${name}: the tabs or the way back are out of view`);
}

async function move(page: Page, box: Box, width?: number, wait = 150) {
  await page.evaluate(args => {
    const [b, w] = JSON.parse(args) as [Box, number | null];
    window.moveFrame(b, w ?? undefined);
  }, JSON.stringify([box, width]));
  await page.waitForTimeout(wait);
}
// The four kinds of page side by side, because most of the time goes into waiting.
const each = (run: (kind: 'alone' | 'both', width: number) => Promise<void>) =>
  Promise.all((['alone', 'both'] as const).flatMap(kind => [PHONE, DESKTOP].map(width => run(kind, width))));
const asked = (page: Page) => page.evaluate(() => window.asked);

// Every set height, told and only seen; a phone's open list and the last line are inside the frame too.
await each(async (kind, width) => { for (const [how, box, heights] of [['told', pane, [900, 1300, 400]], ['untold', untold, [900, 1300]]] as const) for (const height of heights) {
  const name = `${kind} ${width}px, ${how} ${height}px`;
  const { page, frame } = await open(kind, name, width, box(height));
  await page.waitForTimeout(how === 'told' ? 100 : 800);
  const l = await look(frame);
  filled(name, l, height);
  await page.screenshot({ path: `${shots}/${kind}-${width}-${how}-${height}.png`, clip: { x: 0, y: 0, width, height } });
  if (width === PHONE) {
    await frame.locator('.b-open').click();
    const open = await look(frame);
    if (open.list! > height || open.over > 0) errs.push(`${name}: the open list ends at ${open.list}px, the page scrolls ${open.over}px`);
    await frame.locator('.b-open').click();
  }
  const ask = await asked(page);
  if (ask !== own(width) + l.text - l.brief) errs.push(`${name}: the page asked for ${ask}px, not its height in a chat`);
  const last = await frame.evaluate(() => {
    const main = document.querySelector('.brief main, body.brief main')!;
    main.scrollTop = 1e6;
    return Math.round(main.lastElementChild!.getBoundingClientRect().bottom - innerHeight);
  });
  if (last > 0) errs.push(`${name}: the last line ends ${last}px under the frame`);
  console.log(`${name}: brief ${l.brief}px, its text to ${l.text}px, page scroll ${Math.max(0, l.over)}px; the page asked for ${ask}px`);
  await page.close();
} });

// From the chat to the pane, wider, taller, shorter, and back, with the reader in the middle and at the end.
await each(async (kind, width) => { for (const where of ['middle', 'end'] as const) for (const [how, box, back] of [['told', pane, chat], ['untold', untold, { follow: true }]] as const) {
  const name = `${kind} ${width}px, moved, ${how}, ${where}`;
  const { page, frame } = await open(kind, name, width, back);
  await page.waitForTimeout(700);
  const scrolls = (await look(frame)).scrolls;
  await page.mouse.move(width - 40, 300);
  await page.mouse.wheel(0, -9999);
  await page.waitForTimeout(80);
  await page.mouse.wheel(0, where === 'end' ? 99_999 : Math.round(scrolls * 0.55));
  await page.waitForTimeout(150);
  const start = await look(frame), ask = await asked(page);
  const same = (step: string, l: Look, near = 1) => {
    if (l.marked !== start.marked) errs.push(`${name}: ${step}, "${l.marked}" is marked, not "${start.marked}"`);
    if (!l.seen) errs.push(`${name}: ${step}, the marked entry is out of view`);
    if (l.top < l.scrolls - 1 && (l.line !== start.line || Math.abs(l.off - start.off) > near)) errs.push(`${name}: ${step}, the top line is "${l.line}" at ${l.off}px, not "${start.line}" at ${start.off}px`);
  };
  if (start.brief !== own(width)) errs.push(`${name}: in the chat the brief is ${start.brief}px`);
  await move(page, box(900), undefined, how === 'told' ? 150 : 800);
  const first = await look(frame);
  filled(`${name}, 900px`, first, 900); same('900px', first);
  const steps = [1300, 700, 400];
  for (const h of steps) {
    await move(page, box(h));
    const l = await look(frame);
    filled(`${name}, ${h}px`, l, h); same(`${h}px`, l);
  }
  // A narrower pane wraps the lines anew, so the top line may stand a little higher or lower.
  await move(page, box(900), width - 60);
  filled(`${name}, narrower`, await look(frame), 900);
  if (await asked(page) !== ask) errs.push(`${name}: in the pane the page asks for ${await asked(page)}px, not ${ask}px`);
  await move(page, back, width);
  const end = await look(frame);
  same('back in the chat', end, 3);
  if (end.brief !== own(width) || end.frame !== ask || await asked(page) !== ask) errs.push(`${name}: back in the chat the brief is ${end.brief}px in ${end.frame}px, asked ${await asked(page)}px, not ${ask}px`);
  console.log(`${name}: "${start.marked}" kept through 900, ${steps.join(', ')}px; line at ${start.off}px, then ${end.off}px back in the chat, brief ${end.brief}px, message ${end.frame}px`);
  await page.close();
} });

// In the chat: today's heights, and an asked height that never moves, however the host follows.
await each(async (kind, width) => { for (const [how, box] of [['at once', chat], ['untold', { follow: true }], ['after 900ms', { follow: true, after: 900 }], ['20px taller', { follow: true, extra: 20 }]] as [string, Box][]) {
  const name = `${kind} ${width}px, chat, ${how}`;
  const { page, frame } = await open(kind, name, width, box);
  await page.waitForTimeout(1200);
  const seen = new Set<number>(), heights = new Set<number>();
  for (let i = 0; i < 15; i++) {
    seen.add(await asked(page));
    heights.add((await look(frame)).frame);
    await page.waitForTimeout(100);
  }
  const l = await look(frame), extra = box.extra ?? 0, rest = kind === 'both' ? l.text - l.brief : 0;
  if (seen.size !== 1 || heights.size !== 1) errs.push(`${name}: the page asked for ${[...seen]}px in ${[...heights]}px`);
  if (l.brief !== own(width) + extra || [...seen][0] !== own(width) + rest) errs.push(`${name}: the brief is ${l.brief}px, asked ${[...seen]}px`);
  console.log(`${name}: brief ${l.brief}px, asked ${[...seen]}px, message ${[...heights]}px, steady for 1.5 s`);
  await page.close();
} });

await browser.close();
if (errs.length) {
  console.error(`height check failed:\n- ${errs.join('\n- ')}`);
  process.exit(1);
}
console.log(`height check passed; screenshots in ${shots}`);
