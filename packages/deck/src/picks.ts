// The picks: the options the user chose on a deck's decision cards. The summary card shows them as
// lines, and its Send to chat button posts them to the chat as one short message. Both are plain
// text: the Markdown-lite marks come off, and a link keeps its text and drops its address.
// After a Check-yourself world the summary lists threads instead, and the message has the ticked ones.
// Both messages end with the cards marked Go deeper, and Write the brief posts the same under a request.

type Card = { type?: unknown; h?: unknown; short?: unknown; opts?: unknown };
type World = { id?: unknown; cards: Card[] };
export type PicksWords = { intro: unknown; skipped: unknown };

/** Model text without its Markdown-lite: **bold** and `code` marks go, [text](url) keeps its text. */
export const plain = (x: unknown) => String(x ?? '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '');

/** One line per decision the summary card's `from` names: its short name, then the option chosen
 * (or the deck's word for skipped). Refs that name no card are left out. `answers` is keyed
 * "worldId:cardIndex", as the engine saves them. */
export function picksLines(worlds: World[], from: unknown, answers: Record<string, unknown>, words: PicksWords): string[] {
  const refs = Array.isArray(from) ? from : [];
  return refs.flatMap(ref => {
    if (!Array.isArray(ref)) return [];
    const [wk, ci] = ref;
    const w = worlds.find(x => x.id === wk);
    const card = w && Number.isInteger(ci) ? w.cards[ci] : undefined;
    if (!card) return [];
    const a = Object.hasOwn(answers, `${wk}:${ci}`) ? answers[`${wk}:${ci}`] : undefined;
    const opts = Array.isArray(card.opts) ? card.opts : [];
    const opt = Number.isInteger(a) ? opts[a as number] : undefined;
    return [`${plain(card.short ?? card.h)}: ${opt == null ? plain(words.skipped) : plain(opt)}`];
  });
}

/** The message Send to chat posts: the deck's intro line ("My Ludify picks:"), then a dash per pick. */
export function picksMessage(worlds: World[], from: unknown, answers: Record<string, unknown>, words: PicksWords): string {
  return [plain(words.intro), ...picksLines(worlds, from, answers, words).map(l => `- ${l}`)].join('\n');
}

/** The message Send to chat posts after a Check-yourself world: the deck's intro line, then a dash per
 * ticked thread. Null when none is ticked, so there is nothing to send. */
export function threadsMessage(threads: unknown, ticked: unknown, intro: unknown): string | null {
  const on = Array.isArray(ticked) ? ticked : [];
  const lines = (Array.isArray(threads) ? threads : []).filter((_, i) => on.includes(i)).map(t => `- ${plain(t)}`);
  return lines.length ? [plain(intro), ...lines].join('\n') : null;
}

/** The headings of the cards marked Go deeper, in the deck's order. `marks` is keyed like the answers. */
export const markedCards = (worlds: World[], marks: Record<string, unknown>): string[] =>
  worlds.flatMap(w => w.cards.flatMap((c, i) => (c.type !== 'summary' && Object.hasOwn(marks, `${w.id}:${i}`) ? [plain(c.h)] : [])));

/** The marked cards as part of a message: the deck's intro line, then a dash per card. Null when none is marked. */
export const marksMessage = (marked: string[], intro: unknown): string | null =>
  (marked.length ? [plain(intro), ...marked.map(h => `- ${h}`)].join('\n') : null);

/** One message from the parts that are there, a blank line between them; null when none is. */
export const joinParts = (...parts: (string | null)[]): string | null => parts.filter(p => p != null).join('\n\n') || null;
