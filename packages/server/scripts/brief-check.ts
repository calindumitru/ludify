// Shows ludify_render's briefs in the deck player inside a stand-in host (scripts/stand-in.ts), in
// headless Chromium. The quick, the thorough, the visuals and the interactive fixture at phone and desktop width, light and dark:
// every section shows, the deck's bar doesn't, sources open from the keyboard, links go through the
// host, every word is readable (contrast) and nothing scrolls sideways. In the visuals fixture, at 320 px too, no two
// texts of a visual overlap, no mark crosses one and none is cut off, and their buttons work by keyboard, by tap
// and in the accessibility tree; each stacked bar is filled and marked where its numbers say. In the interactive fixture, the sliders, presets, ticks and tabs work
// by keyboard, the visuals work inside a tab, a tab that shortens the text leaves the marked section
// alone, and ticks and numbers come back. The quick fixture's action plan is ticked, opened and copied from by
// keyboard, with the clipboard working and blocked, and its ticks come back. The read-aloud buttons start, switch and
// stop by keyboard, and aren't there without speech. The contents stays in view to the end, marks the section being read,
// works by keyboard, and the place comes back. The Romanian fixture shows
// no English, a hostile brief shows as plain text, a partly broken one names what it is
// missing at the top, a long answer ends on a phone's first screen, and one with a broken frame shows a short note instead.
// Screenshots: dist/shots/brief/.
// Usage: node scripts/brief-check.ts   (run `npm run build` first)
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_BRIEF_UI, DEFAULT_UI } from '@ludify/deck/ui';
import { chromium, type Frame, type Page } from 'playwright';
import { loadDeck } from './render-checks.ts';
import { openInHost, sideways, type Opts } from './stand-in.ts';
import { renderBrief } from '../src/server.ts';
import { PLAYER_HTML } from '../src/player.gen.ts';

const shots = fileURLToPath(new URL('../dist/shots/brief', import.meta.url));
await mkdir(shots, { recursive: true });
const errs: string[] = [];
const browser = await chromium.launch();
const NARROW = 320, PHONE = 375, DESKTOP = 1024;

async function open(result: unknown, name: string, width: number, dark = false, more: Partial<Opts> = {}) {
  const opened = await openInHost(browser, PLAYER_HTML, result, name, errs, { width, dark, box: { follow: true }, ...more });
  await opened.frame.waitForSelector('.b-hero', { timeout: 10_000 }).catch(() => errs.push(`${name}: no brief shown`));
  return { ...opened, ms: Date.now() - opened.t0 };
}

// The brief's scrolling area and the frame made as tall as the text, and the whole of it in one picture.
async function shoot(page: Page, frame: Frame, file: string) {
  const h = await frame.evaluate(() => {
    const main = document.querySelector('main')!;
    document.body.style.height = `${main.scrollHeight + main.offsetTop}px`;
    return document.documentElement.scrollHeight;
  });
  await page.evaluate(px => { document.querySelector('iframe')!.style.height = `${px}px`; }, h);
  await page.screenshot({ path: `${shots}/${file}.png`, fullPage: true });
  return h;
}

// Every element with text of its own, its contrast against the page: 4.5 to 1, or 3 to 1 for large text.
const contrast = (frame: Frame) => frame.evaluate(() => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const lum = (colour: string) => {
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = colour; ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map(v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const bg = lum(getComputedStyle(document.body).backgroundColor);
  let lowest = 99; const low = new Set<string>();
  for (const e of document.querySelectorAll('main *, .b-nav *')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim())) continue;
    const s = getComputedStyle(e), fg = lum(s.color), ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    const px = parseFloat(s.fontSize), large = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
    if (!large) lowest = Math.min(lowest, ratio);
    if (ratio < (large ? 3 : 4.5)) low.add(`${e.tagName.toLowerCase()}.${e.className} ${ratio.toFixed(2)}`);
  }
  return { lowest: lowest.toFixed(2), low: [...low] };
});

// What a reader sees of the contents now: the entry marked, the bar's words, where the focus is, and
// how much of the contents (the column, or the phone's bar) is outside the frame.
const contents = (frame: Frame) => frame.evaluate(() => {
  const main = document.querySelector('main')!, nav = document.querySelector('.b-nav')!, box = nav.getBoundingClientRect();
  const on = [...nav.querySelectorAll('[aria-current]')], column = getComputedStyle(nav.querySelector('.b-open')!).display === 'none';
  const list = nav.querySelector('.b-toc')!.getBoundingClientRect(), e = on[0]?.getBoundingClientRect();
  return {
    marked: on.map(x => x.textContent).join('+'), bar: nav.querySelector('.b-open b')!.textContent, column,
    fixed: box.top === 0 && box.height > 0 && document.documentElement.scrollTop === 0,
    seen: !column || (e.top >= list.top && e.bottom <= list.bottom),
    top: Math.round(main.scrollTop), end: main.scrollTop >= main.scrollHeight - main.clientHeight - 1, height: main.clientHeight,
    focus: document.activeElement?.closest('.b-sec')?.id ?? document.activeElement?.className ?? '', open: nav.classList.contains('open'),
  };
});

const chrome = async (frame: Frame, name: string) => {
  for (const sel of ['.bar', '#nav']) if (await frame.locator(sel).isVisible()) errs.push(`${name}: the deck's ${sel} shows over a brief`);
};

// The boxes of every line of text a visual shows, and of every mark in it: how many there are, and
// each pair of texts, or text and mark, that overlap by more than half a pixel, or text cut off by the page.
const overlaps = (frame: Frame) => frame.evaluate(() => {
  const hits: string[] = [];
  let texts = 0;
  for (const fig of document.querySelectorAll('.b-fig, .b-calc, .b-checks, .b-plan, .b-hero, [role="tablist"]')) {
    const boxes: { who: Node; what: string; mark: boolean; r: DOMRect }[] = [];
    const seen = (e: Element | null): boolean => !e || e === fig || (getComputedStyle(e).clipPath === 'none' && seen(e.parentElement));
    const add = (who: Node, what: string, mark: boolean, rects: Iterable<DOMRect>) => {
      for (const r of rects) if (r.width > 0 && r.height > 0) boxes.push({ who, what, mark, r });
    };
    const walk = document.createTreeWalker(fig, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent!.trim() || !n.parentElement!.checkVisibility() || !seen(n.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      add(n, n.textContent!.trim().slice(0, 30), false, range.getClientRects());
    }
    for (const m of fig.querySelectorAll('.b-bar, .b-span, .b-stack, .b-row > i, .pips i, input, .s-band i, .s-stem, .l-dot, .l-names i, .v-time li > i')) {
      if (!m.getClientRects().length || !seen(m)) continue;
      const b = m.getBoundingClientRect();
      const line = m.closest('.v-time li')?.getBoundingClientRect(); // a timeline's mark stands for its stretch of the line
      add(m, `(${m.className || 'pip'})`, true, [line ? new DOMRect(b.x, line.y, b.width, line.height) : m.matches('.b-span') ? new DOMRect(b.x - 6, b.y - 5, b.width + 12, b.height + 10) : m.matches('.b-stack') ? new DOMRect(b.x, b.y - 7, b.width, b.height + 14) : b]); // the dots and the target line stick out
    }
    texts += boxes.filter(b => !b.mark).length;
    const edge = fig.getBoundingClientRect(), drawn = fig.matches('.v-fig');
    boxes.forEach((a, i) => {
      if (drawn && !a.mark && (a.r.left < edge.left - 1 || a.r.right > edge.right + 1)) hits.push(`"${a.what}" runs out of its figure`);
      if (a.r.left < 0 || a.r.right > innerWidth) hits.push(`"${a.what}" runs off the page`);
      for (const b of boxes.slice(i + 1)) {
        if (a.who === b.who || (a.mark && b.mark)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 0.5 && h > 0.5) hits.push(`"${a.what}" and "${b.what}" by ${w.toFixed(1)}×${h.toFixed(1)}px`);
      }
    });
  }
  return { texts, hits };
});

// The visuals' buttons: by keyboard, by tap, and as a screen reader gets them.
async function checkVisuals(page: Page, frame: Frame, name: string, shot: string) {
  const bad = (what: string) => errs.push(`${name}: ${what}`);
  const measure = async (state: string) => {
    const { texts, hits } = await overlaps(frame);
    if (!texts || hits.length) bad(`${state}: ${texts} texts, overlapping: ${hits.join('; ')}`);
    const { low } = await contrast(frame);
    if (low.length) bad(`${state}: hard to read: ${low.join(', ')}`);
    await sideways(frame, `${name}, ${state}`, errs);
    return `${state} ${texts} texts, ${hits.length} overlaps`;
  };
  const said = [await measure('as drawn')];
  if (await frame.evaluate(() => document.querySelector('main')!.getAnimations({ subtree: true }).length)) bad('something moves');

  // A scale shows every mark and zone by name, and a line chart every line with its last value, wherever they are put; two lines from
  // one point share its value, and two points apart don't, though it reads the same.
  const unnamed = await frame.evaluate(() => [...document.querySelectorAll('.v-scale, .v-line')].flatMap(fig => {
    const shown = fig.querySelector<HTMLElement>('.b-chart')!.innerText.replace(/\s+/g, ' '), text = (e: Element | undefined) => e?.textContent ?? '';
    const wanted = fig.matches('.v-scale') ? [...fig.querySelectorAll('tbody th')].map(th => text(th).replace(/^Zone: /, ''))
      : [...fig.querySelectorAll('thead th')].map((th, i) => `${text(th)} ${text([...fig.querySelectorAll(`tbody td:nth-of-type(${i + 1})`)].findLast(td => text(td) !== '–'))}`);
    return wanted.filter(w => !shown.includes(w));
  }));
  if (unnamed.length) bad(`not shown on a scale or a line chart: ${unnamed.join(', ')}`);
  const values = await frame.$$eval('.l-plot', x => x.map(p => [...p.querySelectorAll<HTMLElement>('.l-val')].filter(v => v.checkVisibility()).map(v => v.textContent).join(', ')));
  if (values[0] !== '70 km' || values[3] !== '0%, 0%, 0%, 1%' || values.some(v => !v)) bad(`the values beside the lines are ${JSON.stringify(values)}`);
  said.push(`beside the lines ${values.join(' | ')}`);
  for (const kind of ['scale', 'line', 'time', 'flow']) await frame.locator(`.b-sec:has(.v-${kind})`).screenshot({ path: `${shots}/${shot}-${kind}.png` });

  // The numbers are in the accessibility tree while the charts show.
  const bars = frame.locator('.b-fig').first(), grid = frame.locator('.b-cmp').first();
  const barTree = await bars.ariaSnapshot(), gridTree = await grid.ariaSnapshot();
  for (const s of ['table', 'rowheader "Bristles"', 'cell "51%"', 'button "Show numbers"']) if (!barTree.includes(s)) bad(`no ${s} for a screen reader in:\n${barTree}`);
  for (const s of ['table', 'columnheader "Hair pickup"', 'button "Roller A"', 'cell "4/5 low confidence"']) if (!gridTree.includes(s)) bad(`no ${s} for a screen reader in:\n${gridTree}`);

  // The stacked bars: how much of each is filled, where the target line is, and the thinnest part.
  const stacks = await frame.$$eval('.b-stack', x => x.map(s => {
    const box = s.getBoundingClientRect(), at = (e: Element | null, edge: 'left' | 'right') => (e ? Math.round((e.getBoundingClientRect()[edge] - box.left) / box.width * 1000) / 10 : null);
    const goal = s.querySelector('.st-goal'), parts = [...s.querySelectorAll('.st-all i')].map(i => i.getBoundingClientRect());
    return { filled: at(s.querySelector('.st-all'), 'right')!, line: goal && at(goal, 'left')! + 150 / box.width, thinnest: Math.min(...parts.map(r => r.width)), looks: new Set([...s.querySelectorAll('.st-all i')].map(i => getComputedStyle(i).background)).size === parts.length };
  }));
  const wanted = [[73.3, 100], [100, null], [100, 100], [100, 66.7], [91.6, 100]]; // below, no target, exactly on it, above, a part under 2%
  stacks.forEach(({ filled, line, thinnest, looks }, i) => {
    const [f, l] = wanted[i] as [number, number | null];
    if (Math.abs(filled - f) > 0.3 || (l === null ? line !== null : line === null || Math.abs(line - l) > 0.3) || thinnest < 4.9 || !looks) bad(`stacked bar ${i + 1}: ${JSON.stringify(stacks[i])}, not filled to ${f}% with the line at ${l}%`);
  });
  if (stacks.length !== wanted.length) bad(`${stacks.length} stacked bars, not ${wanted.length}`);
  const stackTree = await frame.locator('.b-fig:has(.b-stack)').first().ariaSnapshot();
  for (const s of ['row "Savings account €4200"', 'row "Total €6600"', 'row "Deposit the landlord asks €9000"', 'row "Still missing €2400"', 'button "Show numbers"']) if (!stackTree.includes(s)) bad(`no ${s} for a screen reader in:\n${stackTree}`);
  said.push(`stacked bars filled to ${stacks.map(s => `${s.filled}%`).join(', ')}, thinnest part ${Math.min(...stacks.map(s => s.thinnest))}px`);
  await frame.locator('.b-sec:has(.b-stack)').screenshot({ path: `${shots}/${shot}-stack.png` });

  // An option: Enter opens it, Enter on another swaps them, Space closes, and a tap on a row does the same.
  const options = grid.locator('tbody button');
  const open = async () => ({ on: await options.evaluateAll(x => x.flatMap((b, i) => (b.getAttribute('aria-expanded') === 'true' ? [i] : []))), shown: await grid.locator('.cmp-o:has(.cmp-more:visible) > .cmp-v b').allInnerTexts(), verdicts: await grid.locator('.cmp-v:visible').count() });
  const expect = async (want: number[], after: string) => {
    const names = await Promise.all(want.map(async i => `${(await options.nth(i).textContent())}:`)), got = await open();
    if (JSON.stringify([got.on, got.shown]) !== JSON.stringify([want, names])) bad(`${after}: open are ${JSON.stringify(got)}, not ${want}`);
    if (got.verdicts !== await options.count()) bad(`${after}: ${got.verdicts} verdicts in view`);
  };
  await expect([], 'at first');
  await options.nth(0).focus();
  await page.keyboard.press('Enter');
  await expect([0], 'Enter on the first option');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect([1], 'Tab, then Enter');
  said.push(await measure('an option open'));
  await grid.screenshot({ path: `${shots}/${shot}-grid.png` });
  await page.keyboard.press('Space');
  await expect([], 'Space on the open option');
  await grid.locator('tbody .pips').nth(13).click(); // the third option's row
  await expect([2], "a tap on the third option's pips");
  await options.nth(2).click();
  await expect([], 'a second tap');

  // "Show numbers" swaps every chart for its table, by keyboard.
  const swaps = frame.locator('.b-swap'), n = await swaps.count();
  for (let i = 0; i < n; i++) { await swaps.nth(i).focus(); await page.keyboard.press('Enter'); }
  const state = () => frame.evaluate(() => ({
    pressed: document.querySelectorAll('.b-swap[aria-pressed="true"]').length,
    marks: [...document.querySelectorAll('.b-chart, .b-cmp .pips')].filter(e => e.getClientRects().length).length,
    numbers: [...document.querySelectorAll('.b-nums, .cmp-n')].filter(e => getComputedStyle(e).clipPath === 'none').length,
    all: document.querySelectorAll('.b-nums, .cmp-n').length,
  }));
  const on = await state();
  if (on.pressed !== n || on.marks || on.numbers !== on.all) bad(`"Show numbers" left ${JSON.stringify(on)}`);
  said.push(await measure('numbers'));
  await shoot(page, frame, `${shot}-numbers`);
  for (let i = 0; i < n; i++) { await swaps.nth(i).focus(); await page.keyboard.press('Space'); }
  const off = await state();
  if (off.pressed || !off.marks || off.numbers) bad(`"Show numbers" pressed again left ${JSON.stringify(off)}`);
  console.log(`${name}: ${said.join('; ')}; ${n} toggles and ${await options.count()} options by keyboard`);
}

for (const file of ['quick-brief', 'thorough-brief', 'visuals-brief', 'interactive-brief']) {
  const brief = await loadDeck(`${file}.json`);
  const result = renderBrief(brief);
  const sections = brief.parts.flatMap((p: { sections: { title: string }[] }) => p.sections.map(s => s.title));
  const shorts: string[] = brief.parts.flatMap((p: { sections: { short: string }[] }) => p.sections.map(s => s.short));
  for (const width of [PHONE, DESKTOP]) for (const dark of [false, true]) {
    const name = `${file} ${width}px ${dark ? 'dark' : 'light'}`;
    const { page, frame, ms } = await open(result, name, width, dark);
    const shown = await frame.locator('.b-sec h3').allInnerTexts();
    if (JSON.stringify(shown) !== JSON.stringify(sections)) errs.push(`${name}: shows ${shown.length} sections of ${sections.length}`);
    if (await frame.title() !== brief.hero.title) errs.push(`${name}: the page's title is "${await frame.title()}"`);
    await chrome(frame, name);
    const w = await sideways(frame, name, errs);
    const { lowest, low } = await contrast(frame);

    // By wheel to the end: the contents stays put, the marks go down the list and end on the last.
    const asked = await page.evaluate(() => window.asked);
    await page.screenshot({ path: `${shots}/${file}-${width}-${dark ? 'dark' : 'light'}-top.png`, clip: { x: 0, y: 0, width, height: asked || 1 } });
    await page.mouse.move(width - 40, 300);
    const marks: string[] = [];
    let now = await contents(frame);
    for (let i = 0; i < 200 && !now.end; i++) {
      await page.mouse.wheel(0, 250);
      await page.waitForTimeout(40);
      now = await contents(frame);
      if (!now.fixed || !now.seen) errs.push(`${name}: at ${now.top}px the contents is out of view: ${JSON.stringify(now)}`);
      if (now.marked !== marks.at(-1)) marks.push(now.marked);
    }
    if (now.column !== (width >= 640)) errs.push(`${name}: the contents is ${now.column ? 'a column' : 'a bar'}`);
    if (now.marked !== shorts.at(-1) || now.bar !== now.marked) errs.push(`${name}: at the end "${now.marked}" is marked and the bar says "${now.bar}"`);
    if (marks.some((m, i) => i && shorts.indexOf(m) <= shorts.indexOf(marks[i - 1]))) errs.push(`${name}: the marks don't go down the list: ${marks.join(', ')}`);
    await page.screenshot({ path: `${shots}/${file}-${width}-${dark ? 'dark' : 'light'}-end.png`, clip: { x: 0, y: 0, width, height: asked || 1 } });
    console.log(`${name}: message ${asked}px, text area ${now.height}px, scrolled ${now.top}px to the end; contents in view throughout; marked ${marks.length} of ${shorts.length}`);

    if (low.length) errs.push(`${name}: hard to read: ${low.join(', ')}`);
    const tables = await frame.$$eval('.b-table:not(.b-nums)', x => x.map(t => `${t.scrollWidth}/${t.clientWidth}`));
    const h = await shoot(page, frame, `${file}-${width}-${dark ? 'dark' : 'light'}`);
    if (file === 'visuals-brief') await checkVisuals(page, frame, name, `${file}-${width}-${dark ? 'dark' : 'light'}`);

    // Sources open from the keyboard; a link goes through the host.
    const first = frame.locator('.b-src').first();
    if (await first.evaluate((d: HTMLDetailsElement) => d.open)) errs.push(`${name}: the sources start open`);
    await first.locator('summary').focus();
    await page.keyboard.press('Enter');
    const link = first.locator('a').first();
    await link.waitFor({ timeout: 2000 }).catch(() => errs.push(`${name}: Enter on the sources line didn't open it`));
    const href = await link.getAttribute('href');
    await link.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.opened.length > 0, null, { timeout: 5000 }).catch(() => {});
    const opened = await page.evaluate(() => window.opened);
    if (JSON.stringify(opened) !== JSON.stringify([href])) errs.push(`${name}: link ${href} did not go through the host (opened: ${JSON.stringify(opened)})`);
    await frame.$$eval('.b-src', x => x.forEach(d => { (d as HTMLDetailsElement).open = true; }));
    await sideways(frame, `${name}, sources open`, errs);
    console.log(`${name}: ${shown.length} sections in ${ms} ms; width ${w}, ${h}px tall; lowest contrast of small text ${lowest}; tables ${tables.join(' ')}; link through host: ${opened[0] === href}`);
    await page.close();
  }
}

// The visuals on the narrowest phone, and on a page that was wide when they were drawn.
await Promise.all([false, true].map(async dark => {
  const name = `visuals-brief ${NARROW}px ${dark ? 'dark, narrowed' : 'light'}`;
  const { page, frame } = await open(renderBrief(await loadDeck('visuals-brief.json')), name, dark ? DESKTOP : NARROW, dark);
  if (dark) {
    await page.setViewportSize({ width: NARROW, height: 780 });
    await page.evaluate(px => window.moveFrame({ follow: true }, px), NARROW);
    await frame.waitForFunction(px => innerWidth === px, NARROW);
    await page.waitForTimeout(100);
  }
  await shoot(page, frame, `visuals-brief-${NARROW}-${dark ? 'dark' : 'light'}`);
  await checkVisuals(page, frame, name, `visuals-brief-${NARROW}-${dark ? 'dark' : 'light'}`);
  await page.close();
}));

// The contents by keyboard, and the place kept: the second-to-last section of a brief stays marked when
// chosen, until the reader scrolls; reopening goes back to it; another
// brief starts at its own top.
const shortOf = (b: { parts: { sections: { id: string; short: string }[] }[] }, id: string) => b.parts.flatMap(p => p.sections).find(s => s.id === id)?.short;
const quick = await loadDeck('quick-brief.json'), thorough = await loadDeck('thorough-brief.json');
for (const width of [PHONE, DESKTOP]) {
  const name = `contents ${width}px`, phone = width < 640;
  const { page, frame } = await open(renderBrief(quick), name, width, false, { storage: true });
  const expect = async (f: Frame, when: string, want: Partial<Awaited<ReturnType<typeof contents>>>) => {
    await page.waitForTimeout(120);
    const got = await contents(f);
    for (const [k, v] of Object.entries(want)) if (got[k as keyof typeof got] !== v) errs.push(`${name}, ${when}: ${k} is ${JSON.stringify(got[k as keyof typeof got])}, not ${JSON.stringify(v)}`);
    return got;
  };
  await expect(frame, 'opened', { marked: 'Install price', top: 0 });
  const tab = async (sel: string) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      if (await frame.evaluate(s => document.activeElement?.matches(s), sel)) return;
    }
    errs.push(`${name}: Tab never reaches ${sel}`);
  };
  if (phone) {
    await tab('.b-open');
    await page.keyboard.press('Enter');
    await expect(frame, 'Enter on the bar', { open: true });
    await page.screenshot({ path: `${shots}/contents-${width}-open.png`, clip: { x: 0, y: 0, width, height: 520 } });
    await page.keyboard.press('Escape');
    await expect(frame, 'Escape', { open: false, focus: 'b-open' });
    await page.keyboard.press('Enter');
  }
  await tab('[data-sec="sec-plan"]');
  await page.keyboard.press('Enter');
  const chosen = await expect(frame, 'the plan chosen', { marked: 'What to do', bar: 'What to do', focus: 'sec-plan', open: false });
  await page.screenshot({ path: `${shots}/contents-${width}-chosen.png`, clip: { x: 0, y: 0, width, height: phone ? 520 : 600 } });

  const back = await open(renderBrief(quick), name, width, false, { storage: true, again: page });
  await expect(back.frame, 'reopened', { marked: 'What to do', top: chosen.top, focus: 'brief' });
  await page.mouse.move(width - 40, 300);
  await page.mouse.wheel(0, -60);
  await page.waitForTimeout(120);
  await page.mouse.wheel(0, 400);
  await expect(back.frame, 'scrolled by hand to the end', { marked: 'Limits', end: true });
  const other = await open(renderBrief(thorough), name, width, false, { storage: true, again: page });
  await expect(other.frame, 'another brief', { marked: 'Near payoff', top: 0 });
  await other.frame.evaluate(() => { document.querySelector('main')!.scrollTop = document.getElementById('sec-fonts')!.offsetTop; });
  await expect(other.frame, 'the other scrolled', { marked: 'Fonts and tints' });
  const first = await open(renderBrief(quick), name, width, false, { storage: true, again: page });
  await expect(first.frame, 'the first again', { marked: 'Limits' });
  const second = await open(renderBrief(thorough), name, width, false, { storage: true, again: page });
  await expect(second.frame, 'the other again', { marked: 'Fonts and tints' });
  console.log(`${name}: keyboard goes to the plan (${chosen.top}px${chosen.end ? ', the end' : ''}) and it stays marked; reopening returns there; two briefs keep a place each`);
  await page.close();

  const blocked = await open(renderBrief(quick), `${name}, blocked storage`, width);
  if (!await blocked.frame.evaluate(() => { try { return !localStorage; } catch { return true; } })) errs.push(`${name}: storage isn't blocked in the check for it`);
  if (phone) await blocked.frame.locator('.b-open').click();
  await blocked.frame.locator('[data-sec="sec-insulation"]').click();
  const got = await contents(blocked.frame);
  if (got.marked !== 'Insulation' || got.focus !== 'sec-insulation') errs.push(`${name}: with storage blocked, a click gives ${JSON.stringify(got)}`);
  await blocked.page.close();
}

// "You wanted more on": each link goes to its section, by keyboard and by tap; one whose section was left out is hidden.
for (const width of [PHONE, DESKTOP]) for (const dark of [false, true]) {
  const name = `wanted ${width}px ${dark ? 'dark' : 'light'}`, { page, frame } = await open(renderBrief(quick), name, width, dark, { storage: true });
  const links = frame.locator('.b-want button'), said: string[] = [];
  const top = await frame.locator('.b-want').evaluate(e => Math.round(e.getBoundingClientRect().top));
  for (const [i, { l, section }] of (quick.wanted as { l: string; section: string }[]).entries()) {
    if (await links.nth(i).textContent() !== l) errs.push(`${name}: link ${i + 1} reads "${await links.nth(i).textContent()}"`);
    if (i) await links.nth(i).click(); else { await links.nth(i).focus(); await page.keyboard.press('Enter'); }
    await page.waitForTimeout(120);
    const got = await contents(frame), title = await frame.locator(`#sec-${section} h3`).evaluate(e => Math.round(e.getBoundingClientRect().top));
    if (got.focus !== `sec-${section}` || shortOf(quick, section) !== got.marked || title < 0 || title > (width < 640 ? 520 : 600)) errs.push(`${name}: "${l}" went to ${JSON.stringify(got)}, its title at ${title}px`);
    said.push(`${section} (title at ${title}px)`);
  }
  const small = await links.evaluateAll(x => x.map(e => e.getBoundingClientRect().height).filter(h => h < 44));
  if (small.length) errs.push(`${name}: links lower than 44px: ${small.join(', ')}`);
  await page.close();
  const left = structuredClone(quick);
  left.parts[0].sections[0].blocks = [7];
  const cut = await open(renderBrief(left), `${name}, a section left out`, width, dark);
  const rest = await cut.frame.locator('.b-want button').allInnerTexts();
  if (JSON.stringify(rest) !== JSON.stringify([quick.wanted[1].l])) errs.push(`${name}: with its section left out, the links are ${JSON.stringify(rest)}`);
  await cut.page.close();
  console.log(`${name}: list ${top}px down; links go to ${said.join(', ')}; a link to a section left out is hidden`);
}

// What the reader operates, by keyboard alone; then the chat reopened, and the same with storage blocked.
for (const width of [PHONE, DESKTOP]) for (const dark of [false, true]) {
  const name = `operate ${width}px ${dark ? 'dark' : 'light'}`, shot = `${shots}/operate-${width}-${dark ? 'dark' : 'light'}`, result = renderBrief(await loadDeck('interactive-brief.json'));
  const { page, frame } = await open(result, name, width, dark, { storage: true });
  const read = (f: Frame) => f.evaluate(() => ({
    set: [...document.querySelectorAll('.calc-in b')].map(e => e.textContent).join(' | '),
    said: [...document.querySelectorAll('.calc-in input')].map(e => e.getAttribute('aria-valuetext')).join(' | '),
    results: [...document.querySelectorAll('output')].map(e => e.textContent).join(' | '),
    ticks: [...document.querySelectorAll<HTMLInputElement>('.b-checks input')].map(e => (e.checked ? 1 : 0)).join(''),
    tab: [...document.querySelectorAll('[role="tab"][aria-selected="true"]')].map(e => e.textContent).join(), panels: [...document.querySelectorAll('[role="tabpanel"]')].filter(e => e.getClientRects().length).length,
    focus: document.activeElement!.textContent || document.activeElement!.getAttribute('data-id') || document.activeElement!.tagName,
  }));
  const expect = async (f: Frame, after: string, want: Partial<Awaited<ReturnType<typeof read>>>) => {
    const got = await read(f);
    for (const [k, v] of Object.entries(want)) if (got[k as keyof typeof got] !== v) errs.push(`${name}, ${after}: ${k} is "${got[k as keyof typeof got]}", not "${v}"`);
    if (got.said !== got.set) errs.push(`${name}, ${after}: a screen reader hears ${got.said} for ${got.set}`);
  };
  const press = async (...keys: string[]) => { for (const k of keys) await page.keyboard.press(k); };
  const tabTo = async (sel: string) => {
    for (let i = 0; i < 60; i++) {
      await press('Tab');
      if (await frame.evaluate(s => document.activeElement?.matches(s), sel)) return;
    }
    errs.push(`${name}: Tab never reaches ${sel}`);
  };
  const check = async (state: string) => {
    const { texts, hits } = await overlaps(frame), { low } = await contrast(frame);
    if (!texts || hits.length) errs.push(`${name}, ${state}: ${texts} texts, overlapping: ${hits.join('; ')}`);
    if (low.length) errs.push(`${name}, ${state}: hard to read: ${low.join(', ')}`);
    await sideways(frame, `${name}, ${state}`, errs);
  };
  const start = { set: '2 h | €400 | 50% | 3 rooms', results: '33.3 weeks | 1.00 h | 52 h | 22.5 min', ticks: '000000', tab: 'Flat', panels: 1 };
  await expect(frame, 'opened', start);
  await check('as drawn');
  await tabTo('[data-id="hours"]');
  await press('ArrowRight');
  await expect(frame, 'an arrow key on a slider', { set: '2.5 h | €400 | 50% | 3 rooms', results: '26.7 weeks | 1.25 h | 65 h | 22.5 min' });
  await press('Home');
  await expect(frame, 'a slider at 0', { results: '– | 0.00 h | 0 h | 22.5 min' });
  await tabTo('[data-v="3.5"]');
  await press('Enter');
  await tabTo('[data-id="constructor"]');
  await press('End');
  const worked = { set: '3.5 h | €400 | 100% | 3 rooms', results: '9.5 weeks | 3.50 h | 182 h | 22.5 min' };
  await expect(frame, 'a preset and the last slider', worked);
  await tabTo('.b-checks input');
  await press('Space', 'Tab', 'Tab', 'Tab', 'Space'); // past the link in the second item
  await expect(frame, 'Space on two items', { ticks: '101000' });
  await tabTo('[role="tab"]');
  await press('ArrowRight');
  const house = 'House with stairs and a garden door';
  await expect(frame, 'ArrowRight on a tab', { tab: house, focus: house, panels: 1 });
  await press('ArrowRight', 'ArrowRight');
  await expect(frame, 'ArrowRight past the last tab', { tab: 'Flat' });
  await press('ArrowLeft', 'Home', 'End');
  await expect(frame, 'End', { tab: 'Shared', panels: 1 });
  await press('ArrowLeft');
  await check('the second tab');
  await tabTo('.b-cmp tbody button');
  await press('Enter');
  await tabTo('.b-swap');
  await press('Enter');
  const inside = await frame.evaluate(() => ({ option: document.querySelectorAll('.b-tabs .cmp-more:not([hidden])').length, numbers: document.querySelectorAll('.b-tabs .b-fig.nums').length }));
  if (inside.option !== 1 || inside.numbers !== 1) errs.push(`${name}: a visual's buttons don't work inside a tab: ${JSON.stringify(inside)}`);
  await check('the second tab, an option and the numbers open');
  await tabTo('.b-checks input');
  await press('Space');
  await expect(frame, 'a tick inside a tab', { ticks: '101010' });

  // By hand to the end of the tab's text, so nothing in the contents is chosen; then a tab with far less in it.
  await page.waitForTimeout(400);
  await page.mouse.move(width - 40, 300);
  await frame.evaluate(() => { const main = document.querySelector('main')!, r = document.querySelector('.b-tabs')!.getBoundingClientRect(); main.scrollTop += r.top - 90; });
  await page.waitForTimeout(400);
  const before = await contents(frame), at = () => frame.locator('[role="tab"]').first().evaluate(e => Math.round(e.getBoundingClientRect().top));
  if (before.marked !== 'Homes') errs.push(`${name}: "${before.marked}" is marked at the tabs, not Homes`);
  const y = await at();
  await frame.locator('[role="tab"]').first().click();
  await page.waitForTimeout(150);
  const same = await contents(frame);
  if (same.marked !== 'Homes' || same.top !== before.top || await at() !== y) errs.push(`${name}: a tab moved the page from ${JSON.stringify([before.marked, before.top, y])} to ${JSON.stringify([same.marked, same.top, await at()])}`);
  await frame.locator('[role="tab"]').nth(2).click();
  await page.waitForTimeout(150);
  const short = await contents(frame);
  if (short.marked !== 'Homes' || !short.end) errs.push(`${name}: after a tab that shortens the text ${JSON.stringify(short)}`);
  await expect(frame, 'the short tab', { tab: 'Shared' });
  await page.screenshot({ path: `${shot}-short-tab.png`, clip: { x: 0, y: 0, width, height: width < 640 ? 520 : 600 } });

  const back = await open(result, name, width, dark, { storage: true, again: page });
  await page.waitForTimeout(150);
  await expect(back.frame, 'reopened', { ...worked, ticks: '101010', tab: 'Flat' });
  const again = await contents(back.frame);
  if (again.marked !== 'Homes') errs.push(`${name}: reopened at "${again.marked}"`);
  const stored = await back.frame.evaluate(() => Object.keys(localStorage).length);
  if (stored !== 1) errs.push(`${name}: ${stored} entries in storage`);
  await back.frame.locator('[role="tab"]').nth(1).click();
  await shoot(page, back.frame, `operate-${width}-${dark ? 'dark' : 'light'}`);
  const small = await back.frame.evaluate(() => [...document.querySelectorAll('.b-calc :is(input, button), .b-checks label, [role="tab"]')].map(e => e.getBoundingClientRect().height).filter(h => h > 0 && h < 44));
  if (small.length) errs.push(`${name}: controls lower than 44px: ${small.join(', ')}`);
  console.log(`${name}: sliders, presets, ticks and tabs by keyboard; a tab leaves the text at ${same.top}px; a short one at the end keeps "${short.marked}" marked; reopened with ${worked.results} and 3 ticks, at "${again.marked}"`);
  await page.close();

  const blocked = await open(result, `${name}, blocked storage`, width, dark);
  await blocked.frame.locator('[data-v="3.5"]').click();
  await blocked.frame.locator('.b-checks label').first().click();
  const got = await read(blocked.frame);
  if (!got.set.startsWith('3.5 h') || !got.results.startsWith('19.0 weeks') || got.ticks !== '100000') errs.push(`${name}: with storage blocked, a preset and a tick give ${JSON.stringify(got)}`);
  await blocked.page.close();
}

// The action plan by keyboard alone: a tick, a step, Copy with the clipboard working and blocked, and the
// chat reopened.
for (const width of [PHONE, DESKTOP]) for (const dark of [false, true]) {
  const name = `plan ${width}px ${dark ? 'dark' : 'light'}`, shot = `plan-${width}-${dark ? 'dark' : 'light'}`, result = renderBrief(quick);
  const { page, frame } = await open(result, name, width, dark, { storage: true });
  const bad = (what: string) => errs.push(`${name}: ${what}`);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const read = (f: Frame) => f.evaluate(() => ({
    count: document.querySelector('.plan-n')!.textContent,
    ticks: [...document.querySelectorAll<HTMLInputElement>('.b-plan input')].map(e => (e.checked ? 1 : 0)).join(''),
    open: [...document.querySelectorAll<HTMLDetailsElement>('.b-plan details')].map(e => (e.open ? 1 : 0)).join(''),
    said: [...document.querySelectorAll('.plan-copy [role="status"]')].map(e => e.textContent).join(' | '),
    selected: String(getSelection()),
  }));
  const expect = async (f: Frame, after: string, want: Partial<Awaited<ReturnType<typeof read>>>) => {
    await page.waitForTimeout(100);
    const got = await read(f);
    for (const [k, v] of Object.entries(want)) if (got[k as keyof typeof got] !== v) bad(`${after}: ${k} is ${JSON.stringify(got[k as keyof typeof got])}, not ${JSON.stringify(v)}`);
  };
  const tabTo = async (sel: string) => {
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press('Tab');
      if (await frame.evaluate(s => document.activeElement?.matches(s), sel)) return;
    }
    bad(`Tab never reaches ${sel}`);
  };
  const check = async (state: string) => {
    const { texts, hits } = await overlaps(frame), { low } = await contrast(frame);
    if (!texts || hits.length) bad(`${state}: ${texts} texts, overlapping: ${hits.join('; ')}`);
    if (low.length) bad(`${state}: hard to read: ${low.join(', ')}`);
    await sideways(frame, `${name}, ${state}`, errs);
  };
  await expect(frame, 'opened', { count: '0 of 5 done', ticks: '00000', open: '00000' });
  await check('steps closed');
  await tabTo('.b-plan input');
  await page.keyboard.press('Space');
  await tabTo('.b-plan li:nth-child(2) input');
  await page.keyboard.press('Space');
  await tabTo('.b-plan li:nth-child(2) summary');
  await page.keyboard.press('Enter');
  await expect(frame, 'two ticks and a step opened', { count: '2 of 5 done', ticks: '11000', open: '01000' });
  const tree = await frame.locator('.b-plan').ariaSnapshot();
  for (const s of ['status: 2 of 5 done', 'checkbox "2. Ask three installers for a heat-loss visit" [checked]', 'button "Copy The message to installers"']) if (!tree.includes(s)) bad(`no ${s} for a screen reader in:\n${tree}`);

  const [phrase, message]: { text: string }[] = quick.parts[3].sections[1].blocks[0].steps[1].copy;
  await tabTo('.plan-copy:nth-of-type(2) button');
  await page.keyboard.press('Enter');
  await expect(frame, 'Copy', { said: ' | Copied', selected: '' });
  const pasted = await page.evaluate(() => navigator.clipboard.readText());
  if (pasted !== message.text) bad(`the clipboard has ${JSON.stringify(pasted)}`);
  await frame.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')); });
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Space');
  await expect(frame, 'Copy when blocked', { said: `${DEFAULT_BRIEF_UI.plan.copyBlocked} | Copied`, selected: phrase.text });
  await check('a step open');
  const small = await frame.evaluate(() => [...document.querySelectorAll('.b-plan :is(label, summary, button)')].map(e => e.getBoundingClientRect().height).filter(h => h > 0 && h < 44));
  if (small.length) bad(`controls lower than 44px: ${small.join(', ')}`);
  await page.waitForTimeout(200);
  if ((await contents(frame)).marked !== 'What to do') bad(`"${(await contents(frame)).marked}" is marked while the plan is used`);

  const back = await open(result, name, width, dark, { storage: true, again: page });
  await expect(back.frame, 'reopened', { count: '2 of 5 done', ticks: '11000', open: '00000' });
  await back.frame.locator('.b-plan summary').nth(1).click();
  await shoot(page, back.frame, shot);
  await back.frame.locator('.b-answer').screenshot({ path: `${shots}/${shot}-answer.png` });
  await back.frame.locator('.b-plan').screenshot({ path: `${shots}/${shot}-steps.png` });
  console.log(`${name}: 2 ticks, a step and Copy by keyboard; ${pasted.length} characters on the clipboard; blocked, "${phrase.text}" is selected; reopened with 2 of 5 done`);
  await page.close();

  // No clipboard at all, and no storage.
  const none = await open(result, `${name}, no clipboard`, width, dark);
  await none.frame.locator('.b-plan summary').nth(1).click();
  await none.frame.locator('.plan-copy button').first().click();
  await none.frame.waitForFunction(() => String(getSelection()) !== '', null, { timeout: 2000 }).catch(() => bad('without a clipboard, nothing is selected'));
  await none.page.close();
}

// Read aloud by keyboard, with the browser's speech recorded instead of heard: a button for the answer and
// each section, one read at a time; then a browser with no speech.
for (const width of [PHONE, DESKTOP]) for (const dark of [false, true]) {
  const name = `aloud ${width}px ${dark ? 'dark' : 'light'}`, result = renderBrief(await loadDeck('visuals-brief.json'));
  const { page, frame } = await open(result, name, width, dark);
  await frame.evaluate(() => {
    const log = { said: [] as SpeechSynthesisUtterance[], cancels: 0 };
    Object.assign(window, { log });
    speechSynthesis.speak = u => { log.said.push(u); };
    speechSynthesis.cancel = () => { // the browser tells the stopped ones later
      const stopped = log.said.splice(0);
      log.cancels++;
      setTimeout(() => stopped.forEach(u => u.dispatchEvent(new Event('error'))));
    };
  });
  const buttons = frame.locator('.b-say'), n = await buttons.count(), titles = await frame.locator('.b-answer > h2, .b-sec > h3').allTextContents();
  if (n !== titles.length) errs.push(`${name}: ${n} buttons for ${titles.length} titles`);
  const state = async () => {
    await page.waitForTimeout(50);
    return { on: await buttons.evaluateAll(x => x.flatMap((b, i) => (b.getAttribute('aria-pressed') === 'true' ? [i] : []))), said: await frame.evaluate(() => (window as unknown as { log: { said: SpeechSynthesisUtterance[] } }).log.said.map(u => `${u.lang} ${u.text}`)) };
  };
  const expect = async (after: string, on: number[], first?: string) => {
    const got = await state();
    if (JSON.stringify(got.on) !== JSON.stringify(on) || got.said[0] !== first) errs.push(`${name}, ${after}: ${JSON.stringify({ on: got.on, first: got.said[0] })}, not ${JSON.stringify({ on, first })}`);
    return got.said;
  };
  const press = async (i: number) => { await buttons.nth(i).focus(); await page.keyboard.press('Enter'); };
  await press(0);
  await expect('Enter on the answer', [0], 'en The answer');
  await press(1);
  const bars = await expect('Enter on a section', [1], 'en Hair on the brush');
  if (!bars.includes('en Bristles, 51%')) errs.push(`${name}: the bars are read as ${JSON.stringify(bars)}`);
  await frame.locator('.b-sec').first().screenshot({ path: `${shots}/aloud-${width}-${dark ? 'dark' : 'light'}.png` });
  await press(1);
  await expect('Enter again', []);
  await press(2);
  await frame.evaluate(() => (window as unknown as { log: { said: SpeechSynthesisUtterance[] } }).log.said.at(-1)!.dispatchEvent(new Event('end')));
  await expect('the last line read', []);
  const label = await buttons.nth(1).getAttribute('aria-label');
  if (label !== `${DEFAULT_BRIEF_UI.speak}: ${titles[1]}`) errs.push(`${name}: the button is called "${label}"`);
  // 44px to press, and the speaker in the middle clear of the title's words.
  const boxes = await buttons.evaluateAll(x => x.map(b => {
    const r = b.getBoundingClientRect(), words = document.createRange();
    words.selectNodeContents(b.previousElementSibling!);
    return { w: r.width, h: r.height, gap: r.left + 12 - Math.max(...[...words.getClientRects()].map(t => t.right)), off: Math.round(Math.abs((r.top + r.bottom) / 2 - (words.getClientRects()[0].top + words.getClientRects()[0].bottom) / 2)) };
  }));
  if (boxes.some(b => b.w < 44 || b.h < 44 || b.gap < 0 || b.off > 3)) errs.push(`${name}: the buttons are ${JSON.stringify(boxes)}`);
  await sideways(frame, name, errs);
  console.log(`${name}: ${n} buttons for ${titles.length} titles by keyboard; ${bars.length} lines for the bars; ${boxes[0].w}×${boxes[0].h}px, at least ${Math.round(Math.min(...boxes.map(b => b.gap)))}px from the title, at most ${Math.max(...boxes.map(b => b.off))}px off its first line`);
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: PHONE, height: 780 } });
  await page.addInitScript(() => { delete (window as { speechSynthesis?: unknown }).speechSynthesis; });
  const { frame } = await open(renderBrief(quick), 'no speech', PHONE, false, { again: page });
  const has = await frame.evaluate(() => 'speechSynthesis' in window), n = await frame.locator('.b-say').count();
  if (has || n || !await frame.locator('.b-sec').count()) errs.push(`no speech: ${n} buttons, speech there: ${has}`);
  console.log(`no speech: ${n} buttons`);
  await page.close();
}

// Romanian, with a full `ui`: none of the engine's English anywhere, folded sources included.
{
  const { page, frame } = await open(renderBrief(await loadDeck('ro-brief.json')), 'ro', PHONE);
  if (await frame.$eval('html', el => el.lang) !== 'ro') errs.push('ro: the page is not marked as Romanian');
  await frame.$$eval('details', x => x.forEach(d => { (d as HTMLDetailsElement).open = true; }));
  await frame.locator('.plan-copy button').click();
  await frame.locator('.plan-copy [role="status"]:not(:empty)').waitFor({ timeout: 2000 });
  const strings = (o: object): string[] => Object.values(o).flatMap(v => (typeof v === 'string' ? [v.replace(/\s*\(?\{.*/, '')] : strings(v)));
  const text = await frame.evaluate(() => `${document.title}\n${document.body.innerText}\n${[...document.querySelectorAll('body *:not([hidden], [hidden] *)')].map(e => e.getAttribute('aria-label') ?? '').join('\n')}`);
  const english = [...new Set([...strings(DEFAULT_BRIEF_UI), ...strings(DEFAULT_UI)])].filter(s => s.length > 3 && new RegExp(`(?<!\\p{L})${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'iu').test(text));
  if (english.length) errs.push(`ro: English shows: ${english.map(s => `"${s}"`).join(', ')}`);
  // The engine's words on a scale and a timeline, where a reader sees them.
  await frame.locator('.v-scale .b-swap').click();
  const zone = await frame.locator('.v-scale th', { hasText: 'Zonă: potrivit' }).boundingBox(), estimate = await frame.locator('.v-time .mark', { hasText: 'estimare' }).boundingBox();
  if (!zone || zone.width < 20 || !estimate) errs.push(`ro: "Zonă" is at ${JSON.stringify(zone)} and "estimare" at ${JSON.stringify(estimate)}`);
  await frame.locator('.v-scale .b-swap').click();
  await chrome(frame, 'ro');
  const w = await sideways(frame, 'ro', errs);
  await shoot(page, frame, 'ro');
  console.log(`ro: ${text.length} characters shown, English strings among them: ${english.length}; width ${w}`);
  await page.close();
}

// Hostile text in every field, past the validator, so what's tested is the page itself.
for (const width of [PHONE, DESKTOP]) {
  const name = `hostile ${width}px`, brief = await loadDeck('hostile-brief.json');
  if (!renderBrief(brief).isError) errs.push('hostile: the validator let it through');
  const { page, frame } = await open({ content: [], _meta: { brief } }, name, width);
  await frame.$$eval('details', x => x.forEach(d => { (d as HTMLDetailsElement).open = true; }));
  await frame.locator('.plan-copy button').first().click();
  await page.waitForTimeout(300);
  const found = await frame.evaluate(() => ({
    ran: 'pwned' in window,
    markup: [...document.querySelectorAll('main *, .b-nav *')].filter(e => /^(IMG|SCRIPT|IFRAME|SVG|STYLE)$/i.test(e.tagName) || [...e.attributes].some(a => a.name.startsWith('on'))
      || (e.tagName === 'A' && !e.getAttribute('href')!.startsWith('https://'))).map(e => e.outerHTML.slice(0, 100)),
    text: document.querySelector('main')!.textContent!,
  }));
  if (found.ran) errs.push(`${name}: the brief's text ran code (window.pwned is set)`);
  if (found.markup.length) errs.push(`${name}: the brief's text became markup: ${found.markup.join(' | ')}`);
  for (const s of ['<img src=x onerror=window.pwned=1>', '<script>window.pwned=1</script>', '[x](javascript:window.pwned=1)', '[x](http://example.org/)'])
    if (!found.text.includes(s)) errs.push(`${name}: ${s} doesn't show as text`);
  const w = await sideways(frame, name, errs);
  await shoot(page, frame, `hostile-${width}`);
  console.log(`${name}: ran code: ${found.ran}; markup from text: ${found.markup.length}; width ${w}`);
  await page.close();
}

// Partly broken: the note comes first and names the section in the brief's language, never the
// validator's words; the contents has only the sections shown, and the last one works and is kept.
for (const [file, lead, item] of [
  ['broken-block-brief', 'O parte din text avea o problemă și lipsește:', 'Prețul de cumpărare: o parte din conținut'],
  ['broken-tab-brief', 'Some of this brief had a problem and is left out:', 'The size of the frame: some of its content'],
  ['empty-section-brief', 'Some of this brief had a problem and is left out:', 'What upkeep costs: the whole section'],
]) for (const width of [PHONE, DESKTOP]) for (const dark of [false, true]) {
  const name = `${file} ${width}px ${dark ? 'dark' : 'light'}`, result = renderBrief(await loadDeck(`${file}.json`));
  const { page, frame } = await open(result, name, width, dark, { storage: true });
  const seen = (f: Frame) => f.evaluate(() => ({
    first: document.querySelector('main')!.firstElementChild!.className,
    note: [...document.querySelectorAll('.left-out p, .left-out li')].map(e => e.textContent!.trim()),
    entries: [...document.querySelectorAll<HTMLElement>('[data-sec]')].map(e => e.dataset.sec),
    sections: [...document.querySelectorAll('.b-sec')].map(e => e.id),
    text: `${document.body.innerText}`,
  }));
  const got = await seen(frame);
  if (got.first !== 'left-out') errs.push(`${name}: the first thing in the brief is "${got.first}", not the note`);
  if (JSON.stringify(got.note) !== JSON.stringify([lead, item])) errs.push(`${name}: the note says ${JSON.stringify(got.note)}`);
  if (JSON.stringify(got.entries) !== JSON.stringify(got.sections) || got.sections.length !== 4) errs.push(`${name}: the contents has ${got.entries.join(', ')} for ${got.sections.join(', ')}`);
  if (/part \d, section|block \d|isn't a|give one per|`/.test(got.text)) errs.push(`${name}: the validator's words show`);
  if (file === 'broken-tab-brief') {
    const tabs = () => frame.evaluate(() => [...document.querySelectorAll('[role="tab"], [role="tabpanel"]:not([hidden]) > *')].map(e => e.textContent!.trim()).join(' / '));
    const drawn = await tabs();
    await frame.locator('[role="tab"]').nth(1).click();
    const second = await tabs();
    if (drawn !== 'Step-through / Diamond / Easy to get on with a full bag. / Stand over it.' || second !== 'Step-through / Diamond / Lighter and stiffer.') errs.push(`${name}: the tabs show "${drawn}", then "${second}"`);
    await frame.locator('[role="tab"]').first().click();
  }
  const w = await sideways(frame, name, errs), { lowest, low } = await contrast(frame);
  if (low.length) errs.push(`${name}: hard to read: ${low.join(', ')}`);
  await page.screenshot({ path: `${shots}/${file}-${width}-${dark ? 'dark' : 'light'}.png`, clip: { x: 0, y: 0, width, height: width < 640 ? 520 : 600 } });
  const target = got.sections[1].slice(4);
  if (width < 640) await frame.locator('.b-open').click();
  await frame.locator(`[data-sec="sec-${target}"]`).click();
  const chosen = await contents(frame);
  if (chosen.focus !== `sec-${target}`) errs.push(`${name}: the entry for ${target} went to "${chosen.focus}"`);
  const back = await open(result, name, width, dark, { storage: true, again: page });
  await page.waitForTimeout(120);
  const again = await contents(back.frame);
  if (again.marked !== chosen.marked || again.top !== chosen.top) errs.push(`${name}: reopened at ${again.marked} (${again.top}px), not ${chosen.marked} (${chosen.top}px)`);
  console.log(`${name}: note "${got.note.join(' / ')}"; ${got.entries.length} contents entries for ${got.sections.length} sections; ${target} at ${chosen.top}px, reopened at ${again.top}px; width ${w}; lowest contrast ${lowest}`);
  await page.close();
}

// The hero in reading order, nothing overlapping, and on a phone the whole answer on the first screen
// (520px), with a long title and a long answer.
const LONG = {
  title: 'Should we rent out the flat for a year while we work abroad, or leave it standing empty?',
  answer: 'Yes, rent it out for the year, if an agent looks after it and the contract ends a month before you are back. The rent covers the loan and the upkeep, and a flat that stands empty costs more each month than the agent asks for.',
};
for (const width of [PHONE, DESKTOP]) {
  const name = `hero ${width}px`, brief = await loadDeck('quick-brief.json');
  brief.hero = { ...brief.hero, title: LONG.title, answer: { ...brief.hero.answer, text: LONG.answer } };
  const { page, frame } = await open(renderBrief(brief), name, width);
  const parts = await frame.$$eval('.b-kicker, .b-hero h1, .b-answer, .ans-t, .b-hero .lead, .b-want, .b-disc', x => x.map(e => ({ what: e.className || 'title', top: e.getBoundingClientRect().top, bottom: Math.round(e.getBoundingClientRect().bottom) })));
  const order = parts.toSorted((a, b) => a.top - b.top).map(p => p.what).join(', '), end = parts.find(p => p.what === 'ans-t')!.bottom;
  if (order !== 'b-kicker, title, b-answer, ans-t, lead, b-want, b-disc') errs.push(`${name}: from the top: ${order}`);
  if (width === PHONE && end > 520) errs.push(`${name}: the answer's text ends at ${end}px, under the first 520px`);
  const { hits } = await overlaps(frame);
  if (hits.length) errs.push(`${name}: overlapping: ${hits.join('; ')}`);
  await page.screenshot({ path: `${shots}/hero-${width}.png`, clip: { x: 0, y: 0, width, height: width < 640 ? 520 : 600 } });
  console.log(`${name}: a title of ${LONG.title.length} characters and an answer of ${LONG.answer.length}; ${parts.map(p => `${p.what} to ${p.bottom}px`).join(', ')}`);
  await page.close();
}

// A broken frame shows a short note, not a brief.
{
  const { page, frame } = await openInHost(browser, PLAYER_HTML, renderBrief(await loadDeck('broken-frame-brief.json')), 'broken', errs, { width: PHONE });
  await frame.waitForFunction(() => /had problems/.test(document.getElementById('main')?.textContent ?? ''), null, { timeout: 10_000 }).catch(() => {});
  const note = (await frame.locator('#main').innerText()).trim();
  if (!/^This brief had problems/.test(note)) errs.push(`broken: the note reads "${note}"`);
  console.log(`broken: note "${note}"`);
  await page.close();
}

await browser.close();
if (errs.length) {
  console.error(`brief check failed:\n- ${errs.join('\n- ')}`);
  process.exit(1);
}
console.log(`brief check passed; screenshots in ${shots}`);
