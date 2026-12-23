import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine } from "@remixicon/react";
import { useEffect, useRef, useState } from "react";
import { TextareaBase } from "@/components/base/textarea/textarea";
import { TouchButton } from "../ui";
import { answer, type Card, dayOf, isDue, nextInLine } from "./leitner";
import { type AppProps, Field, QuietButton, Scroll, UndoBar, useWanted } from "./parts";
import { isRecord, newId, useSaved } from "./saved";

type Deck = { id: string; name: string; cards: Card[] };

const newCard = (front = "", back = "", id = newId()): Card => ({ id, front, back, box: 1, due: 0 });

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

const count = (n: number) => `${n} ${n === 1 ? "card" : "cards"}`;

/** "tomorrow", "in 3 days", in the browser's own words. */
const inDays = (days: number) => new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(days, "day");

export const useDecks = () => useSaved("decks", READY_MADE, check);

/** One card per line: front, then a tab, "=", ":" or a dash with a space, then back. The first one splits it. */
const readList = (text: string) =>
  text.split("\n").flatMap((line) => {
    const [, front, back] = line.match(/^(.+?)(?:\t+|\s+[-–—=]\s+|\s*:\s+)(.+)$/) ?? [];
    return front && back ? [newCard(front.trim(), back.trim())] : [];
  });

export function Cards({ wanted }: AppProps) {
  const [decks, change] = useDecks();
  const [openId, setOpenId] = useState<string>();
  const [line, setLine] = useState<string[]>(); // the round you're in
  const [undo, setUndo] = useState<{ id: string; text: string; back: () => void }>();
  const deck = decks.find((d) => d.id === openId);
  const today = dayOf(new Date());
  useWanted(wanted, (id) => {
    setOpenId(id);
    setLine(undefined);
  });

  const changeDeck = (id: string, to: (deck: Deck) => Deck) => change((all) => all.map((d) => (d.id === id ? to(d) : d)));

  let page;
  if (deck && line) {
    page = (
      <Study
        deck={deck}
        line={line}
        onAnswer={(card, right) => {
          // Practising a card you already know today doesn't move it, or it would stay away too long
          if (isDue(card, today) || !right) changeDeck(deck.id, (d) => ({ ...d, cards: d.cards.map((c) => (c.id === card.id ? answer(c, right, today) : c)) }));
          setLine(nextInLine(line, right));
        }}
        onEnd={() => setLine(undefined)}
      />
    );
  } else if (deck) {
    page = (
      <DeckPage
        key={deck.id}
        deck={deck}
        today={today}
        onChange={(to) => changeDeck(deck.id, to)}
        onStudy={(cards) => setLine(cards.map((c) => c.id))}
        onBack={() => setOpenId(undefined)}
        onDelete={() => {
          const at = decks.indexOf(deck);
          change((all) => all.filter((d) => d.id !== deck.id));
          setOpenId(undefined);
          setUndo({ id: deck.id, text: `Deleted “${deck.name || "New deck"}”`, back: () => change((all) => all.toSpliced(at, 0, deck)) });
        }}
        onDeleteCard={(card) => {
          const at = deck.cards.indexOf(card);
          changeDeck(deck.id, (d) => ({ ...d, cards: d.cards.filter((c) => c.id !== card.id) }));
          if (card.front.trim() || card.back.trim())
            setUndo({ id: card.id, text: "Card deleted", back: () => changeDeck(deck.id, (d) => ({ ...d, cards: d.cards.toSpliced(at, 0, card) })) });
        }}
      />
    );
  } else {
    page = (
      <>
        <Scroll className="px-3 pb-3">
          <ul className="flex flex-col gap-2">
            {decks.map((d) => {
              const due = d.cards.filter((c) => isDue(c, today)).length;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(d.id)}
                    className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-2xl bg-background-secondary-default px-4 py-3 text-start outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="font-display block truncate text-title-3-medium text-text-primary">{d.name || "New deck"}</span>
                      <span className="block text-body-regular text-text-secondary">{count(d.cards.length)}</span>
                    </span>
                    {due ? (
                      <span className="font-display shrink-0 rounded-full bg-button-ghost-background px-3 py-1 text-body-medium text-button-ghost-foreground">{due} to study</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </Scroll>
        <div className="border-t border-separator-border p-3">
          <TouchButton
            leadingIcon={RiAddLine}
            className="w-full"
            onClick={() => {
              const made: Deck = { id: newId(), name: "", cards: [newCard()] };
              change((all) => [...all, made]);
              setOpenId(made.id);
            }}
          >
            New deck
          </TouchButton>
        </div>
      </>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {page}
      {undo ? (
        <UndoBar
          key={undo.id}
          text={undo.text}
          onGone={() => setUndo(undefined)}
          onUndo={() => {
            undo.back();
            setUndo(undefined);
          }}
        />
      ) : null}
    </div>
  );
}

function DeckPage({ deck, today, onChange, onStudy, onBack, onDelete, onDeleteCard }: {
  deck: Deck;
  today: number;
  onChange: (to: (deck: Deck) => Deck) => void;
  onStudy: (cards: Card[]) => void;
  onBack: () => void;
  onDelete: () => void;
  onDeleteCard: (card: Card) => void;
}) {
  const [added, setAdded] = useState<string>(); // its front field gets the cursor
  const [list, setList] = useState<string>(); // what you paste, while that is open
  const due = deck.cards.filter((c) => isDue(c, today));
  const ready = deck.cards.filter((c) => c.front.trim() && c.back.trim());
  const pasted = readList(list ?? "");
  const next = Math.min(...ready.map((c) => c.due));

  const add = () => {
    const card = newCard();
    onChange((d) => ({ ...d, cards: [...d.cards, card] }));
    setAdded(card.id);
  };
  const edit = (card: Card, words: Partial<Card>) => onChange((d) => ({ ...d, cards: d.cards.map((c) => (c.id === card.id ? { ...c, ...words } : c)) }));

  return (
    <>
      <div className="flex items-center gap-1 px-2 pb-2">
        <QuietButton icon={RiArrowLeftLine} label="All decks" onClick={onBack} />
        <Field
          aria-label="Deck name"
          placeholder="Name your deck"
          autoFocus={!deck.name}
          value={deck.name}
          onChange={(name) => onChange((d) => ({ ...d, name }))}
          fieldClassName="bg-transparent"
          inputClassName="font-display text-title-3-medium"
        />
        <QuietButton icon={RiDeleteBinLine} label="Delete this deck" onClick={onDelete} />
      </div>
      <Scroll className="px-3 pb-3">
        <ol className="flex flex-col gap-2">
          {deck.cards.map((card, i) => (
            <li key={card.id} className="flex items-center gap-1 rounded-2xl bg-background-secondary-default p-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 @lg:flex-row">
                <Side label={`Card ${i + 1}, front`} hint="Front" value={card.front} autoFocus={card.id === added} onChange={(front) => edit(card, { front })} />
                <Side label={`Card ${i + 1}, back`} hint="Back" value={card.back} onChange={(back) => edit(card, { back })} />
              </div>
              <QuietButton icon={RiDeleteBinLine} label={`Delete card ${i + 1}`} className="hover:bg-background-secondary-hover" onClick={() => onDeleteCard(card)} />
            </li>
          ))}
        </ol>
        {list === undefined ? (
          <div className="mt-2 flex gap-2">
            <TouchButton variant="ghost" leadingIcon={RiAddLine} className="flex-1" onClick={add}>
              Add card
            </TouchButton>
            <TouchButton variant="secondary" onClick={() => setList("")}>
              Paste a list
            </TouchButton>
          </div>
        ) : (
          <div className="mt-2 flex flex-col gap-2 rounded-2xl bg-background-secondary-default p-2">
            <TextareaBase
              aria-label="Your list, one card on each line"
              placeholder={"le chien = the dog\nle chat = the cat"}
              autoFocus
              rows={5}
              resize="none"
              value={list}
              onChange={(e) => setList(e.target.value)}
              fieldClassName="rounded-xl bg-background-primary-default p-0"
              className="px-3 py-2.5 text-headline-regular"
            />
            <div className="grid grid-cols-2 gap-2">
              <TouchButton variant="secondary" onClick={() => setList(undefined)}>
                Cancel
              </TouchButton>
              <TouchButton
                disabled={!pasted.length}
                onClick={() => {
                  onChange((d) => ({ ...d, cards: [...d.cards.filter((c) => c.front.trim() || c.back.trim()), ...pasted] }));
                  setList(undefined);
                }}
              >
                {pasted.length ? `Add ${count(pasted.length)}` : "Add"}
              </TouchButton>
            </div>
          </div>
        )}
      </Scroll>
      <div className="border-t border-separator-border p-3">
        {due.length ? (
          <TouchButton className="w-full" onClick={() => onStudy(due)}>
            Study {count(due.length)}
          </TouchButton>
        ) : (
          <div className="flex min-h-12 items-center justify-center gap-3">
            <p className="text-body-medium text-text-secondary">{ready.length ? `Done for today. Next ones ${inDays(next - today)}.` : "Write a front and a back, then you can study."}</p>
            {ready.length ? (
              <TouchButton variant="secondary" onClick={() => onStudy(ready)}>
                Practise
              </TouchButton>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}

/** One side of a card. Grows with what you write. */
function Side({ label, hint, value, autoFocus, onChange }: { label: string; hint: string; value: string; autoFocus?: boolean; onChange: (text: string) => void }) {
  return (
    <TextareaBase
      aria-label={label}
      placeholder={hint}
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={1}
      resize="none"
      fieldClassName="min-w-0 flex-1 rounded-xl bg-background-primary-default p-0"
      className="field-sizing-content px-3 py-2.5 text-headline-regular"
    />
  );
}

function Study({ deck, line, onAnswer, onEnd }: { deck: Deck; line: string[]; onAnswer: (card: Card, right: boolean) => void; onEnd: () => void }) {
  const [turned, setTurned] = useState(false);
  const face = useRef<HTMLButtonElement>(null);
  const right = useRef<HTMLButtonElement>(null);
  const card = deck.cards.find((c) => c.id === line[0]);

  // Keyboard: Enter turns the card, Enter again says "Got it"
  useEffect(() => {
    (turned ? right : face).current?.focus();
  }, [turned, card]);

  const say = (yes: boolean) => {
    if (!card) return;
    setTurned(false);
    onAnswer(card, yes);
  };

  return (
    <>
      <div className="flex items-center gap-1 px-2 pb-2">
        <QuietButton icon={RiArrowLeftLine} label="Back to the deck" onClick={onEnd} />
        <span className="font-display min-w-0 flex-1 truncate text-title-3-medium text-text-primary">{deck.name || "New deck"}</span>
        {card ? <span className="px-3 text-body-medium text-text-secondary">{line.length} to go</span> : null}
      </div>
      {card ? (
        <>
          <button
            ref={face}
            type="button"
            onClick={() => setTurned(!turned)}
            className="mx-3 mb-3 min-h-0 flex-1 cursor-pointer overflow-y-auto rounded-3xl bg-background-secondary-default p-4 text-center outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <span key={`${card.id} ${turned}`} className="card-in flex min-h-full flex-col items-center justify-center gap-3">
              <span className="font-display text-title-1-medium wrap-anywhere whitespace-pre-line text-text-primary">{turned ? card.back : card.front}</span>
              <span className="text-body-regular text-text-secondary">{turned ? card.front.split("\n")[0] : "Tap to turn"}</span>
            </span>
          </button>
          <div className="grid grid-cols-2 gap-2 p-3 pt-0">
            <TouchButton variant="secondary" disabled={!turned} onClick={() => say(false)}>
              Again
            </TouchButton>
            <TouchButton ref={right} disabled={!turned} onClick={() => say(true)}>
              Got it
            </TouchButton>
          </div>
        </>
      ) : (
        <div className="grid flex-1 place-content-center gap-4 p-6 text-center">
          <p className="font-display text-title-1-medium text-text-primary">You know them all</p>
          <p className="text-body-regular text-text-secondary">They come back on another day, a bit later each time.</p>
          <TouchButton autoFocus onClick={onEnd}>Done</TouchButton>
        </div>
      )}
    </>
  );
}
