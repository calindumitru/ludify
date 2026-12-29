// PROTOTYPE for #136, never merged. The real page's script (src/page.js), with the five new visuals added
// to the brief's block types. A brief is shown as the real page shows it; the deck opens on its first card.
import { BLOCKS } from '../../src/brief.ts';
import { showBrief } from '../../src/brief-page.ts';
import { playDeck } from '../../src/engine.js';
import { VISUALS } from './visuals.ts';

Object.assign(BLOCKS, VISUALS);

const brief = JSON.parse(document.getElementById('brief').textContent || 'null');
if (brief) showBrief(brief);
else {
  playDeck();
  document.querySelector('[data-world="0"]').click();
  // "Show numbers" on a card's visual; in a brief, src/brief-page.ts does this.
  document.addEventListener('click', e => {
    const swap = e.target.closest('.card .b-swap');
    if (swap) swap.setAttribute('aria-pressed', String(swap.closest('.b-fig').classList.toggle('nums')));
  });
}
