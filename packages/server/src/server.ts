// The Ludify MCP server: one stateless McpServer per request, with `ludify_plan` and the narrowing
// form it opens, `ludify_guide` (the manuals for writing a deck and a brief), `ludify_render` and the deck player it
// opens, which also shows a brief on its own. Nothing is stored; the plan, the deck and the brief
// travel to their pages inside the tool result.
import { McpServer, createMcpHandler, type CallToolResult } from '@modelcontextprotocol/server';
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { partialDeck, validateDeck, type Deck } from '@ludify/deck/validate';
import { sectionIds, validateBrief, type Brief } from '@ludify/deck/validate-brief';
import * as z from 'zod';
import { FORM_HTML } from './form.gen.ts';
import { BOTH_GUIDE, BRIEF_GUIDE, DECK_GUIDE } from './guide.gen.ts';
import { checkWords, FORM_UI, planText, validatePlan } from './plan.ts';
import { PLAYER_HTML } from './player.gen.ts';

// Hosts cache a UI resource by its URI, so a player change that old pages can't take bumps it.
export const PLAYER_URI = 'ui://ludify/deck-player-v13.html';
export const FORM_URI = 'ui://ludify/plan-form-v3.html';

// The engine's stylesheet loads its fonts from Google Fonts; the host's sandbox allows only these.
const FONT_ORIGINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

const cardCount = (deck: Deck) => deck.worlds.reduce((n, w) => n + w.cards.length, 0);

// Progress is saved under `ui.key`; a deck without one gets a key from its content, so two decks
// on the same host origin don't share progress.
async function withKey(deck: Deck): Promise<Deck> {
  if (typeof deck.ui?.key === 'string' && deck.ui.key) return deck;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(deck.worlds)));
  const hex = [...new Uint8Array(digest).slice(0, 6)].map(b => b.toString(16).padStart(2, '0')).join('');
  return { ...deck, ui: { ...deck.ui, key: `ludify:${hex}` } };
}

const bullets = (errors: string[]) => errors.map(e => `- ${e}`).join('\n');

// The server keeps nothing between calls, so the model says which try this is. Attempt 1 of an
// invalid deck returns the errors; from attempt 2 on, the valid cards play under a note naming the
// cards left out, unless a deck-level problem leaves nothing to play.
// `sections` holds the ids in a brief sent with it, for the cards that name one.
export async function render(input: unknown, attempt = 1, sections: Set<string> | null = null): Promise<CallToolResult> {
  const result = validateDeck(input, sections);
  const played = result.ok || attempt >= 2 ? partialDeck(result) : null;
  if (!played) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: 'The deck was not shown because it has these problems:\n'
          + bullets(result.errors)
          + `\nFix every one and call ludify_render again with the whole deck and \`attempt: ${attempt + 1}\`. Call ludify_guide for the deck format and writing rules.`,
      }],
    };
  }
  const deck = await withKey(played);
  const cards = cardCount(deck);
  const left = result.skipped.length;
  const text = `The deck is playing inline: ${cards} cards in ${deck.worlds.length} worlds.`
    + (result.ok ? '' : (left
      ? ` ${left} card${left === 1 ? ' was' : 's were'} left out, and a note at the top of the deck names them for the user.`
      : ' No card was left out; a broken `ui` string shows in English.')
      + ` It still had these problems:\n${bullets(result.errors)}\nTell the user in one line that some cards were left out; call ludify_render again only if they ask for a fixed deck.`);
  return {
    content: [{ type: 'text', text }],
    // The player reads the deck from here; hosts pass `_meta` to the app and keep it out of the model's context.
    _meta: { deck },
  };
}

// A brief on its own, in the same player. A partly broken one shows at once without its broken blocks,
// because sending a whole brief again costs minutes; the errors go to the model only. A broken frame
// leaves nothing to show, so it comes back as the list to fix; `format` tells the player which of the
// two it isn't showing.
export function renderBrief(input: unknown): CallToolResult {
  const { brief, errors } = validateBrief(input);
  if (!brief) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: 'The brief was not shown because it has these problems:\n'
          + bullets(errors)
          + '\nFix every one and call ludify_render again with the whole brief. Call ludify_guide with `format: "brief"` for the format and writing rules.',
      }],
      _meta: { format: 'brief' },
    };
  }
  return {
    content: [{ type: 'text', text: briefText(brief, errors, 'The brief is showing inline', 'call ludify_render again') }],
    // The player reads the brief from here, with `skipped` naming what is left out.
    _meta: { brief },
  };
}

// What the model hears about a brief that shows: `where` it is, and what was wrong with it.
function briefText(brief: Brief, errors: string[], where: string, again: string): string {
  const sections = brief.parts.reduce((n, p) => n + p.sections.length, 0);
  const left = brief.skipped?.length ?? 0;
  return `${where}: ${sections} sections in ${brief.parts.length} parts.`
    + (errors.length === 0 ? '' : (left
      ? ` Something is left out of ${left} section${left === 1 ? '' : 's'}, and a note at the top of the brief names ${left === 1 ? 'it' : 'them'} for the user.`
      : ' Nothing was left out; a broken `ui` string shows in English, and a broken `wanted` link is hidden.')
      + ` It had these problems:\n${bullets(errors)}\n`
      + (left ? 'Tell the user in one line that some of the brief is left out; ' : 'Tell the user in one line that the brief had small problems but nothing is missing; ')
      + `${again} only if they ask for a fixed brief.`);
}

// ludify_render: a deck, a brief on its own, or both, for the player's Deck and Brief tabs. The brief's
// problems never stop the deck: without a brief to show it plays alone, and the player leaves out a
// link to a section that isn't there.
export async function renderCall({ deck, brief, attempt }: { deck?: unknown; brief?: unknown; attempt?: number }): Promise<CallToolResult> {
  if (deck == null && brief == null)
    return { isError: true, content: [{ type: 'text', text: 'Nothing was shown: ludify_render needs a `deck` or a `brief`. Call it again with one of them, or both.' }] };
  if (deck == null) return renderBrief(brief);
  if (brief == null) return render(deck, attempt);
  const played = await render(deck, attempt, sectionIds(brief)), { brief: shown, errors } = validateBrief(brief);
  const again = 'call ludify_render again, with the deck and the brief,';
  const text = played.isError ? `This call had a brief too: ${errors.length ? `fix these problems in it, and send it again with the deck:\n${bullets(errors)}` : 'send it again with the deck.'}`
    : shown ? briefText(shown, errors, 'The brief is in the Brief tab beside it', again)
      : `The brief was not shown, so the deck plays without it. It has these problems:\n${bullets(errors)}\nTell the user in one line that the brief is missing; ${again} only if they ask for it.`;
  return { ...played, content: [...played.content, { type: 'text', text }], ...(!played.isError && { _meta: { ...played._meta, ...(shown && { brief: shown }) } }) };
}

// ludify_plan: checks the model's extras like a deck; valid ones go to the form in `_meta.plan`,
// with the questions and the research method as text for the model. A bad `lang` or `ui` string is
// only named in the text: the form shows, with the English in its place.
export function plan(topic: unknown, extras: unknown, lang?: unknown, ui?: unknown): CallToolResult {
  const { words, dropped } = checkWords(lang, ui);
  const result = validatePlan(topic, extras, words);
  if (!result.plan) {
    return {
      isError: true,
      content: [{
        type: 'text',
        text: 'The narrowing form was not shown because of these problems:\n'
          + bullets(result.errors)
          + '\nFix every one and call ludify_plan again, or leave `extras` out to ask only the four fixed questions.'
          + (dropped.length ? `\nFix these too; until then the form uses English in their place:\n${bullets(dropped)}` : ''),
      }],
      ...(Object.keys(words).length > 0 && { _meta: { words } }),
    };
  }
  const note = dropped.length
    ? `\n\nThese form strings had problems, so the form shows its English in their place:\n${bullets(dropped)}\nThe form is showing all the same: don't call ludify_plan again for them, and write them right next time.`
    : '';
  return { content: [{ type: 'text', text: planText(result.plan) + note }], _meta: { plan: result.plan } };
}

// ludify_guide: only the manuals the format needs. With both the model hears first how the two go together.
export const GUIDES = { deck: DECK_GUIDE, brief: BRIEF_GUIDE, both: `${BOTH_GUIDE}\n${DECK_GUIDE}\n${BRIEF_GUIDE}` };

// Which of the two to make, the same words wherever a tool says it.
const WHICH = 'A deck is a short game of cards that gets someone new to a topic into it, in about ten minutes; '
  + 'a brief is a reference page for someone who knows the basics or wants depth: the answer first, then visuals, and an action plan when they are deciding something. ';

export function createServer(): McpServer {
  const server = new McpServer({ name: 'ludify', version: '0.1.0' });

  registerAppResource(server, 'Ludify deck player', PLAYER_URI, { description: 'Plays a Ludify deck.' }, async () => ({
    contents: [{ uri: PLAYER_URI, mimeType: RESOURCE_MIME_TYPE, text: PLAYER_HTML,
      // clipboardWrite: an action plan's Copy buttons. A host may ignore it; the page then selects the text.
      _meta: { ui: { csp: { resourceDomains: FONT_ORIGINS }, permissions: { clipboardWrite: {} } } } }],
  }));

  registerAppResource(server, 'Ludify narrowing form', FORM_URI, { description: 'Asks what the research should cover.' }, async () => ({
    contents: [{ uri: FORM_URI, mimeType: RESOURCE_MIME_TYPE, text: FORM_HTML, _meta: { ui: { csp: { resourceDomains: FONT_ORIGINS } } } }],
  }));

  registerAppTool(server, 'ludify_plan', {
    title: 'Plan a Ludify deck or brief',
    description: 'Call it first when the user asks for a Ludify deck or brief on a topic that still needs researching. '
      + 'Shows the narrowing form (what they are deciding or want to understand, whether to make a deck, a brief or both, how deep to go, what they already know, and up to three questions you add for this topic), '
      + 'whose answers come back as a "My Ludify plan" message (in the user\'s language, with `lang` and `ui`); returns the same questions as text for hosts that can\'t show the form, and the research method. '
      + 'Skip it when the research is already in the chat, attached or pasted, or when a message from a deck asks for its brief: go to ludify_guide.',
    inputSchema: z.object({
      topic: z.string().describe('The topic in a few words, in the user\'s language.'),
      extras: z.unknown().optional().describe('Up to three questions about this topic that would change the research (e.g. country, budget, house size), '
        + 'in the user\'s language, plain text: a JSON list of {"type": "choice", "q": "...", "opts": ["...", "..."]} (2 to 6 options) '
        + 'or {"type": "text", "q": "..."}. Leave it out when the four fixed questions are enough.'),
      lang: z.unknown().optional().describe('The user\'s language as a BCP 47 tag, such as "ro" or "pt-BR". Give it whenever that isn\'t English.'),
      ui: z.unknown().optional().describe('The form\'s own words. When the user\'s language isn\'t English, translate every string below into it and send them as a JSON object under the same keys: '
        + 'plain text, each at most twice as long as its English (a short one up to 80 characters). `intro` starts the message the form posts, `deckWord`, `briefWord` and `bothWord` are the format in it, and `quickWord` and `thoroughWord` the depth. '
        + `A string you leave out shows in English. Leave \`ui\` out for a user who writes in English. The strings: ${JSON.stringify(FORM_UI)}`),
    }),
    annotations: { title: 'Plan a Ludify deck or brief', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: FORM_URI } },
  }, async ({ topic, extras, lang, ui }) => plan(topic, extras, lang, ui));

  server.registerTool('ludify_guide', {
    title: 'How to write a Ludify deck or brief',
    description: 'Returns the manual for writing a Ludify deck, a brief, or both: the card types or blocks, the writing and source rules, depth and structure, '
      + 'and the JSON Schema. ' + WHICH + 'Make what the user asked for, and a deck when they didn\'t say. '
      + 'Call it right before you write, also when the research is already in the chat, '
      + 'in an attached file or pasted in (then skip ludify_plan). It also says how to answer a "My Ludify picks" or "My Ludify threads" message. '
      + 'When a message from a deck asks for its brief ("Write me the brief for this Ludify deck.", in the deck\'s language), call it with `format: "brief"`.',
    inputSchema: z.object({
      format: z.enum(['deck', 'brief', 'both']).optional().describe('What you are about to write: "deck" (the default), "brief", or "both" only when the user asked for both.'),
    }),
    annotations: { title: 'How to write a Ludify deck or brief', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ format = 'deck' }) => ({ content: [{ type: 'text', text: GUIDES[format] }] }));

  registerAppTool(server, 'ludify_render', {
    title: 'Show a Ludify deck or brief',
    description: 'Checks a Ludify deck (JSON) and plays it inline as cards the user can tap through, or checks a Ludify brief (JSON) and shows it inline as a page to browse. '
      + 'Give a `deck`, a `brief`, or both when the user asked for both: one message then shows them under a Deck and a Brief tab. If it can\'t be shown, returns the list of problems to fix. '
      + 'For a deck, call it again with `attempt: 2` after fixing; from then on, cards that are still broken are left out with a note to the user. '
      + 'Call ludify_guide first, with `format: "brief"` for a brief or `"both"` for both, and write to its format.',
    inputSchema: z.object({
      deck: z.unknown().optional().describe('The deck: a JSON object with `lang`, `ui` and `worlds`, written to the format ludify_guide gives.'),
      brief: z.unknown().optional().describe('The brief: a JSON object with `lang`, `depth`, `hero` and `parts`, written to the format ludify_guide gives with `format: "brief"`. With a `deck` in the same call, a card opens a section by naming its `id`.'),
      attempt: z.number().int().min(1).optional().describe('Which try at a deck this is: leave it out the first time, then 2, 3 and so on as the error asks. '
        + 'From 2 on, a deck that still has broken cards plays without them.'),
    }),
    annotations: { title: 'Show a Ludify deck or brief', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: PLAYER_URI } },
  }, async input => renderCall(input));

  return server;
}

export const mcpHandler = createMcpHandler(() => createServer());
