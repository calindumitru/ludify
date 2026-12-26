// ludify_plan's logic: the narrowing form's questions, the check on the model's topic-specific
// `extras`, the answers message the form posts to the chat, and the text fallback with the research
// method. Plain functions, no host or server code, so the form's page bundles this file too.
import { deckLang } from '@ludify/deck/ui';

/** The four questions the narrowing form always asks, in its order. */
export const FIXED = {
  deciding: 'What are you deciding, or what do you want to understand?',
  format: 'What should I make?',
  depth: 'How deep should the research go?',
  know: 'What do you already know?',
} as const;

export const FORMATS = {
  deck: 'A deck: new to this, get me into it',
  brief: 'A brief: I know the basics, go deep',
  both: 'Both at once',
} as const;
export type Format = keyof typeof FORMATS;

export const DEPTHS = {
  quick: 'Quick: a lighter search, the essentials',
  thorough: 'Thorough: a wider search, more primary sources',
} as const;
export type Depth = keyof typeof DEPTHS;

/** Every string shown once a plan has arrived and every fixed word of the message the form posts, in
 * English. ludify_plan's `ui` carries the same keys translated; its strings win, key by key. */
export const FORM_UI = {
  ...FIXED,
  ...FORMATS,
  deckNote: 'you can ask for the brief after',
  deckWord: 'a deck',
  briefWord: 'a brief',
  bothWord: 'a deck and a brief',
  ...DEPTHS,
  thoroughNote: 'Takes longer and may hit usage limits on free plans.',
  quickWord: 'quick',
  thoroughWord: 'thorough',
  kicker: 'Ludify · before the research',
  lead: 'A few questions so the research fits you. Skip any you like.',
  submit: 'Start the research',
  composerNote: 'This puts your answers in your message box; press Enter there to send them.',
  sent: 'Sent to the chat ✓',
  sendEnter: "It's in your message box: press Enter to send. Claude may show a safety warning first; it's only your answers.",
  sendFailed: "Couldn't send it. Try again, or copy this into the chat:",
  badPlan: 'These questions had problems, so they are not shown. The assistant will fix them and try again.',
  intro: 'My Ludify plan:',
  noAnswer: '(no answer)',
};
export type FormUi = Record<keyof typeof FORM_UI, string>;
/** The form's language and its translated strings; whatever is missing is English. */
export type Words = { lang?: string; ui?: Partial<FormUi> };
export const formUi = (words?: Words): FormUi => ({ ...FORM_UI, ...words?.ui });

export const MAX_EXTRAS = 3;
const MAX_TOPIC = 200;
const MAX_Q = 120;
const MAX_OPT = 60;
const OPTS = [2, 6] as const;
// A translated string may run to twice its English, and a short one to 80 characters.
const maxUi = (key: keyof FormUi) => Math.max(80, 2 * FORM_UI[key].length);

export type Extra = { type: 'choice'; q: string; opts: string[] } | { type: 'text'; q: string };
export type Plan = { topic: string; extras: Extra[] } & Words;
export type PlanResult = { ok: boolean; errors: string[]; plan: Plan | null };
export type Answers = { deciding: string; format?: Format; depth?: Depth; know: string; extras: string[] };

const LIST_EXAMPLE = 'must be a JSON list of questions, like [{"type": "text", "q": "Which country are you in?"}].';
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
// The form shows every string as text, so markup would show as typed: HTML tags and the Markdown
// marks a deck allows are turned away instead.
const marked = (s: string) => /<[a-z!/]|\*\*|`|\]\(/i.test(s);
const fits = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max && !/[\n\r]/.test(v);
const same = (a: string, b: string) => a.trim().toLowerCase().replace(/[?.!]+$/, '') === b.toLowerCase().replace(/[?.!]+$/, '');

/** ludify_plan's `lang` and `ui`: the good strings, and one sentence per bad one. A bad one is
 * dropped and its English shows; it never stops the form. */
export function checkWords(lang: unknown, ui: unknown): { words: Words; dropped: string[] } {
  const words: Words = {};
  const dropped: string[] = [];
  if (lang != null) {
    // deckLang answers "en" for anything that isn't a language tag.
    const tag = deckLang(lang);
    if (tag !== 'en' || String(lang).toLowerCase() === 'en') words.lang = tag;
    else dropped.push('`lang` must be a BCP 47 language tag, such as "ro" or "pt-BR".');
  }
  let map: unknown = ui ?? {};
  if (typeof map === 'string') {
    try { map = JSON.parse(map); } catch { map = null; }
  }
  if (!isObject(map)) {
    dropped.push("`ui` must be a JSON object of the form's strings.");
    return { words, dropped };
  }
  const good: Partial<FormUi> = {};
  for (const [k, v] of Object.entries(map)) {
    const at = `\`ui.${k}\``;
    if (!Object.hasOwn(FORM_UI, k)) { dropped.push(`${at} isn't one of the form's strings.`); continue; }
    const key = k as keyof FormUi;
    if (typeof v !== 'string') dropped.push(`${at} must be a string.`);
    else if (!fits(v, maxUi(key))) dropped.push(`${at} must be one line of 1 to ${maxUi(key)} characters.`);
    else if (marked(v)) dropped.push(`${at} must be plain text, with no HTML or Markdown.`);
    else good[key] = v.trim();
  }
  if (Object.keys(good).length) words.ui = good;
  return { words, dropped };
}

function checkExtra(x: unknown, n: number, fixed: string[], errors: string[]): Extra | null {
  const at = `extra ${n}`;
  if (!isObject(x)) { errors.push(`${at}: must be an object with \`type\` and \`q\`.`); return null; }
  const before = errors.length;
  for (const k of Object.keys(x))
    if (!['type', 'q', 'opts'].includes(k)) errors.push(`${at}: \`${k}\` isn't a field of an extra; use only \`type\`, \`q\` and, for a choice, \`opts\`.`);
  if (x.type !== 'choice' && x.type !== 'text') errors.push(`${at}: \`type\` must be "choice" or "text".`);
  if (!fits(x.q, MAX_Q)) errors.push(`${at}: \`q\` must be a question of 1 to ${MAX_Q} characters.`);
  else if (marked(x.q)) errors.push(`${at}: \`q\` must be plain text, with no HTML or Markdown.`);
  else if (fixed.some(f => same(x.q as string, f))) errors.push(`${at}: \`q\` repeats a question the form always asks; ask something about the topic itself.`);
  if (x.type === 'choice') {
    const opts = x.opts;
    if (!Array.isArray(opts) || opts.length < OPTS[0] || opts.length > OPTS[1]) errors.push(`${at}: \`opts\` must list ${OPTS[0]} to ${OPTS[1]} options.`);
    else opts.forEach((o, i) => {
      if (!fits(o, MAX_OPT) || marked(o)) errors.push(`${at}: option ${i + 1} must be plain text of 1 to ${MAX_OPT} characters.`);
      else {
        const first = opts.findIndex(p => typeof p === 'string' && same(p, o.trim()));
        if (first < i) errors.push(`${at}: option ${i + 1} repeats option ${first + 1}.`);
      }
    });
  } else if (x.type === 'text' && 'opts' in x) errors.push(`${at}: \`opts\` is only for a choice; remove it or make \`type\` "choice".`);
  if (errors.length > before) return null;
  const q = (x.q as string).trim();
  return x.type === 'choice' ? { type: 'choice', q, opts: (x.opts as string[]).map(o => o.trim()) } : { type: 'text', q };
}

/** Checks ludify_plan's input like a deck: every problem as one sentence the model can act on.
 * An extra may repeat neither a fixed question as the form shows it nor its English. */
export function validatePlan(topic: unknown, extras: unknown, words: Words = {}): PlanResult {
  const ui = formUi(words);
  const fixed = [ui.deciding, ui.format, ui.depth, ui.know, ...Object.values(FIXED)];
  const errors: string[] = [];
  if (!fits(topic, MAX_TOPIC)) errors.push(`topic: give the topic in a few words (1 to ${MAX_TOPIC} characters).`);
  let list: unknown = extras ?? [];
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch { list = null; }
  }
  const out: Extra[] = [];
  if (!Array.isArray(list)) errors.push(`extras: ${LIST_EXAMPLE}`);
  else if (list.length > MAX_EXTRAS) errors.push(`extras: give at most ${MAX_EXTRAS} questions; this has ${list.length}.`);
  else list.forEach((x, i) => { const e = checkExtra(x, i + 1, fixed, errors); if (e) out.push(e); });
  return errors.length
    ? { ok: false, errors, plan: null }
    : { ok: true, errors, plan: { topic: (topic as string).trim(), extras: out, ...words } };
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The message the form posts to the chat: the topic, then one line per question with its answer. */
export function planMessage(plan: Plan, answers: Answers): string {
  const ui = formUi(plan);
  const a = (s: string | undefined) => oneLine(s ?? '') || ui.noAnswer;
  return [
    `${ui.intro} ${plan.topic}`,
    `- ${ui.deciding}: ${a(answers.deciding)}`,
    `- ${ui.format}: ${ui[`${answers.format ?? 'deck'}Word`]}`,
    `- ${ui.depth}: ${answers.depth === 'thorough' ? ui.thoroughWord : ui.quickWord}`,
    `- ${ui.know}: ${a(answers.know)}`,
    ...plan.extras.map((x, i) => `- ${x.q}: ${a(answers.extras[i])}`),
  ].join('\n');
}

/** What the model reads: how the form works, the same questions for a host that can't show it,
 * and the research method. */
export function planText(plan: Plan): string {
  const ui = formUi(plan);
  const depthWords = ui.quickWord === FORM_UI.quickWord && ui.thoroughWord === FORM_UI.thoroughWord ? ''
    : ` In that message, "${ui.quickWord}" means quick and "${ui.thoroughWord}" means thorough.`;
  const qs = [
    `${ui.deciding} (a sentence)`,
    `${ui.format} ${ui.deck} (${ui.deckNote}); ${ui.brief}; or ${ui.both}.`,
    `${ui.depth} ${ui.quick}; or ${ui.thorough} (${ui.thoroughNote})`,
    `${ui.know} (a sentence, or nothing)`,
    ...plan.extras.map(x => x.type === 'choice' ? `${x.q} (${x.opts.join(' / ')})` : x.q),
  ];
  return `The narrowing form for "${plan.topic}" is showing. When the user submits it, their answers arrive as a message that starts "${ui.intro}".${depthWords} Wait for it; don't research before the answers arrive.

If the form doesn't show (some hosts, such as mobile apps, can't show it) or the user answers in the chat instead, ask these questions in one short message, in the user's language, and wait for the answers:
${qs.map((q, i) => `${i + 1}. ${q}`).join('\n')}

The research method, once you have the answers:
- Scope: research what the user is deciding or wants to understand, at the depth they chose (quick if they didn't say), skipping what they already know, and fitting their answers to the topic questions.
- Search: the options they are choosing between, what each costs and what it leads to, the evidence on the effects that matter for the decision, and the common beliefs the evidence doesn't support. A thorough search goes wider and reads more primary sources.
- No decision: if they name only something to understand, don't look for a choice behind it. Search for how it works, what the evidence says and the common beliefs it doesn't support; a deck then ends on Check yourself, with no decisions.
- Sources: prefer primary ones (official bodies, regulators, makers' specifications, the study itself) and peer-reviewed research, then reviews of that research. Treat vendor and marketing claims as claims. Note the source and its link for every number and fact you will use.
- Gaps: keep a list of what the evidence can't settle, what stays unverified and what depends on the user's own situation; the deck or the brief says it at the end.
- Then call ludify_guide right before you write, and write to that manual. Pass the format they chose: \`format: "deck"\` for "${ui.deckWord}", \`"brief"\` for "${ui.briefWord}", \`"both"\` for "${ui.bothWord}"; a deck if they didn't say. Make only what they chose.`;
}
