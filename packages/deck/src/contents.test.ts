import { afterEach, describe, expect, it, vi } from 'vitest';
import { marker, placeKey, readAnswers, readPlace, saveAnswers, savePlace } from './contents.ts';

// Five sections in a 600 px area: the text is 2,000 px tall, so it scrolls to 1,400 and the last two
// (at 1,500 and 1,700) can never reach the top.
const tops = [200, 500, 900, 1500, 1700];
const at = (top: number) => ({ top, max: 1400, tops });

describe('the section being read', () => {
  it('follows the scroll: the last section to come near the top', () => {
    const m = marker();
    expect([0, 100, 200, 400, 500, 819, 900].map(top => m.moved(at(top)))).toEqual([-1, -1, 0, 0, 1, 1, 2]);
  });

  it('is the last one at the bottom of the page', () => {
    const m = marker();
    expect(m.moved(at(1390))).toBe(2);
    expect(m.moved(at(1400))).toBe(4);
    expect(m.moved(at(1399.5))).toBe(4); // a zoomed page stops a fraction short
  });

  it('is none before the first section, even when the whole brief fits', () => {
    expect(marker().moved({ top: 0, max: 0, tops: [200, 300] })).toBe(-1);
  });
});

describe('a clicked entry', () => {
  it('stays marked at the bottom of the page: the second-to-last section, not the last', () => {
    const m = marker();
    m.choose(3, at(1400));
    expect(m.moved(at(1400))).toBe(3);
    expect(m.moved(at(1400))).toBe(3);
  });

  it('lets go once the reader scrolls by hand, and the bottom is the last section again', () => {
    const m = marker();
    m.choose(3, at(1400));
    expect(m.moved(at(1380))).toBe(2);
    expect(m.moved(at(1400))).toBe(4);
  });

  it('stays marked when the page itself moves the text, as closing the sources does', () => {
    const m = marker();
    m.choose(3, at(1400));
    m.settle({ top: 1340, max: 1340 });
    expect(m.moved({ top: 1340, max: 1340, tops })).toBe(3);
  });

  it('stays marked when that scroll is heard before the change of size, as when the fonts arrive', () => {
    const m = marker();
    m.choose(3, at(1400));
    expect(m.moved({ top: 1340, max: 1340, tops })).toBe(3);
    expect(m.moved({ top: 1380, max: 1380, tops })).toBe(3);
    expect(m.moved({ top: 1300, max: 1380, tops })).toBe(2); // now the reader
    expect(m.moved({ top: 1380, max: 1380, tops })).toBe(4);
  });
});

describe('the saved place', () => {
  afterEach(() => vi.unstubAllGlobals());
  const store = () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    return kept;
  };
  const a = placeKey([{ id: 'a' }]), b = placeKey([{ id: 'b' }]);

  it('comes back for the same brief, and two briefs have one each', () => {
    store();
    savePlace(a, 'costs');
    savePlace(b, 'limits');
    expect([readPlace(placeKey([{ id: 'a' }])), readPlace(b)]).toEqual(['costs', 'limits']);
  });

  it('leaves whatever else is saved for the brief alone', () => {
    const kept = store();
    kept.set(a, '{"other":[1],"at":"costs"}');
    savePlace(a, 'limits');
    expect(JSON.parse(kept.get(a)!)).toEqual({ other: [1], at: 'limits' });
  });

  it('is none when storage holds something else', () => {
    const kept = store();
    for (const v of ['not json', 'null', '[]', '{"at":7}']) {
      kept.set(a, v);
      expect(readPlace(a)).toBe('');
    }
  });

  it('shares its entry with the ticks and the slider numbers', () => {
    const kept = store();
    savePlace(a, 'costs');
    saveAnswers(a, { ticks: [true, false], values: [2.5, 0] });
    savePlace(a, 'limits');
    expect([readPlace(a), readAnswers(a), readAnswers(b), kept.size]).toEqual(['limits', { ticks: [true, false], values: [2.5, 0] }, { ticks: [], values: [] }, 1]);
    kept.set(a, '{"ticks":[1,true],"values":["5",null,7]}');
    expect(readAnswers(a)).toEqual({ ticks: [false, true], values: [NaN, NaN, 7] });
    kept.set(a, '{"ticks":{"length":9},"values":"77"}');
    expect(readAnswers(a)).toEqual({ ticks: [], values: [] });
  });

  it('is none, and no error, when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
    savePlace(a, 'costs');
    saveAnswers(a, { ticks: [true], values: [1] });
    expect([readPlace(a), readAnswers(a)]).toEqual(['', { ticks: [], values: [] }]);
  });
});
