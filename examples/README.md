# Example decks

Decks are data: JSON with `ui` (strings) and `worlds` (cards), in the format of the deck engine's
[deck reference](../packages/deck/deck.md): a `guess` card's `fmt` is a template string (`"{v} min"`,
`"{v:2}"` for two decimals), never a function. The JSON Schema is
[deck.schema.json](../packages/deck/deck.schema.json). Check a deck with
`node packages/deck/scripts/validate.ts <deck.json>`, and build one into a playable page with
`node packages/deck/scripts/build.ts <deck.json> <out.html>`.

- [adhd-learning-deck.json](adhd-learning-deck.json): *What actually keeps ADHD brains reading*. The
  science of attention, reward timing and learning design, ending on a Check-yourself world. Every
  card's source, grade and figures come from [docs/evidence.md](../docs/evidence.md).
