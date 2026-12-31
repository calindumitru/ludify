// Shows a brief: on its own in the deck's page, with its language and title and the deck's bar and buttons
// put away, or under the Brief tab beside a deck (both.ts). The brief is drawn into main with its contents beside it, links opened the way the deck
// opens them, and what the reader presses. A chat grows a message to fit its content, so main is a
// scrolling area of a fixed height (brief.css): that is what lets the contents stay in view.
import { readAloud } from './aloud.ts';
import { briefHtml, contentsHtml, doneText, resultText } from './brief.ts';
import { marker, placeKey, readAnswers, readPlace, saveAnswers, savePlace } from './contents.ts';
import { fitVisuals } from './fit-visuals.ts';
import { formatValue } from './format.ts';
import { calculator } from './formula.ts';
import { openLink } from './links.ts';
import { deckLang, mergeBriefUi, type BriefUi } from './ui.ts';
import type { Brief } from './validate-brief.ts';

// "Show numbers" swaps a visual for its table. A tap on an option of the score grid, anywhere on its
// row, opens its why, points and source and closes the one that was open; a second tap closes it.
function pressVisual(target: Element): void {
  const swap = target.closest('.b-swap');
  if (swap) {
    const fig = swap.closest('.b-fig')!;
    swap.setAttribute('aria-pressed', String(fig.classList.toggle('nums')));
    fitVisuals(fig); // the page may have a new width since the drawing was last on show
  }
  const row = target.closest('.b-cmp tbody tr');
  if (!row) return;
  const box = row.closest('.b-cmp')!, buttons = [...box.querySelectorAll('tbody button')], more = box.querySelectorAll<HTMLElement>('.cmp-more');
  buttons.forEach((b, i) => {
    const open = row.contains(b) && b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    more[i].hidden = !open;
  });
}

// Tabs: a press opens one and closes the rest. The arrow keys, Home and End go between them, and only
// the open one is in the Tab order.
export function pressTab(target: Element): void {
  const pressed = target.closest<HTMLElement>('[role="tab"]');
  if (!pressed) return;
  for (const tab of pressed.parentElement!.querySelectorAll<HTMLElement>('[role="tab"]')) {
    const open = tab === pressed;
    tab.setAttribute('aria-selected', String(open));
    tab.tabIndex = open ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls')!)!;
    panel.hidden = !open;
    if (open) fitVisuals(panel);
  }
}

export function moveTab(e: KeyboardEvent): void {
  const tab = (e.target as Element).closest('[role="tab"]');
  if (!tab || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
  const tabs = [...tab.parentElement!.querySelectorAll<HTMLElement>('[role="tab"]')], i = tabs.indexOf(tab as HTMLElement);
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: -1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  const next = tabs.at(to % tabs.length)!;
  next.focus();
  next.click();
}

// Copy puts a plan's text on the clipboard. A host can block that; then the text is selected, for the
// reader to copy, and the line under the button says so.
async function pressCopy(target: Element, ui: BriefUi): Promise<void> {
  const box = target.closest('button')?.closest('.plan-copy');
  if (!box) return;
  const said = box.querySelector('[role="status"]')!, text = box.querySelector('.copy-t')!;
  said.textContent = ''; // so a second press is announced too
  try {
    await navigator.clipboard.writeText(text.textContent!);
    said.textContent = ui.plan.copied;
  } catch {
    getSelection()!.selectAllChildren(text);
    said.textContent = ui.plan.copyBlocked;
  }
}

// The sliders and the ticks: puts back the kept ones, works the results out as a slider moves, and
// keeps every change.
function answers(main: HTMLElement, key: string, ui: BriefUi): void {
  const all = (sel: string, within: Element = main) => [...within.querySelectorAll<HTMLInputElement>(sel)];
  const ticks = all('input[type="checkbox"]'), sliders = all('input[type="range"]'), kept = readAnswers(key);
  ticks.forEach((t, i) => { t.checked = kept.ticks[i] ?? false; });
  sliders.forEach((s, i) => { if (Number.isFinite(kept.values[i])) s.value = String(kept.values[i]); });

  const work = new Map([...main.querySelectorAll('.b-calc')].map(box => {
    const outputs = [...box.querySelectorAll('output')], inputs = all('input', box);
    const results = calculator(outputs.map(o => ({ id: o.dataset.id!, f: o.dataset.f! })));
    return [box, () => {
      for (const i of inputs) {
        const text = formatValue(i.dataset.fmt, i.valueAsNumber);
        i.closest('.calc-in')!.querySelector('b')!.textContent = text;
        i.setAttribute('aria-valuetext', text);
      }
      results(new Map(inputs.map(i => [i.dataset.id!, i.valueAsNumber]))).forEach((x, n) => { outputs[n].textContent = resultText(outputs[n].dataset.fmt!, x); });
    }];
  }));
  if (kept.values.length) for (const run of work.values()) run();
  const plan = main.querySelector('.b-plan'), steps = plan ? all('input', plan) : [];
  const count = () => { if (plan) plan.querySelector('.plan-n')!.textContent = doneText(ui, steps.filter(s => s.checked).length, steps.length); };
  count();
  const keep = () => saveAnswers(key, { ticks: ticks.map(t => t.checked), values: sliders.map(s => s.valueAsNumber) });

  main.addEventListener('input', e => work.get((e.target as Element).closest('.b-calc')!)?.());
  main.addEventListener('change', () => { count(); keep(); });
  main.addEventListener('click', e => {
    const preset = (e.target as Element).closest<HTMLElement>('.calc-pre button');
    if (!preset) return;
    preset.closest('.calc-in')!.querySelector('input')!.value = preset.dataset.v!;
    work.get(preset.closest('.b-calc')!)!();
    keep();
  });
}

export function showBrief(brief: Brief): void {
  document.documentElement.lang = deckLang(brief.lang);
  document.body.classList.add('brief');
  for (const chrome of document.querySelectorAll<HTMLElement>('.bar, #nav')) chrome.hidden = true;
  const main = document.getElementById('main')!;
  drawBrief(brief, document.body, main);
  document.title = main.querySelector('h1')!.textContent!;
}

/** What the page around a brief can do with it: go to a section by its id, and stop reading aloud. */
export type BriefPage = { goTo(id: string): void; stop(): void };

/** Draws the brief into `main`, which `root` holds; `root` has the class `brief` and is on show, because the
 * saved place needs its measures. */
export function drawBrief(brief: Brief, root: HTMLElement, main: HTMLElement): BriefPage {
  const ui = mergeBriefUi(brief.ui);
  main.innerHTML = briefHtml(brief);
  root.addEventListener('click', e => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (a) openLink(e, a);
    else {
      pressVisual(e.target as Element);
      pressTab(e.target as Element);
      void pressCopy(e.target as Element, ui);
    }
  });
  main.addEventListener('keydown', moveTab);
  scrollTo(0, 0);
  const key = placeKey(brief.parts);
  answers(main, key, ui); // before the place, because the numbers can change how tall the text is
  fitVisuals(main); // so can the labels
  const stop = readAloud(main, deckLang(brief.lang), ui);
  return { goTo: sideContents(key, brief, main), stop };
}

// The contents beside main: marks the section being read, goes to a chosen one, and keeps the place.
// Returns the way to a section, by its id. Out of sight, main has no measures, so nothing moves the place then.
function sideContents(key: string, brief: Brief, main: HTMLElement): (id: string) => void {
  const nav = document.createElement('nav');
  nav.className = 'b-nav';
  nav.innerHTML = contentsHtml(brief);
  main.before(nav);
  // main scrolls, so it takes the keyboard's scroll keys, and a name for whoever lands on it.
  main.tabIndex = 0;
  main.setAttribute('aria-label', main.querySelector('h1')!.textContent!);
  const opener = nav.querySelector<HTMLElement>('.b-open')!, toc = nav.querySelector<HTMLElement>('.b-toc')!;
  nav.setAttribute('aria-label', opener.querySelector('span')!.textContent!);
  const entries = [...toc.querySelectorAll<HTMLElement>('[data-sec]')];
  const sections = [...main.querySelectorAll<HTMLElement>('.b-sec')];
  const mark = marker();
  // The button to the next section, named after it; gone on the last one.
  const next = document.createElement('button'), nextWord = mergeBriefUi(brief.ui).next;
  next.type = 'button';
  next.className = 'b-next';
  main.after(next);
  const startOf = (e: HTMLElement) => e.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;

  // Marks entry i; the opening (-1) shows the first, which is where the reader is heading.
  let marked = -2;
  function show(i: number) {
    if (i === marked) return;
    marked = i;
    const entry = entries[Math.max(i, 0)];
    for (const e of entries) e.removeAttribute('aria-current');
    entry.setAttribute('aria-current', 'true');
    opener.querySelector('b')!.textContent = entry.textContent;
    opener.style.setProperty('--wc', entry.closest<HTMLElement>('.b-toc > li')!.style.getPropertyValue('--wc'));
    const after = entries[i + 1];
    next.hidden = !after;
    if (after) next.replaceChildren(Object.assign(document.createElement('small'), { textContent: nextWord }), ` ${after.textContent} ↓`);
    reveal();
  }
  // Keeps the marked entry in view in a list taller than its column, without scrolling the chat.
  function reveal() {
    const e = entries[Math.max(marked, 0)].getBoundingClientRect(), box = toc.getBoundingClientRect();
    if (e.top < box.top) toc.scrollTop -= box.top - e.top + 40;
    else if (e.bottom > box.bottom) toc.scrollTop += e.bottom - box.bottom + 40;
  }
  // The reader's place: the block at the top of the area and how much of it is above. When the area changes
  // size the browser may move the text, so go back there; the marked section stays until the reader scrolls.
  const blocks = [...main.querySelectorAll<HTMLElement>('.b-sec, .b-sec > :not(.b-say)')];
  let place = { block: main, part: 0 }, size = '';
  const measures = () => `${main.clientWidth} ${main.clientHeight}`;
  const remember = () => {
    const block = blocks.findLast(b => b.offsetHeight && startOf(b) <= main.scrollTop + 1);
    place = block ? { block, part: (main.scrollTop - startOf(block)) / block.offsetHeight } : { block: main, part: main.scrollTop };
  };
  const stay = () => {
    const { block, part } = place;
    main.scrollTop = block === main ? part : startOf(block) + part * block.offsetHeight;
    mark.choose(marked, spot());
    reveal();
  };
  const spot = () => ({ top: main.scrollTop, max: main.scrollHeight - main.clientHeight });
  function goTo(i: number) {
    main.scrollTop = startOf(sections[i]);
    mark.choose(i, spot());
    place = { block: sections[i], part: 0 };
    show(i);
  }
  const keep = () => savePlace(key, marked < 0 ? '' : entries[marked].dataset.sec!.slice(4));
  const open = (on: boolean) => {
    nav.classList.toggle('open', on);
    opener.setAttribute('aria-expanded', String(on));
    if (on) reveal();
  };

  main.addEventListener('scroll', () => {
    if (!main.clientWidth || measures() !== size) return; // a new size: `sizes` below puts the place back
    const was = marked;
    show(mark.moved({ ...spot(), tops: sections.map(startOf) }));
    if (mark.chosen() === null) remember(); // the reader scrolled, not the page
    if (marked !== was) keep();
  }, { passive: true });
  // A control can shorten the text, and the area then stands at its end without the reader going
  // there; so the section being read counts as chosen, before the control does anything.
  const hold = (e: Event) => {
    if (marked >= 0 && mark.chosen() === null && (e.target as Element).closest('button, input, summary')) mark.choose(marked, spot());
  };
  for (const act of ['click', 'input']) main.addEventListener(act, hold, true);
  // To section i, for the mouse and for the keyboard, whose place moves to its title.
  function jump(i: number) {
    goTo(i);
    keep();
    const title = sections[i].querySelector('h3')!;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }
  main.addEventListener('click', e => {
    const to = (e.target as Element).closest<HTMLElement>('[data-to]'), i = sections.findIndex(s => s.id === to?.dataset.to);
    if (i >= 0) jump(i);
  });
  next.addEventListener('click', () => jump(marked + 1));
  opener.addEventListener('click', () => open(!nav.classList.contains('open')));
  toc.addEventListener('click', e => {
    const i = entries.indexOf((e.target as Element).closest<HTMLElement>('[data-sec]')!);
    if (i < 0) return;
    open(false);
    jump(i);
  });
  // On a phone the open list covers the text: Escape, a tap outside or tabbing out closes it.
  nav.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !nav.classList.contains('open')) return;
    open(false);
    opener.focus();
  });
  nav.addEventListener('focusout', e => { if (e.relatedTarget && !nav.contains(e.relatedTarget as Node)) open(false); });
  document.addEventListener('pointerdown', e => { if (!nav.contains(e.target as Node)) open(false); });

  // Back to the saved place, which counts as chosen: it holds until the reader scrolls. A new size
  // or the fonts arriving moves the text, so go back to the place; sources opening or closing leave it be.
  const saved = readPlace(key), at = entries.findIndex(e => saved && e.dataset.sec === `sec-${saved}`);
  if (at < 0) show(-1);
  else goTo(at);
  size = measures();
  const sizes = new ResizeObserver(() => {
    if (!main.clientWidth) return;
    if (measures() !== size) { size = measures(); fitVisuals(main); stay(); }
    else mark.settle(spot());
  });
  for (const e of [main, ...main.children]) sizes.observe(e);
  void document.fonts.ready.then(() => {
    if (main.clientWidth) { fitVisuals(main); stay(); }
    else size = ''; // fitted when it is back on show
  });
  return id => {
    const i = sections.findIndex(s => s.id === `sec-${id}`);
    if (i >= 0) jump(i);
  };
}
