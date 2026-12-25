// Shows a brief on its own in the deck's page: its language and title, the deck's bar and buttons
// put away, the brief drawn into main with its contents beside it, links opened the way the deck
// opens them, and the visuals' buttons. A chat grows a message to fit its content, so main is a
// scrolling area of a fixed height (brief.css): that is what lets the contents stay in view.
import { briefHtml, contentsHtml } from './brief.ts';
import { marker, placeKey, readPlace, savePlace } from './contents.ts';
import { openLink } from './links.ts';
import { deckLang } from './ui.ts';
import type { Brief } from './validate-brief.ts';

// "Show numbers" swaps a visual for its table. A tap on an option of the score grid, anywhere on its
// row, opens what's behind its scores and closes the one that was open; a second tap closes it.
function pressVisual(target: Element): void {
  const swap = target.closest('.b-swap');
  if (swap) swap.setAttribute('aria-pressed', String(swap.closest('.b-fig')!.classList.toggle('nums')));
  const row = target.closest('.b-cmp tbody tr');
  if (!row) return;
  const box = row.closest('.b-cmp')!, buttons = [...box.querySelectorAll('tbody button')], more = box.querySelectorAll<HTMLElement>('.cmp-more');
  buttons.forEach((b, i) => {
    const open = row.contains(b) && b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    more[i].hidden = !open;
  });
}

export function showBrief(brief: Brief): void {
  document.documentElement.lang = deckLang(brief.lang);
  document.body.classList.add('brief');
  for (const chrome of document.querySelectorAll<HTMLElement>('.bar, #nav')) chrome.hidden = true;
  const main = document.getElementById('main')!;
  main.innerHTML = briefHtml(brief);
  document.title = main.querySelector('h1')!.textContent!;
  document.addEventListener('click', e => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (a) openLink(e, a);
    else pressVisual(e.target as Element);
  });
  scrollTo(0, 0);
  sideContents(brief, main);
}

// The contents beside main: marks the section being read, goes to a chosen one, and keeps the place.
function sideContents(brief: Brief, main: HTMLElement): void {
  const nav = document.createElement('nav');
  nav.className = 'b-nav';
  nav.innerHTML = contentsHtml(brief);
  main.before(nav);
  // main scrolls, so it takes the keyboard's scroll keys, and a name for whoever lands on it.
  main.tabIndex = 0;
  main.setAttribute('aria-label', document.title);
  const opener = nav.querySelector<HTMLElement>('.b-open')!, toc = nav.querySelector<HTMLElement>('.b-toc')!;
  nav.setAttribute('aria-label', opener.querySelector('span')!.textContent!);
  const entries = [...toc.querySelectorAll<HTMLElement>('[data-sec]')];
  const sections = [...main.querySelectorAll<HTMLElement>('.b-sec')];
  const key = placeKey(brief.parts), mark = marker();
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
    reveal();
  }
  // Keeps the marked entry in view in a list taller than its column, without scrolling the chat.
  function reveal() {
    const e = entries[Math.max(marked, 0)].getBoundingClientRect(), box = toc.getBoundingClientRect();
    if (e.top < box.top) toc.scrollTop -= box.top - e.top + 40;
    else if (e.bottom > box.bottom) toc.scrollTop += e.bottom - box.bottom + 40;
  }
  const spot = () => ({ top: main.scrollTop, max: main.scrollHeight - main.clientHeight });
  function goTo(i: number) {
    main.scrollTop = startOf(sections[i]);
    mark.choose(i, spot());
    show(i);
  }
  const keep = () => savePlace(key, marked < 0 ? '' : entries[marked].dataset.sec!.slice(4));
  const open = (on: boolean) => {
    nav.classList.toggle('open', on);
    opener.setAttribute('aria-expanded', String(on));
    if (on) reveal();
  };

  main.addEventListener('scroll', () => {
    const was = marked;
    show(mark.moved({ ...spot(), tops: sections.map(startOf) }));
    if (marked !== was) keep();
  }, { passive: true });
  opener.addEventListener('click', () => open(!nav.classList.contains('open')));
  toc.addEventListener('click', e => {
    const i = entries.indexOf((e.target as Element).closest<HTMLElement>('[data-sec]')!);
    if (i < 0) return;
    open(false);
    goTo(i);
    keep();
    const title = sections[i].querySelector('h3')!;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  });
  // On a phone the open list covers the text: Escape, a tap outside or tabbing out closes it.
  nav.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !nav.classList.contains('open')) return;
    open(false);
    opener.focus();
  });
  nav.addEventListener('focusout', e => { if (e.relatedTarget && !nav.contains(e.relatedTarget as Node)) open(false); });
  document.addEventListener('pointerdown', e => { if (!nav.contains(e.target as Node)) open(false); });

  // Back to the saved place, which counts as chosen: it holds until the reader scrolls. A new width
  // or the fonts arriving moves the text, so go there again; sources opening or closing leave it be.
  const saved = readPlace(key), at = entries.findIndex(e => saved && e.dataset.sec === `sec-${saved}`);
  if (at < 0) show(-1);
  else goTo(at);
  const again = () => { const i = mark.chosen(); if (i !== null) goTo(i); };
  let width = main.clientWidth;
  const sizes = new ResizeObserver(() => {
    if (main.clientWidth !== width) { width = main.clientWidth; again(); }
    else mark.settle(spot());
  });
  for (const e of [main, ...main.children]) sizes.observe(e);
  void document.fonts.ready.then(again);
}
