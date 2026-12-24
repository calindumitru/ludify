// Shows a brief on its own in the deck's page: its language and title, the deck's bar and buttons
// put away, the brief drawn into main, and links opened the way the deck opens them.
import { briefHtml } from './brief.ts';
import { openLink } from './links.ts';
import { deckLang } from './ui.ts';
import type { Brief } from './validate-brief.ts';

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
  });
  scrollTo(0, 0);
}
