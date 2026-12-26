// A deck and its brief from one call, under two tabs at the top of one page. A card opens its section of
// the brief, with a bar above it that leads back to the card; the brief's decisions lead to the deck's
// decision world. The deck stays in the page while the brief is in front, so a half-made answer is kept.
import { drawBrief, moveTab, pressTab, type BriefPage } from './brief-page.ts';
import { playDeck } from './engine.js';
import { deckLang, fill, mergeUi } from './ui.ts';
import type { Brief } from './validate-brief.ts';
import type { Deck } from './validate.ts';

const made = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, more: Partial<HTMLElementTagNameMap[K]> = {}) =>
  Object.assign(document.createElement(tag), { className, ...more });

export function showBoth(brief: Brief, deck: Deck): void {
  const ui = mergeUi(deck.ui);
  const tabs = made('div', 'both-tabs'), deckView = made('div', '', { id: 'deck-view' }), briefView = made('div', '', { id: 'brief-view', hidden: true });
  tabs.setAttribute('role', 'tablist');
  const [deckTab, briefTab] = [[ui.deckTab, deckView], [ui.briefTab, briefView]].map(([name, view], i) => {
    const tab = made('button', '', { type: 'button', id: `both-${i}`, textContent: String(name), tabIndex: i ? -1 : 0 }), panel = view as HTMLElement;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', String(!i));
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    return tab;
  });
  tabs.append(deckTab, briefTab);
  const back = made('div', 'to-card', { hidden: true }), backButton = made('button', '', { type: 'button' });
  back.append(backButton);
  const root = made('div', 'brief', { lang: deckLang(brief.lang) }), main = made('main', '');
  root.append(main);
  briefView.append(back, root);
  document.body.prepend(tabs, deckView, briefView);
  deckView.append(...document.querySelectorAll('.bar, #main, #nav'));

  // The brief is drawn when it is first opened, because it needs its measures to find the saved place.
  let page: BriefPage | undefined, top = 0;
  const showing = () => !briefView.hidden;
  const select = (tab: HTMLElement) => {
    if (tab.getAttribute('aria-selected') === 'true') return;
    top = showing() ? main.scrollTop : top;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    page?.stop();
    main.querySelector('.flash')?.classList.remove('flash');
    pressTab(tab);
    document.body.classList.toggle('in-brief', showing());
    back.hidden = true;
    if (!showing()) return;
    if (page) main.scrollTop = top; // a browser may drop it while out of sight
    else page = draw();
  };
  const draw = () => {
    const drawn = drawBrief(brief, root, main);
    if (picks) {
      const button = made('button', 'go to-picks', { type: 'button', textContent: fill(ui.toPicks, { w: picks.title }) });
      button.addEventListener('click', () => {
        select(deckTab);
        picks.open();
        focusOn(document.getElementById('card')!);
      });
      main.querySelector('#sec-decisions')?.append(button);
    }
    return drawn;
  };
  // For the keyboard, whose place would be lost with the button that was pressed.
  const focusOn = (e: HTMLElement) => {
    if (e.tabIndex < 0) e.tabIndex = -1;
    e.focus({ preventScroll: true });
  };

  const picks = playDeck({
    shorts: new Map(brief.parts.flatMap(p => p.sections.map(s => [s.id, s.short]))),
    showing,
    open(id: string, card: string) {
      select(briefTab);
      backButton.textContent = fill(ui.backToCard, { h: card });
      back.hidden = false;
      page!.goTo(id);
      const section = main.querySelector(`#sec-${CSS.escape(id)}`)!;
      section.classList.add('flash');
      section.addEventListener('animationend', () => section.classList.remove('flash'), { once: true });
      scrollTo(0, 0);
    },
  });
  backButton.addEventListener('click', () => {
    select(deckTab);
    scrollTo(0, 0);
    focusOn(document.querySelector<HTMLElement>('.more-brief')!);
  });
  tabs.addEventListener('click', e => {
    const tab = (e.target as Element).closest<HTMLElement>('[role="tab"]');
    if (tab) select(tab);
  });
  tabs.addEventListener('keydown', moveTab);
}
