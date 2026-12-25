import { describe, expect, it } from 'vitest';
import { calculator, compile, cycleIn, MAX_DEPTH, MAX_FORMULA } from './formula.ts';

// One formula's value, with inputs by id.
const value = (f: string, inputs: Record<string, number> = {}) => calculator([{ id: 'out', f }])(new Map(Object.entries(inputs)))[0];
const fails = (f: string) => { try { compile(f); } catch (e) { return (e as Error).message; } return ''; };

describe('a formula', () => {
  it.each([
    ['2 + 3 * 4', 14], ['20 - 6 / 2', 17], ['10 - 4 - 3', 3], ['48 / 4 / 2', 6], ['8 / 4 * 2', 4],
    ['(2 + 3) * 4', 20], ['2 * (3 + (4 - 1)) - 1', 11], ['((7))', 7],
    ['-3 + 5', 2], ['2 * -3', -6], ['4 - -3', 7], ['-(2 + 3) * 2', -10], ['--4', 4],
    ['min(4, 2, 9)', 2], ['max(4, 2, 9)', 9], ['min(3)', 3], ['round(2.5)', 3], ['round(7 / 2) * 2', 8], ['max(1, min(8, 5)) + 1', 6],
    ['1.5 * 4', 6], ['.5 + 0.25', 0.75], ['0.1 + 0.2', 0.3], ['1.1 * 3', 3.3], [' 1\n+\t1 ', 2],
  ])('%s is %d', (f, want) => expect(value(f)).toBe(want));

  it('reads the inputs by id', () => {
    expect(value('n * 12 - fee_2', { n: 10, fee_2: 5 })).toBe(115);
    expect(compile('n * 12 + max(n, total)').names).toEqual(['n', 'total']);
  });

  it('has no value once anything in it divides by zero or overflows', () => {
    for (const f of ['1 / 0', '0 / 0', '-1 / 0', '1 / (1 / 0)', 'min(1 / 0, 5)', '0 * (1 / 0)', 'round(1 / 0)', '5 / (n - n)', 'big * big'])
      expect(value(f, { n: 3, big: 1e300 }), f).toBeNaN();
  });

  it('says what is wrong, where, and how to put it right', () => {
    expect(fails('n % 2')).toBe('has `%` at character 3; a formula holds only numbers, ids, + - * / ( ), min, max and round');
    expect(fails('n × 2')).toMatch(/^has `×` at character 3/);
    expect(fails('n +')).toBe('stops where a value is due; add a number, an id or a ( after `+`');
    expect(fails('')).toBe('is empty; write what the number is worked out from, such as "n * 12"');
    expect(fails('n + * 2')).toBe('has `*` at character 5 where a value is due; put a number, an id or a ( there');
    expect(fails('2n')).toBe('has `n` at character 2 right after a value; put + - * or / between them');
    expect(fails('(1 + 2) (3)')).toMatch(/^has `\(` at character 9 right after a value/);
    expect(fails('(1 + 2')).toBe('has a ( at character 1 that is never closed; add its )');
    expect(fails('1 + 2)')).toBe('has a ) at character 6 with no ( before it; remove it');
    expect(fails('1, 2')).toBe('has a comma at character 2 outside min( ) and max( ); remove it');
    expect(fails('(1, 2)')).toMatch(/^has a comma at character 3 outside/);
    expect(fails('round(1, 2)')).toBe('has a comma at character 8, but round takes one value; round(n * 10) / 10 keeps one decimal');
    expect(fails('min + 1')).toBe('has `min` at character 1 without its brackets; write min(…)');
    expect(fails('sqrt(4)')).toBe('has `sqrt` at character 1, which isn\'t a function here; use min, max or round');
    expect(fails('min()')).toMatch(/^has `\)` at character 5 where a value is due/);
    expect(fails('1.2.3')).toMatch(/^has `\.3` at character 4 right after a value/);
    expect(fails('process.exit(1)')).toMatch(/^has `\.` at character 8/);
  });

  it('is turned down fast when it is too long or too deep, without overflowing', () => {
    const t0 = performance.now();
    expect(fails('1+'.repeat(5e6))).toMatch(new RegExp(`^is 10,000,000 characters long; the limit is ${MAX_FORMULA}`));
    expect(fails(`${'('.repeat(MAX_DEPTH + 1)}1`)).toBe(`nests more than ${MAX_DEPTH} brackets deep; move a part into an output of its own`);
    expect(value(`${'('.repeat(MAX_DEPTH)}1${')'.repeat(MAX_DEPTH)}`)).toBe(1);
    expect(value(`${'-'.repeat(MAX_FORMULA - 1)}1`)).toBe(-1); // an odd number of minuses
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe('a calculator', () => {
  it('works out outputs that use other outputs, in any order', () => {
    const calc = calculator([{ id: 'net', f: 'year - 20' }, { id: 'year', f: 'n * 12' }]);
    expect(calc(new Map([['n', 10]]))).toEqual([100, 120]);
    expect(calc(new Map([['n', 5]]))).toEqual([40, 60]);
  });

  it('keeps no value for a broken formula, an unknown name or a cycle, and works out the rest', () => {
    const calc = calculator([{ id: 'a', f: 'b + 1' }, { id: 'b', f: 'a' }, { id: 'c', f: 'nope' }, { id: 'd', f: '2 +' }, { id: 'e', f: 'n / 0' }, { id: 'g', f: 'e + 1' }, { id: 'h', f: 'n' }]);
    expect(calc(new Map([['n', 1]]))).toEqual([NaN, NaN, NaN, NaN, NaN, NaN, 1]);
  });

  it('takes names every object has as plain ids', () => {
    expect(value('constructor + toString', { constructor: 1, toString: 2 } as never)).toBe(3);
    for (const f of ['constructor', '__proto__', 'hasOwnProperty * 2', 'valueOf']) expect(value(f), f).toBeNaN();
    expect(calculator([{ id: '__proto__', f: '4' }, { id: 'x', f: '__proto__ * 2' }])(new Map())).toEqual([4, 8]);
  });

  it('names a cycle by its own steps', () => {
    const uses = (o: Record<string, string[]>) => cycleIn(new Map(Object.entries(o)));
    expect(uses({ a: ['b', 'n'], b: ['c'], c: ['b'] })).toEqual(['b', 'c', 'b']);
    expect(uses({ a: ['a'] })).toEqual(['a', 'a']);
    expect(uses({ a: ['b', 'c'], b: ['c'], c: ['n'] })).toBeNull();
  });

  it('works through 1,500 outputs chained the wrong way round', () => {
    const outs = Array.from({ length: 1500 }, (_, i) => ({ id: `o${i}`, f: i === 1499 ? '1' : `o${i + 1} + 1` }));
    const t0 = performance.now();
    expect(calculator(outs)(new Map())[0]).toBe(1500);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
