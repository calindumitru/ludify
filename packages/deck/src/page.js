// What the page shows: the deck, the brief, or the two under tabs. Both arrive as JSON in a script
// block, never as code.
import { showBoth } from './both.ts';
import { showBrief } from './brief-page.ts';
import { playDeck } from './engine.js';

const [brief, deck] = ['brief', 'deck'].map(id => JSON.parse(document.getElementById(id).textContent || 'null'));
if (brief && deck) showBoth(brief, deck);
else if (brief) showBrief(brief);
else playDeck();
