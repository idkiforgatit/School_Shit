import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine } from "@remixicon/react";
import { useEffect, useRef, useState } from "react";
import { TextareaBase } from "@/components/base/textarea/textarea";
import { spoken, t } from "../say";
import { TouchButton } from "../ui";
import { count, type Deck, newCard, practised, useDecks } from "./decks";
import { type Card, dayOf, isDue, nextInLine } from "./leitner";
import { type AppProps, Field, Own, QuietButton, Scroll, UndoBar, useWanted } from "./parts";
import { newId } from "./saved";

/** "tomorrow", "in 3 days", in the browser's own words. */
const inDays = (days: number) => new Intl.RelativeTimeFormat(spoken(), { numeric: "auto" }).format(days, "day");

/** One card per line: front, then a tab, or else "=", ":" or a dash with a space, then back. The first one splits it. */
const readList = (text: string) =>
  text.split("\n").flatMap((line) => {
    const [, front, back] = line.match(/^(.+?)\t+(.+)$/) ?? line.match(/^(.+?)(?:\s+[-–—=]\s+|\s*:\s+)(.+)$/) ?? [];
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
          changeDeck(deck.id, (d) => practised(d, card.id, right, today));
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
          setUndo({ id: deck.id, text: t`Deleted “${deck.name || t("New deck")}”`, back: () => change((all) => all.toSpliced(at, 0, deck)) });
        }}
        onDeleteCard={(card) => {
          const at = deck.cards.indexOf(card);
          changeDeck(deck.id, (d) => ({ ...d, cards: d.cards.filter((c) => c.id !== card.id) }));
          if (card.front.trim() || card.back.trim())
            setUndo({ id: card.id, text: t("Card deleted"), back: () => changeDeck(deck.id, (d) => ({ ...d, cards: d.cards.toSpliced(at, 0, card) })) });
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
                      <Own className="font-display block text-title-3-medium text-text-primary">{d.name || t("New deck")}</Own>
                      <span className="block text-body-regular text-text-secondary">{count(d.cards.length)}</span>
                    </span>
                    {due ? (
                      <span className="font-display shrink-0 rounded-full bg-button-ghost-background px-3 py-1 text-body-medium text-button-ghost-foreground">{t`${due} to study`}</span>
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
            {t("New deck")}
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
        <QuietButton icon={RiArrowLeftLine} label={t("All decks")} className="rtl:[&_svg]:-scale-x-100" onClick={onBack} />
        <Field
          aria-label={t("Deck name")}
          placeholder={t("Name your deck")}
          autoFocus={!deck.name}
          value={deck.name}
          onChange={(name) => onChange((d) => ({ ...d, name }))}
          fieldClassName="bg-transparent"
          inputClassName="font-display text-title-3-medium"
        />
        <QuietButton icon={RiDeleteBinLine} label={t("Delete this deck")} onClick={onDelete} />
      </div>
      <Scroll className="px-3 pb-3">
        <ol className="flex flex-col gap-2">
          {deck.cards.map((card, i) => (
            <li key={card.id} className="flex items-center gap-1 rounded-2xl bg-background-secondary-default p-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 @lg:flex-row">
                <Side label={t`Card ${i + 1}, front`} hint={t("Front")} value={card.front} autoFocus={card.id === added} onChange={(front) => edit(card, { front })} />
                <Side label={t`Card ${i + 1}, back`} hint={t("Back side")} value={card.back} onChange={(back) => edit(card, { back })} />
              </div>
              <QuietButton icon={RiDeleteBinLine} label={t`Delete card ${i + 1}`} className="hover:bg-background-secondary-hover" onClick={() => onDeleteCard(card)} />
            </li>
          ))}
        </ol>
        {list === undefined ? (
          <div className="mt-2 flex gap-2">
            <TouchButton variant="ghost" leadingIcon={RiAddLine} className="flex-1" onClick={add}>
              {t("Add card")}
            </TouchButton>
            <TouchButton variant="secondary" onClick={() => setList("")}>
              {t("Paste a list")}
            </TouchButton>
          </div>
        ) : (
          <div className="mt-2 flex flex-col gap-2 rounded-2xl bg-background-secondary-default p-2">
            <TextareaBase
              dir={list ? "auto" : undefined}
              aria-label={t("Your list, one card on each line")}
              placeholder={t("le chien = the dog\nle chat = the cat")}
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
                {t("Cancel")}
              </TouchButton>
              <TouchButton
                disabled={!pasted.length}
                onClick={() => {
                  onChange((d) => ({ ...d, cards: [...d.cards.filter((c) => c.front.trim() || c.back.trim()), ...pasted] }));
                  setList(undefined);
                }}
              >
                {pasted.length ? t`Add ${count(pasted.length)}` : t("Add")}
              </TouchButton>
            </div>
          </div>
        )}
      </Scroll>
      <div className="border-t border-separator-border p-3">
        {due.length ? (
          <TouchButton className="w-full" onClick={() => onStudy(due)}>
            {t`Study ${count(due.length)}`}
          </TouchButton>
        ) : (
          <div className="flex min-h-12 items-center justify-center gap-3">
            <p className="text-body-medium text-text-secondary">{ready.length ? t`Done for today. Next ones ${inDays(next - today)}.` : t("Write a front and a back, then you can study.")}</p>
            {ready.length ? (
              <TouchButton variant="secondary" onClick={() => onStudy(ready)}>
                {t("Practise")}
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
      dir={value ? "auto" : undefined}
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
        <QuietButton icon={RiArrowLeftLine} label={t("Back to the deck")} className="rtl:[&_svg]:-scale-x-100" onClick={onEnd} />
        <Own className="font-display min-w-0 flex-1 text-title-3-medium text-text-primary">{deck.name || t("New deck")}</Own>
        {card ? <span className="px-3 text-body-medium text-text-secondary">{t`${line.length} to go`}</span> : null}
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
              {/* Each line goes its own way: a formula and what it says about it */}
              <span id="card-side" className="font-display text-title-1-medium wrap-anywhere whitespace-pre-line text-text-primary [unicode-bidi:plaintext]">{turned ? card.back : card.front}</span>
              <span dir="auto" className="text-body-regular text-text-secondary">{turned ? card.front.split("\n")[0] : t("Tap to turn")}</span>
            </span>
          </button>
          <div className="grid grid-cols-2 gap-2 p-3 pt-0">
            <TouchButton variant="secondary" disabled={!turned} onClick={() => say(false)}>
              {t("Again")}
            </TouchButton>
            <TouchButton ref={right} aria-describedby="card-side" disabled={!turned} onClick={() => say(true)}>
              {t("Got it")}
            </TouchButton>
          </div>
        </>
      ) : (
        <div className="grid flex-1 place-content-center gap-4 p-6 text-center">
          <p className="font-display text-title-1-medium text-text-primary">{t("You know them all")}</p>
          <p className="text-body-regular text-text-secondary">{t("They come back on another day, a bit later each time.")}</p>
          <TouchButton autoFocus onClick={onEnd}>{t("Done")}</TouchButton>
        </div>
      )}
    </>
  );
}
