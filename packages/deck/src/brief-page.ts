// Shows a brief on its own in the deck's page: its language and title, the deck's bar and buttons
// put away, the brief drawn into main, links opened the way the deck opens them, and the visuals'
// buttons.
import { briefHtml } from './brief.ts';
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
}
