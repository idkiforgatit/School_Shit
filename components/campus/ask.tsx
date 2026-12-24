"use client";
// One question in between, for something you do in the room: the vending machine wants to be paid with an answer.

import { useState } from "react";
import { useQuiz } from "./quiz-panel";
import { t } from "./say";
import { Card } from "./together";
import { Answer, Slab, useKey } from "./ui";
import type { Ask } from "./world";

/** `onDone` takes it away. You see what was right before that. */
export function AskCard({ ask, onDone }: { ask: Ask; onDone: () => void }) {
  const quiz = useQuiz("room", 0.5);
  const [round] = useState(() => quiz.round(() => {}));
  const [question] = useState(() => round.next());
  const [picked, setPicked] = useState<number>();
  const right = picked !== undefined && question.options[picked].hint === undefined;
  const pick = (i: number) => {
    if (picked !== undefined || !question.options[i]) return;
    setPicked(i);
    round.tried(question, question.options[i].hint === undefined);
  };
  const close = () => {
    ask.done(picked === undefined ? undefined : right);
    onDone();
  };
  useKey("Digit1", (down) => down && pick(0));
  useKey("Digit2", (down) => down && pick(1));
  useKey("Digit3", (down) => down && pick(2));
  useKey("Digit4", (down) => down && pick(3));
  useKey(picked === undefined ? "KeyN" : "KeyE", (down) => down && close());
  return (
    <Card
      mine
      label={ask.title}
      tone="sky"
      title={ask.title}
      more={picked === undefined ? <Slab size="s" letter="N" onClick={close}>{t("Not now")}</Slab> : <Slab size="s" tone="tomato" letter="E" onClick={close}>{t("Go on")}</Slab>}
      actions={question.options.map(({ text, hint }, i) => (
        <Answer key={i} n={i + 1} aria-pressed={picked === i} state={picked === undefined ? undefined : hint === undefined ? "right" : "out"} onClick={() => pick(i)}>{text}</Answer>
      ))}
    >
      <p className={question.ask.length > 34 ? "text-title-2-bold text-balance" : "text-display-4-bold text-balance"}>{question.ask}</p>
      <p role="status" className="min-h-7 text-title-3-medium text-balance">{picked === undefined ? "" : right ? t("Right!") : question.why}</p>
    </Card>
  );
}
