// Shows a deck and its brief from one ludify_render call in the deck player inside the stand-in host, at
// phone and desktop width, light and dark, in English and Romanian: a card opens its section by keyboard, the
// bar leads back to the card with a half-made answer kept, keys and swipes in the brief leave the deck
// alone, a switch of tabs stops the reading aloud, the brief's decisions open the decision world, Send to
// chat posts only the picks, and reopening the chat keeps the deck's progress and the brief's place. Then a
// link to a section the brief lost, a brief that can't be shown, a deck with no decisions, and hostile text.
// Screenshots: dist/shots/both/. Usage: node scripts/both-check.ts   (run `npm run build` first)
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_UI, fill } from '@ludify/deck/ui';
import { chromium, type Frame } from 'playwright';
import { loadBoth, loadDeck } from './render-checks.ts';
import { openInHost, sideways, type Opts } from './stand-in.ts';
import { renderCall } from '../src/server.ts';
import { PLAYER_HTML } from '../src/player.gen.ts';

const shots = fileURLToPath(new URL('../dist/shots/both', import.meta.url));
await mkdir(shots, { recursive: true });
const errs: string[] = [];
const browser = await chromium.launch();
const PHONE = 375, DESKTOP = 1024;

const open = async (result: unknown, name: string, width: number, more: Partial<Opts> = {}) => {
  const opened = await openInHost(browser, PLAYER_HTML, result, name, errs, { width, height: 1400, box: { follow: true }, ...more });
  await opened.frame.waitForSelector('.world', { timeout: 10_000 }).catch(() => errs.push(`${name}: no deck shown`));
  return opened;
};

// What the reader sees now: the tab in front, the bar back, where the deck and the brief stand.
const state = (frame: Frame) => frame.evaluate(() => {
  const seen = (s: string) => document.querySelector(s)?.checkVisibility() ?? false;
  const main = document.querySelector('#brief-view main')!, focus = document.activeElement!;
  const at = document.querySelector('#brief-view [aria-current]') as HTMLElement | null;
  const sec = at && document.getElementById(at.dataset.sec!);
  return {
    tab: [...document.querySelectorAll('.both-tabs [aria-selected="true"]')].map(e => e.textContent).join('+'),
    deck: seen('#main'), brief: seen('#brief-view main'), back: seen('.to-card') ? document.querySelector('.to-card')!.textContent : null,
    card: document.querySelector('.where .w')?.textContent ?? null, section: at?.dataset.sec ?? null,
    off: sec ? Math.round(sec.getBoundingClientRect().top - main.getBoundingClientRect().top) : null, top: Math.round(main.scrollTop),
    focus: focus.closest('.b-sec')?.id || focus.className || focus.id || focus.tagName,
  };
});

for (const [file, words] of [['quick', false], ['ro', true]] as const) for (const width of [PHONE, DESKTOP]) for (const dark of [false, true]) {
  const name = `both ${file} ${width}px ${dark ? 'dark' : 'light'}`, shot = `${shots}/${file}-${width}-${dark ? 'dark' : 'light'}`;
  const { deck, brief } = await loadBoth(file), ui = { ...DEFAULT_UI, ...deck.ui }, result = await renderCall({ deck, brief });
  const bad = (what: string) => errs.push(`${name}: ${what}`);
  const { page, frame } = await open(result, name, width, { dark, storage: true });
  const want = async (after: string, expected: Partial<Awaited<ReturnType<typeof state>>>) => {
    await page.waitForTimeout(80);
    const got = await state(frame);
    for (const [k, v] of Object.entries(expected)) if (got[k as keyof typeof got] !== v) bad(`${after}: ${k} is ${JSON.stringify(got[k as keyof typeof got])}, not ${JSON.stringify(v)}`);
    return got;
  };
  await frame.evaluate(() => {
    const log = { said: 0, cancels: 0 };
    Object.assign(window, { log });
    speechSynthesis.speak = () => { log.said++; };
    speechSynthesis.cancel = () => { log.said = 0; log.cancels++; }; // and tells nobody, as some browsers do
  });
  const saying = () => frame.evaluate(() => (window as unknown as { log: { said: number } }).log.said);
  await want('opened', { tab: ui.deckTab, deck: true, brief: false, back: null });
  await page.screenshot({ path: `${shot}-map.png` });

  // A card with a half-made answer: the slider moved (English), or two items placed (Romanian).
  const [c, id] = file === 'quick' ? [2, 'kinds'] : [3, 'etape'], h = deck.worlds[0].cards[c].h;
  const short = brief.parts.flatMap((p: { sections: { id: string; short: string }[] }) => p.sections).find((s: { id: string }) => s.id === id).short;
  await frame.locator('.world').first().click();
  for (let i = 0; i < c; i++) {
    if (await frame.locator('[data-quiz]:enabled').count()) await frame.locator('[data-quiz="1"]').click();
    if (await frame.locator('[data-act="lock"]').count()) await frame.locator('[data-act="lock"]').click();
    await frame.locator('#next').click();
  }
  const half = async () => (file === 'quick' ? frame.locator('#gr').inputValue() : (await frame.locator('.chip .k').allTextContents()).join());
  if (file === 'quick') { await frame.locator('#gr').focus(); for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight'); }
  else for (const i of [1, 0]) await frame.locator(`[data-order="${i}"]`).click();
  const answer = await half(), card = (await state(frame)).card, link = frame.locator('.more-brief');
  if (await link.textContent() !== fill(ui.moreInBrief, { s: short })) bad(`the link reads "${await link.textContent()}"`);
  await sideways(frame, `${name}, card`, errs);
  await page.screenshot({ path: `${shot}-card.png` });
  await frame.locator('[data-act="speak"]').click();
  if (!await saying()) bad('the card is not read aloud');

  // To the section and back, by keyboard.
  await link.focus();
  await page.keyboard.press('Enter');
  const there = await want('the link', { tab: ui.briefTab, deck: false, brief: true, back: fill(ui.backToCard, { h }), section: `sec-${id}`, focus: `sec-${id}` });
  if (await saying()) bad('the card is still read aloud in the brief');
  if (Math.abs(there.off!) > 1 && !await frame.evaluate(() => { const m = document.querySelector('#brief-view main')!; return m.scrollTop >= m.scrollHeight - m.clientHeight - 1; })) bad(`the section starts ${there.off}px from the top`);
  await sideways(frame, `${name}, brief`, errs);
  const size = await frame.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect(), main = document.querySelector('#brief-view main')!;
    return { tabs: box('.both-tabs [role="tab"]').height, back: box('.to-card button').height, area: main.clientHeight, all: document.body.getBoundingClientRect().height, wide: main.scrollWidth - main.clientWidth };
  });
  if (size.tabs < 44 || size.back < 44) bad(`the tabs are ${size.tabs}px tall, the bar ${size.back}px`);
  if (size.wide > 0) bad(`the brief scrolls ${size.wide}px sideways`);
  await page.waitForTimeout(100);
  const asked = await page.evaluate(() => window.asked);
  if (Math.abs(asked - size.all) > 2) bad(`the page asked for ${asked}px and fills ${size.all}px`);
  await page.screenshot({ path: `${shot}-section.png` });

  // A link in the brief opens once, and keys and swipes there are not for the deck.
  await frame.locator(`#sec-${id} .b-src summary`).click();
  await frame.locator(`#sec-${id} .b-src a`).first().click();
  await page.waitForFunction(() => window.opened.length > 0, null, { timeout: 5000 }).catch(() => {});
  if (await page.evaluate(() => window.opened.length) !== 1) bad(`a link opened ${await page.evaluate(() => window.opened.length)} times`);
  await frame.locator('#brief-view main').focus();
  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowLeft', '1']) await page.keyboard.press(key);
  await frame.evaluate(() => {
    for (const [type, clientX] of [['pointerdown', 300], ['pointerup', 100]] as const)
      document.querySelector('#brief-view main')!.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX, clientY: 200 }));
  });
  const say = frame.locator(`#sec-${id} .b-say`);
  await say.click();
  if (!await saying() || await say.getAttribute('aria-pressed') !== 'true') bad('the section is not read aloud');
  await frame.locator('.to-card button').focus();
  await page.keyboard.press('Enter');
  await want('the bar back', { tab: ui.deckTab, deck: true, brief: false, card, focus: 'more-brief' });
  if (await saying() || await say.getAttribute('aria-pressed') !== 'false') bad('the section is still read aloud on the deck');
  if (await half() !== answer) bad(`the half-made answer went from ${answer} to ${await half()}`);

  // Between the tabs with the arrow keys: no bar, the card stays, and so does the place in the brief.
  await frame.locator('.both-tabs [role="tab"]').first().focus();
  await page.keyboard.press('ArrowRight');
  await want('ArrowRight on the tabs', { tab: ui.briefTab, brief: true, back: null, section: `sec-${id}` });
  await frame.locator('#brief-view main').evaluate(m => { m.scrollTop = 150; });
  await page.waitForTimeout(80);
  const read = await state(frame);
  await say.evaluate(b => (b as HTMLElement).click());
  await page.keyboard.press('ArrowLeft');
  await want('ArrowLeft on the tabs', { tab: ui.deckTab, deck: true, card });
  if (await saying()) bad('the section is still read aloud after the arrow key');
  await page.keyboard.press('ArrowRight');
  await want('and back again', { top: read.top, section: read.section! });

  // The brief's decisions open the decision world; its summary sends only the picks.
  const button = frame.locator('#sec-decisions .to-picks');
  if (await button.textContent() !== fill(ui.toPicks, { w: deck.worlds[1].title })) bad(`the button reads "${await button.textContent()}"`);
  await button.scrollIntoViewIfNeeded();
  await page.waitForTimeout(80);
  const place = (await state(frame)).section;
  await page.screenshot({ path: `${shot}-decisions.png` });
  await button.click();
  await want('the decisions button', { tab: ui.deckTab, deck: true, back: null, card: `${deck.worlds[1].title} · 1/${deck.worlds[1].cards.length}`, focus: 'card ' });
  for (let i = 0; i < 2; i++) { await frame.locator('[data-decide="0"]').click(); await frame.locator('#next').click(); }
  if (await frame.locator('[data-act="brief"]').count()) bad('Write the brief shows with the brief already there');
  await frame.locator('[data-act="send"]').click();
  await page.waitForFunction(() => window.messages.length > 0, null, { timeout: 5000 }).catch(() => {});
  const picks = [ui.picksIntro, ...deck.worlds[1].cards.slice(0, 2).map((x: { short: string; opts: string[] }) => `- ${x.short}: ${x.opts[0]}`)].join('\n');
  const messages = await page.evaluate(() => window.messages);
  if (JSON.stringify(messages) !== JSON.stringify([{ role: 'user', content: [{ type: 'text', text: picks }] }])) bad(`Send to chat gave the host ${JSON.stringify(messages)}`);
  const text = await frame.evaluate(() => [...document.querySelectorAll('.both-tabs, .to-card, .more-brief, .to-picks')].map(e => e.textContent).join('\n'));
  if (words) for (const s of ['Deck', 'More in', 'Back to', 'Make your']) if (text.includes(s)) bad(`English shows: "${s}"`);

  // Reopened: the deck's progress, and the brief at its place.
  const left = await frame.locator('#left').textContent();
  const reopened = await open(result, name, width, { dark, storage: true, again: page });
  const got = [await reopened.frame.locator('#left').textContent(), await reopened.frame.locator('[data-act="resume"]').count()];
  if (got[0] !== left || !got[1]) bad(`reopened, the deck says ${JSON.stringify(got)}, not "${left}" with a way to resume`);
  await reopened.frame.locator('.both-tabs [role="tab"]').nth(1).click();
  await page.waitForTimeout(80);
  const again = await state(reopened.frame);
  if (again.section !== place) bad(`reopened, the brief is at ${again.section}, not ${place}`);
  console.log(`${name}: "${short}" and back, answer ${answer} kept; section ${there.off}px from the top; tabs ${size.tabs}px, bar ${size.back}px, reading area ${size.area}px, message ${asked}px; reopened at "${left}" and ${again.section}`);
  await page.close();
}

// A card whose section the brief lost keeps its place in the deck, without a link; the others have theirs.
{
  const { deck, brief } = await loadBoth('quick');
  brief.parts[0].sections[1].blocks = [{ type: 'panels' }];
  const { page, frame } = await open(await renderCall({ deck, brief }), 'lost section', PHONE);
  await frame.locator('.world').first().click();
  const first = await frame.locator('.more-brief').count();
  await frame.locator('#next').click();
  const second = await frame.locator('.more-brief').count(), card = await frame.locator('.where .w').textContent();
  await frame.locator('.both-tabs [role="tab"]').nth(1).click();
  const note = await frame.locator('#brief-view .left-out li').count();
  if (first !== 1 || second !== 0 || !card!.endsWith('2/5') || note !== 1) errs.push(`lost section: links ${first}, ${second} on "${card}"; ${note} named in the note`);
  console.log(`lost section: links on the first two cards ${first}, ${second}, on "${card}"; the brief's note names ${note}`);
  await page.close();
}

// No brief to show: the deck as it is alone, with Write the brief.
{
  const { deck, brief } = await loadBoth('quick');
  delete brief.hero.disclaimer;
  const { page, frame } = await open(await renderCall({ deck, brief }), 'no brief', PHONE);
  const tabs = await frame.locator('.both-tabs').count();
  await frame.locator('.world').first().click();
  const links = await frame.locator('.more-brief').count();
  await frame.locator('.home-btn').click();
  await frame.locator('.world').nth(1).click();
  for (let i = 0; i < 2; i++) { await frame.locator('[data-decide="0"]').click(); await frame.locator('#next').click(); }
  const write = await frame.locator('[data-act="brief"]').count();
  if (tabs || links || write !== 1) errs.push(`no brief: ${tabs} tabs, ${links} links, ${write} Write the brief`);
  console.log(`no brief: ${tabs} tabs, ${links} links, Write the brief shown: ${write === 1}`);
  await page.close();
}

// A deck that ends on a Check-yourself world has no picks, so the brief's decisions lead nowhere.
{
  const { page, frame } = await open(await renderCall({ deck: await loadDeck('learn-deck.json'), brief: await loadDeck('ro-brief.json') }), 'no decisions', PHONE);
  await frame.locator('.both-tabs [role="tab"]').nth(1).click();
  const buttons = await frame.locator('.to-picks').count();
  if (buttons || !await frame.locator('#sec-decisions').count()) errs.push(`no decisions: ${buttons} buttons to a decision world`);
  console.log(`no decisions: ${buttons} buttons to a decision world`);
  await page.close();
}

// Hostile text in every field, past the validator.
{
  const deck = await loadDeck('hostile-deck.json'), brief = await loadDeck('hostile-brief.json');
  const target = brief.parts[0].sections[0];
  for (const w of deck.worlds) for (const c of w.cards) c.brief = target.id;
  const { page, frame } = await open({ content: [], _meta: { deck, brief } }, 'hostile', PHONE);
  await frame.locator('.world').first().click();
  await frame.locator('.more-brief').click();
  await page.waitForTimeout(300);
  const found = await frame.evaluate(() => ({ ran: 'pwned' in window, markup: document.querySelectorAll('.both-tabs *:not([role="tab"]), .to-card button *, .more-brief *, .to-picks *').length, back: document.querySelector('.to-card')!.textContent! }));
  if (found.ran || found.markup || !found.back.includes('<img src=x')) errs.push(`hostile: ${JSON.stringify(found)}`);
  await sideways(frame, 'hostile', errs);
  console.log(`hostile: ran code: ${found.ran}; markup from text: ${found.markup}`);
  await page.close();
}

await browser.close();
if (errs.length) {
  console.error(`both check failed:\n- ${errs.join('\n- ')}`);
  process.exit(1);
}
console.log(`both check passed; screenshots in ${shots}`);
