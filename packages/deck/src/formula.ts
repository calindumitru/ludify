// The calculator's formulas: + - * / ( ), min, max, round, numbers and ids, and nothing else. A model
// wrote them, so they're only ever read as text: compile() turns one into a flat list of steps, and
// calculator() works through the steps with a stack. No eval, no recursion, and ids are only looked
// up in a Map, so no formula can overflow it or reach anything of the page's.

export const MAX_FORMULA = 300;
export const MAX_DEPTH = 32;
export const FUNCTIONS = ['min', 'max', 'round'];

// A step puts a number or an id's value on the stack, or replaces the last `n` values with one.
type Step = number | { name: string } | { op: string; n: number };
export type Formula = { steps: Step[]; names: string[] };

const TOKEN = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_]\w*)|([-+*/(),])|(\S))/y;
const OPENS = /\s*\(/y;
const POWER: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 3 };

/** The formula as steps to run. Throws an Error whose message follows "`f` " and names the fix. */
export function compile(text: string): Formula {
  if (text.length > MAX_FORMULA) throw new Error(`is ${text.length.toLocaleString('en')} characters long; the limit is ${MAX_FORMULA}, so move a part into an output of its own`);
  const steps: Step[] = [], names = new Set<string>();
  // What waits for its right-hand side or its closing bracket: an operator, or a ( with its function.
  type Bracket = { at: number; fn: string; args: number };
  const waiting: (string | Bracket)[] = [];
  let depth = 0, due = true, last = ''; // `due`: a value comes next
  const settle = (power: number) => {
    for (let top = waiting.at(-1); typeof top === 'string' && POWER[top] >= power; top = waiting.at(-1)) {
      steps.push({ op: top, n: top === 'neg' ? 1 : 2 });
      waiting.pop();
    }
  };
  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(text); m; m = TOKEN.exec(text)) {
    const [, number, name, sign, other] = m, token = number ?? name ?? sign ?? other;
    const at = TOKEN.lastIndex - token.length + 1, here = `has \`${token}\` at character ${at}`;
    last = token;
    if (other) throw new Error(`${here}; a formula holds only numbers, ids, + - * / ( ), min, max and round`);
    if (number || name || token === '(') {
      if (!due) throw new Error(`${here} right after a value; put + - * or / between them`);
      const known = name && FUNCTIONS.includes(name);
      OPENS.lastIndex = TOKEN.lastIndex;
      const opens = name && OPENS.test(text);
      if (known && !opens) throw new Error(`${here} without its brackets; write ${name}(…)`);
      if (opens && !known) throw new Error(`${here}, which isn't a function here; use min, max or round`);
      if (known || token === '(') {
        if (++depth > MAX_DEPTH) throw new Error(`nests more than ${MAX_DEPTH} brackets deep; move a part into an output of its own`);
        if (known) TOKEN.lastIndex = OPENS.lastIndex;
        waiting.push({ at: TOKEN.lastIndex, fn: known ? name : '', args: 1 });
        continue;
      }
      steps.push(number ? Number(number) : { name });
      if (name) names.add(name);
      due = false;
    } else if (due) {
      if (token !== '-') throw new Error(`${here} where a value is due; put a number, an id or a ( there`);
      waiting.push('neg');
    } else if (token === ')' || token === ',') {
      settle(0);
      const open = waiting.at(-1) as Bracket | undefined;
      if (token === ')') {
        if (!open) throw new Error(`has a ) at character ${at} with no ( before it; remove it`);
        if (open.fn) steps.push({ op: open.fn, n: open.args });
        waiting.pop();
        depth--;
      } else {
        if (open?.fn === 'round') throw new Error(`has a comma at character ${at}, but round takes one value; round(n * 10) / 10 keeps one decimal`);
        if (!open?.fn) throw new Error(`has a comma at character ${at} outside min( ) and max( ); remove it`);
        open.args++;
        due = true;
      }
    } else {
      settle(POWER[token]);
      waiting.push(token);
      due = true;
    }
  }
  if (!last) throw new Error('is empty; write what the number is worked out from, such as "n * 12"');
  if (due) throw new Error(`stops where a value is due; add a number, an id or a ( after \`${last}\``);
  settle(0);
  const open = waiting.at(-1) as Bracket | undefined;
  if (open) throw new Error(`has a ( at character ${open.at} that is never closed; add its )`);
  return { steps, names: [...names] };
}

const OPS: Record<string, (x: number[]) => number> = {
  '+': ([a, b]) => a + b, '-': ([a, b]) => a - b, '*': ([a, b]) => a * b, '/': ([a, b]) => a / b,
  neg: ([a]) => -a, min: x => Math.min(...x), max: x => Math.max(...x), round: ([a]) => Math.round(a),
};

// NaN as soon as any step has no finite result, so 1 / (1 / 0) isn't 0.
function run({ steps }: Formula, values: Map<string, number>): number {
  const stack: number[] = [];
  for (const s of steps) {
    const x = typeof s === 'number' ? s : 'name' in s ? values.get(s.name) ?? NaN : OPS[s.op](stack.splice(-s.n));
    if (!Number.isFinite(x)) return NaN;
    stack.push(x);
  }
  return stack[0];
}

// The outputs in an order that puts each after the ones it uses. `stuck` are those left over: in a
// cycle, or in need of one that is. `uses` holds the names in each output's formula.
function ordered(uses: Map<string, string[]>): { order: string[]; stuck: Set<string> } {
  const order: string[] = [], waits = new Map<string, number>(), users = new Map<string, string[]>();
  for (const [id, names] of uses) {
    const outputs = names.filter(n => uses.has(n));
    waits.set(id, outputs.length);
    if (!outputs.length) order.push(id);
    for (const n of outputs) {
      if (!users.has(n)) users.set(n, []);
      users.get(n)!.push(id);
    }
  }
  for (const id of order) for (const user of users.get(id) ?? []) { // `order` grows as it is walked
    waits.set(user, waits.get(user)! - 1);
    if (waits.get(user) === 0) order.push(user);
  }
  return { order, stuck: new Set([...uses.keys()].filter(id => waits.get(id))) };
}

/** Outputs that need each other, as a path back to its first (a, b, a), or null. */
export function cycleIn(uses: Map<string, string[]>): string[] | null {
  const { stuck } = ordered(uses);
  let [id] = stuck;
  if (id === undefined) return null;
  const path = new Set<string>();
  while (!path.has(id)) {
    path.add(id);
    id = uses.get(id)!.find(n => stuck.has(n))!;
  }
  const steps = [...path];
  return [...steps.slice(steps.indexOf(id)), id];
}

/** Works the outputs out from the inputs' values, in the outputs' order; NaN for one with no value.
    Never throws, whatever the formulas. Float noise (0.1 + 0.2) is rounded off the results. */
export function calculator(outputs: { id: string; f: string }[]): (inputs: Map<string, number>) => number[] {
  const formulas = new Map<string, Formula>();
  for (const { id, f } of outputs) {
    try { formulas.set(id, compile(f)); } catch { /* it has no value */ }
  }
  const { order } = ordered(new Map([...formulas].map(([id, f]) => [id, f.names])));
  return inputs => {
    const values = new Map(inputs), results = new Map<string, number>();
    for (const id of order) {
      const x = run(formulas.get(id)!, values);
      values.set(id, x);
      results.set(id, Number(x.toPrecision(14)));
    }
    return outputs.map(({ id }) => results.get(id) ?? NaN);
  };
}
