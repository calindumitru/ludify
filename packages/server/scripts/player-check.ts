// Plays ludify_render's result in the deck player inside a stand-in host (scripts/fake-host.ts),
// in headless Chromium at phone width: the deck shows, a link goes through the host, Send to chat
// on the summary card posts the picks to the host as the user's message, a broken deck
// shows a short note, a partial deck (attempt 2) names its cards left out at the top, a deck that ends
// on a Check-yourself world posts the ticked threads, both endings stop on their summary card (at
// phone and desktop width), a deck without that card still ends on its recap screen, and nothing
// errors or scrolls sideways. Screenshots: dist/shots/player/.
// Usage: node scripts/player-check.ts   (run `npm run build` first)
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_UI, fill } from '@ludify/deck/ui';
import { chromium, type Frame } from 'playwright';
import { brokenDeck, loadDeck } from './render-checks.ts';
import { openInHost, sideways as measured } from './stand-in.ts';
import { render } from '../src/server.ts';
import { PLAYER_HTML } from '../src/player.gen.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const shots = here('../dist/shots/player');
await mkdir(shots, { recursive: true });

const WIDTH = 375;
const errs: string[] = [];
const browser = await chromium.launch();

const open = (result: unknown, name: string, width = WIDTH) => openInHost(browser, PLAYER_HTML, result, name, errs, { width });
const sideways = (frame: Frame, where: string) => measured(frame, where, errs);

// A valid deck plays.
const deck = await loadDeck('quick-deck.json');
const ok = await render(deck);
{
  const { page, frame, t0 } = await open(ok, 'valid');
  await frame.waitForSelector('.world', { timeout: 10_000 });
  const ms = Date.now() - t0;
  const worlds = await frame.locator('.world').count();
  const title = await frame.locator('h1').first().innerText();
  if (worlds !== deck.worlds.length) errs.push(`valid: ${worlds} world tiles, deck has ${deck.worlds.length}`);
  if (!title.includes(deck.ui.title)) errs.push(`valid: title "${title}" is not the deck's "${deck.ui.title}"`);
  const lang = await frame.$eval('html', el => el.lang);
  if (lang !== deck.lang) errs.push(`valid: page lang "${lang}", deck "${deck.lang}"`);
  const home = await sideways(frame, 'valid home');
  await page.screenshot({ path: `${shots}/home.png` });

  await frame.locator('.world').first().click();
  const link = frame.locator('main a[href^="https:"]').first();
  await link.waitFor();
  const href = await link.getAttribute('href');
  const card = await sideways(frame, 'valid first card');
  await page.screenshot({ path: `${shots}/card.png` });
  await link.click();
  await page.waitForFunction(() => window.opened.length > 0, null, { timeout: 5000 }).catch(() => {});
  const opened = await page.evaluate(() => window.opened);
  if (opened[0] !== href) errs.push(`valid: link ${href} did not go through the host (opened: ${JSON.stringify(opened)})`);
  console.log(`valid: ${worlds} worlds shown ${ms} ms after the host started; width home ${home}, card ${card}; link through host: ${opened[0] === href}`);

  // The decision world: pick the first option on each decision, then Send to chat on the summary
  // card posts the picks to the host as the user's message. This host sends it (it is not Claude),
  // so the note says it was sent.
  await frame.locator('[data-act="home"]').first().click();
  const di = deck.worlds.findIndex((w: { cards: { type: string }[] }) => w.cards.some(c => c.type === 'summary'));
  await frame.locator(`.world[data-world="${di}"]`).click();
  const want = ['My Ludify picks:'];
  for (const c of deck.worlds[di].cards as { type: string; short?: string; opts?: string[] }[]) {
    if (c.type === 'decide') { await frame.locator('[data-decide="0"]').click(); want.push(`- ${c.short}: ${c.opts![0]}`); }
    if (c.type === 'summary') break;
    await frame.locator('#next').click();
  }
  await frame.locator('[data-act="send"]').click();
  await page.waitForFunction(() => window.messages.length > 0, null, { timeout: 5000 }).catch(() => {});
  const messages = await page.evaluate(() => window.messages);
  const expected = { role: 'user', content: [{ type: 'text', text: want.join('\n') }] };
  if (JSON.stringify(messages) !== JSON.stringify([expected])) errs.push(`valid: Send to chat gave the host ${JSON.stringify(messages)}, expected ${JSON.stringify([expected])}`);
  await frame.waitForFunction(() => document.getElementById('sent')?.textContent, null, { timeout: 2000 }).catch(() => {});
  const note = await frame.locator('#sent').innerText();
  if (note !== 'Sent to the chat ✓') errs.push(`valid: the note after Send to chat reads "${note}"`);
  const summary = await sideways(frame, 'valid summary');
  await page.screenshot({ path: `${shots}/summary.png` });
  console.log(`valid: Send to chat gave the host ${JSON.stringify(messages[0])}; note "${note}"; width ${summary}`);
  await page.close();
}

// A broken deck shows a short note, not a deck.
{
  const bad = await render(await brokenDeck());
  const { page, frame } = await open(bad, 'invalid');
  await frame.waitForFunction(() => /had problems/.test(document.getElementById('main')?.textContent ?? ''), null, { timeout: 10_000 })
    .catch(() => errs.push('invalid: no note shown for a broken deck'));
  if (await frame.locator('.world').count()) errs.push('invalid: a broken deck showed worlds');
  await page.screenshot({ path: `${shots}/invalid.png` });
  console.log(`invalid: note "${(await frame.locator('#main').innerText()).trim()}"`);
  await page.close();
}

// Attempt 2 with broken cards: the valid cards play under a note naming each card left out.
{
  const input = await loadDeck('partial-deck.json');
  const partial = await render(input, 2);
  const skipped = (partial._meta as { deck: { skipped: unknown[] } }).deck.skipped;
  const { page, frame } = await open(partial, 'partial');
  await frame.waitForSelector('.world', { timeout: 10_000 });
  const noted = await frame.locator('main .left-out li').count();
  if (noted !== skipped.length) errs.push(`partial: the note names ${noted} cards, ${skipped.length} were left out`);
  const top = await frame.$eval('main > :first-child', el => el.className);
  if (top !== 'left-out') errs.push(`partial: the first thing on the map is "${top}", not the note`);
  const lead = (await frame.locator('main .left-out p').innerText()).trim();
  if (lead !== input.ui.skippedNote) errs.push(`partial: the note reads "${lead}", not the deck's "${input.ui.skippedNote}"`);
  // Each card left out: its heading, then the deck's own reason; the validator's English stays with the model.
  const items = (await frame.locator('main .left-out li').allInnerTexts()).map(t => t.trim());
  for (const [i, t] of items.entries()) {
    const want = `${input.worlds[0].cards[i].h}: ${input.ui.skippedWhy}`;
    if (t !== want) errs.push(`partial: note line ${i + 1} reads "${t}", not "${want}"`);
  }
  const width = await sideways(frame, 'partial home');
  await page.screenshot({ path: `${shots}/partial.png` });
  console.log(`partial: note at the top names ${noted} cards left out, in the deck's language ("${lead}" / ${items.map(t => `"${t}"`).join(' / ')}); width ${width}`);
  await page.close();
}

// A deck that ends on a Check-yourself world, one recall card broken on attempt 2: the rest plays,
// and Send to chat posts only the ticked threads.
{
  const input = await loadDeck('learn-deck.json');
  input.worlds[1].cards[0].right = 9;
  const { page, frame } = await open(await render(input, 2), 'learn');
  await frame.waitForSelector('.world', { timeout: 10_000 });
  const noted = await frame.locator('main .left-out li').count();
  if (noted !== 1) errs.push(`learn: the note names ${noted} cards, 1 was left out`);
  await frame.locator('.world[data-world="1"]').click();
  for (let i = 0; i < 3; i++) await frame.locator(`[data-order="${i}"]`).click();
  await frame.locator('#next').click();
  await frame.locator('[data-act="lock"]').click();
  await frame.locator('#next').click();
  const send = frame.locator('[data-act="send"]');
  if (!(await send.isDisabled())) errs.push('learn: Send to chat is on with no thread ticked');
  const { threads } = input.worlds[1].cards[3];
  // By keyboard: a ticked thread keeps the focus, so Tab goes on to the next one.
  await frame.locator('[data-thread="0"]').focus();
  for (const key of ['Space', 'Tab', 'Tab', 'Space']) await page.keyboard.press(key);
  await send.click();
  await page.waitForFunction(() => window.messages.length > 0, null, { timeout: 5000 }).catch(() => {});
  const messages = await page.evaluate(() => window.messages);
  const text = [input.ui.threadsIntro, `- ${threads[0]}`, `- ${threads[2]}`].join('\n');
  const expected = [{ role: 'user', content: [{ type: 'text', text }] }];
  if (JSON.stringify(messages) !== JSON.stringify(expected)) errs.push(`learn: Send to chat gave the host ${JSON.stringify(messages)}, expected ${JSON.stringify(expected)}`);
  const width = await sideways(frame, 'learn summary');
  await page.screenshot({ path: `${shots}/threads.png` });
  console.log(`learn: ${noted} broken recall card left out, the rest plays; Send to chat gave the host ${JSON.stringify(messages[0])}; width ${width}`);
  await page.close();
}

// The summary card ends the deck, on picks and on threads. Played first, it leads to the unfinished
// world, more quietly than Send to chat; once every world is done, nothing comes after it.
const answer = async (frame: Frame) => {
  if (await frame.locator('[data-quiz]:enabled').count()) await frame.locator('[data-quiz="0"]').click();
  for (let i = 0; await frame.locator('[data-order]:enabled').count(); i++) await frame.locator(`[data-order="${i}"]`).click();
  if (await frame.locator('[data-multi]:enabled').count()) { await frame.locator('[data-multi="0"]').click(); await frame.locator('[data-act="lock-multi"]').click(); }
  if (await frame.locator('[data-act="lock"]').count()) await frame.locator('[data-act="lock"]').click();
  if (await frame.locator('[data-decide]').count()) await frame.locator('[data-decide="0"]').click();
};
const playWorld = async (frame: Frame, w: number, cards: number) => {
  await frame.locator(`.world[data-world="${w}"]`).click();
  await playOn(frame, cards);
};
const playOn = async (frame: Frame, cards: number) => {
  for (let i = 0; i < cards; i++) { if (i) await frame.locator('#next').click(); await answer(frame); }
};
const swipeOn = (frame: Frame) => frame.evaluate(() => {
  const card = document.querySelector('.card')!;
  for (const [type, clientX] of [['pointerdown', 300], ['pointerup', 100]] as const)
    card.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX, clientY: 200 }));
});
const where = (frame: Frame) => frame.locator('.where .w').textContent();
const summaryCard = (frame: Frame) => frame.evaluate(() => {
  const next = document.getElementById('next')!, send = document.querySelector('main [data-act="send"]');
  const recap = document.querySelector('.card .recap'), bg = (el: Element) => getComputedStyle(el).backgroundColor;
  return {
    recap: [...document.querySelectorAll('.card .recap li')].map(li => li.textContent),
    title: recap?.previousElementSibling?.textContent,
    under: !!(send && recap && send.compareDocumentPosition(recap) & Node.DOCUMENT_POSITION_FOLLOWING),
    next: next.offsetParent ? next.textContent : null,
    quiet: bg(next) === bg(document.querySelector('.card')!) && !!send && bg(send) !== bg(next),
    ways: ['.nav [data-act="prev"]', '.home-btn'].filter(s => (document.querySelector(s) as HTMLElement).offsetParent).length,
  };
});
for (const [name, file] of [['picks', 'quick-deck.json'], ['threads', 'learn-deck.json']]) for (const width of [WIDTH, 1024]) {
  const at = `${name} ending, ${width}px`;
  const d = await loadDeck(file), [first, last] = d.worlds;
  const { page, frame } = await open(await render(d), at, width);
  await playWorld(frame, 1, last.cards.length);
  const want = { recap: last.recap, title: d.ui.recapTitle ?? DEFAULT_UI.recapTitle, under: true, next: fill(d.ui.nextWorld ?? DEFAULT_UI.nextWorld, { w: first.title }), quiet: true, ways: 2 };
  const early = await summaryCard(frame);
  if (JSON.stringify(early) !== JSON.stringify(want)) errs.push(`${at}, a world unfinished: ${JSON.stringify(early)}, expected ${JSON.stringify(want)}`);
  const wide = await sideways(frame, at);
  await page.screenshot({ path: `${shots}/ending-${name}-${width}-unfinished.png` });
  if (width === WIDTH) await swipeOn(frame); else await page.keyboard.press('ArrowRight');
  if (!(await where(frame))?.startsWith(first.title)) errs.push(`${at}: forward went to "${await where(frame)}", not "${first.title}"`);
  await playOn(frame, first.cards.length);
  await frame.locator('#next').click();
  if (await frame.locator('.recap li').count() !== first.recap.length) errs.push(`${at}: world 1 did not end on its recap screen`);
  await frame.locator('main [data-act="home"]').click();
  await playWorld(frame, 1, last.cards.length);
  const done = await summaryCard(frame);
  if (JSON.stringify(done) !== JSON.stringify({ ...want, next: null })) errs.push(`${at}, all done: ${JSON.stringify(done)}`);
  if (await frame.evaluate(() => document.activeElement?.id) !== 'card') errs.push(`${at}: the focus was lost with the forward button`);
  const before = await where(frame);
  await page.keyboard.press('ArrowRight');
  await swipeOn(frame);
  if (await where(frame).catch(() => null) !== before) errs.push(`${at}: forward left the last card of a finished deck`);
  await sideways(frame, `${at}, all done`);
  await page.screenshot({ path: `${shots}/ending-${name}-${width}-done.png` });
  console.log(`${at}: ${done.recap.length} recap points under Send to chat; forward "${early.next}", then ${JSON.stringify(done.next)}; width ${wide}`);
  await page.close();
}

// A partial deck whose summary card was left out ends on the recap screen, which leads to the map.
// The validator turns such a deck down today, so the player gets it directly.
{
  const d = await loadDeck('quick-deck.json');
  d.worlds[1].cards.pop();
  const { page, frame } = await open({ content: [], _meta: { deck: d } }, 'no summary');
  await playWorld(frame, 1, d.worlds[1].cards.length);
  await frame.locator('#next').click();
  const recap = await frame.locator('main .recap li').count();
  await frame.locator('main [data-act="home"]').click();
  const tiles = await frame.locator('.world').count();
  if (recap !== 1 || tiles !== 2) errs.push(`no summary: ${recap} recap points, then ${tiles} worlds on the map`);
  console.log(`no summary: the last world ends on its recap screen (${recap} point), then the map`);
  await page.close();
}

await browser.close();
if (errs.length) {
  console.error(`player check failed:\n- ${errs.join('\n- ')}`);
  process.exit(1);
}
console.log(`player check passed; screenshots in ${shots}`);
