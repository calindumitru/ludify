# How to write a deck and a brief together

You are writing a deck and a brief from the same research, for one `ludify_render` call:
`{"deck": <the deck>, "brief": <the brief>}`. The user gets one message, with a Deck tab and a Brief
tab. The deck's manual comes next, then the brief's. Follow both, and where they say to call
`ludify_render` with one of the two, send both.

- **Write each on its own,** to its own manual, in the same language. Neither needs the other to make sense, and neither mentions
  it: no "as the deck showed", no "see the brief". Leave the brief's `wanted` out.
- **Link a card to a section** with `"brief": "<section id>"` on the card, only where a section of the brief really says
  more on that card's point. Any card can have one, and many won't. The card then shows "More in the
  brief", which opens that section, and a bar there leads back to the card.
- **Use the ids in your brief.** A card that names an id the brief doesn't have is a broken card.
- **Ludify adds the rest:** the tabs, the way back, and a button at the end of `decisions` that opens the
  deck's last world, where the picks are made. Don't write any of these into the text.
- **If the deck is turned down,** fix it and send both again, with the next `attempt`. A
  problem in the brief never stops the deck: the tool says what is missing from the brief, and you tell
  the user in one line.
