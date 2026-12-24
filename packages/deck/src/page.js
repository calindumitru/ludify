// What the page shows: the brief when there is one, else the deck. Both arrive as JSON in a script
// block, never as code.
import { showBrief } from './brief-page.ts';
import { playDeck } from './engine.js';

const brief = JSON.parse(document.getElementById('brief').textContent);
if (brief) showBrief(brief);
else playDeck();
