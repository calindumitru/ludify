import { describe, expect, it } from 'vitest';
import { joinParts, markedCards, marksMessage, picksLines, picksMessage, threadsMessage } from './picks.ts';

const worlds = [
  { id: 'facts', cards: [{ type: 'info', h: 'A fact' }] },
  {
    id: 'decide',
    cards: [
      { type: 'decide', h: 'When do you get quotes?', short: 'Quotes', opts: ['This month', 'After **insulating**'] },
      { type: 'decide', h: 'Which `type`?', opts: ['Air-source', 'See [the guide](https://example.org)'] },
      { type: 'summary', from: [['decide', 0], ['decide', 1]] },
    ],
  },
];
const from = [['decide', 0], ['decide', 1]];
const words = { intro: 'My Ludify picks:', skipped: '(skipped)' };

describe('picksMessage', () => {
  it("lists each decision's short name and the option chosen, under the intro line", () => {
    expect(picksMessage(worlds, from, { 'decide:0': 1, 'decide:1': 0 }, words))
      .toBe('My Ludify picks:\n- Quotes: After insulating\n- Which type?: Air-source');
  });

  it('keeps a link\'s text and drops its address', () => {
    expect(picksMessage(worlds, [['decide', 1]], { 'decide:1': 1 }, words)).toBe('My Ludify picks:\n- Which type?: See the guide');
  });

  it("says a decision was skipped in the deck's words", () => {
    expect(picksMessage(worlds, from, { 'decide:1': 0 }, { intro: 'Alegerile mele Ludify:', skipped: '(sărit)' }))
      .toBe('Alegerile mele Ludify:\n- Quotes: (sărit)\n- Which type?: Air-source');
  });

  it('leaves out refs that name no card, and ignores prototype keys', () => {
    expect(picksMessage(worlds, [['missing', 9], ['__proto__', 0], '<img>', ['decide', 0]], { 'decide:0': 0 }, words))
      .toBe('My Ludify picks:\n- Quotes: This month');
  });
});

describe('picksLines', () => {
  it('gives the same lines without the intro, for the summary card', () => {
    expect(picksLines(worlds, from, { 'decide:0': 0 }, words)).toEqual(['Quotes: This month', 'Which type?: (skipped)']);
  });
});

describe('threadsMessage', () => {
  const threads = ['Why **sleep** helps', 'Naps', 'Learning while asleep'];

  it("lists only the ticked threads, in the card's order, under the intro line", () => {
    expect(threadsMessage(threads, [2, 0], 'My Ludify threads to dig into:'))
      .toBe('My Ludify threads to dig into:\n- Why sleep helps\n- Learning while asleep');
  });

  it('is nothing when no thread is ticked', () => {
    expect(threadsMessage(threads, [], 'Intro')).toBeNull();
    expect(threadsMessage(threads, undefined, 'Intro')).toBeNull();
    expect(threadsMessage(threads, [9, -1, '0'], 'Intro')).toBeNull();
    expect(threadsMessage('x', [0], 'Intro')).toBeNull();
  });
});

describe('the cards marked Go deeper', () => {
  it("are listed by headline in the deck's order, never the summary or a card that isn't there", () => {
    expect(markedCards(worlds, { 'decide:1': 1, 'facts:0': 1, 'decide:2': 1, 'facts:7': 1, 'gone:0': 1 })).toEqual(['A fact', 'Which type?']);
    expect(markedCards(worlds, {})).toEqual([]);
  });

  it('close the message after a blank line, and leave it alone when there are none', () => {
    const picks = picksMessage(worlds, from, { 'decide:0': 0 }, words);
    expect(joinParts(picks, marksMessage(['A fact', 'B'], 'I want more on:'))).toBe(`${picks}\n\nI want more on:\n- A fact\n- B`);
    expect(joinParts(picks, marksMessage([], 'I want more on:'))).toBe(picks);
    expect(joinParts(null, null)).toBeNull();
  });
});
