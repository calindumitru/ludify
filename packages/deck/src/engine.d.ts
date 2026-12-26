// What engine.js gives and takes, for the TypeScript around it.

/** The brief that came with the deck (both.ts). */
type BriefBeside = {
  /** Every section the brief shows: its id and short name. */
  shorts: Map<string, string>;
  /** The brief is in front of the deck. */
  showing(): boolean;
  /** Goes to a section from the card with this headline. */
  open(section: string, card: string): void;
};

/** Plays the deck in the page's JSON block. Returns the way to its decision world, if it ends on one. */
export function playDeck(brief?: BriefBeside): { title: string; open(): void } | null;
