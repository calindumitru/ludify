// Reads a section of a brief aloud: the words, taken from the page as it stands, so a calculator is
// read with the reader's own numbers, and the button that starts and stops them.
import type { BriefUi } from './ui.ts';
import { utterance } from './voice.ts';

// Drawings (their numbers are in a table), sources, and what's there to be pressed. The name
// before an option's verdict goes too: its row of scores has just said it.
const SKIP = '[aria-hidden="true"], .b-src, .b-from, .b-swap, .b-say, .calc-pre, .plan-copy button, .plan-copy [role="status"], .cmp-v > b, .to-picks';
// Whatever holds one of these is read piece by piece; anything else is one line.
const PIECES = 'p, h2, h3, h4, li, dt, dd, div, figcaption, table, .b-steps b, .b-steps li > span, .b-plan summary b, .plan-when, [role="tab"]';

/** An element's words on one line, its pills and markers set off by commas. */
function words(e: Element): string {
  const copy = e.cloneNode(true) as Element;
  for (const m of copy.querySelectorAll('.pill, .mark')) m.textContent = `, ${m.textContent}, `;
  return copy.textContent!.replace(/\s+/g, ' ')
    .replace(/(^|[(,.:;!?…]) ?, /g, '$1 ') // no comma first, or after another mark
    .replace(/ ?, ?(?=$|[),.:;!?…])/g, '') // or last, or before one
    .replace(/ , /g, ', ').replace(/\( /g, '(').trim();
}

// A row's name, then each value after its column's name. The score grid's "4/5" is read as 4,
// because the line before the grid gives the scale.
function rows(table: Element): string[] {
  const heads = [...table.querySelectorAll('thead tr > *')].map(words), scores = table.closest('.b-cmp');
  return [...table.querySelectorAll('tbody tr, tfoot tr')].map(row => [...row.children].flatMap((cell, i) => {
    const text = scores ? words(cell).replace(/^(\d)\/5 ?/, '$1, ').replace(/, $/, '') : words(cell);
    return text ? [i && heads[i] ? `${heads[i]}: ${text}` : text] : [];
  }).join(', '));
}

/** A date or an answer, and what goes with it, on one line. */
const named = (name: Element, rest: string) => `${words(name).replace(/[:;,]?$/, ':')} ${rest}`;

// One moment of a timeline: its date, what happens, then the extra line as a sentence of its own.
function moment(li: Element): string {
  const what = li.querySelector('.t-what')!, more = what.querySelector('.t-d');
  more?.remove();
  const said = named(li.querySelector('.t-when')!, words(what));
  return more ? `${said}${/[.:;!?…]["'”’»)\]]*$/.test(said) ? '' : '.'} ${words(more)}` : said;
}

function lines(e: Element): string[] {
  if (e.matches('table')) return rows(e);
  if (e.matches('.b-cmp')) {
    const more = e.querySelectorAll('.cmp-o');
    return [words(e.querySelector('.b-key')!), ...rows(e.querySelector('table')!).flatMap((row, i) => [row, ...lines(more[i])])];
  }
  if (e.matches('.calc-in > p:first-child, .calc-out > p:first-child')) return [[...e.children].map(words).join(': ')];
  // An answer that ends in a fact; one that leads to the next question is a line of its own.
  if (e.matches('.v-flow li') && e.children[1].matches('.f-end')) return [named(e.children[0], words(e.children[1]))];
  const said = e.matches('.v-time li') ? [moment(e)] : e.querySelector(PIECES) ? [...e.children].flatMap(lines) : [words(e)];
  // The numbers a browser draws beside an ordered list; the plan's are in its titles.
  if (e.matches('ol:not(.b-plan ol) > li')) said[0] = `${[...e.parentElement!.children].indexOf(e) + 1}. ${said[0]}`;
  return said;
}

/** What is said for a section or the answer, line by line: everything in it, behind a press or not. */
export function spokenLines(section: Element): string[] {
  const copy = section.cloneNode(true) as Element;
  for (const e of copy.querySelectorAll(SKIP)) e.remove();
  for (const box of copy.querySelectorAll('.b-tabs')) {
    const tabs = box.querySelectorAll('[role="tab"]');
    box.querySelectorAll('[role="tabpanel"]').forEach((panel, i) => panel.prepend(tabs[i]));
  }
  return lines(copy).filter(Boolean);
}

/** Lines as the browser gets them: a long one goes sentence by sentence, because Chrome's network
 * voices stop after about 15 seconds of one text. */
export function utterances(said: string[]): string[] {
  const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' });
  return said.flatMap(line => (line.length > 200 ? [...sentences.segment(line)].map(s => s.segment.trim()) : [line]));
}

/** Puts a button beside the answer's title and every section's, where the browser has speech. One
 * is read at a time; pressing its button again stops it, and so does what this returns. */
export function readAloud(main: HTMLElement, lang: string, ui: BriefUi): () => void {
  if (!('speechSynthesis' in window)) return () => {};
  speechSynthesis.getVoices(); // starts the voice list loading
  let reading: { button: Element; queue: SpeechSynthesisUtterance[] } | undefined; // the queue is kept: Chrome drops the events of one nothing holds
  const stop = () => {
    reading?.button.setAttribute('aria-pressed', 'false');
    reading = undefined;
    speechSynthesis.cancel();
  };
  for (const title of main.querySelectorAll('.b-answer > h2, .b-sec > h3')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'b-say';
    button.title = ui.speak;
    button.setAttribute('aria-label', `${ui.speak}: ${title.textContent}`);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      const again = reading?.button === button;
      stop();
      if (again) return;
      const queue = utterances(spokenLines(title.parentElement!)).map(text => utterance(text, lang));
      const mine = reading = { button, queue };
      button.setAttribute('aria-pressed', 'true');
      // The events of a reading that was stopped come after the next one has started.
      const done = () => { if (reading === mine) stop(); };
      queue.at(-1)!.onend = done;
      for (const u of queue) { u.onerror = done; speechSynthesis.speak(u); }
    });
    title.after(button);
  }
  addEventListener('pagehide', stop);
  return stop;
}
