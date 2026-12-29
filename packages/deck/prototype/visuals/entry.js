// PROTOTYPE for #136, never merged. The real page's script (src/page.js), with the five new visuals added
// to the brief's block types. A brief is shown as the real page shows it; the deck opens on its first card.
import { BLOCKS } from '../../src/brief.ts';
import { showBrief } from '../../src/brief-page.ts';
import { playDeck } from '../../src/engine.js';
import { VISUALS } from './visuals.ts';

Object.assign(BLOCKS, VISUALS);

const brief = JSON.parse(document.getElementById('brief').textContent || 'null');
if (brief) {
  showBrief(brief);
  if (brief.hero.kicker.includes('text under')) nextButton(brief);
}
else {
  playDeck();
  document.querySelector('[data-world="0"]').click();
  // "Show numbers" on a card's visual; in a brief, src/brief-page.ts does this.
  document.addEventListener('click', e => {
    const swap = e.target.closest('.card .b-swap');
    if (swap) swap.setAttribute('aria-pressed', String(swap.closest('.b-fig').classList.toggle('nums')));
  });
}

// A floating button to the next section, named after it. It jumps; nothing glides.
function nextButton(brief) {
  const short = Object.fromEntries(brief.parts.flatMap(p => p.sections.map(s => ['sec-' + s.id, s.short || s.title])));
  const secs = [...document.querySelectorAll('.b-sec')], main = document.querySelector('.brief main');
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'v-next' });
  document.querySelector('.brief').append(b);
  // Nothing is next once the page can't go further down. The next section is the first whose top is still below the upper third of the window.
  const atEnd = () => [main, document.scrollingElement].some(el => el.scrollHeight > el.clientHeight + 1 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
  const next = () => (atEnd() ? undefined : secs.find(s => s.getBoundingClientRect().top > innerHeight / 3));
  const draw = () => { const n = next(); b.hidden = !n; if (n) b.innerHTML = '<small>Next</small> ' + short[n.id].replace(/</g, '&lt;') + ' <span aria-hidden="true">↓</span>'; };
  b.onclick = () => { next()?.scrollIntoView({ block: 'start' }); draw(); };
  for (const t of [main, window, document]) t.addEventListener('scroll', draw, { passive: true });
  draw();
}
