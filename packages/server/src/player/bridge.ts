// Runs inside the host's iframe, before the page's script. It connects to the host (MCP Apps), waits
// for ludify_render's result, puts the deck, the brief or both into their JSON blocks and starts the page.
// Both are data: they reach the page only as JSON text, never as markup or code.
import { App } from '@modelcontextprotocol/ext-apps/app-with-deps';
import { fillsComposer } from '../host.ts';
import { followHost } from './height.ts';

declare global {
  interface Window {
    ludifyBoot?: () => void;
    ludifyHost?: { openLink(url: string): unknown; sendMessage(text: string): Promise<unknown>; composer: boolean };
  }
}

const app = new App({ name: 'ludify-player', version: '1' }, {}, { autoResize: false }); // height.ts tells the host the page's size
let started = false;

const say = (text: string) => {
  const main = document.getElementById('main');
  if (!main) return;
  const p = document.createElement('p');
  p.style.cssText = 'padding:2rem 1rem;text-align:center;opacity:.7';
  p.textContent = text;
  main.replaceChildren(p);
};

app.ontoolresult = result => {
  if (started) return;
  const { deck, brief, format = 'deck' } = (result._meta ?? {}) as { deck?: unknown; brief?: unknown; format?: 'deck' | 'brief' };
  if (result.isError || !(deck || brief)) {
    say(result.isError ? `This ${format} had problems, so it is not shown. The assistant will fix it and try again.` : 'No deck arrived.');
    return;
  }
  started = true;
  if (deck) document.getElementById('deck')!.textContent = JSON.stringify(deck);
  if (brief) document.getElementById('brief')!.textContent = JSON.stringify(brief);
  // sendMessage posts the picks as the user's message. Claude puts it in the message box for the
  // user to send (composer), so the deck says to press Enter there; other hosts send it.
  window.ludifyHost = {
    openLink: url => app.openLink({ url }),
    sendMessage: text => app.sendMessage({ role: 'user', content: [{ type: 'text', text }] }),
    composer: fillsComposer(app),
  };
  window.ludifyBoot!();
};

say('Loading the deck…');
app.connect().then(() => followHost(app), () => say('This page plays a Ludify deck inside Claude or ChatGPT.'));
