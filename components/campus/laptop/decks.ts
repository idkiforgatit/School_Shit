// The flashcards you keep, used by the Cards app and the paper plane fight.
import { answer, type Card, isDue } from "./leitner";
import { isRecord, newId, useSaved } from "./saved";

export type Deck = { id: string; name: string; cards: Card[] };

export const newCard = (front = "", back = "", id = newId()): Card => ({ id, front, back, box: 1, due: 0 });

const READY_MADE: Deck[] = [
  {
    id: "equations",
    name: "Solving equations",
    cards: [
      ["x + 7 = 12", "x = 5\nTake 7 from both sides"],
      ["x − 4 = 9", "x = 13\nAdd 4 to both sides"],
      ["4x = 28", "x = 7\nDivide both sides by 4"],
      ["x ÷ 3 = 6", "x = 18\nMultiply both sides by 3"],
      ["3x + 5 = 20\nWhat do you do first?", "Subtract 5 from both sides\n3x = 15"],
      ["3x + 5 = 20", "x = 5"],
      ["2x − 3 = 11", "x = 7"],
      ["5x + 2 = 3x + 10", "x = 4\nTake 3x from both sides first"],
      ["2(x + 4) = 18", "x = 5\nDivide both sides by 2 first"],
    ].map(([front, back], i) => newCard(front, back, `equation-${i}`)),
  },
  {
    id: "symbols",
    name: "Chemical symbols",
    cards: [
      ["Na", "Sodium"], ["K", "Potassium"], ["Fe", "Iron"], ["Cu", "Copper"], ["Ag", "Silver"], ["Au", "Gold"], ["Pb", "Lead"],
      ["Hg", "Mercury"], ["Sn", "Tin"], ["P", "Phosphorus"], ["S", "Sulfur"], ["Ca", "Calcium"],
    ].map(([front, back]) => newCard(front, back, `symbol-${front}`)),
  },
];

/** Keeps every card that still has its words, and puts its box right if that is broken. */
function check(stored: unknown): Deck[] | undefined {
  if (!Array.isArray(stored)) return undefined;
  return stored.filter(isRecord).flatMap((deck) => {
    if (typeof deck.id !== "string" || typeof deck.name !== "string" || !Array.isArray(deck.cards)) return [];
    const cards = deck.cards.filter(isRecord).flatMap((c): Card[] => {
      if (typeof c.id !== "string" || typeof c.front !== "string" || typeof c.back !== "string") return [];
      const { id, front, back, box, due } = c;
      const good = typeof due === "number" && typeof box === "number" && Number.isInteger(box) && box >= 1 && box <= 5;
      return [good ? { id, front, back, box, due } : newCard(front, back, id)];
    });
    return [{ id: deck.id, name: deck.name, cards }];
  });
}

export const useDecks = () => useSaved("decks", READY_MADE, check);

/** The deck after you had to know a card. One you already know today doesn't move, or it would stay away too long. */
export const practised = (deck: Deck, id: string, right: boolean, today: number): Deck => ({
  ...deck,
  cards: deck.cards.map((c) => (c.id === id && (isDue(c, today) || !right) ? answer(c, right, today) : c)),
});
